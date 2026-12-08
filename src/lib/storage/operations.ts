/**
 * 사용자 데이터 변경 연산 (순수 함수). 항상 새 객체를 돌려주고, 변화가 없으면 원래 객체를 그대로 돌려준다.
 */
import { examSourceKey, examToUserEvents, scheduleKeyOf } from "@/lib/calendar/to-events";
import { jobScheduleItems, type JobScheduleItem, type JobStageKind } from "@/lib/job-schedule";
import { examTargets, isEmptyPlan, jobTargetKey, jobTargets } from "@/lib/plan";
import type { ExamDateKind, ExamSchedule } from "@/types/exam";
import type { JobPosting } from "@/types/job";
import type { EventCategory, FootprintRecord, MonthlyPlan, PlanTarget, UserData, UserEvent } from "@/types/user-data";
import { MAX_RECORDS, MAX_SEEN_JOBS } from "./schema";

export function upsertEvent(d: UserData, e: UserEvent): UserData {
  const i = d.events.findIndex((x) => x.id === e.id);
  const events = i >= 0 ? d.events.map((x, j) => (j === i ? e : x)) : [...d.events, e];
  return { ...d, events };
}

export function removeEvent(d: UserData, id: string): UserData {
  return removeEvents(d, [id]);
}

/** 여러 일정 삭제 (연결된 월 목표도 함께 정리) */
export function removeEvents(d: UserData, ids: Iterable<string>): UserData {
  const drop = new Set(ids);
  if (!d.events.some((e) => drop.has(e.id))) return d;
  return pruneTargets({ ...d, events: d.events.filter((e) => !drop.has(e.id)) });
}

/**
 * 일정 묶음 키: 같은 시험 회차("toeic:2026-12-13", "qnet:…") · 같은 채용공고("job:{id}")의 일정은 같은 키.
 * 직접 입력한 일정은 하나씩 "manual:{id}".
 */
export function groupKeyOf(e: Pick<UserEvent, "id" | "sourceKey">): string {
  const k = e.sourceKey ?? "";
  const exam = scheduleKeyOf(k);
  if (exam) return exam;
  const job = /^(job:[^:]+):/.exec(k);
  if (job) return job[1];
  return `manual:${e.id}`;
}

/** 같은 묶음의 일정 (시작일 순) */
export function relatedEvents(d: UserData, id: string): UserEvent[] {
  const e = d.events.find((x) => x.id === id);
  if (!e) return [];
  const key = groupKeyOf(e);
  return d.events.filter((x) => groupKeyOf(x) === key).sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

/** 발자취 기록 저장(null이면 삭제). 최대 MAX_RECORDS개 — 넘치면 날짜가 오래된 기록부터 뺀다 */
export function setRecord(d: UserData, key: string, rec: FootprintRecord | null): UserData {
  const records = { ...d.records };
  if (rec) records[key] = rec;
  else {
    if (!d.records || !(key in d.records)) return d;
    delete records[key];
  }
  return { ...d, records: capRecords(records) };
}

export function capRecords(records: Record<string, FootprintRecord>): Record<string, FootprintRecord> {
  const keys = Object.keys(records);
  if (keys.length <= MAX_RECORDS) return records;
  const keep = keys.sort((a, b) => records[b].date.localeCompare(records[a].date)).slice(0, MAX_RECORDS);
  return Object.fromEntries(keep.map((k) => [k, records[k]]));
}

/** 시험 일정 담기 + 시험일이 있는 달의 목표로 추가. 같은 sourceKey가 이미 있으면 건너뛴다 (중복 방지) */
export function addExam(d: UserData, schedule: ExamSchedule, kinds: ExamDateKind[], now = new Date()): { data: UserData; added: number; skipped: number } {
  const existing = new Set(d.events.map((e) => e.sourceKey).filter(Boolean));
  const candidates = examToUserEvents(schedule, kinds, now);
  const fresh = candidates.filter((e) => !existing.has(e.sourceKey));
  const withEvents = fresh.length ? { ...d, events: [...d.events, ...fresh] } : d;
  return {
    data: addTargets(withEvents, examTargets(schedule, kinds)),
    added: fresh.length,
    skipped: candidates.length - fresh.length,
  };
}

/** 해당 회차에서 담은 이벤트 모두 삭제 (연결된 월 목표도 함께) */
export function removeExam(d: UserData, scheduleKey: string): { data: UserData; removed: number } {
  const prefix = `${scheduleKey}:`;
  const events = d.events.filter((e) => !e.sourceKey?.startsWith(prefix));
  const removed = d.events.length - events.length;
  return { data: removed ? pruneTargets({ ...d, events }) : d, removed };
}

/** 해당 회차에서 담긴 kind 목록 */
export function addedKinds(d: UserData, scheduleKey: string): Set<ExamDateKind> {
  const prefix = `${scheduleKey}:`;
  const kinds = new Set<ExamDateKind>();
  for (const e of d.events) {
    if (e.sourceKey?.startsWith(prefix)) kinds.add(e.sourceKey.slice(prefix.length).split(":")[0] as ExamDateKind);
  }
  return kinds;
}

export function isExamAdded(d: UserData, scheduleKey: string, kind?: ExamDateKind): boolean {
  if (kind) return d.events.some((e) => e.sourceKey === examSourceKey(scheduleKey, kind, 0));
  return addedKinds(d, scheduleKey).size > 0;
}

/** 채용공고에서 담은 이벤트의 sourceKey 접두사 (예전 `job:{id}:deadline`도 포함) */
const jobPrefix = (jobId: string) => `${jobTargetKey(jobId)}:`;

const JOB_CATEGORY: Record<JobStageKind, EventCategory> = {
  apply: "job",
  document: "exam",
  written: "exam",
  interview: "exam",
  result: "result",
  check: "etc",
  start: "etc",
};

export function jobEventKey(jobId: string, item: JobScheduleItem): string {
  return item.kind === "apply" ? `${jobPrefix(jobId)}apply` : `${jobPrefix(jobId)}${item.kind}:${item.start}`;
}

export function isJobAdded(d: UserData, jobId: string): boolean {
  const prefix = jobPrefix(jobId);
  return d.events.some((e) => e.sourceKey?.startsWith(prefix));
}

/**
 * 채용공고의 일정(접수 기간 + 전형절차에서 찾은 서류·필기·면접·발표·임용 날짜)을 모두 달력에 담고,
 * 각 날짜가 있는 달의 연간 계획 목표로 추가. 이미 담긴 공고면 아무것도 하지 않는다.
 */
export function addJob(d: UserData, job: JobPosting, now = new Date()): { data: UserData; added: JobScheduleItem[] } {
  if (isJobAdded(d, job.id)) return { data: d, added: [] };
  const items = jobScheduleItems(job);
  if (!items.length) return { data: d, added: [] };
  const ts = now.toISOString();
  const name = job.institution || job.title;
  const events: UserEvent[] = items.map((it) => ({
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${it.kind}-${it.start}`,
    title: `[채용] ${name} · ${it.label}`.slice(0, 100),
    start: it.start,
    ...(it.end ? { end: it.end } : {}),
    category: JOB_CATEGORY[it.kind],
    source: "job",
    sourceKey: jobEventKey(job.id, it),
    memo: `${job.title}\n${job.alioUrl}${it.kind === "apply" ? "" : "\n(전형절차 문구에서 찾은 일정 — 공고문으로 확인하세요)"}`.slice(0, 2000),
    createdAt: ts,
    updatedAt: ts,
  }));
  return { data: addTargets({ ...d, events: [...d.events, ...events] }, jobTargets(job, items)), added: items };
}

/** 채용공고에서 담은 이벤트 모두 삭제 (연결된 월 목표도 함께) */
export function removeJob(d: UserData, jobId: string): UserData {
  const prefix = jobPrefix(jobId);
  if (!d.events.some((e) => e.sourceKey?.startsWith(prefix))) return d;
  return pruneTargets({ ...d, events: d.events.filter((e) => !e.sourceKey?.startsWith(prefix)) });
}

/** 본 공고 기록. 최근 것 위주로 최대 MAX_SEEN_JOBS개 유지 */
export function markJobsSeen(d: UserData, ids: string[]): UserData {
  const seen = new Set(d.seenJobIds);
  const fresh = ids.filter((id) => !seen.has(id));
  if (fresh.length === 0) return d;
  const next = [...d.seenJobIds, ...fresh];
  return { ...d, seenJobIds: next.length > MAX_SEEN_JOBS ? next.slice(next.length - MAX_SEEN_JOBS) : next };
}

export function setPlan(d: UserData, month: string, plan: MonthlyPlan): UserData {
  if (isEmptyPlan(plan)) {
    if (!(month in d.plans)) return d;
    const rest = { ...d.plans };
    delete rest[month];
    return { ...d, plans: rest };
  }
  return { ...d, plans: { ...d.plans, [month]: plan } };
}

const sameTarget = (a: PlanTarget, b: PlanTarget) => a.key === b.key && a.date === b.date && a.text === b.text;

/** 월 목표 추가 (날짜가 있는 달). 같은 키·날짜는 한 번만 */
export function addTargets(d: UserData, targets: PlanTarget[]): UserData {
  let plans = d.plans;
  for (const t of targets) {
    const month = t.date.slice(0, 7);
    const plan = plans[month] ?? { items: [] };
    const list = plan.targets ?? [];
    if (list.some((x) => sameTarget(x, t))) continue;
    const next = [...list, t].sort((a, b) => a.date.localeCompare(b.date) || a.text.localeCompare(b.text));
    plans = { ...plans, [month]: { ...plan, targets: next } };
  }
  return plans === d.plans ? d : { ...d, plans };
}

/**
 * 연결된 일정이 없는 목표를 지운다 (목표만 남은 달은 통째로 삭제).
 * 목표는 같은 묶음 키의 일정 중 목표 날짜가 들어 있는 일정에 연결된다 — 예) "토익 585회 응시"는 시험일 일정.
 * 그래서 시험일 일정만 지워도 그 목표가 함께 사라진다 (접수·발표 일정이 남아 있어도).
 */
export function pruneTargets(d: UserData): UserData {
  const linked = d.events.filter((e) => !!e.sourceKey);
  const alive = (t: PlanTarget) => linked.some((e) => e.sourceKey!.startsWith(`${t.key}:`) && e.start <= t.date && t.date <= (e.end ?? e.start));
  let changed = false;
  const plans: Record<string, MonthlyPlan> = {};
  for (const [month, plan] of Object.entries(d.plans)) {
    const targets = plan.targets ?? [];
    const kept = targets.filter(alive);
    if (kept.length === targets.length) {
      plans[month] = plan;
      continue;
    }
    changed = true;
    const next: MonthlyPlan = { ...plan, targets: kept };
    if (!isEmptyPlan(next)) plans[month] = next;
  }
  return changed ? { ...d, plans } : d;
}

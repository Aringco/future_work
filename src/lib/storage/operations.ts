/**
 * 사용자 데이터 변경 연산 (순수 함수). 항상 새 객체를 돌려주고, 변화가 없으면 원래 객체를 그대로 돌려준다.
 */
import { examSourceKey, examToUserEvents } from "@/lib/calendar/to-events";
import { examTargets, isEmptyPlan, jobTarget, jobTargetKey } from "@/lib/plan";
import type { ExamDateKind, ExamSchedule } from "@/types/exam";
import type { JobPosting } from "@/types/job";
import type { MonthlyPlan, PlanTarget, UserData, UserEvent } from "@/types/user-data";
import { MAX_SEEN_JOBS } from "./schema";

export function upsertEvent(d: UserData, e: UserEvent): UserData {
  const i = d.events.findIndex((x) => x.id === e.id);
  const events = i >= 0 ? d.events.map((x, j) => (j === i ? e : x)) : [...d.events, e];
  return { ...d, events };
}

export function removeEvent(d: UserData, id: string): UserData {
  if (!d.events.some((e) => e.id === id)) return d;
  return pruneTargets({ ...d, events: d.events.filter((e) => e.id !== id) });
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

export function jobDeadlineKey(jobId: string): string {
  return `${jobTargetKey(jobId)}:deadline`;
}

/** 채용공고 마감일 담기 + 마감 달의 목표로 추가 */
export function addJobDeadline(d: UserData, job: JobPosting, now = new Date()): { data: UserData; added: boolean } {
  if (!job.deadline) return { data: d, added: false };
  const sourceKey = jobDeadlineKey(job.id);
  if (d.events.some((e) => e.sourceKey === sourceKey)) return { data: d, added: false };
  const ts = now.toISOString();
  const e: UserEvent = {
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`,
    title: `[채용] ${job.institution || job.title} 마감`,
    start: job.deadline,
    category: "job",
    source: "job",
    sourceKey,
    memo: `${job.title}\n${job.alioUrl}`.slice(0, 2000),
    createdAt: ts,
    updatedAt: ts,
  };
  const t = jobTarget(job);
  return { data: addTargets({ ...d, events: [...d.events, e] }, t ? [t] : []), added: true };
}

export function removeJobDeadline(d: UserData, jobId: string): UserData {
  const key = jobDeadlineKey(jobId);
  if (!d.events.some((e) => e.sourceKey === key)) return d;
  return pruneTargets({ ...d, events: d.events.filter((e) => e.sourceKey !== key) });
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

const sameTarget = (a: PlanTarget, b: PlanTarget) => a.key === b.key && a.date === b.date;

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

/** 연결된 이벤트가 하나도 남지 않은 목표를 지운다 (목표만 남은 달은 통째로 삭제) */
export function pruneTargets(d: UserData): UserData {
  const prefixes = d.events.map((e) => e.sourceKey).filter((k): k is string => !!k);
  const alive = (t: PlanTarget) => prefixes.some((k) => k.startsWith(`${t.key}:`));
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

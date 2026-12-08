import { examTitleParts } from "@/lib/calendar/to-events";
import { overlapsMonth } from "@/lib/date";
import type { ExamDateKind, ExamSchedule } from "@/types/exam";
import type { JobScheduleItem } from "@/lib/job-schedule";
import type { JobPosting } from "@/types/job";
import type { MonthlyPlan, PlanItem, PlanTarget, UserEvent } from "@/types/user-data";

/** 채용공고의 목표·이벤트 연결 키 (이벤트 sourceKey `job:{id}:apply`, `job:{id}:interview:날짜` 등의 접두사) */
export function jobTargetKey(jobId: string): string {
  return `job:${jobId}`;
}

function examShortName(s: ExamSchedule): string {
  if (s.source === "toeic") return `토익 ${s.name.replace(/\s*TOEIC$/, "")}`;
  // 어학: "TEPS 제414회", "HSK IBT 1~6급 01.09"
  if (s.source === "lang") {
    const { prefix, shortName } = examTitleParts(s);
    return `${prefix.slice(1, -1)} ${shortName}`;
  }
  return s.category || s.name;
}

/**
 * 담은 시험 → 월 목표. 시험일이 있는 달에 넣는다.
 * Q-net은 필기·실기 시험이 다른 달일 수 있어 각각 만든다 (같은 날이면 하나로).
 */
export function examTargets(s: ExamSchedule, kinds: ExamDateKind[]): PlanTarget[] {
  const name = examShortName(s);
  // 어학시험(TOEIC 포함): 시험일 하나 → "… 응시" (목표 묶음은 토익과 같은 "toeic")
  if (s.source === "toeic" || s.source === "lang") {
    const exam = s.dates.exam?.[0];
    return exam && kinds.includes("exam") ? [{ key: s.key, text: `${name} 응시`, date: exam.start, source: "toeic" }] : [];
  }
  const written = kinds.includes("writtenExam") ? s.dates.writtenExam?.[0] : undefined;
  const practical = kinds.includes("practicalExam") ? s.dates.practicalExam?.[0] : undefined;
  // 한국사·ADsP처럼 한 번 보는 시험은 "응시"
  if (s.singleStage) return written ? [{ key: s.key, text: `${name} 응시`, date: written.start, source: "qnet" }] : [];
  if (written && practical && written.start === practical.start) return [{ key: s.key, text: `${name} 시험`, date: written.start, source: "qnet" }];
  const out: PlanTarget[] = [];
  if (written) out.push({ key: s.key, text: `${name} 필기`, date: written.start, source: "qnet" });
  if (practical) out.push({ key: s.key, text: `${name} 실기`, date: practical.start, source: "qnet" });
  return out;
}

/**
 * 담은 채용공고 → 월 목표. 접수는 마감일 달에 "기관 지원 마감", 나머지 전형은 그 날짜가 있는 달에 "기관 면접" 등.
 * 모두 같은 키(job:{id})라 공고를 빼면 함께 지워진다.
 */
export function jobTargets(job: Pick<JobPosting, "id" | "institution" | "title">, items: JobScheduleItem[]): PlanTarget[] {
  const name = job.institution || job.title;
  const key = jobTargetKey(job.id);
  return items.map((it) =>
    it.kind === "apply"
      ? { key, text: `${name} 지원 마감`, date: it.end ?? it.start, source: "job" as const }
      : { key, text: `${name} ${it.label}`, date: it.start, source: "job" as const },
  );
}

export function isEmptyPlan(p: MonthlyPlan): boolean {
  return !p.goal?.trim() && !p.goals?.length && p.items.length === 0 && !p.memo?.trim() && !p.targets?.length;
}

export const PLAN_ITEM_MAX = 500;
export const GOAL_MAX = 200;

export function monthKeyOf(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function emptyPlan(): MonthlyPlan {
  return { items: [] };
}

export function addItem(p: MonthlyPlan, text: string, id: string = crypto.randomUUID()): MonthlyPlan {
  const t = text.trim().slice(0, PLAN_ITEM_MAX);
  if (!t) return p;
  return { ...p, items: [...p.items, { id, text: t, done: false }] };
}

export function updateItem(p: MonthlyPlan, id: string, patch: Partial<Omit<PlanItem, "id">>): MonthlyPlan {
  return {
    ...p,
    items: p.items.map((i) => (i.id === id ? { ...i, ...patch, ...(patch.text !== undefined ? { text: patch.text.slice(0, PLAN_ITEM_MAX) } : {}) } : i)),
  };
}

export function removeItem(p: MonthlyPlan, id: string): MonthlyPlan {
  return { ...p, items: p.items.filter((i) => i.id !== id) };
}

/** 위(-1)/아래(+1)로 한 칸 이동. 범위를 벗어나면 그대로 */
export function moveItem(p: MonthlyPlan, id: string, dir: -1 | 1): MonthlyPlan {
  const i = p.items.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= p.items.length) return p;
  const items = [...p.items];
  [items[i], items[j]] = [items[j], items[i]];
  return { ...p, items };
}

export function progress(p: MonthlyPlan): { done: number; total: number; percent: number } {
  const total = p.items.length;
  const done = p.items.filter((i) => i.done).length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

/** 해당 월에 걸치는 모든 일정 (시작일 순) — 이번 달 계획이 달력과 같은 일정을 보여 주도록 */
export function monthEvents(events: UserEvent[], month: string): UserEvent[] {
  return events
    .filter((e) => overlapsMonth({ start: e.start, end: e.end ?? e.start }, month))
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

/** 해당 월에 걸치는 시험·접수 일정 (시작일 순) */
export function monthExamEvents(events: UserEvent[], month: string): UserEvent[] {
  return events
    .filter((e) => (e.category === "exam" || e.category === "registration") && overlapsMonth({ start: e.start, end: e.end ?? e.start }, month))
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

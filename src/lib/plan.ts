import { overlapsMonth } from "@/lib/date";
import type { MonthlyPlan, PlanItem, UserEvent } from "@/types/user-data";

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
  return { ...p, items: p.items.map((i) => (i.id === id ? { ...i, ...patch, ...(patch.text !== undefined ? { text: patch.text.slice(0, PLAN_ITEM_MAX) } : {}) } : i)) };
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

/** 해당 월에 걸치는 시험·접수 일정 (시작일 순) */
export function monthExamEvents(events: UserEvent[], month: string): UserEvent[] {
  return events
    .filter((e) => (e.category === "exam" || e.category === "registration") && overlapsMonth({ start: e.start, end: e.end ?? e.start }, month))
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

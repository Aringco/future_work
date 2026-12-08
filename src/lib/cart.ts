import { z } from "zod";
import { isYmd } from "@/lib/date";
import { DEFAULT_ADD_KINDS } from "@/lib/exam-kinds";
import * as ops from "@/lib/storage/operations";
import type { ExamDateKind, ExamSchedule } from "@/types/exam";
import type { JobPosting } from "@/types/job";
import type { UserData } from "@/types/user-data";

/**
 * 담을 항목(장바구니). ①②③ 카드에서 고른 공고·시험 회차를 모아 두었다가 [내 공간에 담기]로 한 번에 달력·연간 계획에 넣는다.
 * Google 로그인으로 다른 사이트를 다녀와도 남아 있도록 localStorage에 저장한다.
 */
export const CART_KEY = "career-dashboard:cart";
/** 로그인하고 돌아오면 자동으로 담기 위한 표시 (시각). 오래된 표시는 무시한다 */
export const CART_PENDING_KEY = "career-dashboard:cart-pending";
export const CART_PENDING_TTL_MS = 30 * 60 * 1000;
export const CART_MAX = 50;

export type CartItem =
  | { type: "job"; key: string; title: string; job: JobPosting }
  | { type: "exam"; key: string; title: string; schedule: ExamSchedule; kinds: ExamDateKind[] };

export type PickState = "none" | "selected" | "saved";

export const jobCartKey = (jobId: string) => `job:${jobId}`;

/** 카드 한 번으로 담는 항목 (일정에 있는 기본 항목) */
export function defaultKinds(s: ExamSchedule): ExamDateKind[] {
  return DEFAULT_ADD_KINDS[s.source].filter((k) => s.dates[k]?.length);
}

export function jobItem(job: JobPosting): CartItem {
  return { type: "job", key: jobCartKey(job.id), title: job.institution ? `${job.institution} · ${job.title}` : job.title, job };
}

export function examItem(s: ExamSchedule): CartItem {
  // 카드 제목과 같게: 자격은 "종목 (회차)", 어학은 "제585회 TOEIC"처럼 회차 이름
  const title = (s.source === "qnet" || s.source === "cert") && s.category && s.category !== s.name ? `${s.category} (${s.name})` : s.name;
  return { type: "exam", key: s.key, title, schedule: s, kinds: defaultKinds(s) };
}

/** 같은 key가 있으면 빼고, 없으면 넣는다 (최대 CART_MAX개) */
export function toggleItem(items: CartItem[], item: CartItem): { items: CartItem[]; selected: boolean } {
  if (items.some((i) => i.key === item.key)) return { items: items.filter((i) => i.key !== item.key), selected: false };
  if (items.length >= CART_MAX) return { items, selected: false };
  return { items: [...items, item], selected: true };
}

// ── 저장된 장바구니 검증 (다음 방문·다른 탭에서 읽은 값은 믿지 않는다) ──
const ymd = z.string().refine(isYmd);
const range = z.object({ start: ymd, end: ymd });
const kind = z.string().min(1).max(40);

const scheduleSchema = z.looseObject({
  key: z.string().min(1).max(300),
  source: z.enum(["qnet", "toeic", "cert", "lang"]),
  name: z.string().min(1).max(300),
  category: z.string().max(300).optional(),
  dates: z.record(kind, z.array(range).max(20)),
});

const jobSchema = z.looseObject({
  id: z.string().min(1).max(60),
  title: z.string().max(500),
  institution: z.string().max(300),
  alioUrl: z.string().max(1000),
  postedAt: ymd.nullable(),
  deadline: ymd.nullable(),
  procedure: z.string().max(20000).nullable(),
});

const itemSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("job"), key: z.string(), title: z.string().max(800), job: jobSchema }),
  z.object({ type: z.literal("exam"), key: z.string(), title: z.string().max(800), schedule: scheduleSchema, kinds: z.array(kind).max(20) }),
]);

/** 저장된 값 → 장바구니. 형식이 틀린 항목은 버리고, key가 맞지 않거나 중복이면 뺀다 */
export function parseCart(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  const out: CartItem[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    const p = itemSchema.safeParse(r);
    if (!p.success) continue;
    const it = p.data as unknown as CartItem;
    const expected = it.type === "job" ? jobCartKey(it.job.id) : it.schedule.key;
    if (it.key !== expected || seen.has(it.key)) continue;
    seen.add(it.key);
    out.push(it);
    if (out.length >= CART_MAX) break;
  }
  return out;
}

export function isSaved(data: UserData, item: Pick<CartItem, "type" | "key">): boolean {
  return item.type === "job" ? ops.isJobAdded(data, item.key.slice("job:".length)) : ops.addedKinds(data, item.key).size > 0;
}

export interface ApplyResult {
  data: UserData;
  /** 내 공간에 새로 담긴 항목 수 */
  saved: number;
  /** 새로 생긴 달력 일정 수 */
  events: number;
  /** 이미 담겨 있거나 담을 날짜가 없어 건너뛴 항목 */
  skipped: number;
}

/** 장바구니 → 달력 일정 + 연간 계획 목표 */
export function applyCart(data: UserData, items: CartItem[], now = new Date()): ApplyResult {
  let d = data;
  let saved = 0;
  let events = 0;
  let skipped = 0;
  for (const it of items) {
    if (isSaved(d, it)) {
      skipped++;
      continue;
    }
    if (it.type === "job") {
      const r = ops.addJob(d, it.job, now);
      d = r.data;
      if (r.added.length) {
        saved++;
        events += r.added.length;
      } else skipped++;
    } else {
      const r = ops.addExam(d, it.schedule, it.kinds.length ? it.kinds : defaultKinds(it.schedule), now);
      d = r.data;
      if (r.added) {
        saved++;
        events += r.added;
      } else skipped++;
    }
  }
  return { data: d, saved, events, skipped };
}

export function applySummary(r: Pick<ApplyResult, "saved" | "events" | "skipped">): string {
  const head = r.saved ? `${r.saved}개 항목(일정 ${r.events}개)을 내 공간에 담았습니다.` : "새로 담긴 항목이 없습니다.";
  return r.skipped ? `${head} ${r.skipped}개는 이미 담겨 있거나 담을 날짜가 없어 건너뛰었습니다.` : head;
}

// ── 로그인 후 자동 담기 표시 ──
export function readPending(storage: Storage, now = Date.now()): boolean {
  try {
    const at = Number(storage.getItem(CART_PENDING_KEY));
    return Number.isFinite(at) && at > 0 && now - at < CART_PENDING_TTL_MS;
  } catch {
    return false;
  }
}

export function writePending(storage: Storage, on: boolean, now = Date.now()): void {
  try {
    if (on) storage.setItem(CART_PENDING_KEY, String(now));
    else storage.removeItem(CART_PENDING_KEY);
  } catch {
    /* 저장소 접근 불가: 로그인 후 직접 다시 누르면 된다 */
  }
}

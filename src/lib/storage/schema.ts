import { z } from "zod";
import { isYmd } from "@/lib/date";
import type { UserData } from "@/types/user-data";

export const STORAGE_KEY = "career-dashboard:v1";
export const CORRUPT_PREFIX = "career-dashboard:corrupt:";
export const MAX_SEEN_JOBS = 2000;

const ymd = z.string().refine(isYmd, "YYYY-MM-DD 형식이 아닙니다");

export const userEventSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1).max(200),
    start: ymd,
    end: ymd.optional(),
    category: z.enum(["exam", "registration", "result", "study", "job", "etc"]),
    source: z.enum(["manual", "qnet", "toeic", "job"]),
    sourceKey: z.string().optional(),
    memo: z.string().max(2000).optional(),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .refine((e) => !e.end || e.end >= e.start, { message: "종료일이 시작일보다 빠릅니다", path: ["end"] });

const planItemSchema = z.object({ id: z.string().min(1), text: z.string().max(500), done: z.boolean() });

const planTargetSchema = z.object({
  key: z.string().min(1).max(300),
  text: z.string().min(1).max(200),
  date: ymd,
  source: z.enum(["qnet", "toeic", "job"]),
});

const monthlyPlanSchema = z.object({
  goal: z.string().max(200).optional(),
  items: z.array(planItemSchema).default([]),
  memo: z.string().max(2000).optional(),
  targets: z.array(planTargetSchema).optional(),
});

export const userDataSchema = z.object({
  version: z.literal(1),
  events: z.array(userEventSchema).default([]),
  plans: z.record(z.string().regex(/^\d{4}-\d{2}$/), monthlyPlanSchema).default({}),
  seenJobIds: z.array(z.string()).default([]),
  savedLangTests: z
    .array(z.string().regex(/^[a-z-]{2,30}$/))
    .max(20)
    .optional(),
  savedQnetFilters: z
    .object({
      tab: z.string().optional(),
      jm: z
        // Q-net 종목코드(숫자) 또는 Q-net 밖 자격 "cert:{id}"
        .array(z.object({ jmCd: z.string().regex(/^(\d{3,5}|cert:[a-z0-9-]{2,40})$/), label: z.string().min(1).max(100) }))
        .max(10)
        .optional(),
    })
    .optional(),
});

export function emptyUserData(): UserData {
  return { version: 1, events: [], plans: {}, seenJobIds: [] };
}

/**
 * 저장된(또는 가져온) 원본 → 현재 버전 UserData. 실패하면 예외.
 * 버전이 올라가면 여기서 단계별로 변환한다 (현재는 v1만 존재).
 */
export function migrate(raw: unknown): UserData {
  if (raw && typeof raw === "object" && !("version" in raw)) {
    // 버전 필드가 없는 초기 형식은 v1로 간주
    raw = { ...(raw as object), version: 1 };
  }
  return userDataSchema.parse(raw) as UserData;
}

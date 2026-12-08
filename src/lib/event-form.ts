import { isYmd } from "@/lib/date";
import type { EventCategory, UserEvent } from "@/types/user-data";

export const TITLE_MAX = 60;
export const MEMO_MAX = 500;

export interface EventFormValues {
  title: string;
  category: EventCategory;
  start: string;
  end: string; // 빈 문자열 = 하루 일정
  memo: string;
  color: string; // 빈 문자열 = 분류 기본색
}

export type EventFormErrors = Partial<Record<keyof EventFormValues, string>>;

export function emptyForm(start = ""): EventFormValues {
  return { title: "", category: "study", start, end: "", memo: "", color: "" };
}

export function formFromEvent(e: UserEvent): EventFormValues {
  return { title: e.title, category: e.category, start: e.start, end: e.end ?? "", memo: e.memo ?? "", color: e.color ?? "" };
}

export function validateEventForm(v: EventFormValues): EventFormErrors {
  const errors: EventFormErrors = {};
  const title = v.title.trim();
  if (!title) errors.title = "제목을 입력하세요.";
  else if (title.length > TITLE_MAX) errors.title = `제목은 ${TITLE_MAX}자 이하로 입력하세요.`;
  if (!v.start) errors.start = "시작일을 선택하세요.";
  else if (!isYmd(v.start)) errors.start = "올바른 날짜가 아닙니다.";
  if (v.end) {
    if (!isYmd(v.end)) errors.end = "올바른 날짜가 아닙니다.";
    else if (isYmd(v.start) && v.end < v.start) errors.end = "종료일은 시작일과 같거나 이후여야 합니다.";
  }
  if (v.memo.length > MEMO_MAX) errors.memo = `메모는 ${MEMO_MAX}자 이하로 입력하세요.`;
  if (v.color && !/^#[0-9a-fA-F]{6}$/.test(v.color)) errors.color = "올바른 색상이 아닙니다.";
  return errors;
}

/** 폼 값 → 저장할 이벤트. 수정이면 id·출처·생성 시각을 유지한다 */
export function eventFromForm(v: EventFormValues, existing: UserEvent | null, now = new Date(), newId: () => string = () => crypto.randomUUID()): UserEvent {
  const ts = now.toISOString();
  const end = v.end && v.end !== v.start ? v.end : undefined;
  const memo = v.memo.trim();
  return {
    id: existing?.id ?? newId(),
    title: v.title.trim(),
    start: v.start,
    ...(end ? { end } : {}),
    category: v.category,
    source: existing?.source ?? "manual",
    ...(existing?.sourceKey ? { sourceKey: existing.sourceKey } : {}),
    ...(memo ? { memo } : {}),
    ...(v.color ? { color: v.color } : {}),
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
}

/** 시험 일정에서 담은 이벤트는 날짜·분류를 바꾸지 못하게 한다 (원본 일정과 어긋나지 않도록) */
export function isImported(e: UserEvent | null): boolean {
  return !!e && (e.source === "qnet" || e.source === "toeic" || e.source === "job");
}

export type EventCategory = "exam" | "registration" | "result" | "study" | "job" | "etc";

export type EventSource = "manual" | "qnet" | "toeic" | "job";

export interface UserEvent {
  id: string;
  title: string;
  start: string; // YYYY-MM-DD
  /** YYYY-MM-DD, 포함(inclusive). 하루짜리는 생략 */
  end?: string;
  category: EventCategory;
  source: EventSource;
  /** 중복 방지 키. 예) "qnet:E:기사,산업기사(2026년도 제1회):writtenExam:0" */
  sourceKey?: string;
  memo?: string;
  color?: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export interface PlanItem {
  id: string;
  text: string;
  done: boolean;
}

export interface MonthlyPlan {
  goal?: string;
  items: PlanItem[];
  memo?: string;
}

export interface UserData {
  version: 1;
  events: UserEvent[];
  /** 키: "YYYY-MM" */
  plans: Record<string, MonthlyPlan>;
  /** 채용공고 NEW 배지용. 최근 것 위주로 최대 2000개 유지 */
  seenJobIds: string[];
  savedQnetFilters?: { tab?: string };
}

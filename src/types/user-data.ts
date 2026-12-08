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

/** 달력에 담은 시험·채용 일정에서 자동으로 만든 월 목표. 일정을 빼면 함께 사라진다 */
export interface PlanTarget {
  /** 연결된 일정 키. 이 키로 시작하는 sourceKey(`${key}:...`)의 이벤트가 남아 있는 동안 유지 */
  key: string;
  text: string;
  /** YYYY-MM-DD (시험일·마감일) */
  date: string;
  source: Exclude<EventSource, "manual">;
}

export interface MonthlyPlan {
  goal?: string;
  items: PlanItem[];
  memo?: string;
  targets?: PlanTarget[];
}

export interface UserData {
  version: 1;
  events: UserEvent[];
  /** 키: "YYYY-MM" */
  plans: Record<string, MonthlyPlan>;
  /** 채용공고 NEW 배지용. 최근 것 위주로 최대 2000개 유지 */
  seenJobIds: string[];
  /** jm: 사용자가 검색해 추가한 Q-net 관심 종목 (없으면 config의 FAVORITE_JM) */
  savedQnetFilters?: { tab?: string; jm?: QnetFavorite[] };
  /** 어학자격 섹션에서 켜 둔 시험 id (config/lang.ts). 없으면 기본값 */
  savedLangTests?: string[];
}

export interface QnetFavorite {
  jmCd: string;
  label: string;
}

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
  /** 예전 형식의 목표 한 줄 (화면에서 goals로 옮긴다) */
  goal?: string;
  /** 직접 입력한 목표 (여러 개) */
  goals?: PlanItem[];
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
  /** 내 공간 슬라이드 설정 */
  space?: SpacePrefs;
  /** 내 발자취: 마감된 일정 묶음(시험 회차·채용공고·직접 입력 일정)별 기록. 키는 footprint 묶음 키 */
  records?: Record<string, FootprintRecord>;
}

export interface SpacePrefs {
  /** 내 공간에 들어왔을 때 처음 보이는 슬라이드 id */
  home?: string;
  /** 숨긴 슬라이드 id */
  hidden?: string[];
}

export type FootprintKind = "cert" | "lang" | "job" | "manual";

/** 전형·시험 단계 하나의 기록 */
export interface StageRecord {
  /** 응시했는지 (서류·최종 결과처럼 응시가 없는 단계는 생략) */
  attended?: boolean;
  /** 미응시 사유 */
  reason?: string;
  result?: "pass" | "fail";
}

/**
 * 내 발자취 기록. 달력 일정이 지워져도 남도록 제목·날짜 등을 함께 저장한다.
 * 단계 id — cert: written·practical (한 번 보는 시험은 exam), lang: exam, job: document·written·interview1·interview2·final
 */
export interface FootprintRecord {
  kind: FootprintKind;
  title: string;
  /** 대표 날짜 (시험일·접수 마감일·일정일) YYYY-MM-DD */
  date: string;
  /** cert: 필기·실기가 따로 있는지 */
  layout?: "single" | "double";
  /** lang: 시험 id (toeic, teps …) */
  test?: string;
  /** 접수(시험)·지원(채용) 여부 */
  applied?: boolean;
  stages?: Record<string, StageRecord>;
  /** lang: 점수와 만점 */
  score?: number;
  maxScore?: number;
  /** manual: 일정 분류 (비율 그래프용) */
  category?: EventCategory;
  /** manual: 해냈는지 */
  done?: boolean;
  /** 소감 */
  note?: string;
  updatedAt: string; // ISO
}

export interface QnetFavorite {
  jmCd: string;
  label: string;
}

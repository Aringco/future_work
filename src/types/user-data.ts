import type { LocalJobFilters, SavedJobFilters } from "./job";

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
  /** 공공기관 채용공고에서 마지막으로 고른 필터 (다음 방문에 자동 적용, 없으면 기본 필터) */
  savedJobFilters?: Partial<SavedJobFilters>;
  /** 지방공공기관 채용공고에서 마지막으로 고른 필터 */
  savedLocalJobFilters?: Partial<LocalJobFilters>;
  /** 어학자격 섹션에서 켜 둔 시험 id (config/lang.ts). 없으면 기본값 */
  savedLangTests?: string[];
  /** 내 공간 슬라이드 설정 */
  space?: SpacePrefs;
  /** 내 발자취: 마감된 일정 묶음(시험 회차·채용공고·직접 입력 일정)별 기록. 키는 footprint 묶음 키 */
  records?: Record<string, FootprintRecord>;
  /** 입사지원 정보: 공공기관 입사지원서(NCS 기반)에 옮겨 적을 자격·학력·교육·경험·경력 */
  resume?: Resume;
}

/**
 * 입사지원 정보. 블라인드 채용 지원서처럼 학교명·성명 등 인적사항은 받지 않는다.
 * 날짜: YYYY-MM-DD, 년월: YYYY-MM. 비어 있는 칸은 생략(빈 문자열 대신 undefined)이 원칙이나 입력 중에는 빈 문자열도 허용한다.
 */
export interface Resume {
  /** 자격사항 */
  certs?: ResumeCert[];
  /** 학교성적 · 학력 */
  schools?: ResumeSchool[];
  /** 학교성적 · 학교교육(직무 관련 교과목) */
  courses?: ResumeCourse[];
  /** 직업교육 */
  trainings?: ResumeTraining[];
  /** 경험사항 */
  experiences?: ResumeExperience[];
  /** 경력사항 */
  careers?: ResumeCareer[];
}

export interface ResumeCert {
  id: string;
  /** 자격 구분 (config의 CERT_KINDS) */
  kind?: string;
  /** 자격증명 */
  name: string;
  /** 발급기관 */
  issuer?: string;
  /** 취득일자 YYYY-MM-DD */
  date?: string;
  /** 자격번호(자격증 번호) — 일부 기관이 진위 확인용으로 받는다 */
  number?: string;
}

export interface ResumeSchool {
  id: string;
  /** 학력 구분 (고등학교·전문대학·대학교·대학원 석사·박사) */
  level?: string;
  /** 졸업 구분 (졸업·졸업예정·재학·휴학·수료·중퇴) */
  status?: string;
  /** 입학년월 YYYY-MM */
  start?: string;
  /** 졸업(예정)년월 YYYY-MM */
  end?: string;
  /** 전공 */
  major?: string;
  /** 부·복수전공 */
  minor?: string;
  /** 평점 */
  gpa?: number;
  /** 만점 (4.5 · 4.3 · 4.0 · 100) */
  gpaMax?: number;
}

export interface ResumeCourse {
  id: string;
  /** 교과목명 (성적증명서의 이름 그대로) */
  name: string;
  /** 이수학점 */
  credits?: number;
  /** 성적 (A+ … F, P) */
  grade?: string;
  /** 주요 내용 */
  content?: string;
}

export interface ResumeTraining {
  id: string;
  /** 교육과정명 */
  name: string;
  /** 교육기관 */
  org?: string;
  /** 교육기간 YYYY-MM-DD */
  start?: string;
  end?: string;
  /** 교육시간 (시간) */
  hours?: number;
  /** 주요 내용 */
  content?: string;
}

export interface ResumeExperience {
  id: string;
  /** 소속조직 */
  org: string;
  /** 역할 */
  role?: string;
  /** 활동기간 YYYY-MM */
  start?: string;
  end?: string;
  /** 활동내용 */
  content?: string;
}

export interface ResumeCareer {
  id: string;
  /** 기관명 */
  org: string;
  /** 부서명 */
  dept?: string;
  /** 직위·직급 */
  position?: string;
  /** 고용형태 (정규직·계약직·인턴 …) */
  type?: string;
  /** 근무기간 YYYY-MM-DD (current면 end 없음) */
  start?: string;
  end?: string;
  /** 재직 중 */
  current?: boolean;
  /** 담당업무 */
  duty?: string;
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

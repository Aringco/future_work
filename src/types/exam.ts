import type { DateRange } from "@/lib/date";

export type { DateRange };

export type QnetDateKind =
  | "writtenRegistration"
  | "writtenAdditionalRegistration"
  | "writtenExam"
  | "writtenResult"
  | "practicalRegistration"
  | "practicalAdditionalRegistration"
  | "practicalExam"
  | "finalResult";

export type ToeicDateKind = "registration" | "additionalRegistration" | "exam" | "scoreRelease";

export type ExamDateKind = QnetDateKind | ToeicDateKind;

/** Q-net 종목 (종목 목록 API) */
export interface QnetItem {
  /** 4자리 종목코드 (getJMList의 jmCd) */
  jmCd: string;
  name: string;
  /** 기술사·기능장·기사·기능사·공인중개사 등 */
  series: string;
  /** 국가전문자격 여부 (false = 국가기술자격) */
  professional: boolean;
  field?: string;
  /** 검색 보조어 (ADsP, 빅분기 등) */
  aliases?: string[];
  /** Q-net 밖 자격 (jmCd가 "cert:{id}") */
  external?: boolean;
}

/** Q-net 밖 자격시험 (자격사항 섹션에서 Q-net 종목과 함께 검색·담기) */
export type CertProvider = "kait" | "icqa" | "hanguksa" | "dataq" | "kca";

/** 어학시험 (어학자격 섹션). TOEIC은 source "toeic"을 그대로 쓰고 나머지는 source "lang" */
export type LangTestId = "toeic" | "toeic-speaking" | "jpt" | "teps" | "hsk" | "jlpt" | "flex";

export interface ExamSchedule {
  /** 고유키. 예) "qnet:E:기사,산업기사(2026년도 제1회)" / "toeic:2026-12-13" / "cert:linux-1:2601" */
  key: string;
  /**
   * cert = Q-net 밖 자격 (달력·연간 계획에서는 Q-net과 같은 "자격" 묶음),
   * lang = TOEIC 외 어학시험 (달력에서는 TOEIC과 같은 "어학" 묶음)
   */
  source: "qnet" | "toeic" | "cert" | "lang";
  /** source가 cert/lang일 때 어느 시험·기관 데이터인지 */
  provider?: CertProvider | LangTestId;
  /** 필기·실기 구분 없이 한 번 보는 시험 (한국사·ADsP 등). 화면에서 "필기 접수" 대신 "접수"로 표시 */
  singleStage?: boolean;
  /** 원문 확인용 공식 사이트 */
  link?: { href: string; label: string };
  /** 출처 표시 (공공누리 등 이용 조건) */
  credit?: string;
  name: string;
  /** 등급명 또는 종목명 */
  category?: string;
  /** kind마다 기간 배열 (추가접수가 여러 번일 수 있음). 대부분 길이 1 */
  dates: Partial<Record<ExamDateKind, DateRange[]>>;
  /** 시험 시각 등 부가 정보 (TOEIC "09:20") */
  examTime?: string;
}

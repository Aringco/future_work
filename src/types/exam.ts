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

export interface ExamSchedule {
  /** 고유키. 예) "qnet:E:기사,산업기사(2026년도 제1회)" / "toeic:2026-12-13" */
  key: string;
  source: "qnet" | "toeic";
  name: string;
  /** 등급명 또는 종목명 */
  category?: string;
  /** kind마다 기간 배열 (추가접수가 여러 번일 수 있음). 대부분 길이 1 */
  dates: Partial<Record<ExamDateKind, DateRange[]>>;
  /** 시험 시각 등 부가 정보 (TOEIC "09:20") */
  examTime?: string;
}

import type { DateRange } from "@/lib/date";
import type { ExamDateKind, ExamSchedule } from "@/types/exam";
import type { EventCategory } from "@/types/user-data";

export const KIND_LABEL: Record<ExamDateKind, string> = {
  writtenRegistration: "필기 접수",
  writtenAdditionalRegistration: "필기 추가접수",
  writtenExam: "필기 시험",
  writtenResult: "필기 발표",
  practicalRegistration: "실기 접수",
  practicalAdditionalRegistration: "실기 추가접수",
  practicalExam: "실기 시험",
  finalResult: "최종 발표",
  registration: "정기 접수",
  additionalRegistration: "특별추가 접수",
  exam: "시험일",
  scoreRelease: "성적 발표",
};

/** 달력 색상 분류 */
export const KIND_CATEGORY: Record<ExamDateKind, EventCategory> = {
  writtenRegistration: "registration",
  writtenAdditionalRegistration: "registration",
  practicalRegistration: "registration",
  practicalAdditionalRegistration: "registration",
  registration: "registration",
  additionalRegistration: "registration",
  writtenExam: "exam",
  practicalExam: "exam",
  exam: "exam",
  writtenResult: "result",
  finalResult: "result",
  scoreRelease: "result",
};

export const QNET_KIND_ORDER: ExamDateKind[] = [
  "writtenRegistration",
  "writtenAdditionalRegistration",
  "writtenExam",
  "writtenResult",
  "practicalRegistration",
  "practicalAdditionalRegistration",
  "practicalExam",
  "finalResult",
];

export const TOEIC_KIND_ORDER: ExamDateKind[] = ["registration", "additionalRegistration", "exam", "scoreRelease"];

/** 담기 모달의 기본 체크 항목 */
export const DEFAULT_ADD_KINDS: Record<ExamSchedule["source"], ExamDateKind[]> = {
  qnet: ["writtenRegistration", "writtenExam", "practicalRegistration", "practicalExam", "finalResult"],
  toeic: ["registration", "exam", "scoreRelease"],
  cert: ["writtenRegistration", "writtenExam", "writtenResult", "practicalRegistration", "practicalExam", "finalResult"],
  lang: ["registration", "additionalRegistration", "exam", "scoreRelease"],
};

/** TOEIC 외 어학시험은 "정기/특별추가" 대신 일반 표현 */
const LANG_LABEL: Partial<Record<ExamDateKind, string>> = {
  registration: "접수",
  additionalRegistration: "추가 접수",
};

/** 어학시험(TOEIC 포함) 회차인지: 시험일 하나를 보는 일정 (접수·시험일·성적 발표) */
export function isLangSchedule(s: Pick<ExamSchedule, "source">): boolean {
  return s.source === "toeic" || s.source === "lang";
}

/** 필기·실기 구분이 없는 시험은 "필기 " 접두어를 뺀다 */
const SINGLE_STAGE_LABEL: Partial<Record<ExamDateKind, string>> = {
  writtenRegistration: "접수",
  writtenAdditionalRegistration: "추가 접수",
  writtenExam: "시험",
  writtenResult: "합격 발표",
  finalResult: "합격 발표",
};

/** 회차에 맞는 항목 이름 */
export function kindLabel(s: Pick<ExamSchedule, "singleStage"> & Partial<Pick<ExamSchedule, "source">>, kind: ExamDateKind): string {
  if (s.source === "lang" && LANG_LABEL[kind]) return LANG_LABEL[kind];
  return (s.singleStage && SINGLE_STAGE_LABEL[kind]) || KIND_LABEL[kind];
}

const REGISTRATION_KINDS = new Set<ExamDateKind>(Object.entries(KIND_CATEGORY).filter(([, c]) => c === "registration").map(([k]) => k as ExamDateKind));

export function allRanges(s: ExamSchedule): DateRange[] {
  return Object.values(s.dates).flatMap((r) => r ?? []);
}

/** 일정의 마지막 날 (지난 회차 판정용) */
export function lastDate(s: ExamSchedule): string | null {
  const ends = allRanges(s).map((r) => r.end);
  return ends.length ? ends.reduce((a, b) => (a > b ? a : b)) : null;
}

export function firstDate(s: ExamSchedule): string | null {
  const starts = allRanges(s).map((r) => r.start);
  return starts.length ? starts.reduce((a, b) => (a < b ? a : b)) : null;
}

export type ScheduleStatus = { label: string; tone: "green" | "amber" | "neutral" | "brand" } | null;

/** "접수 중" / "접수 예정(D-n)" / "종료" 등 회차 상태 */
export function scheduleStatus(s: ExamSchedule, today: string): ScheduleStatus {
  const regs = (Object.entries(s.dates) as [ExamDateKind, DateRange[]][]).filter(([k]) => REGISTRATION_KINDS.has(k)).flatMap(([k, rs]) => rs.map((r) => ({ k, r })));
  const open = regs.find(({ r }) => today >= r.start && today <= r.end);
  if (open) return { label: `${kindLabel(s, open.k)} 중`, tone: "green" };
  const last = lastDate(s);
  if (last && last < today) return { label: "종료", tone: "neutral" };
  const upcoming = regs.filter(({ r }) => r.start > today).sort((a, b) => a.r.start.localeCompare(b.r.start))[0];
  if (upcoming) return { label: `${kindLabel(s, upcoming.k)} 예정`, tone: "amber" };
  return { label: "진행 중", tone: "brand" };
}

import type { Resume } from "@/types/user-data";

/**
 * 입사지원 정보 (공공기관 NCS 기반 입사지원서의 자격사항·학교교육·직업교육·경험·경력 칸).
 * 지원서마다 세부 양식이 조금씩 다르므로 공통으로 묻는 칸을 모았다. 블라인드 채용이라 학교명·인적사항은 받지 않는다.
 */

/** 항목별 최대 줄 수 (계정 데이터 1MB 제한 안에 넉넉히 들도록) */
export const RESUME_LIMITS = { certs: 30, schools: 6, courses: 40, trainings: 20, experiences: 20, careers: 20 } as const;
export type ResumeListKey = keyof typeof RESUME_LIMITS;
export const RESUME_KEYS = Object.keys(RESUME_LIMITS) as ResumeListKey[];

/** 짧은 칸(이름·기관 등) · 긴 칸(주요 내용·활동내용·담당업무) 글자 수 */
export const RESUME_SHORT_MAX = 100;
export const RESUME_LONG_MAX = 500;

export const CERT_KINDS = ["국가기술자격", "국가전문자격", "국가공인민간자격", "민간자격", "기타"] as const;
export const SCHOOL_LEVELS = ["고등학교", "전문대학(2·3년제)", "대학교(4년제)", "대학원(석사)", "대학원(박사)"] as const;
export const SCHOOL_STATUS = ["졸업", "졸업예정", "재학", "휴학", "수료", "중퇴"] as const;
export const GPA_MAX = [4.5, 4.3, 4.0, 100] as const;
export const COURSE_GRADES = ["A+", "A0", "A-", "B+", "B0", "B-", "C+", "C0", "C-", "D+", "D0", "D-", "F", "P"] as const;
export const CAREER_TYPES = ["정규직", "계약직", "인턴", "시간제", "기타"] as const;

export function newResumeId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** 줄 수 제한 (앞쪽 = 먼저 입력한 줄을 남긴다) */
export function capResume(r: Resume): Resume {
  const out: Resume = {};
  for (const k of RESUME_KEYS) {
    const list = r[k];
    if (list?.length) (out as Record<string, unknown[]>)[k] = list.slice(0, RESUME_LIMITS[k]);
  }
  return out;
}

/** 병합: 기존 줄을 그대로 두고 가져온 줄 중 id가 없는 것만 뒤에 붙인다 */
export function mergeResume(base: Resume | undefined, incoming: Resume | undefined): Resume | undefined {
  if (!base) return incoming;
  if (!incoming) return base;
  const out: Record<string, unknown[]> = {};
  for (const k of RESUME_KEYS) {
    const a = (base[k] ?? []) as { id: string }[];
    const ids = new Set(a.map((x) => x.id));
    const b = ((incoming[k] ?? []) as { id: string }[]).filter((x) => !ids.has(x.id));
    if (a.length || b.length) out[k] = [...a, ...b];
  }
  return capResume(out as Resume);
}

export function isEmptyResume(r: Resume | undefined): boolean {
  return !r || RESUME_KEYS.every((k) => !r[k]?.length);
}

export function resumeRowCount(r: Resume | undefined): number {
  return r ? RESUME_KEYS.reduce((n, k) => n + (r[k]?.length ?? 0), 0) : 0;
}

const parseYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d };
};

/**
 * 근무·교육 기간의 개월 수 (끝 날짜 포함). 시작일부터 끝 날짜 다음 날까지 꽉 찬 달만 센다.
 * 예) 2024-03-01 ~ 2025-02-28 → 12개월, 2024-03-15 ~ 2024-04-13 → 0개월(30일)
 */
export function fullMonths(start: string, end: string): number {
  const next = new Date(`${end}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const a = parseYmd(start);
  const b = { y: next.getUTCFullYear(), m: next.getUTCMonth() + 1, d: next.getUTCDate() };
  const months = (b.y - a.y) * 12 + (b.m - a.m) - (b.d < a.d ? 1 : 0);
  return Math.max(0, months);
}

/** 끝 날짜 포함 일수 */
export function daysInclusive(start: string, end: string): number {
  const ms = Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.max(0, Math.round(ms / 86_400_000) + 1) : 0;
}

/** "1년 3개월" · "5개월" · "0개월" */
export function monthsLabel(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  return y ? (m ? `${y}년 ${m}개월` : `${y}년`) : `${m}개월`;
}

/** 년월 두 개 사이 개월 수 (끝 달 포함). 2024-03 ~ 2024-08 → 6 */
export function monthSpan(start: string, end: string): number {
  const [y1, m1] = start.split("-").map(Number);
  const [y2, m2] = end.split("-").map(Number);
  return Math.max(0, (y2 - y1) * 12 + (m2 - m1) + 1);
}

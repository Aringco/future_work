/**
 * KST 기준 날짜 유틸. 모든 날짜는 "YYYY-MM-DD" 문자열로 다룬다.
 * `new Date("20260315")` 같은 암묵적 파싱은 금지하고 이 파일의 함수만 쓴다.
 */

export type Ymd = string; // "YYYY-MM-DD"

export interface DateRange {
  start: Ymd;
  end: Ymd; // 포함(inclusive). 하루짜리는 start === end
}

const KST_DATE_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const KST_TIME_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Seoul",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const WEEKDAYS_KO = ["일", "월", "화", "수", "목", "금", "토"];

/** 현재 KST 날짜 "YYYY-MM-DD" */
export function todayKST(now: Date = new Date()): Ymd {
  return KST_DATE_FMT.format(now); // en-CA 로케일은 YYYY-MM-DD 형식
}

/** 현재 KST 시각 "HH:mm" */
export function timeKST(now: Date = new Date()): string {
  return KST_TIME_FMT.format(now);
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isRealDate(y: number, m: number, d: number): boolean {
  if (y < 1900 || y > 2999 || m < 1 || m > 12 || d < 1) return false;
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate(); // 해당 월의 일수
  return d <= dim;
}

/**
 * 여러 형식의 날짜를 "YYYY-MM-DD"로 정규화한다. 실패하면 null.
 * 지원: 20260315(숫자/문자열), "2026-03-15", "2026.03.15", "2026. 3. 15.", "2026/3/15",
 *       앞뒤에 시간·요일 등이 붙은 문자열("2026.03.15 (일) 09:20")
 */
export function parseYmd(input: unknown): Ymd | null {
  if (input === null || input === undefined) return null;
  const s = String(input).trim();
  if (!s) return null;

  let y: number, m: number, d: number;
  const compact = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compact) {
    [y, m, d] = [Number(compact[1]), Number(compact[2]), Number(compact[3])];
  } else {
    const sep = s.match(/(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})/);
    if (!sep) return null;
    [y, m, d] = [Number(sep[1]), Number(sep[2]), Number(sep[3])];
  }
  if (!isRealDate(y, m, d)) return null;
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function isYmd(s: unknown): s is Ymd {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && parseYmd(s) === s;
}

function toUtcMs(ymd: Ymd): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtcMs(ms: number): Ymd {
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

const DAY_MS = 86_400_000;

export function addDays(ymd: Ymd, n: number): Ymd {
  return fromUtcMs(toUtcMs(ymd) + n * DAY_MS);
}

/** b - a (일 단위). a가 오늘, b가 마감일이면 남은 일수 */
export function diffDays(a: Ymd, b: Ymd): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS);
}

/** 오늘(KST) 기준 남은 일수. 지났으면 음수 */
export function daysUntil(target: Ymd, today: Ymd = todayKST()): number {
  return diffDays(today, target);
}

/** "D-3" / "D-day" / pastLabel(기본 "마감") */
export function dDayLabel(target: Ymd, today: Ymd = todayKST(), pastLabel = "마감"): string {
  const n = daysUntil(target, today);
  if (n > 0) return `D-${n}`;
  if (n === 0) return "D-day";
  return pastLabel;
}

export function isWithin(ymd: Ymd, range: DateRange): boolean {
  return ymd >= range.start && ymd <= range.end; // ISO 문자열은 사전순 = 시간순
}

/** "YYYY-MM" */
export function monthKey(ymd: Ymd): string {
  return ymd.slice(0, 7);
}

/** 기간이 해당 월(YYYY-MM)과 하루라도 겹치는지 */
export function overlapsMonth(range: DateRange, month: string): boolean {
  const first = `${month}-01`;
  const [y, m] = month.split("-").map(Number);
  const last = fromUtcMs(Date.UTC(y, m, 0));
  return range.start <= last && range.end >= first;
}

export function weekdayKo(ymd: Ymd): string {
  return WEEKDAYS_KO[new Date(toUtcMs(ymd)).getUTCDay()];
}

/** "03.15" */
export function formatMD(ymd: Ymd): string {
  return `${ymd.slice(5, 7)}.${ymd.slice(8, 10)}`;
}

/** "2026.03.15 (일)" */
export function formatYmdKo(ymd: Ymd, withWeekday = true): string {
  const base = ymd.replaceAll("-", ".");
  return withWeekday ? `${base} (${weekdayKo(ymd)})` : base;
}

/** 기간 표시: 하루면 "03.15", 기간이면 "03.15~03.20" */
export function formatRange(r: DateRange): string {
  return r.start === r.end ? formatMD(r.start) : `${formatMD(r.start)}~${formatMD(r.end)}`;
}

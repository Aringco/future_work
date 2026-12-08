/**
 * YBM TOEIC 시험일정 HTML 파싱 (순수 함수, 테스트 대상). 테이블 구조: docs/api-notes.md 4절
 * 마크업 변경에 덜 취약하도록 클래스명 대신 헤더 텍스트("회차", "시험일", "성적", "접수")로 열 위치를 찾는다.
 */
import * as cheerio from "cheerio";
import { parseYmd, type DateRange } from "@/lib/date";
import type { ExamSchedule } from "@/types/exam";

export { TOEIC_SCHEDULE_URL } from "@/config/toeic";

const DATE_RE = /(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})/g;

function norm(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function datesIn(text: string): string[] {
  return [...text.matchAll(DATE_RE)].map((m) => parseYmd(`${m[1]}.${m[2]}.${m[3]}`)).filter((d): d is string => d !== null);
}

/** "정기접수 : 2026.10.12 (월) 10:00~2026.11.16 (월) 10:00 특별추가 : ..." 에서 라벨별 기간 추출 */
function rangeAfter(text: string, label: RegExp): DateRange | null {
  const m = text.match(label);
  if (!m || m.index === undefined) return null;
  const rest = text.slice(m.index + m[0].length);
  // 다음 라벨(한글 + 콜론) 전까지만 본다
  const segment = rest.split(/[가-힣]{2,}\s*:/)[0];
  const ds = datesIn(segment);
  if (ds.length === 0) return null;
  const start = ds[0];
  const end = ds[1] ?? ds[0];
  return start <= end ? { start, end } : { start: end, end: start };
}

export interface ToeicParseResult {
  items: ExamSchedule[];
  /** 행은 있었는데 날짜를 못 읽은 수 (마크업 변경 감지용) */
  failedRows: number;
  totalRows: number;
}

/** YBM 계열 사이트(TOEIC·TOEIC Speaking·JPT)의 같은 형식 시험일정 표를 읽을 때의 이름·키 */
export interface YbmParseOptions {
  /** 회차 키 앞부분. TOEIC은 저장된 일정과 맞추기 위해 "toeic" 그대로 */
  keyPrefix: string;
  source: ExamSchedule["source"];
  /** 카드 제목에 붙는 시험명 ("TOEIC", "JPT") */
  testName: string;
  category: string;
  provider?: ExamSchedule["provider"];
  link?: ExamSchedule["link"];
  credit?: string;
}

const TOEIC_OPTIONS: YbmParseOptions = { keyPrefix: "toeic", source: "toeic", testName: "TOEIC", category: "TOEIC 정기시험" };

export function parseToeicSchedule(html: string): ToeicParseResult {
  return parseYbmSchedule(html, TOEIC_OPTIONS);
}

/**
 * YBM 시험일정 표. 열: [회차] / 시험일시 / 성적발표 / 접수기간("정기접수 : … 특별추가 : …" 또는 기간만).
 * TOEIC Speaking처럼 회차 열이 없는 표도 읽는다. 같은 날짜의 같은 행이 반복되면 하나로 합친다.
 */
export function parseYbmSchedule(html: string, opts: YbmParseOptions): ToeicParseResult {
  const $ = cheerio.load(html);

  // "시험일" 헤더를 가진 표를 찾는다 (회차 열은 있으면 쓴다)
  const table = $("table")
    .filter((_, t) => {
      const heads = $(t).find("thead th, tr:first-child th").map((__, th) => norm($(th).text())).get();
      return heads.some((h) => h.includes("시험일")) && heads.some((h) => h.includes("접수"));
    })
    .first();
  if (table.length === 0) return { items: [], failedRows: 0, totalRows: 0 };

  const heads = table.find("thead th").map((_, th) => norm($(th).text())).get();
  const col = (pred: (h: string) => boolean, fallback: number) => {
    const i = heads.findIndex(pred);
    return i >= 0 ? i : fallback;
  };
  const hasRound = heads.some((h) => h.includes("회차"));
  const cRound = hasRound ? col((h) => h.includes("회차"), 0) : -1;
  const cExam = col((h) => h.includes("시험일"), hasRound ? 1 : 0);
  const cScore = col((h) => h.includes("성적"), hasRound ? 2 : 1);
  const cReg = col((h) => h.includes("접수"), hasRound ? 3 : 2);
  const seen = new Map<string, string>();

  const items: ExamSchedule[] = [];
  let failedRows = 0;
  let totalRows = 0;

  table.find("tbody tr").each((_, tr) => {
    const tds = $(tr).children("td");
    if (tds.length < 3) return;
    totalRows++;
    const cell = (i: number) => norm(tds.eq(i).text());

    const round = cRound >= 0 ? (cell(cRound).match(/제\s*\d+\s*회/)?.[0]?.replace(/\s+/g, "") ?? cell(cRound)) : "";
    const examText = cell(cExam);
    const examDate = datesIn(examText)[0];
    if (!examDate) {
      failedRows++;
      return;
    }
    const examTime = examText.match(/(\d{1,2}:\d{2})/)?.[1];
    const score = datesIn(cell(cScore))[0];
    const regText = cell(cReg);
    // "정기접수 : …" 라벨이 없으면(TOEIC Speaking) 칸 안의 첫 기간을 접수기간으로
    const reg = rangeAfter(regText, /정기\s*접수\s*:/) ?? (/[가-힣]{2,}\s*:/.test(regText) ? null : rangeAfter(regText, /^/));
    const extra = rangeAfter(regText, /특별\s*추가\s*:/);

    const dates: ExamSchedule["dates"] = { exam: [{ start: examDate, end: examDate }] };
    if (reg) dates.registration = [reg];
    if (extra) dates.additionalRegistration = [extra];
    if (score) dates.scoreRelease = [{ start: score, end: score }];

    // 같은 날짜가 여러 줄이면: 내용이 같으면 하나로, 다르면 키에 순번
    const sig = JSON.stringify(dates);
    let key = `${opts.keyPrefix}:${examDate}`;
    if (seen.has(key)) {
      if (seen.get(key) === sig) return;
      let n = 2;
      while (seen.has(`${key}-${n}`)) n++;
      key = `${key}-${n}`;
    }
    seen.set(key, sig);

    items.push({
      key,
      source: opts.source,
      name: round ? `${round} ${opts.testName}` : `${opts.testName} ${examDate.slice(5).replace("-", ".")}`,
      category: opts.category,
      dates,
      examTime,
      ...(opts.provider ? { provider: opts.provider } : {}),
      ...(opts.link ? { link: opts.link } : {}),
      ...(opts.credit ? { credit: opts.credit } : {}),
    });
  });

  items.sort((a, b) => a.key.localeCompare(b.key));
  return { items, failedRows, totalRows };
}

/** 파싱 결과가 믿을 만한지 (0건이거나 절반 이상 실패하면 마크업 변경으로 본다) */
export function isParseHealthy(r: ToeicParseResult): boolean {
  return r.items.length > 0 && r.failedRows / Math.max(1, r.totalRows) < 0.5;
}

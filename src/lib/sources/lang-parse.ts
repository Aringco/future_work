/**
 * TOEIC 외 어학시험 일정 파서 (순수 함수, 테스트 대상). 날짜 표기가 사이트마다 달라 각각 따로 읽는다.
 * - TEPS: "27.01.09(토) 14:20" (두 자리 연도)
 * - HSK: "1월 9일(토)", 접수는 "2026년 11월 25일(수) ~ …" 또는 연도 없이 (표 제목의 연도 기준, 앞뒤 해로 넘어감)
 * - JLPT: 첫 화면의 "2026년 제2회 JLPT 일정 안내" 한 회차 (성적발표 "1월 말"은 날짜가 아니라 뺀다)
 * - FLEX: 첫 화면 "2026년 1 회차 시험 - 2026.5.31(일) 접수 : 4.30(목) ~ 5.6(수)"
 * 키는 "lang:{시험}:{회차 또는 날짜}" (TOEIC의 "toeic:{날짜}"와 겹치지 않게)
 */
import * as cheerio from "cheerio";
import { LANG_TESTS } from "@/config/lang";
import { parseYmd, type DateRange } from "@/lib/date";
import type { ExamSchedule, LangTestId } from "@/types/exam";

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

function meta(id: LangTestId): Pick<ExamSchedule, "source" | "provider" | "link" | "credit"> {
  const t = LANG_TESTS.find((x) => x.id === id)!;
  return { source: "lang", provider: id, link: { href: t.href, label: `${t.name} 공식 일정` }, credit: t.credit };
}

const one = (d: string | null): DateRange[] | undefined => (d ? [{ start: d, end: d }] : undefined);

function ymd(y: number, m: number, d: number): string | null {
  return parseYmd(`${y}-${m}-${d}`);
}

/** 페이지 본문 글자 (스크립트·스타일 제외) */
function bodyText(html: string): string {
  const $ = cheerio.load(html);
  $("script, style, noscript").remove();
  return norm($("body").text());
}

// ---------------------------------------------------------------- TEPS

/** "27.01.09(토) 14:20" 같은 두 자리 연도 날짜들 */
function tepsDates(text: string): string[] {
  return [...text.matchAll(/(\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})/g)].map((m) => ymd(2000 + Number(m[1]), Number(m[2]), Number(m[3]))).filter((d): d is string => !!d);
}

function tepsRange(text: string): DateRange[] | undefined {
  const ds = tepsDates(text);
  if (!ds.length) return undefined;
  const end = ds[ds.length - 1];
  return [{ start: ds[0], end: end >= ds[0] ? end : ds[0] }];
}

/** TEPS 정기시험 일정 표 (/receiption/scheduleList1?seqfrom=&seqto=) */
export function parseTeps(html: string): ExamSchedule[] {
  const $ = cheerio.load(html);
  const heads = $("thead th")
    .map((_, th) => norm($(th).text()))
    .get();
  const at = (pred: (h: string) => boolean, fb: number) => {
    const i = heads.findIndex(pred);
    return i >= 0 ? i : fb;
  };
  const cRound = at((h) => h === "회차", 0);
  const cExam = at((h) => h.includes("시행"), 1);
  const cReg = at((h) => h === "정기접수", 2);
  const cExtra = at((h) => h.includes("추가접수"), 4);
  const cScore = at((h) => h.includes("성적"), 5);
  const out: ExamSchedule[] = [];
  $("tbody tr").each((_, tr) => {
    const td = $(tr).children("td");
    const cell = (i: number) => norm(td.eq(i).text());
    const round = /^\d+$/.exec(cell(cRound))?.[0];
    const exam = tepsDates(cell(cExam))[0];
    if (!round || !exam) return;
    const dates: ExamSchedule["dates"] = { exam: one(exam) };
    const reg = tepsRange(cell(cReg));
    const extra = tepsRange(cell(cExtra));
    const score = tepsDates(cell(cScore))[0];
    if (reg) dates.registration = reg;
    if (extra) dates.additionalRegistration = extra;
    if (score) dates.scoreRelease = one(score);
    out.push({
      key: `lang:teps:${round}`,
      name: `제${round}회 TEPS`,
      category: "TEPS 정기시험",
      dates,
      examTime: /(\d{1,2}:\d{2})/.exec(cell(cExam))?.[1],
      ...meta("teps"),
    });
  });
  return out;
}

// ---------------------------------------------------------------- HSK

/** "2026년 11월 25일", "1월 9일", "3월4일" → 연월일. 연도가 없으면 기준 연도 */
function hskDates(text: string, year: number): { y: number; m: number; d: number; explicit: boolean }[] {
  return [...text.matchAll(/(?:(\d{4})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일/g)].map((m) => ({
    y: m[1] ? Number(m[1]) : year,
    m: Number(m[2]),
    d: Number(m[3]),
    explicit: !!m[1],
  }));
}

/**
 * HSK IBT 시험일정 (표마다 위 제목에 "2027년 HSK IBT 1/2/3/4/5/6급 시험일정").
 * 연도 없는 접수일이 시험 달보다 늦으면 앞 해, 연도 없는 성적일이 시험 달보다 이르면 다음 해.
 */
export function parseHsk(html: string): ExamSchedule[] {
  const $ = cheerio.load(html);
  const out: ExamSchedule[] = [];
  const seen = new Set<string>();
  // 표 앞의 제목을 찾기 위해 문서 순서대로 글자를 모은다
  $("table").each((_, table) => {
    const before = norm($(table).prevAll().slice(0, 4).text() + " " + $(table).parent().prevAll().slice(0, 3).text());
    const titles = [...before.matchAll(/(\d{4})\s*년\s*HSK\s*IBT\s*([\d/~·\s]+)\s*급/g)];
    const title = titles[titles.length - 1];
    if (!title) return;
    const year = Number(title[1]);
    const grades = title[2].replace(/\s+/g, "").includes("7") ? "7~9급" : "1~6급";
    $(table)
      .find("tbody tr")
      .each((__, tr) => {
        const cells = $(tr)
          .children("td")
          .map((___, td) => norm($(td).text()))
          .get();
        const examIdx = cells.findIndex((c) => /\d{1,2}\s*월\s*\d{1,2}\s*일/.test(c) && !/접수/.test(c));
        if (examIdx < 0) return;
        const ex = hskDates(cells[examIdx], year)[0];
        const exam = ex && ymd(ex.y, ex.m, ex.d);
        if (!exam) return;
        const regCell = cells.find((c) => /접수/.test(c)) ?? "";
        const regs = hskDates(regCell, year).map((r) => (r.explicit || r.m <= ex.m ? r : { ...r, y: r.y - 1 }));
        const reg = regs.length ? { start: ymd(regs[0].y, regs[0].m, regs[0].d), end: ymd(regs[regs.length - 1].y, regs[regs.length - 1].m, regs[regs.length - 1].d) } : null;
        const scoreCell = cells.slice(examIdx + 1).find((c, i) => c !== regCell && i >= 0 && /\d{1,2}\s*월\s*\d{1,2}\s*일/.test(c) && !/접수/.test(c));
        const sc = scoreCell ? hskDates(scoreCell, year)[0] : undefined;
        const score = sc ? ymd(sc.m < ex.m && !sc.explicit ? sc.y + 1 : sc.y, sc.m, sc.d) : null;
        const key = `lang:hsk:${grades === "7~9급" ? "79" : "16"}:${exam}`;
        if (seen.has(key)) return;
        seen.add(key);
        const dates: ExamSchedule["dates"] = { exam: one(exam) };
        if (reg?.start && reg.end) dates.registration = [{ start: reg.start, end: reg.end >= reg.start ? reg.end : reg.start }];
        if (score) dates.scoreRelease = one(score);
        out.push({ key, name: `HSK IBT ${grades} ${exam.slice(5).replace("-", ".")}`, category: `HSK IBT ${grades}`, dates, ...meta("hsk") });
      });
  });
  return out;
}

// ---------------------------------------------------------------- JLPT

/** JLPT 첫 화면의 "2026년 제2회 JLPT 일 정 안 내 일반접수 9.01 ~ 9.20 추가접수 9.28 ~ 10.04 … 시험일자 12.06 성적발표 1월 말" */
export function parseJlpt(html: string): ExamSchedule[] {
  const text = bodyText(html);
  const out: ExamSchedule[] = [];
  for (const m of text.matchAll(/(\d{4})\s*년\s*제\s*(\d)\s*회\s*JLPT\s*일\s*정\s*안\s*내(.{0,400})/g)) {
    const year = Number(m[1]);
    const round = m[2];
    const seg = m[3];
    const md = (label: RegExp): DateRange | null => {
      const r = new RegExp(`${label.source}\\s*:?\\s*(\\d{1,2})\\s*\\.\\s*(\\d{1,2})(?:\\s*~\\s*(\\d{1,2})\\s*\\.\\s*(\\d{1,2}))?`).exec(seg);
      if (!r) return null;
      const s = ymd(year, Number(r[1]), Number(r[2]));
      const e = r[3] ? ymd(year, Number(r[3]), Number(r[4])) : s;
      return s && e ? { start: s, end: e >= s ? e : s } : null;
    };
    const exam = md(/시험일자/);
    if (!exam) continue;
    const dates: ExamSchedule["dates"] = { exam: [exam] };
    const reg = md(/일반접수/);
    const extra = md(/추가접수/);
    if (reg) dates.registration = [reg];
    if (extra) dates.additionalRegistration = [extra];
    out.push({ key: `lang:jlpt:${year}-${round}`, name: `${year}년 제${round}회 JLPT`, category: "JLPT", dates, ...meta("jlpt") });
  }
  return out;
}

// ---------------------------------------------------------------- FLEX

/** FLEX 첫 화면의 "2026년 1 회차 시험 - 2026.5.31(일) 접수 : 4.30(목) ~ 5.6(수)" */
export function parseFlex(html: string): ExamSchedule[] {
  const text = bodyText(html);
  const out: ExamSchedule[] = [];
  const re = /(\d{4})\s*년\s*(\d+)\s*회차\s*시험\s*-\s*(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})[^접]{0,20}접수\s*:\s*(\d{1,2})\s*\.\s*(\d{1,2})[^~]{0,10}~\s*(\d{1,2})\s*\.\s*(\d{1,2})/g;
  for (const m of text.matchAll(re)) {
    const y = Number(m[3]);
    const exam = ymd(y, Number(m[4]), Number(m[5]));
    if (!exam) continue;
    const rs = ymd(y, Number(m[6]), Number(m[7]));
    const re2 = ymd(y, Number(m[8]), Number(m[9]));
    const dates: ExamSchedule["dates"] = { exam: one(exam) };
    if (rs && re2) dates.registration = [{ start: rs, end: re2 >= rs ? re2 : rs }];
    out.push({ key: `lang:flex:${m[1]}-${m[2]}`, name: `${m[1]}년 제${m[2]}회 FLEX`, category: "FLEX 정기시험", dates, ...meta("flex") });
  }
  return out;
}

/**
 * Q-net 밖 자격시험 일정 파서 (순수 함수, 테스트 대상).
 * - KAIT 리눅스마스터: 표에 rowspan이 있고 날짜에 연도가 없다 ("01.26.(월) ~ 02.06.(금)") → 회차(2601회)의 앞 두 자리가 연도
 * - ICQA 네트워크관리사: 회수·등급·과목(필기/실기)·접수기간·수검일자·합격발표
 * - 한국사·데이터자격검정: 공공데이터포털 오픈API(odcloud) 행
 */
import * as cheerio from "cheerio";
import { CERT_ITEMS, CERT_SOURCES } from "@/config/certs";
import { parseYmd, type DateRange } from "@/lib/date";
import type { ExamDateKind, ExamSchedule } from "@/types/exam";

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** rowspan·colspan을 풀어 행×열 격자로 */
export function tableGrid($: cheerio.CheerioAPI, table: cheerio.Cheerio<never> | ReturnType<cheerio.CheerioAPI>): string[][] {
  const grid: string[][] = [];
  const pending: { col: number; left: number; text: string }[] = [];
  table.find("tbody tr").each((_, tr) => {
    const row: string[] = [];
    const cells = $(tr).children("td, th").toArray();
    let col = 0;
    const fillPending = () => {
      for (;;) {
        const p = pending.find((x) => x.col === col && x.left > 0);
        if (!p) return;
        row[col] = p.text;
        p.left--;
        col++;
      }
    };
    for (const cell of cells) {
      fillPending();
      const text = norm($(cell).text());
      const rs = Number($(cell).attr("rowspan") ?? 1) || 1;
      const cs = Number($(cell).attr("colspan") ?? 1) || 1;
      for (let c = 0; c < cs; c++) {
        row[col] = text;
        if (rs > 1) {
          const existing = pending.find((x) => x.col === col);
          if (existing) Object.assign(existing, { left: rs - 1, text });
          else pending.push({ col, left: rs - 1, text });
        }
        col++;
      }
    }
    fillPending();
    grid.push(row);
  });
  return grid;
}

/**
 * 연도 없는 날짜 범위 → DateRange. "01.26.(월) ~ 02.06.(금)", "'25.12.08.(월) ~ 12.17.(수)", "03.14.(토)"
 * 연도가 없으면 baseYear. 앞 날짜보다 6개월 넘게 이르면 다음 해로 본다 (12월 접수 → 1월 시험).
 * 날짜가 아니면("시험종료 즉시" 등) null.
 */
export function parseShortRange(text: string, baseYear: number, after?: string): DateRange | null {
  const re = /(?:[‘'’`](\d{2})\s*\.\s*)?(\d{1,2})\s*\.\s*(\d{1,2})\.?/g;
  const dates: string[] = [];
  let prev = after;
  for (const m of text.matchAll(re)) {
    // 연도가 없으면 바로 앞 날짜의 연도("'25.12.08 ~ 12.17"), 그것도 없으면 회차 연도
    let year = m[1] ? 2000 + Number(m[1]) : prev ? Number(prev.slice(0, 4)) : baseYear;
    let ymd = parseYmd(`${year}-${m[2]}-${m[3]}`);
    if (!ymd) continue;
    if (!m[1] && prev && ymd < prev) {
      year += 1;
      ymd = parseYmd(`${year}-${m[2]}-${m[3]}`);
    }
    if (!ymd) continue;
    dates.push(ymd);
    prev = ymd;
  }
  if (!dates.length) return null;
  return { start: dates[0], end: dates[dates.length - 1] >= dates[0] ? dates[dates.length - 1] : dates[0] };
}

function put(dates: ExamSchedule["dates"], kind: ExamDateKind, r: DateRange | null) {
  if (r) dates[kind] = [r];
}

/** KAIT 리눅스마스터 시험일정 표 → 등급·회차별 일정 (1차 = 필기, 2차 = 실기) */
export function parseKaitLinux(html: string): ExamSchedule[] {
  const $ = cheerio.load(html);
  const table = $("table")
    .filter((_, t) => /접수일자/.test($(t).text()) && /리눅스마스터/.test($(t).text()))
    .first();
  if (!table.length) return [];
  const byRound = new Map<string, ExamSchedule>();
  for (const row of tableGrid($, table)) {
    const [subject, grade, round, stage, reg, exam, result] = row;
    if (!/리눅스마스터/.test(subject ?? "") || !/^\d급$/.test(grade ?? "")) continue;
    const roundNo = /(\d{4})\s*회/.exec(round ?? "")?.[1];
    if (!roundNo) continue;
    const year = 2000 + Number(roundNo.slice(0, 2));
    const id = `linux-${grade[0]}`;
    const key = `cert:${id}:${roundNo}`;
    const s =
      byRound.get(key) ??
      ({
        key,
        source: "cert",
        provider: "kait",
        name: `리눅스마스터 ${grade} · ${roundNo}회`,
        category: `리눅스마스터 ${grade}`,
        dates: {},
        link: { href: CERT_SOURCES.kait.href, label: CERT_SOURCES.kait.label },
        credit: CERT_SOURCES.kait.credit,
      } satisfies ExamSchedule);
    const second = /2\s*차/.test(stage ?? "");
    const regR = parseShortRange(reg ?? "", year);
    const examR = parseShortRange(exam ?? "", year, regR?.start);
    const resultR = parseShortRange(result ?? "", year, examR?.end ?? regR?.end);
    if (second) {
      put(s.dates, "practicalRegistration", regR);
      put(s.dates, "practicalExam", examR);
      put(s.dates, "finalResult", resultR);
    } else {
      put(s.dates, "writtenRegistration", regR);
      put(s.dates, "writtenExam", examR);
      put(s.dates, "writtenResult", resultR);
    }
    byRound.set(key, s);
  }
  return [...byRound.values()];
}

/** ICQA 네트워크관리사 시험일정 표 → 등급·회수별 일정 (필기/실기) */
export function parseIcqaNetwork(html: string): ExamSchedule[] {
  const $ = cheerio.load(html);
  const byRound = new Map<string, ExamSchedule>();
  $("table").each((_, t) => {
    const heads = $(t)
      .find("thead th")
      .map((__, th) => norm($(th).text()))
      .get();
    if (!heads.includes("수검일자") || !heads.includes("접수기간")) return;
    const col = (name: string) => heads.indexOf(name);
    for (const row of tableGrid($, $(t))) {
      const roundText = row[col("회수")] ?? "";
      const grade = row[col("등급")] ?? "";
      const subject = row[col("과목")] ?? "";
      const m = /(\d{4})\s*년\s*제?\s*(\d{1,2})\s*회/.exec(roundText);
      if (!m || !/^\d급$/.test(grade)) continue;
      const id = `network-${grade[0]}`;
      const key = `cert:${id}:${m[1]}-${m[2].padStart(2, "0")}`;
      const s =
        byRound.get(key) ??
        ({
          key,
          source: "cert",
          provider: "icqa",
          name: `네트워크관리사 ${grade} · ${m[1]}년 제${Number(m[2])}회`,
          category: `네트워크관리사 ${grade}`,
          dates: {},
          link: { href: CERT_SOURCES.icqa.href, label: CERT_SOURCES.icqa.label },
          credit: CERT_SOURCES.icqa.credit,
        } satisfies ExamSchedule);
      const regText = row[col("접수기간")] ?? "";
      const [rs, re] = regText.split("~").map((x) => parseYmd(x));
      const reg = rs ? { start: rs, end: re && re >= rs ? re : rs } : null;
      const ex = parseYmd(row[col("수검일자")]);
      const res = parseYmd(row[col("합격발표")]);
      const practical = /실기/.test(subject);
      put(s.dates, practical ? "practicalRegistration" : "writtenRegistration", reg);
      put(s.dates, practical ? "practicalExam" : "writtenExam", ex ? { start: ex, end: ex } : null);
      put(s.dates, practical ? "finalResult" : "writtenResult", res ? { start: res, end: res } : null);
      byRound.set(key, s);
    }
  });
  return [...byRound.values()];
}

/** odcloud 응답 { data: [...] } 의 행 */
export type OdcloudRow = Record<string, string | number | null | undefined>;

function range(from: unknown, to: unknown): DateRange | null {
  const s = parseYmd(from);
  const e = parseYmd(to);
  if (!s) return null;
  return { start: s, end: e && e >= s ? e : s };
}

const day = (v: unknown): DateRange | null => {
  const d = parseYmd(v);
  return d ? { start: d, end: d } : null;
};

/** 한국사능력검정시험 일정 (제목, 시험연도, 회차, 원서접수일시(from/to), 취소좌석접수일시(from/to), 시험일시, 합격자발표) */
export function parseHanguksaRows(rows: OdcloudRow[]): ExamSchedule[] {
  const out: ExamSchedule[] = [];
  for (const r of rows) {
    const round = Number(r["회차"]);
    const exam = day(r["시험일시"]);
    if (!round || !exam) continue;
    const dates: ExamSchedule["dates"] = {};
    put(dates, "writtenRegistration", range(r["원서접수일시(from)"], r["원서접수일시(to)"]));
    put(dates, "writtenAdditionalRegistration", range(r["취소좌석접수일시(from)"], r["취소좌석접수일시(to)"]));
    put(dates, "writtenExam", exam);
    put(dates, "finalResult", day(r["합격자발표"]));
    out.push({
      key: `cert:hanguksa:${round}`,
      source: "cert",
      provider: "hanguksa",
      singleStage: true,
      name: `한국사능력검정시험 · 제${round}회`,
      category: "한국사능력검정시험",
      dates,
      link: { href: CERT_SOURCES.hanguksa.href, label: CERT_SOURCES.hanguksa.label },
      credit: CERT_SOURCES.hanguksa.credit,
    });
  }
  return out;
}

/** 카드 제목은 목록의 표준 이름 ("DAP(국가공인 데이터아키텍처 전문가)" → "데이터아키텍처 전문가(DAP)") */
const CERT_NAMES: Record<string, string> = Object.fromEntries(CERT_ITEMS.map((c) => [c.id, c.name]));

/** 데이터자격검정 시험명 → 종목 id */
export function dataqItemId(name: string): string | null {
  const n = name.replace(/\s+/g, "");
  if (/빅데이터분석기사/.test(n)) return "bigdata";
  if (/ADsP|데이터분석준전문가/i.test(n)) return "adsp";
  if (/ADP|데이터분석전문가/i.test(n)) return "adp";
  if (/SQLD|SQL개발자/i.test(n)) return "sqld";
  if (/SQLP|SQL전문가/i.test(n)) return "sqlp";
  if (/DAsP|데이터아키텍처준전문가/i.test(n)) return "dasp";
  if (/DAP|데이터아키텍처전문가/i.test(n)) return "dap";
  return null;
}

/**
 * 데이터자격검정 시험 정보 (시험명, 시험구분, 회차, 시험일, 접수시작일, 접수마감일, 합격자발표일, 시험유형)
 * 실제 데이터: 필기·실기가 별도 행 ("데이터 분석 전문가(ADP)-실기", 시험유형 "필기"/"실기"), 2006년부터 전 회차.
 * 같은 종목·회차의 필기·실기를 한 회차로 묶고, 실기가 없는 종목(ADsP·SQLD 등)은 한 번 보는 시험으로 표시한다.
 */
export function parseDataqRows(rows: OdcloudRow[]): ExamSchedule[] {
  const groups = new Map<string, { id: string; round: number; name: string; written?: OdcloudRow; practical?: OdcloudRow }>();
  for (const r of rows) {
    const raw = String(r["시험명"] ?? "");
    const id = dataqItemId(raw);
    const round = Number(r["회차"]);
    if (!id || !round || !parseYmd(r["시험일"])) continue;
    const practical = /실기/.test(String(r["시험유형"] ?? "")) || /-\s*실기\s*$/.test(raw);
    const key = `cert:${id}:${round}`;
    const g = groups.get(key) ?? { id, round, name: raw.replace(/\s*-\s*(필기|실기)\s*$/, "").trim() };
    // 같은 행이 여러 버전 경로에 있으면 뒤의 것으로 (내용은 같다)
    if (practical) g.practical = r;
    else g.written = r;
    groups.set(key, g);
  }
  const out: ExamSchedule[] = [];
  for (const [key, g] of groups) {
    const single = !g.practical;
    const dates: ExamSchedule["dates"] = {};
    if (g.written) {
      put(dates, "writtenRegistration", range(g.written["접수시작일"], g.written["접수마감일"]));
      put(dates, "writtenExam", day(g.written["시험일"]));
      put(dates, single ? "finalResult" : "writtenResult", day(g.written["합격자발표일"]));
    }
    if (g.practical) {
      put(dates, "practicalRegistration", range(g.practical["접수시작일"], g.practical["접수마감일"]));
      put(dates, "practicalExam", day(g.practical["시험일"]));
      put(dates, "finalResult", day(g.practical["합격자발표일"]));
    }
    const item = CERT_NAMES[g.id] ?? g.name;
    out.push({
      key,
      source: "cert",
      provider: "dataq",
      // 필기만 있으면 "접수/시험/합격 발표", 실기만 있는 행(필기 면제 회차 등)은 실기로 표시
      singleStage: single,
      name: `${item} · 제${g.round}회`,
      category: item,
      dates,
      link: { href: CERT_SOURCES.dataq.href, label: CERT_SOURCES.dataq.label },
      credit: CERT_SOURCES.dataq.credit,
    });
  }
  return out;
}

/** 종목 id로 거르기 ("cert:linux-1:2601" → linux-1) */
export function certIdOf(s: ExamSchedule): string {
  return s.key.split(":")[1] ?? "";
}

import "server-only";
import * as cheerio from "cheerio";
import { unstable_cache } from "next/cache";
import { LANG_TESTS } from "@/config/lang";
import { CACHE_SECONDS } from "@/config/site";
import { todayKST } from "@/lib/date";
import { lastDate } from "@/lib/exam-kinds";
import { fetchText, UpstreamError } from "@/lib/http";
import type { ExamSchedule, LangTestId } from "@/types/exam";
import { parseFlex, parseHsk, parseJlpt, parseTeps } from "./lang-parse";
import { fetchToeic } from "./toeic";
import { parseYbmSchedule } from "./toeic-parse";

export const LANG_CACHE_TAG = "lang";

type Fetched = { items: ExamSchedule[]; fetchedAt: string; notice?: string };

const testOf = (id: LangTestId) => LANG_TESTS.find((t) => t.id === id)!;

async function page(url: string, label: string): Promise<string> {
  const res = await fetchText(url, { timeoutMs: 15_000, cache: "no-store" });
  if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `${label} 사이트 응답 오류 (HTTP ${res.status})`, res.status);
  return res.body;
}

function nonEmpty(items: ExamSchedule[], label: string): ExamSchedule[] {
  if (!items.length) throw new UpstreamError("UPSTREAM_FORMAT", `${label} 시험일정을 읽지 못했습니다. 사이트 구조가 바뀌었을 수 있습니다.`);
  return items;
}

function ybm(id: "toeic-speaking" | "jpt", testName: string, category: string) {
  return async (): Promise<Fetched> => {
    const t = testOf(id);
    const html = await page(t.href, t.name);
    const { items } = parseYbmSchedule(html, {
      keyPrefix: `lang:${id}`,
      source: "lang",
      testName,
      category,
      provider: id,
      link: { href: t.href, label: `${t.name} 공식 일정` },
      credit: t.credit,
    });
    return { items: nonEmpty(items, t.name), fetchedAt: new Date().toISOString() };
  };
}

/** TEPS: 일정 페이지의 연도 목록(회차 범위)에서 올해·내년 표를 받는다 */
async function fetchTeps(): Promise<Fetched> {
  const base = "https://www.teps.or.kr";
  const html = await page(`${base}/receiption/examschedule`, "TEPS");
  const $ = cheerio.load(html);
  const year = Number(todayKST().slice(0, 4));
  const ranges = $("#selyear1 option")
    .map((_, o) => ({ year: Number($(o).attr("value")), from: $(o).attr("data-from"), to: $(o).attr("data-to") }))
    .get()
    .filter((r) => r.year >= year && /^\d+$/.test(r.from ?? "") && /^\d+$/.test(r.to ?? ""));
  if (!ranges.length) throw new UpstreamError("UPSTREAM_FORMAT", "TEPS 시험일정 연도 목록을 읽지 못했습니다.");
  const items: ExamSchedule[] = [];
  for (const r of ranges) items.push(...parseTeps(await page(`${base}/receiption/scheduleList1?seqfrom=${r.from}&seqto=${r.to}`, "TEPS")));
  return { items: nonEmpty(items, "TEPS"), fetchedAt: new Date().toISOString() };
}

const crawl = (id: LangTestId, parse: (html: string) => ExamSchedule[]) => async (): Promise<Fetched> => {
  const t = testOf(id);
  return { items: nonEmpty(parse(await page(t.href, t.name)), t.name), fetchedAt: new Date().toISOString() };
};

const opts = { revalidate: CACHE_SECONDS.lang, tags: [LANG_CACHE_TAG] };

const FETCHERS: Record<LangTestId, () => Promise<Fetched>> = {
  // TOEIC은 기존 수집기(실패 시 수동 데이터)를 그대로 쓴다
  toeic: async () => {
    const r = await fetchToeic();
    return { items: r.items, fetchedAt: r.fetchedAt, notice: r.notice };
  },
  "toeic-speaking": unstable_cache(ybm("toeic-speaking", "TOEIC Speaking", "TOEIC Speaking"), ["lang-swt-v1"], opts),
  jpt: unstable_cache(ybm("jpt", "JPT", "JPT 정기시험"), ["lang-jpt-v1"], opts),
  teps: unstable_cache(fetchTeps, ["lang-teps-v1"], opts),
  hsk: unstable_cache(crawl("hsk", parseHsk), ["lang-hsk-v1"], opts),
  jlpt: unstable_cache(crawl("jlpt", parseJlpt), ["lang-jlpt-v1"], opts),
  flex: unstable_cache(crawl("flex", parseFlex), ["lang-flex-v1"], opts),
};

export interface LangResult {
  items: ExamSchedule[];
  fetchedAt: string;
  notices: { title: string; message: string; href?: string }[];
}

/** 고른 시험만 받아 합친다. 한 시험이 실패해도 나머지는 돌려준다. 올해 이후 일정이 있는 회차만 */
export async function fetchLang(ids: LangTestId[]): Promise<LangResult> {
  const results = await Promise.allSettled(ids.map((id) => FETCHERS[id]()));
  const yearStart = `${todayKST().slice(0, 4)}-01-01`;
  const items: ExamSchedule[] = [];
  const times: string[] = [];
  const notices: LangResult["notices"] = [];
  results.forEach((r, i) => {
    const t = testOf(ids[i]);
    if (r.status === "fulfilled") {
      items.push(...r.value.items.filter((s) => (lastDate(s) ?? "") >= yearStart));
      times.push(r.value.fetchedAt);
      if (r.value.notice) notices.push({ title: `${t.name} 수동 데이터`, message: r.value.notice, href: t.href });
      return;
    }
    const e = r.reason;
    console.warn(`[lang:${t.id}]`, e instanceof Error ? e.message : e);
    notices.push({ title: `${t.name} 일정을 불러오지 못했습니다`, message: e instanceof Error ? e.message : String(e), href: t.href });
  });
  return { items, fetchedAt: times.sort()[0] ?? new Date().toISOString(), notices };
}

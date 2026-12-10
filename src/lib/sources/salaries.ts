import "server-only";
import { unstable_cache } from "next/cache";
import { CACHE_SECONDS } from "@/config/site";
import { buildDataGoKrUrl, detectDataGoKrError } from "@/lib/datagokr";
import { getServiceKey } from "@/lib/env";
import { fetchText, UpstreamError } from "@/lib/http";
import { INSTITUTION_PAY_KEYS, type InstitutionPayData, type InstitutionPayKey, type LocalPayData, type LocalPayRow, type NationalPayData } from "@/lib/salary";
import {
  ALIO_PAY_FORM,
  ALIO_PAY_ITEMS,
  mergeInstitutionPay,
  parseAlioItemPage,
  parseAlioStartingPay,
  parseAlioYear,
  parseKlidPay,
  rankLocalPay,
  type AlioItemRow,
} from "./salary-parse";

export const KLID_PAY_URL = "https://apis.data.go.kr/B551982/openApiNewAverPay2/openXmlNewAverPay2";
export const ALIO_STATS_URL = "https://www.alio.go.kr/statistics/employeeAvg.do";
export const ALIO_SINGLE_PAGE_URL = "https://www.alio.go.kr/statisticsSearch/singleStatisticsSearch.do";
export const ALIO_SINGLE_ITEM_URL = "https://www.alio.go.kr/statisticsSearch/findSingleItemSearchList.json";
export const SALARIES_CACHE_TAG = "salaries";
/** 기관별 초임은 29번 호출이라 다른 표의 새로고침에 같이 지워지지 않게 태그를 따로 둔다 */
export const INSTITUTION_PAY_CACHE_TAG = "salaries-institutions";

/** ALIO 단일항목 통계는 한 번에 100곳까지 준다 (2026년 355곳 → 항목당 4쪽) */
const ALIO_PAGE_SIZE = 100;
const ALIO_MAX_PAGES = 8;

/** 한 번에 받는 행 수 (2025년 공시 166곳) */
const PAY_ROWS = 500;

async function fetchPayYear(year: number): Promise<LocalPayRow[]> {
  const url = buildDataGoKrUrl(KLID_PAY_URL, { ac_year: year, pageNo: 1, numOfRows: PAY_ROWS, type: "xml" }, getServiceKey("klid"));
  const res = await fetchText(url, { timeoutMs: 15_000, cache: "no-store" });
  detectDataGoKrError(res.body);
  if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `신입사원 평균임금 응답 오류 (HTTP ${res.status})`, res.status);
  try {
    return parseKlidPay(res.body).rows;
  } catch (e) {
    throw new UpstreamError("UPSTREAM_FORMAT", e instanceof Error ? e.message : "신입사원 평균임금 응답 형식이 예상과 다릅니다.");
  }
}

/** 공시 연도는 다음 해에 올라오므로 올해부터 두 해 전까지 차례로 찾아 처음 나오는 해를 쓴다 */
export const fetchLocalPay = unstable_cache(
  async (thisYear: number): Promise<LocalPayData & { fetchedAt: string }> => {
    for (const year of [thisYear, thisYear - 1, thisYear - 2]) {
      const rows = await fetchPayYear(year);
      if (rows.some((r) => r.total > 0)) return { ...rankLocalPay(rows, year), fetchedAt: new Date().toISOString() };
    }
    throw new UpstreamError("UPSTREAM_EMPTY", "최근 3년 신입사원 평균임금 공시가 없습니다.");
  },
  ["klid-pay-v1"],
  { revalidate: CACHE_SECONDS.salaries, tags: [SALARIES_CACHE_TAG] },
);

export const fetchNationalPay = unstable_cache(
  async (): Promise<NationalPayData & { fetchedAt: string }> => {
    const res = await fetchText(ALIO_STATS_URL, { timeoutMs: 15_000, cache: "no-store" });
    if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `ALIO 응답 오류 (HTTP ${res.status})`, res.status);
    try {
      return { ...parseAlioStartingPay(res.body), fetchedAt: new Date().toISOString() };
    } catch (e) {
      throw new UpstreamError("UPSTREAM_FORMAT", e instanceof Error ? e.message : "ALIO 화면 형식이 예상과 다릅니다.");
    }
  },
  ["alio-starting-pay-v1"],
  { revalidate: CACHE_SECONDS.salaries, tags: [SALARIES_CACHE_TAG] },
);

async function fetchAlioItem(itemNo: string): Promise<AlioItemRow[]> {
  const rows: AlioItemRow[] = [];
  for (let pageNo = 1; pageNo <= ALIO_MAX_PAGES; pageNo++) {
    const url = `${ALIO_SINGLE_ITEM_URL}?${new URLSearchParams({ pageNo: String(pageNo), countPerPage: String(ALIO_PAGE_SIZE), reportFormNo: ALIO_PAY_FORM, itemNo })}`;
    const res = await fetchText(url, { timeoutMs: 15_000, cache: "no-store", headers: { Accept: "application/json", Referer: ALIO_SINGLE_PAGE_URL } });
    if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `ALIO 통계 응답 오류 (HTTP ${res.status})`, res.status);
    let page: ReturnType<typeof parseAlioItemPage>;
    try {
      page = parseAlioItemPage(JSON.parse(res.body));
    } catch (e) {
      throw new UpstreamError("UPSTREAM_FORMAT", e instanceof SyntaxError ? "ALIO 통계 응답이 JSON이 아닙니다." : e instanceof Error ? e.message : "ALIO 통계 응답 형식이 예상과 다릅니다.");
    }
    rows.push(...page.rows);
    if (page.rows.length < ALIO_PAGE_SIZE || rows.length >= page.totalCount) break;
  }
  return rows;
}

/**
 * 국가 공공기관 기관별 신입사원 초임 (ALIO 단일항목 통계). 항목 7개 × 4쪽 = 28번 호출, 7일 캐시.
 * 하나라도 실패하면 항목끼리 맞지 않으므로 전체를 실패로 본다.
 */
export const fetchInstitutionPay = unstable_cache(
  async (): Promise<InstitutionPayData & { fetchedAt: string }> => {
    const page = await fetchText(ALIO_SINGLE_PAGE_URL, { timeoutMs: 15_000, cache: "no-store" });
    if (page.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `ALIO 응답 오류 (HTTP ${page.status})`, page.status);
    let latestYear: number;
    try {
      latestYear = parseAlioYear(page.body);
    } catch (e) {
      throw new UpstreamError("UPSTREAM_FORMAT", e instanceof Error ? e.message : "ALIO 화면 형식이 예상과 다릅니다.");
    }
    // 항목끼리는 동시에, 한 항목의 쪽은 차례로 받는다 (동시 연결 최대 7개)
    const got = await Promise.all(INSTITUTION_PAY_KEYS.map((k) => fetchAlioItem(ALIO_PAY_ITEMS[k])));
    const items = Object.fromEntries(INSTITUTION_PAY_KEYS.map((k, i) => [k, got[i]])) as Record<InstitutionPayKey, AlioItemRow[]>;
    if (!items.total.length) throw new UpstreamError("UPSTREAM_EMPTY", "ALIO 신입사원 초임 자료가 비어 있습니다.");
    try {
      return { ...mergeInstitutionPay(latestYear, items), fetchedAt: new Date().toISOString() };
    } catch (e) {
      throw new UpstreamError("UPSTREAM_FORMAT", e instanceof Error ? e.message : "ALIO 신입사원 초임 자료를 합치지 못했습니다.");
    }
  },
  ["alio-institution-pay-v1"],
  { revalidate: CACHE_SECONDS.salaries, tags: [INSTITUTION_PAY_CACHE_TAG] },
);

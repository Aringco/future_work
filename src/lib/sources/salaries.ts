import "server-only";
import { unstable_cache } from "next/cache";
import { CACHE_SECONDS } from "@/config/site";
import { buildDataGoKrUrl, detectDataGoKrError } from "@/lib/datagokr";
import { getServiceKey } from "@/lib/env";
import { fetchText, UpstreamError } from "@/lib/http";
import type { LocalPayData, LocalPayRow, NationalPayData } from "@/lib/salary";
import { parseAlioStartingPay, parseKlidPay, rankLocalPay } from "./salary-parse";

export const KLID_PAY_URL = "https://apis.data.go.kr/B551982/openApiNewAverPay2/openXmlNewAverPay2";
export const ALIO_STATS_URL = "https://www.alio.go.kr/statistics/employeeAvg.do";
export const SALARIES_CACHE_TAG = "salaries";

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

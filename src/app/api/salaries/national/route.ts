import type { NextRequest } from "next/server";
import { failFrom, ok } from "@/lib/api-response";
import { tryManualRefresh } from "@/lib/refresh-guard";
import { fetchNationalPay, SALARIES_CACHE_TAG } from "@/lib/sources/salaries";

export const dynamic = "force-dynamic";

/** 공공기관(국가) 신입사원 평균초임: ALIO 통계 기관 유형별 표 */
export async function GET(req: NextRequest) {
  try {
    if (req.nextUrl.searchParams.get("refresh") === "1") tryManualRefresh(SALARIES_CACHE_TAG);
    const { fetchedAt, ...data } = await fetchNationalPay();
    return ok(data, { source: "live" }, new Date(fetchedAt));
  } catch (e) {
    return failFrom(e, "api/salaries/national");
  }
}

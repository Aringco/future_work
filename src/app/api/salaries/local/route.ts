import type { NextRequest } from "next/server";
import { failFrom, ok } from "@/lib/api-response";
import { todayKST } from "@/lib/date";
import { tryManualRefresh } from "@/lib/refresh-guard";
import { fetchLocalPay, SALARIES_CACHE_TAG } from "@/lib/sources/salaries";

export const dynamic = "force-dynamic";

/** 지방공기업 신입사원 평균임금 순위 (최근 공시 연도) */
export async function GET(req: NextRequest) {
  try {
    if (req.nextUrl.searchParams.get("refresh") === "1") tryManualRefresh(SALARIES_CACHE_TAG);
    const { fetchedAt, ...data } = await fetchLocalPay(Number(todayKST().slice(0, 4)));
    return ok(data, { source: "live" }, new Date(fetchedAt));
  } catch (e) {
    return failFrom(e, "api/salaries/local");
  }
}

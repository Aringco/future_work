import type { NextRequest } from "next/server";
import { failFrom, ok } from "@/lib/api-response";
import { tryManualRefresh } from "@/lib/refresh-guard";
import { fetchInstitutionPay, INSTITUTION_PAY_CACHE_TAG } from "@/lib/sources/salaries";

export const dynamic = "force-dynamic";

/** 국가 공공기관 기관별 신입사원 초임 (ALIO 단일항목 통계, 6개년) */
export async function GET(req: NextRequest) {
  try {
    if (req.nextUrl.searchParams.get("refresh") === "1") tryManualRefresh(INSTITUTION_PAY_CACHE_TAG);
    const { fetchedAt, ...data } = await fetchInstitutionPay();
    return ok(data, { source: "live" }, new Date(fetchedAt));
  } catch (e) {
    return failFrom(e, "api/salaries/institutions");
  }
}

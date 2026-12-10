import type { NextRequest } from "next/server";
import { failFrom, ok } from "@/lib/api-response";
import { tryManualRefresh } from "@/lib/refresh-guard";
import { fetchLocalJobs, LOCAL_JOBS_CACHE_TAG } from "@/lib/sources/klid-jobs";
import { localFiltersFromQuery } from "@/lib/local-job-query";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const params = Object.fromEntries(req.nextUrl.searchParams);
    const filters = localFiltersFromQuery(params);
    if (params.refresh === "1") tryManualRefresh(LOCAL_JOBS_CACHE_TAG);
    const { fetchedAt, ...data } = await fetchLocalJobs(filters);
    return ok(data, { source: "live" }, new Date(fetchedAt));
  } catch (e) {
    return failFrom(e, "api/local-jobs");
  }
}

import type { NextRequest } from "next/server";
import { failFrom, ok } from "@/lib/api-response";
import { filtersFromQuery } from "@/lib/job-query";
import { tryManualRefresh } from "@/lib/refresh-guard";
import { fetchJobs, JOBS_CACHE_TAG } from "@/lib/sources/jobalio";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const params = Object.fromEntries(req.nextUrl.searchParams);
    const filters = filtersFromQuery(params);
    if (params.refresh === "1") tryManualRefresh(JOBS_CACHE_TAG);
    const { fetchedAt, ...data } = await fetchJobs(filters);
    return ok(data, { source: "live" }, new Date(fetchedAt));
  } catch (e) {
    return failFrom(e, "api/jobs");
  }
}

import "server-only";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { CACHE_SECONDS } from "@/config/site";
import { buildDataGoKrUrl, detectDataGoKrError } from "@/lib/datagokr";
import { getServiceKey } from "@/lib/env";
import { fetchText, UpstreamError } from "@/lib/http";
import type { JobFilters, JobListResult } from "@/types/job";
import { buildJobalioParams, parseJobalioList, sortJobs } from "./jobalio-parse";

export const JOBALIO_LIST_URL = "https://apis.data.go.kr/1051000/recruitment/list";
export const JOBS_CACHE_TAG = "jobs";

async function fetchJobsUncached(filters: JobFilters): Promise<JobListResult & { fetchedAt: string }> {
  const url = buildDataGoKrUrl(JOBALIO_LIST_URL, buildJobalioParams(filters), getServiceKey("jobalio"));
  const res = await fetchText(url, { timeoutMs: 10_000, cache: "no-store" });
  detectDataGoKrError(res.body);
  if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `잡알리오 응답 오류 (HTTP ${res.status})`, res.status);
  let parsed;
  try {
    parsed = parseJobalioList(res.body);
  } catch (e) {
    if (e instanceof z.ZodError || e instanceof SyntaxError) {
      throw new UpstreamError("UPSTREAM_FORMAT", "잡알리오 응답 형식이 예상과 다릅니다.");
    }
    throw e;
  }
  return {
    items: sortJobs(parsed.items, filters.sort),
    total: parsed.total,
    page: filters.page,
    pageSize: filters.pageSize,
    fetchedAt: new Date().toISOString(),
  };
}

/** 필터 조합별로 1시간 캐시. 캐시에 fetchedAt을 함께 저장해 "마지막 갱신" 시각을 정확히 보여준다 */
export const fetchJobs = unstable_cache(fetchJobsUncached, ["jobalio-list-v1"], {
  revalidate: CACHE_SECONDS.jobs,
  tags: [JOBS_CACHE_TAG],
});

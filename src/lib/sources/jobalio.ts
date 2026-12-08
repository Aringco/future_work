import "server-only";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { CACHE_SECONDS } from "@/config/site";
import { buildDataGoKrUrl, detectDataGoKrError } from "@/lib/datagokr";
import { getServiceKey } from "@/lib/env";
import { fetchText, UpstreamError } from "@/lib/http";
import type { JobAttachment, JobFilters, JobListResult, JobPosting } from "@/types/job";
import { buildJobalioParams, parseJobalioFiles, parseJobalioList, sortJobs } from "./jobalio-parse";

export const JOBALIO_LIST_URL = "https://apis.data.go.kr/1051000/recruitment/list";
export const JOBS_CACHE_TAG = "jobs";

/** 전체 정렬을 위해 한 번에 받는 행 수와 최대 페이지 (100 × 10 = 1,000건) */
const BULK_ROWS = 100;
const BULK_MAX_PAGES = 10;

async function fetchPage(filters: JobFilters): Promise<{ items: JobPosting[]; total: number }> {
  const url = buildDataGoKrUrl(JOBALIO_LIST_URL, buildJobalioParams(filters), getServiceKey("jobalio"));
  const res = await fetchText(url, { timeoutMs: 10_000, cache: "no-store" });
  detectDataGoKrError(res.body);
  if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `잡알리오 응답 오류 (HTTP ${res.status})`, res.status);
  try {
    return parseJobalioList(res.body);
  } catch (e) {
    if (e instanceof z.ZodError || e instanceof SyntaxError) {
      throw new UpstreamError("UPSTREAM_FORMAT", "잡알리오 응답 형식이 예상과 다릅니다.");
    }
    throw e;
  }
}

/**
 * 진행 중 공고 전체(최대 1,000건)를 받아 정렬한다. API에 정렬 파라미터가 없어서
 * "전체 기준 마감 임박순"을 만들려면 모든 페이지가 필요하다. 필터 조합별로 1시간 캐시.
 */
async function fetchAllSortedUncached(filters: JobFilters): Promise<{ items: JobPosting[]; total: number; truncated: boolean; fetchedAt: string }> {
  const base = { ...filters, page: 1, pageSize: BULK_ROWS };
  const first = await fetchPage(base);
  const pages = Math.min(BULK_MAX_PAGES, Math.ceil(first.total / BULK_ROWS));
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => fetchPage({ ...base, page: i + 2 })));
  // 페이지 사이에 공고가 추가·마감되면 같은 공고가 두 번 올 수 있어 id로 중복 제거
  const seen = new Set<string>();
  const all = [first, ...rest].flatMap((p) => p.items).filter((j) => (seen.has(j.id) ? false : (seen.add(j.id), true)));
  return { items: sortJobs(all, filters.sort), total: first.total, truncated: first.total > pages * BULK_ROWS, fetchedAt: new Date().toISOString() };
}

const fetchAllSorted = unstable_cache(fetchAllSortedUncached, ["jobalio-all-v1"], {
  revalidate: CACHE_SECONDS.jobs,
  tags: [JOBS_CACHE_TAG],
});

async function fetchOnePageUncached(filters: JobFilters): Promise<JobListResult & { fetchedAt: string }> {
  const parsed = await fetchPage(filters);
  return { items: sortJobs(parsed.items, filters.sort), total: parsed.total, page: filters.page, pageSize: filters.pageSize, fetchedAt: new Date().toISOString() };
}

const fetchOnePage = unstable_cache(fetchOnePageUncached, ["jobalio-list-v1"], {
  revalidate: CACHE_SECONDS.jobs,
  tags: [JOBS_CACHE_TAG],
});

export const JOBALIO_DETAIL_URL = "https://apis.data.go.kr/1051000/recruitment/detail";

async function fetchJobFilesUncached(sn: string): Promise<{ files: JobAttachment[]; fetchedAt: string }> {
  const url = buildDataGoKrUrl(JOBALIO_DETAIL_URL, { resultType: "json", sn }, getServiceKey("jobalio"));
  const res = await fetchText(url, { timeoutMs: 10_000, cache: "no-store" });
  detectDataGoKrError(res.body);
  if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `잡알리오 상세 응답 오류 (HTTP ${res.status})`, res.status);
  try {
    return { files: parseJobalioFiles(res.body), fetchedAt: new Date().toISOString() };
  } catch (e) {
    if (e instanceof z.ZodError || e instanceof SyntaxError) throw new UpstreamError("UPSTREAM_FORMAT", "잡알리오 상세 응답 형식이 예상과 다릅니다.");
    throw e;
  }
}

/** 공고 첨부파일 (상세보기를 열 때만 호출, 공고별 1시간 캐시) */
export const fetchJobFiles = unstable_cache(fetchJobFilesUncached, ["jobalio-files-v1"], {
  revalidate: CACHE_SECONDS.jobs,
  tags: [JOBS_CACHE_TAG],
});

/**
 * 진행 중 공고만 볼 때는 전체를 받아 정렬한 뒤 잘라서 돌려준다 (마감 임박순이 전체 기준).
 * 마감된 공고까지 보면 10만 건이 넘으므로 기존처럼 페이지 단위로 받는다 (정렬은 페이지 안에서만).
 */
export async function fetchJobs(filters: JobFilters): Promise<JobListResult & { fetchedAt: string; truncated?: boolean }> {
  if (!filters.ongoingOnly) return fetchOnePage(filters);
  const { page: _p, pageSize: _s, ...key } = filters;
  void _p;
  void _s;
  const all = await fetchAllSorted({ ...key, page: 1, pageSize: BULK_ROWS });
  const from = (filters.page - 1) * filters.pageSize;
  return {
    items: all.items.slice(from, from + filters.pageSize),
    total: all.items.length,
    page: filters.page,
    pageSize: filters.pageSize,
    truncated: all.truncated,
    fetchedAt: all.fetchedAt,
  };
}

import "server-only";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { CACHE_SECONDS } from "@/config/site";
import { buildDataGoKrUrl, detectDataGoKrError } from "@/lib/datagokr";
import { getServiceKey } from "@/lib/env";
import { fetchText, UpstreamError, USER_AGENT } from "@/lib/http";
import { alioDownloadUrl, dispositionFileName, MAX_ATTACHMENT_BYTES, sameFileName } from "@/lib/job-files";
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
export const fetchJobFiles = unstable_cache(fetchJobFilesUncached, ["jobalio-files-v3"], {
  revalidate: CACHE_SECONDS.jobs,
  tags: [JOBS_CACHE_TAG],
});

/**
 * 첨부파일 원본 받기 (프록시용). 브라우저에서 alio 주소를 직접 열면 다른 사이트로 넘어가는 경우가 있어
 * 서버가 대신 받아 전달한다. fileNo는 해당 공고의 files[]에서 찾은 번호여야 한다(라우트에서 확인).
 * HTML·JSON 응답이나 리다이렉트는 파일이 아니므로 실패로 본다 (해외 IP 차단·안내 페이지 등).
 * 번호 변환(opendata → www)이 다른 파일을 가리키는 일이 없도록 원본 파일명이 API 파일명과 같은지도 확인한다.
 */
export async function fetchAttachment(fileNo: string, expectedName: string): Promise<Uint8Array> {
  if (!/^\d{1,12}$/.test(fileNo)) throw new UpstreamError("UPSTREAM_FORMAT", "허용되지 않은 첨부파일 번호입니다.");
  const url = alioDownloadUrl(fileNo);
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(20_000), headers: { "User-Agent": USER_AGENT } });
  } catch {
    throw new UpstreamError("UPSTREAM_TIMEOUT", "첨부파일 원본 서버가 응답하지 않습니다.");
  }
  if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `첨부파일을 받지 못했습니다 (HTTP ${res.status})`, res.status);
  const type = res.headers.get("content-type") ?? "";
  if (/text\/html|application\/json/i.test(type)) throw new UpstreamError("UPSTREAM_FORMAT", "원본 사이트가 파일 대신 안내 페이지를 돌려주었습니다.");
  const upstreamName = dispositionFileName(res.headers.get("content-disposition"));
  if (upstreamName && !sameFileName(upstreamName, expectedName)) {
    throw new UpstreamError("UPSTREAM_FORMAT", "원본 파일 이름이 공고의 첨부 목록과 달라 받지 않았습니다.");
  }
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > MAX_ATTACHMENT_BYTES) throw new UpstreamError("UPSTREAM_FORMAT", "첨부파일이 너무 커서 원문 사이트에서 받아야 합니다.");
  // 길이 헤더가 없거나 틀릴 수 있어 읽으면서도 상한을 확인한다
  const reader = res.body?.getReader();
  if (!reader) throw new UpstreamError("UPSTREAM_FORMAT", "첨부파일 내용이 비어 있습니다.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_ATTACHMENT_BYTES) {
      await reader.cancel();
      throw new UpstreamError("UPSTREAM_FORMAT", "첨부파일이 너무 커서 원문 사이트에서 받아야 합니다.");
    }
    chunks.push(value);
  }
  if (size === 0) throw new UpstreamError("UPSTREAM_FORMAT", "첨부파일 내용이 비어 있습니다.");
  const out = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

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

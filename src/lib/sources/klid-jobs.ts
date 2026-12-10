import "server-only";
import { unstable_cache } from "next/cache";
import { KLID_EMPLOY_URL, LOCAL_PAGE_SIZE, SIDOS } from "@/config/local-jobs";
import { CACHE_SECONDS } from "@/config/site";
import { buildDataGoKrUrl, detectDataGoKrError } from "@/lib/datagokr";
import { getServiceKey } from "@/lib/env";
import { fetchText, UpstreamError } from "@/lib/http";
import type { JobPosting, LocalJobFilters } from "@/types/job";
import { filterLocalJobs, parseKlidJobs } from "./klid-jobs-parse";

export const LOCAL_JOBS_CACHE_TAG = "local-jobs";

/** 시도 하나 (성공한 응답만 1시간 캐시. 실패는 예외 → 캐시되지 않아 다음 요청에서 다시 받는다) */
const fetchSido = unstable_cache(
  async (code: string): Promise<{ items: JobPosting[]; fetchedAt: string }> => {
    const url = buildDataGoKrUrl(KLID_EMPLOY_URL, { sidoCd: code, type: "xml" }, getServiceKey("klid"));
    const res = await fetchText(url, { timeoutMs: 15_000, cache: "no-store" });
    detectDataGoKrError(res.body);
    if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `지방공공기관 채용정보 응답 오류 (HTTP ${res.status})`, res.status);
    try {
      return { items: parseKlidJobs(res.body).items, fetchedAt: new Date().toISOString() };
    } catch (e) {
      throw new UpstreamError("UPSTREAM_FORMAT", e instanceof Error ? e.message : "지방공공기관 채용정보 응답 형식이 예상과 다릅니다.");
    }
  },
  ["klid-jobs-sido-v1"],
  { revalidate: CACHE_SECONDS.jobs, tags: [LOCAL_JOBS_CACHE_TAG] },
);

export interface LocalJobsResult {
  items: JobPosting[];
  total: number;
  fetchedAt: string;
  /** 받지 못한 시도 (나머지 시도 결과는 그대로 보여 준다) */
  failed: string[];
}

/** 동시에 4개 시도씩 받는다 (공공데이터포털에 한꺼번에 16개를 보내지 않도록) */
async function settleInBatches<T>(codes: string[], run: (code: string) => Promise<T>, size = 4): Promise<PromiseSettledResult<T>[]> {
  const out: PromiseSettledResult<T>[] = [];
  for (let i = 0; i < codes.length; i += size) out.push(...(await Promise.allSettled(codes.slice(i, i + size).map(run))));
  return out;
}

/** 전 시도 공고를 모아 필터·마감 임박순으로 잘라 준다. 고른 시도가 있으면 그 시도만 받는다 */
export async function fetchLocalJobs(filters: LocalJobFilters, pageSize = LOCAL_PAGE_SIZE): Promise<LocalJobsResult> {
  const codes = filters.sido.length ? SIDOS.filter((s) => filters.sido.includes(s.code)).map((s) => s.code) : SIDOS.map((s) => s.code);
  const results = await settleInBatches(codes, fetchSido);
  const sidoOf = new Map<string, string>();
  const all: JobPosting[] = [];
  const failed: string[] = [];
  const times: string[] = [];
  let firstError: unknown;
  results.forEach((r, i) => {
    const code = codes[i];
    if (r.status === "rejected") {
      failed.push(SIDOS.find((s) => s.code === code)?.label ?? code);
      firstError ??= r.reason;
      console.warn(`[local-jobs:${code}]`, r.reason instanceof Error ? r.reason.message : r.reason);
      return;
    }
    times.push(r.value.fetchedAt);
    for (const j of r.value.items) {
      if (sidoOf.has(j.id)) continue; // 두 시도에 같은 공고가 오면 한 번만
      sidoOf.set(j.id, code);
      all.push(j);
    }
  });
  if (failed.length === codes.length) throw firstError instanceof Error ? firstError : new UpstreamError("UPSTREAM_HTTP", "지방공공기관 채용정보를 받지 못했습니다.");
  const matched = filterLocalJobs(all, filters, (j) => sidoOf.get(j.id) ?? "");
  return { items: matched.slice(0, pageSize), total: matched.length, fetchedAt: times.sort()[0] ?? new Date().toISOString(), failed };
}

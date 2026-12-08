import "server-only";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import fallbackJson from "../../../data/toeic-fallback.json";
import { CACHE_SECONDS } from "@/config/site";
import { fetchText, UpstreamError } from "@/lib/http";
import type { ExamSchedule } from "@/types/exam";
import { isParseHealthy, parseToeicSchedule, TOEIC_SCHEDULE_URL } from "./toeic-parse";

export const TOEIC_CACHE_TAG = "toeic";

/** 성공한 크롤링만 캐시한다 (실패는 예외 → 캐시되지 않음 → 다음 요청에서 재시도) */
const crawlCached = unstable_cache(
  async (): Promise<{ items: ExamSchedule[]; fetchedAt: string }> => {
    const res = await fetchText(TOEIC_SCHEDULE_URL, { timeoutMs: 12_000, cache: "no-store" });
    if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `TOEIC 사이트 응답 오류 (HTTP ${res.status})`, res.status);
    const parsed = parseToeicSchedule(res.body);
    if (!isParseHealthy(parsed)) {
      throw new UpstreamError("UPSTREAM_FORMAT", `TOEIC 일정표를 읽지 못했습니다 (${parsed.items.length}건, 실패 ${parsed.failedRows}행). 사이트 구조가 바뀌었을 수 있습니다.`);
    }
    console.info(`[toeic] crawled ${parsed.items.length} rounds`);
    return { items: parsed.items, fetchedAt: new Date().toISOString() };
  },
  ["toeic-schedule-v1"],
  { revalidate: CACHE_SECONDS.toeic, tags: [TOEIC_CACHE_TAG] },
);

const fallbackSchema = z.object({
  updatedAt: z.string(),
  items: z.array(
    z.object({
      key: z.string(),
      source: z.literal("toeic"),
      name: z.string(),
      category: z.string().optional(),
      examTime: z.string().optional(),
      dates: z.record(z.string(), z.array(z.object({ start: z.string(), end: z.string() }))),
    }),
  ),
});

export interface ToeicResult {
  items: ExamSchedule[];
  fetchedAt: string;
  source: "live" | "fallback";
  notice?: string;
}

export async function fetchToeic(): Promise<ToeicResult> {
  try {
    const live = await crawlCached();
    return { ...live, source: "live" };
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    console.warn(`[toeic] live crawl failed → fallback: ${reason}`);
    const fb = fallbackSchema.parse(fallbackJson);
    return {
      items: fb.items as ExamSchedule[],
      fetchedAt: new Date(`${fb.updatedAt}T00:00:00+09:00`).toISOString(),
      source: "fallback",
      notice: `자동 수집에 실패해 ${fb.updatedAt} 기준 수동 데이터를 표시합니다. (${reason})`,
    };
  }
}

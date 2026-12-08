import "server-only";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { QNET_ITEMS_URL } from "@/config/qnet";
import { CACHE_SECONDS } from "@/config/site";
import { buildDataGoKrUrl, detectDataGoKrError } from "@/lib/datagokr";
import { getServiceKey } from "@/lib/env";
import { fetchText, UpstreamError } from "@/lib/http";
import type { QnetItem } from "@/types/exam";
import { parseQnetItems } from "./qnet-items-parse";

async function fetchQnetItemsUncached(): Promise<{ items: QnetItem[]; fetchedAt: string }> {
  const url = buildDataGoKrUrl(QNET_ITEMS_URL, { _type: "json" }, getServiceKey("qnet"));
  const res = await fetchText(url, { timeoutMs: 15_000, cache: "no-store" });
  detectDataGoKrError(res.body);
  if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `Q-net 종목 목록 응답 오류 (HTTP ${res.status})`, res.status);
  try {
    return { items: parseQnetItems(res.body), fetchedAt: new Date().toISOString() };
  } catch (e) {
    if (e instanceof z.ZodError || e instanceof SyntaxError) throw new UpstreamError("UPSTREAM_FORMAT", "Q-net 종목 목록 형식이 예상과 다릅니다.");
    throw e;
  }
}

/** 종목 목록은 거의 바뀌지 않으므로 7일 캐시 */
export const fetchQnetItems = unstable_cache(fetchQnetItemsUncached, ["qnet-items-v1"], {
  revalidate: CACHE_SECONDS.qnetItems,
  tags: ["qnet-items"],
});

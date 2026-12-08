import type { NextRequest } from "next/server";
import { failFrom, ok } from "@/lib/api-response";
import { tryManualRefresh } from "@/lib/refresh-guard";
import { fetchToeic, TOEIC_CACHE_TAG } from "@/lib/sources/toeic";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    if (req.nextUrl.searchParams.get("refresh") === "1") tryManualRefresh(TOEIC_CACHE_TAG);
    const { items, fetchedAt, source, notice } = await fetchToeic();
    return ok(items, { source, ...(notice ? { notice } : {}) }, new Date(fetchedAt));
  } catch (e) {
    return failFrom(e, "api/toeic");
  }
}

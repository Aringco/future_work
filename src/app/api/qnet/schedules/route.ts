import type { NextRequest } from "next/server";
import { z } from "zod";
import { DEFAULT_GRADE } from "@/config/qnet";
import { failFrom, ok } from "@/lib/api-response";
import { tryManualRefresh } from "@/lib/refresh-guard";
import { fetchQnet, QNET_CACHE_TAG, type QnetQuery } from "@/lib/sources/qnet";

export const dynamic = "force-dynamic";

const jmSchema = z.object({ jmCd: z.string().regex(/^\d{3,5}$/, "종목코드는 숫자 3~5자리") });
const gradeSchema = z.object({ grade: z.enum(["PE", "MC", "E", "C"]).optional().default(DEFAULT_GRADE) });

export async function GET(req: NextRequest) {
  try {
    const params = Object.fromEntries(req.nextUrl.searchParams);
    const q: QnetQuery = "jmCd" in params ? jmSchema.parse({ jmCd: params.jmCd }) : gradeSchema.parse({ grade: params.grade || undefined });
    if (params.refresh === "1") tryManualRefresh(QNET_CACHE_TAG);
    const { items, fetchedAt } = await fetchQnet(q);
    return ok(items, { source: "live" }, new Date(fetchedAt));
  } catch (e) {
    return failFrom(e, "api/qnet");
  }
}

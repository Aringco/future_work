import type { NextRequest } from "next/server";
import { z } from "zod";
import { DEFAULT_GRADE, MAX_SCHEDULE_CODES } from "@/config/qnet";
import { failFrom, ok } from "@/lib/api-response";
import { tryManualRefresh } from "@/lib/refresh-guard";
import { fetchQnet, QNET_CACHE_TAG } from "@/lib/sources/qnet";
import type { ExamSchedule } from "@/types/exam";

export const dynamic = "force-dynamic";

/** jmCd=1320 또는 jmCd=1320,2290 (최대 MAX_SCHEDULE_CODES개) */
const jmSchema = z.object({
  jmCd: z
    .string()
    .transform((s) => [...new Set(s.split(",").map((v) => v.trim()).filter(Boolean))])
    .pipe(z.array(z.string().regex(/^\d{3,5}$/, "종목코드는 숫자 3~5자리")).min(1).max(MAX_SCHEDULE_CODES, `종목은 한 번에 ${MAX_SCHEDULE_CODES}개까지`)),
});
const gradeSchema = z.object({ grade: z.enum(["PE", "MC", "E", "C"]).optional().default(DEFAULT_GRADE) });

export async function GET(req: NextRequest) {
  try {
    const params = Object.fromEntries(req.nextUrl.searchParams);
    if (params.refresh === "1") tryManualRefresh(QNET_CACHE_TAG);
    if ("jmCd" in params) {
      const { jmCd } = jmSchema.parse({ jmCd: params.jmCd });
      const results = await Promise.all(jmCd.map((cd) => fetchQnet({ jmCd: cd })));
      const items: ExamSchedule[] = results.flatMap((r) => r.items);
      // 가장 오래된 갱신 시각을 보여 준다 (보수적으로)
      const fetchedAt = results.map((r) => r.fetchedAt).sort()[0] ?? new Date().toISOString();
      return ok(items, { source: "live" }, new Date(fetchedAt));
    }
    const { items, fetchedAt } = await fetchQnet(gradeSchema.parse({ grade: params.grade || undefined }));
    return ok(items, { source: "live" }, new Date(fetchedAt));
  } catch (e) {
    return failFrom(e, "api/qnet");
  }
}

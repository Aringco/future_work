import type { NextRequest } from "next/server";
import { z } from "zod";
import { langTestById } from "@/config/lang";
import { failFrom, ok } from "@/lib/api-response";
import { tryManualRefresh } from "@/lib/refresh-guard";
import { fetchLang, LANG_CACHE_TAG } from "@/lib/sources/lang";
import { TOEIC_CACHE_TAG } from "@/lib/sources/toeic";
import type { LangTestId } from "@/types/exam";

export const dynamic = "force-dynamic";

/** ids=toeic,teps,jlpt (config/lang.ts의 id) */
const idsSchema = z
  .string()
  .transform((s) => [...new Set(s.split(",").map((v) => v.trim()).filter(Boolean))])
  .pipe(
    z
      .array(z.string().refine((id) => !!langTestById(id), "알 수 없는 어학시험"))
      .min(1)
      .max(10),
  );

/** 어학시험 일정 (TOEIC·TOEIC Speaking·TEPS·JPT·JLPT·HSK·FLEX) */
export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams;
    if (params.get("refresh") === "1") {
      tryManualRefresh(LANG_CACHE_TAG);
      tryManualRefresh(TOEIC_CACHE_TAG);
    }
    const ids = idsSchema.parse(params.get("ids") ?? "") as LangTestId[];
    const { items, fetchedAt, notices } = await fetchLang(ids);
    return ok(items, { source: "live", ...(notices.length ? { notices } : {}) }, new Date(fetchedAt));
  } catch (e) {
    return failFrom(e, "api/lang");
  }
}

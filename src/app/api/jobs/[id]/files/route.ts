import type { NextRequest } from "next/server";
import { z } from "zod";
import { failFrom, ok } from "@/lib/api-response";
import { fetchJobFiles } from "@/lib/sources/jobalio";

export const dynamic = "force-dynamic";

const idSchema = z.string().regex(/^\d{1,12}$/, "공고 번호는 숫자");

/** 공고 첨부파일 목록 (공고문·직무기술서·입사지원서 등) */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const sn = idSchema.parse((await ctx.params).id);
    const { files, fetchedAt } = await fetchJobFiles(sn);
    return ok(files, { source: "live" }, new Date(fetchedAt));
  } catch (e) {
    return failFrom(e, "api/jobs/files");
  }
}

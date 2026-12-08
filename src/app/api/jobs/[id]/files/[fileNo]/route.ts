import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, failFrom } from "@/lib/api-response";
import { attachmentHeaders } from "@/lib/job-files";
import { fetchAttachment, fetchJobFiles } from "@/lib/sources/jobalio";

export const dynamic = "force-dynamic";

const numSchema = z.string().regex(/^\d{1,12}$/, "숫자");

/**
 * 첨부파일 내려받기 프록시. 열린 프록시가 되지 않도록 해당 공고의 첨부 목록에 있는 파일만 받는다.
 * ?inline=1 이면 PDF·이미지는 브라우저 안에서 열리고, 나머지는 항상 내려받기로 응답한다.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string; fileNo: string }> }) {
  try {
    const params = await ctx.params;
    const sn = numSchema.parse(params.id);
    const fileNo = numSchema.parse(params.fileNo);
    const { files } = await fetchJobFiles(sn);
    const file = files.find((f) => f.fileNo === fileNo);
    if (!file) return fail("NOT_FOUND", "이 공고의 첨부파일이 아닙니다.", 404);
    const bytes = await fetchAttachment(fileNo, file.name);
    const inline = req.nextUrl.searchParams.get("inline") === "1";
    return new Response(bytes as unknown as BodyInit, { status: 200, headers: attachmentHeaders(file.name, inline, bytes.byteLength) });
  } catch (e) {
    return failFrom(e, "api/jobs/files/download");
  }
}

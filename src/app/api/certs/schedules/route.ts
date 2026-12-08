import type { NextRequest } from "next/server";
import { z } from "zod";
import { certById } from "@/config/certs";
import { MAX_SCHEDULE_CODES } from "@/config/qnet";
import { failFrom, ok } from "@/lib/api-response";
import { tryManualRefresh } from "@/lib/refresh-guard";
import { certIdOf } from "@/lib/sources/cert-parse";
import { CERTS_CACHE_TAG, fetchCerts } from "@/lib/sources/certs";
import type { CertProvider } from "@/types/exam";

export const dynamic = "force-dynamic";

/** ids=linux-1,hanguksa (config/certs.ts의 id, 최대 MAX_SCHEDULE_CODES개) */
const idsSchema = z
  .string()
  .transform((s) => [...new Set(s.split(",").map((v) => v.trim()).filter(Boolean))])
  .pipe(
    z
      .array(z.string().refine((id) => !!certById(id), "알 수 없는 자격 종목"))
      .min(1)
      .max(MAX_SCHEDULE_CODES),
  );

/** Q-net 밖 자격시험 일정 (리눅스마스터·네트워크관리사·한국사·데이터자격검정) */
export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams;
    if (params.get("refresh") === "1") tryManualRefresh(CERTS_CACHE_TAG);
    const ids = idsSchema.parse(params.get("ids") ?? "");
    const providers = [...new Set(ids.map((id) => certById(id)!.provider))] as CertProvider[];
    const { items, fetchedAt, notices } = await fetchCerts(providers);
    const wanted = new Set(ids);
    return ok(
      items.filter((s) => wanted.has(certIdOf(s))),
      { source: "live", ...(notices.length ? { notices } : {}) },
      new Date(fetchedAt),
    );
  } catch (e) {
    return failFrom(e, "api/certs");
  }
}

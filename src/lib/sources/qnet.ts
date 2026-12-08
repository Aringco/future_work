import "server-only";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { GRADES, QNET_BASE, type QnetGrade } from "@/config/qnet";
import { CACHE_SECONDS } from "@/config/site";
import { buildDataGoKrUrl, detectDataGoKrError } from "@/lib/datagokr";
import { getServiceKey } from "@/lib/env";
import { fetchText, UpstreamError } from "@/lib/http";
import type { ExamSchedule } from "@/types/exam";
import { groupQnetRows, parseQnetRows, QnetResponseError } from "./qnet-parse";

export const QNET_CACHE_TAG = "qnet";

export type QnetQuery = { grade: QnetGrade } | { jmCd: string };

async function fetchQnetUncached(q: QnetQuery): Promise<{ items: ExamSchedule[]; fetchedAt: string }> {
  const grade = "grade" in q ? GRADES.find((g) => g.id === q.grade) : undefined;
  const op = grade ? grade.op : "getJMList";
  const params = "jmCd" in q ? { _type: "json", jmCd: q.jmCd } : { _type: "json" };
  // Q-net OpenAPI는 http 전용 (https는 연결되지 않음). 서버에서만 호출하므로 브라우저 혼합 콘텐츠 문제 없음
  const url = buildDataGoKrUrl(`${QNET_BASE}/${op}`, params, getServiceKey("qnet"));
  const res = await fetchText(url, { timeoutMs: 15_000, cache: "no-store" });
  detectDataGoKrError(res.body);
  if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `Q-net 응답 오류 (HTTP ${res.status})`, res.status);
  let rows;
  try {
    rows = parseQnetRows(res.body);
  } catch (e) {
    if (e instanceof z.ZodError || e instanceof SyntaxError || e instanceof QnetResponseError) {
      throw new UpstreamError("UPSTREAM_FORMAT", "Q-net 응답 형식이 예상과 다릅니다.");
    }
    throw e;
  }
  const items = grade
    ? groupQnetRows(rows, { keyPrefix: `qnet:${grade.id}`, mode: "grade", category: grade.label })
    : groupQnetRows(rows, { keyPrefix: `qnet:jm${(q as { jmCd: string }).jmCd}`, mode: "jm" });
  return { items, fetchedAt: new Date().toISOString() };
}

export const fetchQnet = unstable_cache(fetchQnetUncached, ["qnet-schedule-v1"], {
  revalidate: CACHE_SECONDS.qnet,
  tags: [QNET_CACHE_TAG],
});

/**
 * Q-net 종목 목록(InquiryListNationalQualifcationSVC/getList) 파싱 (순수 함수). 근거: docs/api-notes.md 3절
 * - jmcd는 숫자 또는 문자열("0752")로 온다 → 4자리 문자열로 정규화
 */
import { z } from "zod";
import type { QnetItem } from "@/types/exam";

const itemSchema = z.object({
  jmcd: z.union([z.string(), z.number()]),
  jmfldnm: z.string(),
  qualgbcd: z.string().nullish(),
  seriesnm: z.string().nullish(),
  obligfldnm: z.string().nullish(),
  mdobligfldnm: z.string().nullish(),
});

const responseSchema = z.object({
  response: z.object({
    header: z.object({ resultCode: z.union([z.string(), z.number()]), resultMsg: z.string().nullish() }),
    body: z.object({ items: z.union([z.object({ item: z.union([z.array(itemSchema), itemSchema]).nullish() }), z.string(), z.null()]).nullish() }).nullish(),
  }),
});

export function normalizeJmCd(v: string | number): string {
  return String(v).trim().padStart(4, "0");
}

export function parseQnetItems(body: string): QnetItem[] {
  const json = responseSchema.parse(JSON.parse(body));
  if (String(json.response.header.resultCode) !== "00") throw new Error(`Q-net resultCode=${json.response.header.resultCode}`);
  const items = json.response.body?.items;
  if (!items || typeof items === "string" || !items.item) return [];
  const list = Array.isArray(items.item) ? items.item : [items.item];
  const seen = new Set<string>();
  const out: QnetItem[] = [];
  for (const r of list) {
    const jmCd = normalizeJmCd(r.jmcd);
    const name = r.jmfldnm.trim();
    if (!name || seen.has(jmCd)) continue;
    seen.add(jmCd);
    const field = (r.mdobligfldnm ?? r.obligfldnm ?? "").trim();
    out.push({ jmCd, name, series: (r.seriesnm ?? "").trim(), professional: r.qualgbcd === "S", ...(field ? { field } : {}) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

/** 이름 검색: 공백 무시 부분일치. 앞에서 일치하는 종목을 먼저 */
export function searchQnetItems(items: QnetItem[], query: string, limit = 20): QnetItem[] {
  const q = query.replace(/\s+/g, "").toLowerCase();
  if (!q) return [];
  const flat = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  const scored = items
    .map((it) => {
      let i = flat(it.name).indexOf(q);
      // 이름에 없으면 약칭(ADsP, 빅분기 등)으로 — 이름 일치보다 뒤에
      if (i < 0 && it.aliases?.some((a) => flat(a).includes(q))) i = 100;
      return { it, i };
    })
    .filter((x) => x.i >= 0)
    .sort((a, b) => a.i - b.i || a.it.name.length - b.it.name.length || a.it.name.localeCompare(b.it.name, "ko"));
  return scored.slice(0, limit).map((x) => x.it);
}

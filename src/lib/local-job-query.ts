/**
 * 지방공공기관 채용 필터 ↔ 쿼리스트링·주소창·저장값. 브라우저와 서버(라우트 입력 검증) 양쪽에서 쓴다 (cheerio 없음).
 */
import { z } from "zod";
import { DEFAULT_LOCAL_FILTERS, LOCAL_CODES } from "@/config/local-jobs";
import type { LocalJobFilters } from "@/types/job";

// ── 쿼리 ↔ 필터 (라우트 입력 검증) ──
const list = (allowed: Set<string>) =>
  z
    .string()
    .optional()
    .transform((s) => (s ? s.split(",").filter(Boolean) : []))
    .refine((arr) => arr.length <= 30 && arr.every((c) => allowed.has(c)), "알 수 없는 값");

const localQuerySchema = z.object({
  q: z.string().trim().max(50).optional().default(""),
  sido: list(LOCAL_CODES.sido),
  gb: list(LOCAL_CODES.entGb),
  type: list(LOCAL_CODES.jobTypes),
  se: z
    .string()
    .optional()
    .default("")
    .refine((s) => s === "" || LOCAL_CODES.recruitType.has(s), "알 수 없는 값"),
  field: list(LOCAL_CODES.fields),
});

export function localFiltersFromQuery(params: Record<string, string | undefined>): LocalJobFilters {
  const p = localQuerySchema.parse(params);
  return { keyword: p.q, sido: p.sido, entGb: p.gb, jobTypes: p.type, recruitType: p.se, fields: p.field };
}

export function localFiltersToQuery(f: LocalJobFilters): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.keyword) sp.set("q", f.keyword);
  if (f.sido.length) sp.set("sido", f.sido.join(","));
  if (f.entGb.length) sp.set("gb", f.entGb.join(","));
  if (f.jobTypes.length) sp.set("type", f.jobTypes.join(","));
  if (f.recruitType) sp.set("se", f.recruitType);
  if (f.fields.length) sp.set("field", f.fields.join(","));
  return sp;
}

/** 저장된 필터 → 쓸 수 있는 값만 (목록에 없는 값은 버린다) */
export function sanitizeLocalFilters(raw: Partial<Record<keyof LocalJobFilters, unknown>> | undefined): LocalJobFilters {
  if (!raw) return DEFAULT_LOCAL_FILTERS;
  const arr = (v: unknown, allowed: Set<string>) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && allowed.has(x)) : []);
  return {
    keyword: typeof raw.keyword === "string" ? raw.keyword.trim().slice(0, 50) : "",
    sido: arr(raw.sido, LOCAL_CODES.sido),
    entGb: arr(raw.entGb, LOCAL_CODES.entGb),
    jobTypes: arr(raw.jobTypes, LOCAL_CODES.jobTypes),
    recruitType: typeof raw.recruitType === "string" && LOCAL_CODES.recruitType.has(raw.recruitType) ? raw.recruitType : "",
    fields: arr(raw.fields, LOCAL_CODES.fields),
  };
}

/** 저장할 값. 아무것도 고르지 않았으면 null */
export function toSavedLocalFilters(f: LocalJobFilters): LocalJobFilters | null {
  const empty = !f.keyword && !f.recruitType && [f.sido, f.entGb, f.jobTypes, f.fields].every((a) => !a.length);
  return empty ? null : f;
}

/** 브라우저 주소창 키 (공공기관 채용공고의 q·se와 겹치지 않게 앞에 l을 붙인다) */
const LOCAL_URL_KEYS = ["q", "sido", "gb", "type", "se", "field"] as const;

export function localFiltersToLocation(f: LocalJobFilters): [string, string][] {
  return [...localFiltersToQuery(f)].map(([k, v]) => [`l${k}`, v]);
}

export const LOCAL_LOCATION_KEYS = LOCAL_URL_KEYS.map((k) => `l${k}`);

/** 주소창 → 필터. 지방 필터 키가 없거나 값이 틀리면 null */
export function localFiltersFromLocation(search: string): LocalJobFilters | null {
  const sp = new URLSearchParams(search);
  if (!LOCAL_URL_KEYS.some((k) => sp.has(`l${k}`))) return null;
  try {
    return localFiltersFromQuery(Object.fromEntries(LOCAL_URL_KEYS.filter((k) => sp.has(`l${k}`)).map((k) => [k, sp.get(`l${k}`) ?? undefined])));
  } catch {
    return null;
  }
}

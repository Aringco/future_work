/**
 * JobFilters ↔ URL 쿼리스트링 변환. 브라우저(필터 상태 URL 동기화)와 서버(라우트 입력 검증) 양쪽에서 쓴다.
 */
import { z } from "zod";
import { ALL_CODES, PAGE_SIZE, USER_DEFAULT_FILTERS } from "@/config/job-filters";
import type { JobFilters, SavedJobFilters } from "@/types/job";

const list = (allowed: Set<string>) =>
  z
    .string()
    .optional()
    .transform((s) => (s ? s.split(",").filter(Boolean) : []))
    .refine((arr) => arr.every((c) => allowed.has(c)), "알 수 없는 코드");

export const jobQuerySchema = z.object({
  q: z.string().trim().max(50).optional().default(""),
  rgn: list(ALL_CODES.regions),
  hire: list(ALL_CODES.hireTypes),
  se: z
    .string()
    .optional()
    .default("")
    .refine((s) => s === "" || ALL_CODES.recruitType.has(s), "알 수 없는 코드"),
  edu: list(ALL_CODES.education),
  ncs: list(ALL_CODES.ncs),
  ongoing: z.enum(["0", "1"]).optional().default("1"),
  page: z.coerce.number().int().min(1).max(10000).optional().default(1),
  size: z.coerce.number().int().min(1).max(50).optional().default(PAGE_SIZE),
  sort: z.enum(["deadline", "recent"]).optional().default("deadline"),
});

export function filtersFromQuery(params: Record<string, string | undefined>): JobFilters {
  const p = jobQuerySchema.parse(params);
  return {
    keyword: p.q,
    regions: p.rgn,
    hireTypes: p.hire,
    recruitType: p.se,
    education: p.edu,
    ncs: p.ncs,
    ongoingOnly: p.ongoing === "1",
    page: p.page,
    pageSize: p.size,
    sort: p.sort,
  };
}

/** 쿼리 객체로. 기본값과 같은 항목도 명시적으로 넣는다 (서버 호출용) */
export function filtersToQuery(f: JobFilters): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.keyword) sp.set("q", f.keyword);
  if (f.regions.length) sp.set("rgn", f.regions.join(","));
  if (f.hireTypes.length) sp.set("hire", f.hireTypes.join(","));
  if (f.recruitType) sp.set("se", f.recruitType);
  if (f.education.length) sp.set("edu", f.education.join(","));
  if (f.ncs.length) sp.set("ncs", f.ncs.join(","));
  sp.set("ongoing", f.ongoingOnly ? "1" : "0");
  sp.set("page", String(f.page));
  sp.set("size", String(f.pageSize));
  sp.set("sort", f.sort);
  return sp;
}

const LOCATION_KEYS = ["q", "rgn", "hire", "se", "edu", "ncs", "ongoing", "page", "sort"];

/** 주소창에 채용공고 필터가 있는지 (있으면 저장한 필터보다 주소창이 우선) */
export function hasFilterQuery(search: string): boolean {
  const sp = new URLSearchParams(search);
  return LOCATION_KEYS.some((k) => sp.has(k));
}

/** 브라우저 주소창에서 필터를 복원. 잘못된 값이면 기본 필터 */
export function filtersFromLocation(search: string): JobFilters {
  const sp = new URLSearchParams(search);
  const keys = LOCATION_KEYS;
  if (!keys.some((k) => sp.has(k))) return USER_DEFAULT_FILTERS;
  try {
    return filtersFromQuery(Object.fromEntries(keys.filter((k) => sp.has(k)).map((k) => [k, sp.get(k) ?? undefined])));
  } catch {
    return USER_DEFAULT_FILTERS;
  }
}

/** 저장할 값 (고른 조건만). 아무것도 고르지 않았으면 null → 저장한 필터를 지운다 */
export function toSavedJobFilters(f: JobFilters): SavedJobFilters | null {
  const saved: SavedJobFilters = {
    keyword: f.keyword,
    regions: f.regions,
    hireTypes: f.hireTypes,
    recruitType: f.recruitType,
    education: f.education,
    ncs: f.ncs,
  };
  const empty = !saved.keyword && !saved.recruitType && [saved.regions, saved.hireTypes, saved.education, saved.ncs].every((a) => !a.length);
  return empty ? null : saved;
}

/** 저장된 필터 → 쓸 수 있는 값만 (코드 목록이 바뀌어 없어진 값은 버린다) */
export function sanitizeJobFilters(raw: Partial<Record<keyof SavedJobFilters, unknown>> | null | undefined): JobFilters {
  if (!raw) return USER_DEFAULT_FILTERS;
  const arr = (v: unknown, allowed: Set<string>) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && allowed.has(x)) : []);
  return {
    ...USER_DEFAULT_FILTERS,
    keyword: typeof raw.keyword === "string" ? raw.keyword.trim().slice(0, 50) : "",
    regions: arr(raw.regions, ALL_CODES.regions),
    hireTypes: arr(raw.hireTypes, ALL_CODES.hireTypes),
    recruitType: typeof raw.recruitType === "string" && ALL_CODES.recruitType.has(raw.recruitType) ? raw.recruitType : "",
    education: arr(raw.education, ALL_CODES.education),
    ncs: arr(raw.ncs, ALL_CODES.ncs),
  };
}

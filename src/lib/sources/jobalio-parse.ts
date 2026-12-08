/**
 * 잡알리오 응답 파싱/변환 (순수 함수, 테스트 대상). 필드 매핑 근거: docs/api-notes.md 2절
 */
import { z } from "zod";
import { parseYmd, todayKST } from "@/lib/date";
import { alioDownloadUrl, alioFileNo } from "@/lib/job-files";
import type { JobAttachment, JobFilters, JobPosting, JobSort } from "@/types/job";

const str = z.string().nullish();

const rawItemSchema = z.object({
  recrutPblntSn: z.union([z.number(), z.string()]),
  instNm: str,
  recrutPbancTtl: str,
  hireTypeNmLst: str,
  recrutSeNm: str,
  workRgnNmLst: str,
  acbgCondNmLst: str,
  ncsCdNmLst: str,
  recrutNope: z.union([z.number(), z.string()]).nullish(),
  pbancBgngYmd: z.union([z.number(), z.string()]).nullish(),
  pbancEndYmd: z.union([z.number(), z.string()]).nullish(),
  srcUrl: str,
  ongoingYn: str,
  aplyQlfcCn: str,
  prefCn: str,
  scrnprcdrMthdExpln: str,
});

const listSchema = z.object({
  resultCode: z.union([z.number(), z.string()]),
  resultMsg: str,
  totalCount: z.coerce.number().int().nonnegative().default(0),
  result: z.array(rawItemSchema).nullish(),
});

export type RawJobItem = z.infer<typeof rawItemSchema>;

export const JOBALIO_DETAIL_PAGE = "https://job.alio.go.kr/recruitview.do?idx=";

function splitList(s: string | null | undefined): string[] {
  return (s ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

function cleanText(s: string | null | undefined): string | null {
  const t = (s ?? "").replace(/\r\n/g, "\n").trim();
  return t ? t : null;
}

function httpUrl(s: string | null | undefined): string | null {
  const t = (s ?? "").trim();
  return /^https?:\/\//i.test(t) ? t : null;
}

export function toJobPosting(raw: RawJobItem, today: string = todayKST()): JobPosting {
  const id = String(raw.recrutPblntSn);
  const deadline = parseYmd(raw.pbancEndYmd);
  const headcount = raw.recrutNope === null || raw.recrutNope === undefined || raw.recrutNope === "" ? null : Number(raw.recrutNope);
  return {
    id,
    title: (raw.recrutPbancTtl ?? "").trim() || "(제목 없음)",
    institution: (raw.instNm ?? "").trim(),
    hireTypes: splitList(raw.hireTypeNmLst),
    recruitType: (raw.recrutSeNm ?? "").trim(),
    regions: splitList(raw.workRgnNmLst),
    education: splitList(raw.acbgCondNmLst),
    ncs: splitList(raw.ncsCdNmLst).map((n) => n.replaceAll(".", "·")),
    headcount: Number.isFinite(headcount) ? headcount : null,
    postedAt: parseYmd(raw.pbancBgngYmd),
    deadline,
    // API의 ongoingYn을 우선하고, 값이 없으면 KST 오늘 기준으로 계산
    ongoing: raw.ongoingYn ? raw.ongoingYn === "Y" : deadline !== null && deadline >= today,
    alioUrl: `${JOBALIO_DETAIL_PAGE}${encodeURIComponent(id)}`,
    sourceUrl: httpUrl(raw.srcUrl),
    qualification: cleanText(raw.aplyQlfcCn),
    preference: cleanText(raw.prefCn),
    procedure: cleanText(raw.scrnprcdrMthdExpln),
  };
}

export function parseJobalioList(body: string, today?: string): { items: JobPosting[]; total: number } {
  const json = listSchema.parse(JSON.parse(body));
  if (String(json.resultCode) !== "200") {
    throw new Error(`잡알리오 resultCode=${json.resultCode} ${json.resultMsg ?? ""}`);
  }
  return { items: (json.result ?? []).map((r) => toJobPosting(r, today)), total: json.totalCount };
}

const detailSchema = z.object({
  resultCode: z.union([z.number(), z.string()]),
  resultMsg: str,
  result: z
    .object({
      files: z
        .array(
          z.object({
            recrutAtchFileNo: z.union([z.number(), z.string()]).nullish(),
            sortNo: z.union([z.number(), z.string()]).nullish(),
            atchFileNm: str,
            url: str,
          }),
        )
        .nullish(),
    })
    .nullish(),
});

/** 상세 응답 → 첨부파일 목록 (공고문·직무기술서·입사지원서 등). 다운로드 주소가 http(s)인 것만 */
export function parseJobalioFiles(body: string): JobAttachment[] {
  const json = detailSchema.parse(JSON.parse(body));
  if (String(json.resultCode) !== "200") throw new Error(`잡알리오 resultCode=${json.resultCode} ${json.resultMsg ?? ""}`);
  return (json.result?.files ?? [])
    .map((f) => ({ name: (f.atchFileNm ?? "").trim(), url: httpUrl(f.url), sort: Number(f.sortNo ?? 0) }))
    .filter((f): f is { name: string; url: string; sort: number } => !!f.name && !!f.url)
    .sort((a, b) => a.sort - b.sort)
    .map(({ name, url }) => {
      const fileNo = alioFileNo(url);
      // 원문 링크도 실제로 파일을 주는 주소로 바꿔 둔다 (opendata 주소는 다른 사이트 첫 화면으로 넘어감)
      return { name, url: fileNo ? alioDownloadUrl(fileNo) : url, fileNo, jobDescription: /직무\s*기술서|직무\s*설명/.test(name) };
    });
}

/** 내부 필터 → 잡알리오 요청변수. 복수값은 쉼표 join(OR). 근거: api-notes 2절 */
export function buildJobalioParams(f: JobFilters): Record<string, string | number> {
  const p: Record<string, string | number> = {
    resultType: "json",
    numOfRows: f.pageSize,
    pageNo: f.page,
  };
  if (f.ongoingOnly) p.ongoingYn = "Y";
  if (f.keyword) p.recrutPbancTtl = f.keyword;
  if (f.regions.length) p.workRgnLst = f.regions.join(",");
  if (f.hireTypes.length) p.hireTypeLst = f.hireTypes.join(",");
  if (f.recruitType) p.recrutSe = f.recruitType;
  if (f.education.length) p.acbgCondLst = f.education.join(",");
  if (f.ncs.length) p.ncsCdLst = f.ncs.join(",");
  return p;
}

/**
 * 현재 페이지 안에서만 정렬한다 (API가 정렬 파라미터를 제공하지 않음).
 * deadline: 진행 중 → 마감 임박순, 마감일 없는 공고는 뒤로 / recent: 공고 시작일 최신순
 */
export function sortJobs(items: JobPosting[], sort: JobSort): JobPosting[] {
  const copy = [...items];
  if (sort === "recent") {
    return copy.sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? "") || Number(b.id) - Number(a.id));
  }
  return copy.sort((a, b) => {
    if (a.ongoing !== b.ongoing) return a.ongoing ? -1 : 1;
    if (!a.deadline || !b.deadline) return a.deadline ? -1 : b.deadline ? 1 : 0;
    return a.ongoing ? a.deadline.localeCompare(b.deadline) : b.deadline.localeCompare(a.deadline);
  });
}

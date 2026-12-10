/**
 * 지방공공기관 채용정보(클린아이, 한국지역정보개발원 API) 응답 파싱·필터 (순수 함수, 테스트 대상).
 * 응답은 XML만 온다. 빈 값은 "null"·"-" 문자열로 오므로 비운다. totalCount는 항목 수와 맞지 않아(0) 쓰지 않는다.
 */
import * as cheerio from "cheerio";
import { LOCAL_CODES } from "@/config/local-jobs";
import { isYmd, todayKST } from "@/lib/date";
import type { JobPosting, LocalJobFilters } from "@/types/job";

/** 클린아이 채용 공고 페이지만 링크로 쓴다 (그 밖의 주소면 채용 첫 화면) */
const CLEANEYE_JOB = /^https:\/\/job\.cleaneye\.go\.kr\//;
export const CLEANEYE_JOB_HOME = "https://job.cleaneye.go.kr/";

const clean = (v: string | undefined): string => {
  const s = (v ?? "").trim();
  return s === "null" || s === "-" || s === "없음" ? "" : s;
};

export interface KlidResult {
  /** 결과 코드 ("0" 성공, "3" 데이터 없음) */
  code: string;
  message: string;
  items: JobPosting[];
}

/** 시도 하나의 응답 → 공고 목록. 데이터 없음(코드 3)은 빈 목록, 그 밖의 오류 코드는 예외 */
export function parseKlidJobs(xml: string, today: string = todayKST()): KlidResult {
  const $ = cheerio.load(xml, { xml: true });
  const code = $("resultCode").first().text().trim();
  const message = $("resultMsg").first().text().trim();
  if (code === "3") return { code, message, items: [] };
  if (code !== "0") throw new Error(`클린아이 채용정보 오류 (${code || "응답 없음"} ${message})`);
  const items: JobPosting[] = [];
  $("item").each((_, el) => {
    const f = (tag: string) => clean($(el).children(tag).first().text());
    const no = f("NO");
    const title = f("ENT_TITLE");
    if (!/^\d{1,12}$/.test(no) || !title) return;
    const deadline = isYmd(f("PUB_END_DATE")) ? f("PUB_END_DATE") : null;
    const postedAt = isYmd(f("PUB_DATE")) ? f("PUB_DATE") : null;
    const url = f("URL");
    const licenses = ["ENT_LICENSE1", "ENT_LICENSE2", "ENT_LICENSE3", "ENT_LICENSE4"].map(f).filter(Boolean);
    const local = f("LOCAL_YN") === "Y" ? [f("LOCAL_NAME"), f("LOCAL_REASON")].filter(Boolean).join(" · ") || "있음" : "";
    const qualification = [licenses.length ? `자격증: ${licenses.join(", ")}` : "", local ? `지역제한: ${local}` : ""].filter(Boolean).join("\n");
    const kind = [f("ENT_GB"), f("ENT_KIND")].filter(Boolean).join(" · ");
    const extra = [
      ["기관형태", kind],
      ["직위", f("POSITION")],
      ["직무내용", f("DUTY_DETAIL")],
      ["근무지", f("WORK_PLACE")],
      ["근무시간", f("OFFICE_HOURS")],
      ["정년", f("RETIREMENT")],
      ["대체인력", f("RE_MAN_YN") === "Y" ? "대체인력 채용" : ""],
      ["접수방법", f("ACCUSATION")],
      ["제출서류", f("EXHIBIT")],
      ["문의처", f("REFERENCE")],
      ["기관주소", f("ADDRESS")],
      ["기관 한마디", f("JOB_SEEK_ETC")],
    ]
      .filter(([, v]) => v)
      .map(([label, value]) => ({ label, value }));
    const headcount = Number.parseInt(f("EMPLOY_NUM"), 10);
    items.push({
      id: `klid-${no}`,
      title,
      institution: f("ENT_NAME"),
      hireTypes: f("JOB_TYPE") ? [f("JOB_TYPE")] : [],
      recruitType: f("EMPLOY_GB"),
      regions: f("SIDO_CD") ? [f("SIDO_CD")] : [],
      education: [],
      ncs: f("ENT_RECRUIT") ? [f("ENT_RECRUIT")] : [],
      headcount: Number.isFinite(headcount) && headcount > 0 ? headcount : null,
      postedAt,
      deadline,
      ongoing: !deadline || deadline >= today,
      alioUrl: CLEANEYE_JOB.test(url) ? url : CLEANEYE_JOB_HOME,
      sourceUrl: null,
      qualification: qualification || null,
      preference: f("SPECIAL_ITEM") || null,
      procedure: f("JUDGE_METHOD") || null,
      origin: "klid",
      income: f("YEARINCOME") || null,
      extra,
      fileNames: ["FILE_NAME1", "FILE_NAME2", "FILE_NAME3"].map(f).filter(Boolean),
    });
  });
  return { code, message, items };
}

/** 기관형태 문구 (extra의 "지방공사 · 기타공사"에서 앞부분) */
const entGbOf = (j: JobPosting) => j.extra?.find((e) => e.label === "기관형태")?.value.split(" · ")[0] ?? "";

/** 필터 적용 + 마감 임박순 (마감일 없는 공고는 뒤로). 마감이 지난 공고는 뺀다 */
export function filterLocalJobs(items: JobPosting[], f: LocalJobFilters, sidoOf: (j: JobPosting) => string, today: string = todayKST()): JobPosting[] {
  const q = f.keyword.replace(/\s+/g, "").toLowerCase();
  const flat = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  return items
    .filter((j) => !j.deadline || j.deadline >= today)
    .filter((j) => !q || flat(j.title).includes(q) || flat(j.institution).includes(q))
    .filter((j) => !f.sido.length || f.sido.includes(sidoOf(j)))
    .filter((j) => !f.entGb.length || f.entGb.includes(entGbOf(j)))
    .filter((j) => !f.jobTypes.length || j.hireTypes.some((t) => f.jobTypes.includes(t)))
    .filter((j) => !f.recruitType || j.recruitType === f.recruitType || (f.recruitType !== "신입+경력" && j.recruitType === "신입+경력"))
    .filter((j) => !f.fields.length || j.ncs.some((n) => f.fields.includes(n)) || (f.fields.includes("기타") && !j.ncs.some((n) => LOCAL_CODES.fields.has(n))))
    .sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") || (b.postedAt ?? "").localeCompare(a.postedAt ?? "") || a.id.localeCompare(b.id));
}

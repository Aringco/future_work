import { describe, expect, it } from "vitest";
import { DEFAULT_LOCAL_FILTERS } from "@/config/local-jobs";
import { sanitizeJobFilters, toSavedJobFilters } from "@/lib/job-query";
import {
  localFiltersFromLocation,
  localFiltersFromQuery,
  localFiltersToLocation,
  localFiltersToQuery,
  sanitizeLocalFilters,
  toSavedLocalFilters,
} from "@/lib/local-job-query";
import { CLEANEYE_JOB_HOME, filterLocalJobs, parseKlidJobs } from "@/lib/sources/klid-jobs-parse";
import type { LocalJobFilters } from "@/types/job";
import { USER_DEFAULT_FILTERS } from "@/config/job-filters";
import { mergeUserData } from "@/lib/storage/backup";
import { emptyUserData, migrate } from "@/lib/storage/schema";

/** 클린아이 채용정보 응답 형식 (2026-12 실제 응답 구조를 따라 만든 가짜 공고) */
function item(fields: Record<string, string>): string {
  const base: Record<string, string> = {
    ENT_NAME: "가나도시공사",
    ENT_TITLE: "2026년 제1회 직원 채용 공고",
    ENT_GB: "지방공사",
    ENT_KIND: "도시개발공사",
    SIDO_CD: "세종특별자치시",
    STATUS: "모집중",
    EMPYEAR: "2026",
    ENT_RECRUIT: "경영·회계·사무",
    EMPLOY_NUM: "3",
    EMPLOY_GB: "신입",
    JOB_TYPE: "일반정규직",
    RE_MAN_YN: "N",
    POSITION: "-",
    YEARINCOME: "3000만원 이상",
    OFFICE_HOURS: "null",
    WORK_PLACE: "null",
    DUTY_DETAIL: "-",
    RETIREMENT: "60세",
    JUDGE_METHOD: "서류전형: 2026. 12. 20.\n면접전형: 2027. 1. 5.",
    LOCAL_YN: "N",
    LOCAL_NAME: "-",
    LOCAL_REASON: "-",
    ENT_LICENSE1: "-",
    ENT_LICENSE2: "-",
    ENT_LICENSE3: "-",
    ENT_LICENSE4: "-",
    SPECIAL_ITEM: "없음",
    PUB_DATE: "2026-12-07",
    PUB_END_DATE: "2026-12-13",
    ACCUSATION: "-",
    REFERENCE: "-",
    EXHIBIT: "-",
    JOB_SEEK_ETC: "-",
    FILE_NAME1: "채용 공고.pdf",
    FILE_NAME2: "-",
    FILE_NAME3: "-",
    URL: "https://job.cleaneye.go.kr/user/ypCareersData.do?idx=1",
    ADDRESS: "세종특별자치시 가나로 1",
    NO: "1",
    UPD_DATE: "2026-12-03",
    ...fields,
  };
  return `<item>${Object.entries(base)
    .map(([k, v]) => `<${k}>${v}</${k}>`)
    .join("")}</item>`;
}

const xml = (items: string[], code = "0") =>
  `<?xml version="1.0" encoding="UTF-8"?><response><openXmlEmployInfo-header><resultCode>${code}</resultCode><resultMsg>SUCCESS_INFO</resultMsg></openXmlEmployInfo-header><openXmlEmployInfo-body><items>${items.join("")}</items><totalCount>0</totalCount></openXmlEmployInfo-body></response>`;

const TODAY = "2026-12-10";

describe("parseKlidJobs", () => {
  it("공고 필드를 옮기고 null·-·없음은 비운다", () => {
    const { items } = parseKlidJobs(
      xml([
        item({
          LOCAL_YN: "Y",
          LOCAL_NAME: "세종특별자치시",
          ENT_LICENSE1: "정보처리기사",
          ENT_LICENSE2: "컴퓨터활용능력 1급",
          WORK_PLACE: "본사",
          FILE_NAME2: "응시원서.hwp",
        }),
      ]),
      TODAY,
    );
    expect(items).toHaveLength(1);
    const j = items[0];
    expect(j).toMatchObject({
      id: "klid-1",
      origin: "klid",
      institution: "가나도시공사",
      hireTypes: ["일반정규직"],
      recruitType: "신입",
      regions: ["세종특별자치시"],
      ncs: ["경영·회계·사무"],
      headcount: 3,
      postedAt: "2026-12-07",
      deadline: "2026-12-13",
      ongoing: true,
      income: "3000만원 이상",
      preference: null,
      fileNames: ["채용 공고.pdf", "응시원서.hwp"],
      alioUrl: "https://job.cleaneye.go.kr/user/ypCareersData.do?idx=1",
    });
    expect(j.qualification).toBe("자격증: 정보처리기사, 컴퓨터활용능력 1급\n지역제한: 세종특별자치시");
    expect(j.procedure).toContain("면접전형");
    const extra = Object.fromEntries((j.extra ?? []).map((e) => [e.label, e.value]));
    expect(extra).toMatchObject({ 기관형태: "지방공사 · 도시개발공사", 근무지: "본사", 정년: "60세" });
    expect(extra).not.toHaveProperty("직위");
    expect(extra).not.toHaveProperty("근무시간");
  });

  it("클린아이 채용 주소가 아니면 채용 첫 화면으로, 번호·제목이 없는 항목은 버린다", () => {
    const { items } = parseKlidJobs(
      xml([item({ NO: "2", URL: "javascript:alert(1)" }), item({ NO: "null" }), item({ NO: "3", ENT_TITLE: "-" })]),
      TODAY,
    );
    expect(items.map((j) => j.id)).toEqual(["klid-2"]);
    expect(items[0].alioUrl).toBe(CLEANEYE_JOB_HOME);
  });

  it("데이터 없음(3)은 빈 목록, 다른 오류 코드는 예외", () => {
    expect(parseKlidJobs(xml([], "3")).items).toEqual([]);
    expect(() => parseKlidJobs(xml([], "99"))).toThrow(/99/);
  });
});

describe("filterLocalJobs", () => {
  const { items } = parseKlidJobs(
    xml([
      item({ NO: "1", PUB_END_DATE: "2026-12-20", ENT_GB: "지방공단", JOB_TYPE: "기간제", EMPLOY_GB: "신입+경력" }),
      item({ NO: "2", PUB_END_DATE: "2026-12-12", ENT_TITLE: "전산직 채용", ENT_RECRUIT: "정보통신" }),
      item({ NO: "3", PUB_END_DATE: "2026-12-01" }), // 마감 지남
      item({ NO: "4", PUB_END_DATE: "null", ENT_NAME: "다라관광공사", EMPLOY_GB: "경력", ENT_RECRUIT: "새분야" }),
      item({ NO: "5", PUB_END_DATE: "2026-12-12", PUB_DATE: "2026-12-09", ENT_RECRUIT: "기타" }),
    ]),
    TODAY,
  );
  const sido: Record<string, string> = { "klid-1": "007001", "klid-2": "007017", "klid-4": "007017", "klid-5": "007002" };
  const run = (f: Partial<LocalJobFilters>) => filterLocalJobs(items, { ...DEFAULT_LOCAL_FILTERS, ...f }, (j) => sido[j.id] ?? "", TODAY).map((j) => j.id);

  it("마감이 지난 공고는 빼고 마감 임박순 (같은 날이면 최근 게시 먼저, 마감일 없으면 뒤)", () => {
    expect(run({})).toEqual(["klid-5", "klid-2", "klid-1", "klid-4"]);
  });

  it("검색어는 제목·기관명에서 띄어쓰기 무시", () => {
    expect(run({ keyword: "전 산" })).toEqual(["klid-2"]);
    expect(run({ keyword: "다라관광" })).toEqual(["klid-4"]);
  });

  it("시도·기관형태·고용형태", () => {
    expect(run({ sido: ["007017"] })).toEqual(["klid-2", "klid-4"]);
    expect(run({ entGb: ["지방공단"] })).toEqual(["klid-1"]);
    expect(run({ jobTypes: ["기간제"] })).toEqual(["klid-1"]);
  });

  it("채용구분: 신입·경력을 고르면 신입+경력 공고도 보인다", () => {
    expect(run({ recruitType: "경력" })).toEqual(["klid-1", "klid-4"]);
    expect(run({ recruitType: "신입+경력" })).toEqual(["klid-1"]);
  });

  it("모집분야: 기타는 '기타'와 목록에 없는 분야를 함께 고른다", () => {
    expect(run({ fields: ["정보통신"] })).toEqual(["klid-2"]);
    expect(run({ fields: ["기타"] })).toEqual(["klid-5", "klid-4"]);
  });
});

describe("지방 필터 ↔ 쿼리·주소창·저장값", () => {
  const f: LocalJobFilters = { keyword: "공사", sido: ["007001", "007017"], entGb: ["지방공사"], jobTypes: ["일반정규직"], recruitType: "신입", fields: ["보건·의료"] };

  it("쿼리 왕복", () => {
    expect(localFiltersFromQuery(Object.fromEntries(localFiltersToQuery(f)))).toEqual(f);
  });

  it("목록에 없는 값은 요청 오류", () => {
    expect(() => localFiltersFromQuery({ sido: "999999" })).toThrow();
    expect(() => localFiltersFromQuery({ se: "임원" })).toThrow();
  });

  it("주소창 키는 l을 붙여 공공기관 채용공고(q·se)와 겹치지 않는다", () => {
    const search = `?q=전산&se=R2010&${new URLSearchParams(localFiltersToLocation(f))}`;
    expect(localFiltersFromLocation(search)).toEqual(f);
    expect(localFiltersFromLocation("?q=전산")).toBeNull();
    expect(localFiltersFromLocation("?lsido=nope")).toBeNull();
  });

  it("저장값: 아무것도 고르지 않으면 null, 읽을 때 모르는 값은 버린다", () => {
    expect(toSavedLocalFilters(DEFAULT_LOCAL_FILTERS)).toBeNull();
    expect(toSavedLocalFilters(f)).toEqual(f);
    expect(sanitizeLocalFilters({ ...f, sido: ["007001", "x"], recruitType: "임원", keyword: 3 })).toEqual({ ...f, sido: ["007001"], recruitType: "", keyword: "" });
    expect(sanitizeLocalFilters(undefined)).toEqual(DEFAULT_LOCAL_FILTERS);
  });
});

describe("공공기관 채용 필터 저장값", () => {
  it("고른 조건만 저장하고, 비면 null", () => {
    expect(toSavedJobFilters(USER_DEFAULT_FILTERS)).toBeNull();
    const saved = toSavedJobFilters({ ...USER_DEFAULT_FILTERS, keyword: "전산", regions: ["R3010"] });
    expect(saved).toEqual({ keyword: "전산", regions: ["R3010"], hireTypes: [], recruitType: "", education: [], ncs: [] });
  });

  it("읽을 때 모르는 코드는 버리고 고정값은 기본값", () => {
    const f = sanitizeJobFilters({ keyword: " 사무 ", regions: ["R3010", "R9999"], ncs: "R600002", recruitType: "R2010" });
    expect(f).toEqual({ ...USER_DEFAULT_FILTERS, keyword: "사무", regions: ["R3010"], recruitType: "R2010" });
    expect(sanitizeJobFilters(null)).toEqual(USER_DEFAULT_FILTERS);
  });
});

describe("저장한 필터 (사용자 데이터)", () => {
  it("형식이 틀린 저장 필터는 버리고 나머지 데이터는 그대로 읽는다", () => {
    const d = migrate({ ...emptyUserData(), seenJobIds: ["a"], savedJobFilters: { regions: "R3010" }, savedLocalJobFilters: { sido: ["007001"] } });
    expect(d.seenJobIds).toEqual(["a"]);
    expect(d.savedJobFilters).toBeUndefined();
    expect(d.savedLocalJobFilters).toEqual({ sido: ["007001"] });
  });

  it("가져오기 병합: 기존 저장 필터가 있으면 기존 값, 없으면 가져온 값", () => {
    const base = { ...emptyUserData(), savedJobFilters: { keyword: "전산" } };
    const incoming = { ...emptyUserData(), savedJobFilters: { keyword: "사무" }, savedLocalJobFilters: { sido: ["007017"] } };
    const m = mergeUserData(base, incoming);
    expect(m.savedJobFilters).toEqual({ keyword: "전산" });
    expect(m.savedLocalJobFilters).toEqual({ sido: ["007017"] });
  });
});

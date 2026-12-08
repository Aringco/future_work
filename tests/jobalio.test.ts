import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { USER_DEFAULT_FILTERS } from "@/config/job-filters";
import { filtersFromLocation, filtersFromQuery, filtersToQuery } from "@/lib/job-query";
import { buildJobalioParams, parseJobalioFiles, parseJobalioList, sortJobs, toJobPosting } from "@/lib/sources/jobalio-parse";

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", name), "utf8");
const TODAY = "2026-12-08";

describe("parseJobalioList (실제 응답 픽스처)", () => {
  const { items, total } = parseJobalioList(fixture("jobalio-list.json"), TODAY);

  it("총 건수와 목록", () => {
    expect(total).toBeGreaterThan(0);
    expect(items).toHaveLength(10);
  });

  it("첫 공고 필드 매핑", () => {
    const j = items[0];
    expect(j.id).toBe("307908");
    expect(j.institution).toBe("한국농어촌공사");
    expect(j.hireTypes).toEqual(["무기계약직"]);
    expect(j.recruitType).toBe("신입+경력");
    expect(j.regions).toEqual(["전남광주"]);
    expect(j.education).toEqual(["학력무관"]);
    expect(j.ncs).toEqual(["경비·청소"]);
    expect(j.postedAt).toBe("2026-11-05");
    expect(j.deadline).toBe("2026-11-20");
    expect(j.ongoing).toBe(false); // ongoingYn = "N"
    expect(j.headcount).toBe(1);
    expect(j.alioUrl).toBe("https://job.alio.go.kr/recruitview.do?idx=307908");
    expect(j.sourceUrl).toMatch(/^https:\/\//);
    expect(j.qualification).toContain("학력, 전공");
    expect(j.qualification).not.toContain("\r");
  });

  it("쉼표 구분 복수값을 배열로 나눈다", () => {
    const multi = items.find((j) => j.ncs.length > 1);
    expect(multi).toBeDefined();
    expect(multi!.ncs.every((n) => n.length > 0)).toBe(true);
  });

  it("오류 resultCode는 예외", () => {
    expect(() => parseJobalioList(JSON.stringify({ resultCode: 500, resultMsg: "x", totalCount: 0, result: [] }))).toThrow();
  });

  it("result가 null이면 빈 목록", () => {
    expect(parseJobalioList(JSON.stringify({ resultCode: 200, totalCount: 0, result: null })).items).toEqual([]);
  });
});

describe("toJobPosting 경계값", () => {
  it("ongoingYn이 없으면 KST 오늘 기준으로 계산", () => {
    const base = { recrutPblntSn: 1, pbancEndYmd: "20261208" };
    expect(toJobPosting(base, "2026-12-08").ongoing).toBe(true);
    expect(toJobPosting(base, "2026-12-09").ongoing).toBe(false);
  });
  it("http가 아닌 srcUrl은 버린다", () => {
    expect(toJobPosting({ recrutPblntSn: 1, srcUrl: "javascript:alert(1)" }).sourceUrl).toBeNull();
    expect(toJobPosting({ recrutPblntSn: 1, srcUrl: "" }).sourceUrl).toBeNull();
  });
});

describe("buildJobalioParams", () => {
  it("필터 → 요청변수 (복수값 쉼표 join)", () => {
    const p = buildJobalioParams({
      ...USER_DEFAULT_FILTERS,
      keyword: "전산",
      regions: ["R3010", "R3017"],
      hireTypes: ["R1010"],
      recruitType: "R2010",
      education: ["R7050"],
      ncs: ["R600020"],
      page: 3,
      pageSize: 20,
    });
    expect(p).toEqual({
      resultType: "json",
      numOfRows: 20,
      pageNo: 3,
      ongoingYn: "Y",
      recrutPbancTtl: "전산",
      workRgnLst: "R3010,R3017",
      hireTypeLst: "R1010",
      recrutSe: "R2010",
      acbgCondLst: "R7050",
      ncsCdLst: "R600020",
    });
  });
  it("진행 중만 해제하면 ongoingYn을 보내지 않는다", () => {
    expect(buildJobalioParams({ ...USER_DEFAULT_FILTERS, ongoingOnly: false })).not.toHaveProperty("ongoingYn");
  });
});

describe("쿼리스트링 왕복", () => {
  it("filtersToQuery → filtersFromQuery", () => {
    const f = { ...USER_DEFAULT_FILTERS, keyword: "사무", regions: ["R3010"], recruitType: "R2020", page: 2 };
    const back = filtersFromQuery(Object.fromEntries(filtersToQuery(f)));
    expect(back).toEqual(f);
  });
  it("알 수 없는 코드는 거부", () => {
    expect(() => filtersFromQuery({ rgn: "R9999" })).toThrow();
    expect(() => filtersFromQuery({ se: "R2010,R2020" })).toThrow();
  });
  it("주소창 복원: 값이 없거나 잘못되면 기본 필터", () => {
    expect(filtersFromLocation("")).toEqual(USER_DEFAULT_FILTERS);
    expect(filtersFromLocation("?rgn=BAD")).toEqual(USER_DEFAULT_FILTERS);
    expect(filtersFromLocation("?rgn=R3010").regions).toEqual(["R3010"]);
  });
});

describe("sortJobs (페이지 내 정렬)", () => {
  const mk = (id: string, deadline: string | null, ongoing: boolean, postedAt = "2026-12-01") =>
    toJobPosting({ recrutPblntSn: id, pbancEndYmd: deadline ?? undefined, pbancBgngYmd: postedAt.replaceAll("-", ""), ongoingYn: ongoing ? "Y" : "N" });

  it("deadline: 진행 중 마감 임박순 → 마감일 없음 → 마감된 공고", () => {
    const sorted = sortJobs([mk("1", "20261220", true), mk("2", "20261101", false), mk("3", "20261210", true), mk("4", null, true)], "deadline");
    expect(sorted.map((j) => j.id)).toEqual(["3", "1", "4", "2"]);
  });
  it("recent: 공고 시작일 최신순", () => {
    const sorted = sortJobs([mk("1", null, true, "2026-12-01"), mk("2", null, true, "2026-12-07"), mk("3", null, true, "2026-12-03")], "recent");
    expect(sorted.map((j) => j.id)).toEqual(["2", "3", "1"]);
  });
});

describe("공고 첨부파일 (jobalio-detail.json)", () => {
  it("파일명·다운로드 주소, 직무기술서 표시", () => {
    const files = parseJobalioFiles(readFileSync(join(__dirname, "fixtures", "jobalio-detail.json"), "utf8"));
    expect(files.length).toBe(3);
    expect(files.every((f) => f.url.startsWith("https://"))).toBe(true);
    expect(files.filter((f) => f.jobDescription).map((f) => f.name)).toEqual(["(첨부1) 청소원 직무기술서.hwp"]);
  });
});
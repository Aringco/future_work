import { describe, expect, it } from "vitest";
import { formatManwon, INSTITUTION_PAY_KEYS, institutionGroup, LOCAL_PAY_CAP, rankInstitutionPay, type InstitutionPayKey } from "@/lib/salary";
import {
  type AlioItemRow,
  mergeInstitutionPay,
  parseAlioItemPage,
  parseAlioStartingPay,
  parseAlioYear,
  parseKlidPay,
  rankLocalPay,
} from "@/lib/sources/salary-parse";

const payXml = (rows: [string, number, number, number, number, number, number][], code = "0") =>
  `<?xml version="1.0" encoding="UTF-8"?><response><openXmlNewAverPay-header><resultCode>${code}</resultCode><resultMsg>SUCCESS_INFO</resultMsg></openXmlNewAverPay-header><openXmlNewAverPay-body><items>${rows
    .map(
      ([name, basic, benefit, extra, overtime, sum, staff], i) =>
        `<item><No>${i + 1}</No><AC_YEAR>2025</AC_YEAR><ENT_NAME>${name}</ENT_NAME><BASIC_PAY>${basic}.0</BASIC_PAY><BENEFIT_PAY>${benefit}.0</BENEFIT_PAY><EXTRA_PAY>${extra}.0</EXTRA_PAY><OVERTIME_PAY>${overtime}.0</OVERTIME_PAY><N_SUM>${sum}.0</N_SUM><STAFF>${staff}</STAFF></item>`,
    )
    .join("")}</items><numOfRows>500</numOfRows><pageNo>1</pageNo><totalCount>${rows.length}</totalCount></openXmlNewAverPay-body></response>`;

describe("지방공기업 신입사원 평균임금", () => {
  const { total, rows } = parseKlidPay(
    payXml([
      ["가도시공사", 24496, 2450, 6230, 1905, 35081, 31],
      ["나시설관리공단", 329730, 5880, 68620, 138410, 542640, 125], // 인원 합계로 입력된 값
      ["다관광공사", 24010, 6181, 2761, 2838, 35790, 3],
      ["라공단", 0, 0, 0, 0, 0, 0], // 미공시
      ["마공사", 23761, 5919, 3704, 4022, 37406, 2.75],
    ]),
  );

  it("필드를 숫자로 옮기고 인원 0은 null", () => {
    expect(total).toBe(5);
    expect(rows[0]).toEqual({ year: 2025, name: "가도시공사", total: 35081, basic: 24496, benefit: 2450, extra: 6230, overtime: 1905, staff: 31 });
    expect(rows[3].staff).toBeNull();
    expect(rows[4].staff).toBe(2.75);
  });

  it("순위: 합계 높은 순, 0은 빼고 상한 초과는 따로", () => {
    const r = rankLocalPay(rows, 2025);
    expect(r.year).toBe(2025);
    expect(r.rows.map((x) => x.name)).toEqual(["마공사", "다관광공사", "가도시공사"]);
    expect(r.excluded.map((x) => x.name)).toEqual(["나시설관리공단"]);
    expect(r.excluded[0].total).toBeGreaterThan(LOCAL_PAY_CAP);
  });

  it("데이터 없음(3)은 빈 목록, 다른 오류는 예외", () => {
    expect(parseKlidPay(payXml([], "3")).rows).toEqual([]);
    expect(() => parseKlidPay(payXml([], "10"))).toThrow(/10/);
  });

  it("천원 → 만원 표기", () => {
    expect(formatManwon(35081)).toBe("3,508만원");
    expect(formatManwon(40316)).toBe("4,032만원");
  });
});

/** ALIO 통계 화면 구조 (평균보수 표 다음에 신입사원 평균초임 표가 온다) */
const board = (title: string, rows: [string, string, ...string[]][], cls: string[] = []) => `
<div class="board-outer">
  <p class="tit">${title}</p>
  <div class="board-inner">
    <span class="tin">단위 : 천원</span>
    <table>
      <thead><tr><th><span>구분</span></th><th><span>2024년</span></th><th><span>2025년</span></th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr class="${cls[i] ?? ""}">${r.map((c, j) => `<td class="${j === 0 ? "first" : ""}"><span>${c}</span></td>`).join("")}</tr>`).join("")}</tbody>
    </table>
  </div>
</div>`;

const ALIO_HTML = `<html><body>
${board("직원 평균보수", [["전체", "71,638", "73,769"]])}
${board("신입사원 평균초임", [
  ["전체", "39,139", "40,316"],
  ["공기업", "41,806", "43,467"],
  ["시장형", "43,377", "44,910"],
  ["기타공공기관", "38,500", "-"],
])}
</body></html>`;

describe("ALIO 신입사원 평균초임", () => {
  it("평균보수 표가 아닌 신입사원 평균초임 표를 읽는다", () => {
    const d = parseAlioStartingPay(ALIO_HTML);
    expect(d.years).toEqual([2024, 2025]);
    expect(d.rows).toEqual([
      { type: "전체", level: 0, values: [39139, 40316] },
      { type: "공기업", level: 1, values: [41806, 43467] },
      { type: "시장형", level: 2, values: [43377, 44910] },
      { type: "기타공공기관", level: 1, values: [38500, null] },
    ]);
  });

  it("표가 없거나 단위가 다르면 예외", () => {
    expect(() => parseAlioStartingPay("<html><body>점검 중</body></html>")).toThrow(/찾지 못했습니다/);
    expect(() => parseAlioStartingPay(ALIO_HTML.replace(/천원/g, "백만원"))).toThrow(/단위/);
  });
});

/** ALIO 단일항목 통계 JSON 한 쪽. values는 yy0(당해)부터 */
const alioPage = (rows: [string, string, string, string[]][], totalCount = rows.length, unit = "천원") => ({
  status: "success",
  elementNm: null,
  data: {
    result: rows.map(([apbaId, apbaNa, apbaTypeNm, values], i) => ({
      apbaId,
      apbaNa,
      apbaType: "A2005",
      apbaTypeNm,
      itmsUnit: "1000",
      itmsUnitNm: unit,
      subFlag: "N",
      jidtDptmNa: "가부",
      ...Object.fromEntries(values.map((v, j) => [`yy${j}`, v])),
      rnum: String(i + 1),
    })),
    cnt: rows.length,
    page: { totalCount, currPage: 1, totalPage: 1 },
  },
});

describe("ALIO 기관별 신입사원 초임", () => {
  it("한 쪽을 읽는다: 숫자가 아니면 null, 빈 결과는 빈 목록", () => {
    const { totalCount, rows } = parseAlioItemPage(alioPage([["C0001", "가공사", "공기업(시장형)", ["50,000", "48000", "-"]]], 355));
    expect(totalCount).toBe(355);
    expect(rows).toEqual([{ id: "C0001", name: "가공사", type: "공기업(시장형)", ministry: "가부", values: [50000, 48000, null] }]);
    expect(parseAlioItemPage({ status: "success", data: { result: null, page: { totalCount: 0 } } }).rows).toEqual([]);
  });

  it("형식이나 단위가 다르면 예외", () => {
    expect(() => parseAlioItemPage({ status: "fail" })).toThrow(/형식/);
    expect(() => parseAlioItemPage(alioPage([["C0001", "가공사", "공기업(시장형)", ["50000"]]], 1, "백만원"))).toThrow(/단위/);
  });

  it("기준 연도", () => {
    expect(parseAlioYear(`<script>var GB_alioYear = "2026";</script>`)).toBe(2026);
    expect(() => parseAlioYear("<html></html>")).toThrow(/기준 연도/);
  });

  const item = (vals: Record<string, string[]>): AlioItemRow[] =>
    Object.entries(vals).map(([id, values]) => ({
      id,
      name: { C1: "가공사", C2: "나재단", C3: "다진흥원" }[id] ?? id,
      type: { C1: "공기업(시장형)", C2: "기타공공기관", C3: "준정부기관(위탁집행형)" }[id] ?? "",
      ministry: "가부",
      values: values.map((v) => (v === "-" ? null : Number(v))),
    }));
  // 합계 C1: 2026 50000 / 2025 48000, C2: 2026 0(미공시) / 2025 49000, C3: 2026 40000 / 2025 -
  const items = Object.fromEntries(
    INSTITUTION_PAY_KEYS.map((k) => [
      k,
      k === "total"
        ? item({ C1: ["50000", "48000"], C2: ["0", "49000"], C3: ["40000", "-"], C1x: [] }).filter((r) => r.id !== "C1x")
        : k === "basic"
          ? item({ C1: ["30000", "29000"], C2: ["0", "30000"], C3: ["25000", "-"] })
          : [],
    ]),
  ) as Record<InstitutionPayKey, AlioItemRow[]>;
  const data = mergeInstitutionPay(2026, items);

  it("항목을 기관별로 합친다: 연도는 오래된 해부터, 합계 0·없음은 null, 없는 항목은 0", () => {
    expect(data.years).toEqual([2025, 2026]);
    const c1 = data.rows.find((r) => r.id === "C1");
    expect(c1?.pay).toEqual([
      { total: 48000, basic: 29000, fixed: 0, performance: 0, benefit: 0, bonus: 0, other: 0 },
      { total: 50000, basic: 30000, fixed: 0, performance: 0, benefit: 0, bonus: 0, other: 0 },
    ]);
    expect(data.rows.find((r) => r.id === "C2")?.pay[1]).toBeNull();
    expect(data.rows.find((r) => r.id === "C3")?.pay[0]).toBeNull();
  });

  it("해마다 따로 순위를 매기고 공시 없는 기관은 따로 모은다", () => {
    const y26 = rankInstitutionPay(data, 2026);
    expect(y26.ranked.map((r) => [r.rank, r.name])).toEqual([
      [1, "가공사"],
      [2, "다진흥원"],
    ]);
    expect(y26.missing).toEqual(["나재단"]);
    const y25 = rankInstitutionPay(data, 2025);
    expect(y25.ranked.map((r) => r.name)).toEqual(["나재단", "가공사"]);
    expect(y25.missing).toEqual(["다진흥원"]);
  });

  it("유형 큰 갈래", () => {
    expect(institutionGroup("공기업(시장형)")).toBe("공기업");
    expect(institutionGroup("준정부기관(기금관리형)")).toBe("준정부기관");
    expect(institutionGroup("기타공공기관")).toBe("기타공공기관");
  });

  it("합계 자료가 비면 예외", () => {
    const empty = Object.fromEntries(INSTITUTION_PAY_KEYS.map((k) => [k, []])) as unknown as Record<InstitutionPayKey, AlioItemRow[]>;
    expect(() => mergeInstitutionPay(2026, empty)).toThrow(/비어/);
  });
});

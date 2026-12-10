import { describe, expect, it } from "vitest";
import { formatManwon, LOCAL_PAY_CAP } from "@/lib/salary";
import { parseAlioStartingPay, parseKlidPay, rankLocalPay } from "@/lib/sources/salary-parse";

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

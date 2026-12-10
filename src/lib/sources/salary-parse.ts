/**
 * 신입사원 초봉 순위표 파싱 (순수 함수, 테스트 대상).
 * - 지방: 한국지역정보개발원_신입사원 평균임금 조회 서비스 (공공데이터포털 15056680). 지방공기업 경영공시, 단위 천원, XML만.
 * - 국가: ALIO 통계 「신입사원 평균초임」 표 (alio.go.kr/statistics/employeeAvg.do). 기관 유형별 5개년, 단위 천원.
 *   기관별 값은 ALIO 화면 조회·엑셀로만 제공되고 공공데이터포털 API가 없다 (2026-12 확인).
 */
import * as cheerio from "cheerio";
import { LOCAL_PAY_CAP, type LocalPayData, type LocalPayRow, type NationalPayData, type NationalPayRow } from "@/lib/salary";

const num = (s: string): number => {
  const n = Number.parseFloat(s.replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
};

/** 응답 → 행 목록과 전체 건수. 데이터 없음(코드 3)은 빈 목록, 그 밖의 오류 코드는 예외 */
export function parseKlidPay(xml: string): { total: number; rows: (LocalPayRow & { year: number })[] } {
  const $ = cheerio.load(xml, { xml: true });
  const code = $("resultCode").first().text().trim();
  if (code === "3") return { total: 0, rows: [] };
  if (code !== "0") throw new Error(`신입사원 평균임금 오류 (${code || "응답 없음"} ${$("resultMsg").first().text().trim()})`);
  const rows: (LocalPayRow & { year: number })[] = [];
  $("item").each((_, el) => {
    const f = (tag: string) => $(el).children(tag).first().text().trim();
    const name = f("ENT_NAME");
    if (!name) return;
    const staff = num(f("STAFF"));
    rows.push({
      year: num(f("AC_YEAR")),
      name,
      total: num(f("N_SUM")),
      basic: num(f("BASIC_PAY")),
      benefit: num(f("BENEFIT_PAY")),
      extra: num(f("EXTRA_PAY")),
      overtime: num(f("OVERTIME_PAY")),
      staff: staff > 0 ? staff : null,
    });
  });
  return { total: num($("totalCount").first().text()), rows };
}

/** 순위표: 합계 0 이하(미공시)는 빼고, 상한을 넘는 값은 따로 모은다. 같은 기관이 두 번 오면 처음 것만 */
export function rankLocalPay(rows: LocalPayRow[], year: number): LocalPayData {
  const seen = new Set<string>();
  const valid = rows.filter((r) => r.total > 0 && (seen.has(r.name) ? false : (seen.add(r.name), true)));
  const byTotal = (a: LocalPayRow, b: LocalPayRow) => b.total - a.total || a.name.localeCompare(b.name, "ko");
  return {
    year,
    rows: valid.filter((r) => r.total <= LOCAL_PAY_CAP).sort(byTotal),
    excluded: valid.filter((r) => r.total > LOCAL_PAY_CAP).sort(byTotal),
  };
}

const SUB_TYPES = new Set(["시장형", "준시장형", "기금관리형", "위탁집행형"]);

/** ALIO 통계 화면 → 「신입사원 평균초임」 표. 표를 찾지 못하면 예외 */
export function parseAlioStartingPay(html: string): NationalPayData {
  const $ = cheerio.load(html);
  const box = $("p.tit")
    .filter((_, el) => $(el).text().replace(/\s+/g, "") === "신입사원평균초임")
    .first()
    .closest(".board-outer");
  const table = box.find("table").first();
  if (!table.length) throw new Error("ALIO 신입사원 평균초임 표를 찾지 못했습니다.");
  if (!/천원/.test(box.text())) throw new Error("ALIO 신입사원 평균초임 표의 단위가 예상과 다릅니다.");
  const years = table
    .find("thead th")
    .slice(1)
    .map((_, th) => Number.parseInt($(th).text().replace(/\D/g, ""), 10))
    .get()
    .filter((y: number) => y >= 2000 && y <= 2100);
  if (!years.length) throw new Error("ALIO 신입사원 평균초임 표에 연도가 없습니다.");
  const rows: NationalPayRow[] = [];
  table.find("tbody tr").each((_, tr) => {
    const cells = $(tr)
      .children("td")
      .map((_, td) => $(td).text().trim())
      .get();
    const type = cells[0];
    if (!type) return;
    const values = years.map((_, i) => {
      const v = (cells[i + 1] ?? "").replace(/,/g, "");
      return /^\d+(\.\d+)?$/.test(v) ? Number(v) : null;
    });
    rows.push({ type, level: type === "전체" ? 0 : SUB_TYPES.has(type) ? 2 : 1, values });
  });
  if (!rows.length) throw new Error("ALIO 신입사원 평균초임 표가 비어 있습니다.");
  return { years, rows };
}

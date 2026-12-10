/**
 * 신입사원 초봉 순위표 파싱 (순수 함수, 테스트 대상).
 * - 지방: 한국지역정보개발원_신입사원 평균임금 조회 서비스 (공공데이터포털 15056680). 지방공기업 경영공시, 단위 천원, XML만.
 * - 국가(유형별): ALIO 통계 「신입사원 평균초임」 표 (alio.go.kr/statistics/employeeAvg.do). 기관 유형별 5개년, 단위 천원.
 * - 국가(기관별): ALIO 「통계분석 > 단일항목 통계 > 직원 평균보수 현황 > 신입사원 초임」 화면이 쓰는 JSON
 *   (statisticsSearch/findSingleItemSearchList.json). 공공데이터포털 API가 없어 이 화면 데이터를 쓴다 (2026-12 확인).
 *   항목마다 한 번에 100곳까지, 6개년 (yy0 = 공시 당해 연도, yy5 = 5년 전).
 */
import * as cheerio from "cheerio";
import {
  INSTITUTION_PAY_KEYS,
  LOCAL_PAY_CAP,
  type InstitutionPay,
  type InstitutionPayData,
  type InstitutionPayKey,
  type InstitutionPayRow,
  type LocalPayData,
  type LocalPayRow,
  type NationalPayData,
  type NationalPayRow,
} from "@/lib/salary";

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

/** 신입사원 초임 항목 번호 (공시 서식 20601). (경영평가 성과급)GI0206은 성과상여금에 들어 있어 받지 않는다 */
export const ALIO_PAY_FORM = "20601";
export const ALIO_PAY_ITEMS: Record<InstitutionPayKey, string> = {
  total: "GI0208",
  basic: "GI0201",
  fixed: "GI0202",
  performance: "GI0203",
  benefit: "GI0204",
  bonus: "GI0205",
  other: "GI0207",
};

export interface AlioItemRow {
  id: string;
  name: string;
  type: string;
  ministry: string;
  /** yy0(당해)부터 yy5(5년 전)까지. 숫자가 아니면 null */
  values: (number | null)[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

/** 단일항목 통계 JSON 한 페이지 → 행과 전체 건수. 형식이나 단위(천원)가 다르면 예외 */
export function parseAlioItemPage(json: unknown): { totalCount: number; rows: AlioItemRow[] } {
  if (!isRecord(json) || json.status !== "success" || !isRecord(json.data)) throw new Error("ALIO 통계 응답 형식이 예상과 다릅니다.");
  const { result, page } = json.data;
  const totalCount = isRecord(page) && typeof page.totalCount === "number" ? page.totalCount : 0;
  if (result === null || result === undefined) return { totalCount, rows: [] };
  if (!Array.isArray(result)) throw new Error("ALIO 통계 응답에 목록이 없습니다.");
  const rows: AlioItemRow[] = [];
  for (const r of result) {
    if (!isRecord(r)) continue;
    const id = str(r.apbaId);
    const name = str(r.apbaNa);
    if (!id || !name) continue;
    const unit = str(r.itmsUnitNm);
    if (unit !== "천원") throw new Error(`ALIO 신입사원 초임 단위가 예상과 다릅니다 (${unit || "없음"}).`);
    const values: (number | null)[] = [];
    for (let i = 0; `yy${i}` in r; i++) {
      const v = str(r[`yy${i}`]).replace(/,/g, "");
      values.push(/^\d+(\.\d+)?$/.test(v) ? Number(v) : null);
    }
    rows.push({ id, name, type: str(r.apbaTypeNm), ministry: str(r.jidtDptmNa), values });
  }
  return { totalCount, rows };
}

/** ALIO 화면 HTML의 GB_alioYear (yy0이 가리키는 해) */
export function parseAlioYear(html: string): number {
  const m = /GB_alioYear\s*=\s*["'](\d{4})["']/.exec(html);
  if (!m) throw new Error("ALIO 기준 연도를 찾지 못했습니다.");
  return Number(m[1]);
}

/**
 * 항목별 행 → 기관별 초임. 합계 목록에 있는 기관만, 합계가 없거나 0인 해는 null.
 * years는 오래된 해부터, yy0 = latestYear.
 */
export function mergeInstitutionPay(latestYear: number, items: Record<InstitutionPayKey, AlioItemRow[]>): InstitutionPayData {
  const span = Math.max(0, ...items.total.map((r) => r.values.length));
  if (!span) throw new Error("ALIO 신입사원 초임 자료가 비어 있습니다.");
  const years = Array.from({ length: span }, (_, i) => latestYear - (span - 1 - i));
  const byKey = Object.fromEntries(INSTITUTION_PAY_KEYS.map((k) => [k, new Map(items[k].map((r) => [r.id, r]))])) as Record<
    InstitutionPayKey,
    Map<string, AlioItemRow>
  >;
  const seen = new Set<string>();
  const rows: InstitutionPayRow[] = [];
  for (const t of items.total) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    const pay = years.map((_, i) => {
      const yy = span - 1 - i;
      const total = t.values[yy];
      if (total === null || total === undefined || total <= 0) return null;
      const out = { total } as InstitutionPay;
      for (const k of INSTITUTION_PAY_KEYS) if (k !== "total") out[k] = byKey[k].get(t.id)?.values[yy] ?? 0;
      return out;
    });
    rows.push({ id: t.id, name: t.name, type: t.type, ministry: t.ministry, pay });
  }
  return { years, rows };
}


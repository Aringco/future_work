/** 신입 초봉 순위표 공용 타입·표기 (브라우저와 서버 공용, cheerio 없음). 파싱은 lib/sources/salary-parse.ts */

export interface LocalPayRow {
  name: string;
  /** 합계 (천원) */
  total: number;
  basic: number;
  benefit: number;
  extra: number;
  overtime: number;
  /** 인원. 공시값이 0이거나 소수(2.75)인 경우가 있다 */
  staff: number | null;
}

export interface LocalPayData {
  year: number;
  /** 합계 높은 순 */
  rows: LocalPayRow[];
  /** 합계가 비현실적으로 커서(인원 합계로 입력된 것으로 보임) 순위에서 뺀 기관 */
  excluded: LocalPayRow[];
}

/**
 * 신입 초임으로 보기 어려운 합계 (천원). 2025년 공시에서 서산시시설관리공단 542,640·부산 남구 190,835 등
 * 5곳이 이 값을 넘었는데, 인원 수를 곱한 총액으로 입력된 것으로 보인다 (국가 공공기관 평균 4,032만원).
 */
export const LOCAL_PAY_CAP = 60_000;

export interface NationalPayRow {
  type: string;
  /** 0 전체, 1 공기업·준정부기관·기타공공기관, 2 세부 유형 (시장형 등) */
  level: 0 | 1 | 2;
  /** years와 같은 순서 (천원). 값이 없으면 null */
  values: (number | null)[];
}

export interface NationalPayData {
  years: number[];
  rows: NationalPayRow[];
}

/** 천원 → "4,032만원" */
export function formatManwon(thousandWon: number): string {
  return `${Math.round(thousandWon / 10).toLocaleString("ko-KR")}만원`;
}

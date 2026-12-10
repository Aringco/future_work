/** 서버 캐시 주기(초). 원본 서버 부하와 API 일일 한도를 고려한 값 */
export const CACHE_SECONDS = {
  jobs: 60 * 60, // 1시간
  qnet: 60 * 60 * 24, // 24시간
  toeic: 60 * 60 * 24, // 24시간
  certs: 60 * 60 * 24, // 24시간 (KAIT·ICQA 페이지, 공공데이터포털 자격 일정)
  lang: 60 * 60 * 24, // 24시간 (TOEIC 외 어학시험 페이지)
  qnetItems: 60 * 60 * 24 * 7, // 7일 (종목 목록)
  salaries: 60 * 60 * 24 * 7, // 7일 (신입 초봉: 1년에 한 번 공시)
} as const;

/** 수동 새로고침(캐시 무효화) 최소 간격(초). 원본 서버를 반복 호출하지 않도록 */
export const MANUAL_REFRESH_MIN_INTERVAL = 60;

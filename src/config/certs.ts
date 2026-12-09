import type { CertProvider } from "@/types/exam";

/**
 * Q-net 밖 자격시험 목록 (자격사항 섹션의 검색어 후보).
 * 출처와 수집 근거 (2026-12 확인):
 * - kait: 한국정보통신진흥협회 시험일정 페이지 (robots.txt 없음, 약관에 자동 수집 제한 조항 없음)
 * - icqa: 한국정보통신자격협회 시험일정 페이지 (robots.txt "Allow: /")
 * - hanguksa / dataq: 공공데이터포털 파일데이터의 자동변환 오픈API (odcloud). 데이터셋마다 활용신청이 필요
 * - kca: 한국방송통신전파진흥원 연간시험일정을 옮겨 적은 data/kca-schedule.json (공공데이터는 1회성 HWP뿐이고
 *   cq.or.kr은 접속 대기열을 거쳐야 열려 자동 수집하지 않는다). 해마다 새 일정이 공고되면 갱신
 */
export interface CertItem {
  /** 관심 종목 id. 저장 시 "cert:{id}" */
  id: string;
  name: string;
  provider: CertProvider;
  agency: string;
  /** 검색 보조어 (약칭 등) */
  aliases: string[];
}

export const CERT_ITEMS: CertItem[] = [
  { id: "hanguksa", name: "한국사능력검정시험", provider: "hanguksa", agency: "국사편찬위원회", aliases: ["한국사", "한능검"] },
  { id: "adp", name: "데이터분석 전문가(ADP)", provider: "dataq", agency: "한국데이터산업진흥원", aliases: ["ADP", "데이터분석"] },
  { id: "adsp", name: "데이터분석 준전문가(ADsP)", provider: "dataq", agency: "한국데이터산업진흥원", aliases: ["ADsP", "데이터분석"] },
  { id: "sqlp", name: "SQL 전문가(SQLP)", provider: "dataq", agency: "한국데이터산업진흥원", aliases: ["SQLP", "SQL"] },
  { id: "sqld", name: "SQL 개발자(SQLD)", provider: "dataq", agency: "한국데이터산업진흥원", aliases: ["SQLD", "SQL"] },
  { id: "dap", name: "데이터아키텍처 전문가(DAP)", provider: "dataq", agency: "한국데이터산업진흥원", aliases: ["DAP", "데이터아키텍처"] },
  { id: "dasp", name: "데이터아키텍처 준전문가(DAsP)", provider: "dataq", agency: "한국데이터산업진흥원", aliases: ["DAsP", "데이터아키텍처"] },
  { id: "bigdata", name: "빅데이터분석기사", provider: "dataq", agency: "한국데이터산업진흥원", aliases: ["빅데이터", "빅분기"] },
  { id: "linux-1", name: "리눅스마스터 1급", provider: "kait", agency: "한국정보통신진흥협회(KAIT)", aliases: ["리눅스", "Linux"] },
  { id: "linux-2", name: "리눅스마스터 2급", provider: "kait", agency: "한국정보통신진흥협회(KAIT)", aliases: ["리눅스", "Linux"] },
  { id: "network-1", name: "네트워크관리사 1급", provider: "icqa", agency: "한국정보통신자격협회(ICQA)", aliases: ["네트워크"] },
  { id: "network-2", name: "네트워크관리사 2급", provider: "icqa", agency: "한국정보통신자격협회(ICQA)", aliases: ["네트워크"] },
  // 한국방송통신전파진흥원(KCA) 시행 국가기술자격
  ...(
    [
      ["kca-ict-pe", "정보통신기술사", ["정보통신"]],
      ["kca-ict-e", "정보통신기사", ["정보통신"]],
      ["kca-ict-i", "정보통신산업기사", ["정보통신", "통신선로"]],
      ["kca-sec-e", "정보보안기사", ["정보보안", "보안"]],
      ["kca-sec-i", "정보보안산업기사", ["정보보안", "보안"]],
      ["kca-radio-e", "무선설비기사", ["무선설비", "무선"]],
      ["kca-radio-i", "무선설비산업기사", ["무선설비", "무선"]],
      ["kca-radio-c", "무선설비기능사", ["무선설비", "무선"]],
      ["kca-bc-e", "방송통신기사", ["방송통신", "방송"]],
      ["kca-bc-i", "방송통신산업기사", ["방송통신", "방송"]],
      ["kca-bc-c", "방송통신기능사", ["방송통신", "방송"]],
      ["kca-rec-e", "전파전자통신기사", ["전파전자", "전파"]],
      ["kca-rec-i", "전파전자통신산업기사", ["전파전자", "전파"]],
      ["kca-rec-c", "전파전자통신기능사", ["전파전자", "전파"]],
      ["kca-ccm", "통신설비기능장", ["통신설비"]],
    ] as const
  ).map(([id, name, aliases]) => ({ id, name, provider: "kca" as const, agency: "한국방송통신전파진흥원(KCA)", aliases: [...aliases, "KCA"] })),
];

export const CERT_FAVORITE_PREFIX = "cert:";

export function certById(id: string): CertItem | undefined {
  return CERT_ITEMS.find((c) => c.id === id);
}

/** 출처 정보 (카드 상세·화면 하단 출처 표시) */
export const CERT_SOURCES: Record<CertProvider, { label: string; href: string; credit: string }> = {
  kait: { label: "KAIT 자격검정 바로가기", href: "https://www.ihd.or.kr/guidecert1.do", credit: "출처: 한국정보통신진흥협회 자격검정 시험일정" },
  icqa: { label: "ICQA 바로가기", href: "https://www.icqa.or.kr/cn/page/network", credit: "출처: 한국정보통신자격협회 시험일정" },
  hanguksa: {
    label: "한국사능력검정시험 바로가기",
    href: "https://www.historyexam.go.kr",
    credit: "출처: 교육부 국사편찬위원회, 「한국사능력검정시험 일정」, 공공데이터포털 (공공누리 제4유형: 출처표시·상업적 이용금지·변경금지)",
  },
  dataq: {
    label: "데이터자격검정 바로가기",
    href: "https://www.dataq.or.kr",
    credit: "출처: 한국데이터산업진흥원, 「데이터 자격검정 시험 정보」, 공공데이터포털",
  },
  kca: {
    label: "KCA 국가기술자격검정 바로가기",
    href: "https://www.cq.or.kr/qh_quagm03_001.do",
    credit: "출처: 한국방송통신전파진흥원 국가기술자격검정 연간시험일정 (공고를 옮겨 적은 데이터이므로 접수 전 공식 사이트에서 확인)",
  },
};

/** 시험 페이지 주소 */
export const KAIT_LINUX_URL = "https://www.ihd.or.kr/guidecert1.do";
export const ICQA_NETWORK_URL = "https://www.icqa.or.kr/cn/page/network";
/** 공공데이터포털 파일데이터 자동변환 오픈API (Swagger: infuser.odcloud.kr/oas/docs?namespace=…) */
export const ODCLOUD_BASE = "https://api.odcloud.kr/api";
export const HANGUKSA_DATASET = {
  id: "15155201",
  paths: ["/15155201/v1/uddi:cc0a47e6-0810-4cca-b10f-e38c9e98e3a0"],
  page: "https://www.data.go.kr/data/15155201/fileData.do",
};
export const DATAQ_DATASET = {
  id: "15062838",
  paths: ["/15062838/v1/uddi:aca01695-3ee3-4c0b-a972-f832a2154dd6", "/15062838/v1/uddi:203e0beb-5aa5-448d-a167-c6e3f0cf2f4d"],
  page: "https://www.data.go.kr/data/15062838/fileData.do",
};

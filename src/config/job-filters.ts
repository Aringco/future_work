import type { JobFilters } from "@/types/job";

export interface CodeOption {
  code: string;
  label: string;
}

// 코드표: docs/api-notes.md 2절 (2026-12-08 실제 응답에서 관측)

export const HIRE_TYPES: CodeOption[] = [
  { code: "R1010", label: "정규직" },
  { code: "R1030", label: "무기계약직" },
  { code: "R1040", label: "비정규직" },
  { code: "R1060", label: "청년인턴(체험형)" },
  { code: "R1070", label: "청년인턴(채용형)" },
];

export const REGIONS: CodeOption[] = [
  { code: "R3010", label: "서울" },
  { code: "R3011", label: "인천" },
  { code: "R3017", label: "경기" },
  { code: "R3018", label: "강원" },
  { code: "R3012", label: "대전" },
  { code: "R3026", label: "세종" },
  { code: "R3019", label: "충남" },
  { code: "R3020", label: "충북" },
  { code: "R3015", label: "광주" },
  { code: "R3027", label: "전남광주" },
  { code: "R3024", label: "전북" },
  { code: "R3013", label: "대구" },
  { code: "R3021", label: "경북" },
  { code: "R3014", label: "부산" },
  { code: "R3016", label: "울산" },
  { code: "R3022", label: "경남" },
  { code: "R3025", label: "제주" },
  { code: "R3030", label: "해외" },
];

export const RECRUIT_TYPES: CodeOption[] = [
  { code: "R2010", label: "신입" },
  { code: "R2020", label: "경력" },
  { code: "R2030", label: "신입+경력" },
];

export const EDUCATION: CodeOption[] = [
  { code: "R7010", label: "학력무관" },
  { code: "R7020", label: "중졸이하" },
  { code: "R7030", label: "고졸" },
  { code: "R7040", label: "대졸(2~3년)" },
  { code: "R7050", label: "대졸(4년)" },
  { code: "R7060", label: "석사" },
  { code: "R7070", label: "박사" },
];

export const NCS: CodeOption[] = [
  { code: "R600001", label: "사업관리" },
  { code: "R600002", label: "경영·회계·사무" },
  { code: "R600003", label: "금융·보험" },
  { code: "R600004", label: "교육·자연·사회과학" },
  { code: "R600005", label: "법률·경찰·소방·교도·국방" },
  { code: "R600006", label: "보건·의료" },
  { code: "R600007", label: "사회복지·종교" },
  { code: "R600008", label: "문화·예술·디자인·방송" },
  { code: "R600009", label: "운전·운송" },
  { code: "R600010", label: "영업판매" },
  { code: "R600011", label: "경비·청소" },
  { code: "R600012", label: "이용·숙박·여행·오락·스포츠" },
  { code: "R600013", label: "음식서비스" },
  { code: "R600014", label: "건설" },
  { code: "R600015", label: "기계" },
  { code: "R600016", label: "재료" },
  { code: "R600017", label: "화학" },
  { code: "R600018", label: "섬유·의복" },
  { code: "R600019", label: "전기·전자" },
  { code: "R600020", label: "정보통신" },
  { code: "R600023", label: "환경·에너지·안전" },
  { code: "R600024", label: "농림어업" },
  { code: "R600025", label: "연구" },
];

/** 카드 목록에 한 번에 보여 줄 공고 수 (마감 임박순 상위) */
export const PAGE_SIZE = 50;

/**
 * 사용자 기본 필터. 페이지를 처음 열었을 때 적용된다.
 * TODO(사용자): 원하는 조건으로 수정. 예) hireTypes: ["R1010"], regions: ["R3010", "R3017"], recruitType: "R2010"
 */
export const USER_DEFAULT_FILTERS: JobFilters = {
  keyword: "",
  regions: [],
  hireTypes: [],
  recruitType: "",
  education: [],
  ncs: [],
  ongoingOnly: true,
  page: 1,
  pageSize: PAGE_SIZE,
  sort: "deadline",
};

export const ALL_CODES = {
  regions: new Set(REGIONS.map((c) => c.code)),
  hireTypes: new Set(HIRE_TYPES.map((c) => c.code)),
  recruitType: new Set(RECRUIT_TYPES.map((c) => c.code)),
  education: new Set(EDUCATION.map((c) => c.code)),
  ncs: new Set(NCS.map((c) => c.code)),
};

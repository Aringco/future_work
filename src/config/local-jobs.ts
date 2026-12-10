import type { LocalJobFilters } from "@/types/job";
import { NCS, type CodeOption } from "./job-filters";

/**
 * 지방공공기관 채용정보: 행정안전부 한국지역정보개발원_채용정보 조회 서비스 (공공데이터포털 15159757).
 * 클린아이 지방공공기관 통합채용(job.cleaneye.go.kr)의 모집중·모집예정 공고를 시도별로 준다 (XML만, 페이지 없음).
 * 시도코드는 "007" + 3자리 (2026-12 확인). 007005(광주)는 전남광주통합특별시(007013)로 합쳐져 데이터가 없어 뺐다.
 */
export const KLID_EMPLOY_URL = "https://apis.data.go.kr/B551982/openApiEmployInfo/openXmlEmployInfo";

export const SIDOS: CodeOption[] = [
  { code: "007001", label: "서울" },
  { code: "007002", label: "부산" },
  { code: "007003", label: "대구" },
  { code: "007004", label: "인천" },
  { code: "007006", label: "대전" },
  { code: "007007", label: "울산" },
  { code: "007017", label: "세종" },
  { code: "007008", label: "경기" },
  { code: "007009", label: "강원" },
  { code: "007010", label: "충북" },
  { code: "007011", label: "충남" },
  { code: "007012", label: "전북" },
  { code: "007013", label: "전남광주" },
  { code: "007014", label: "경북" },
  { code: "007015", label: "경남" },
  { code: "007016", label: "제주" },
];

const labels = (xs: string[]): CodeOption[] => xs.map((x) => ({ code: x, label: x }));

/** 기관형태 (ENT_GB) */
export const ENT_GBS = labels(["지방공사", "지방공단", "지방출연기관", "지방출자기관"]);
/** 고용형태 (JOB_TYPE) */
export const LOCAL_JOB_TYPES = labels(["일반정규직", "무기계약직", "일반계약직", "전문계약직", "기간제", "인턴", "비상임"]);
/** 채용구분 (EMPLOY_GB). "신입"을 고르면 "신입+경력" 공고도 함께 보인다 */
export const LOCAL_RECRUIT_TYPES = labels(["신입", "경력", "신입+경력"]);
/**
 * 모집분야 (ENT_RECRUIT): NCS 대분류 이름 + 기타. 잡알리오 목록에 없는 식품가공·인쇄·목재·가구·공예도 클린아이에는 온다.
 * "기타"는 응답의 "기타"와 목록에 없는 값을 함께 고른다.
 */
export const LOCAL_FIELDS = labels([...new Set([...NCS.map((o) => o.label), "식품가공", "인쇄·목재·가구·공예", "기타"])]);

export const LOCAL_PAGE_SIZE = 50;

export const DEFAULT_LOCAL_FILTERS: LocalJobFilters = { keyword: "", sido: [], entGb: [], jobTypes: [], recruitType: "", fields: [] };

export const LOCAL_CODES = {
  sido: new Set(SIDOS.map((o) => o.code)),
  entGb: new Set(ENT_GBS.map((o) => o.code)),
  jobTypes: new Set(LOCAL_JOB_TYPES.map((o) => o.code)),
  recruitType: new Set(LOCAL_RECRUIT_TYPES.map((o) => o.code)),
  fields: new Set(LOCAL_FIELDS.map((o) => o.code)),
};

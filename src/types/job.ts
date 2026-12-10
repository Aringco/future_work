export interface JobPosting {
  id: string; // recrutPblntSn
  title: string;
  institution: string;
  hireTypes: string[]; // 라벨
  recruitType: string; // 신입 / 경력 / 신입+경력
  regions: string[];
  education: string[];
  ncs: string[];
  headcount: number | null;
  postedAt: string | null; // YYYY-MM-DD
  deadline: string | null; // YYYY-MM-DD
  ongoing: boolean;
  alioUrl: string; // 잡알리오 상세
  sourceUrl: string | null; // 기관 원문
  qualification: string | null; // 지원자격
  preference: string | null; // 우대사항
  procedure: string | null; // 전형절차
  /** 출처. 없으면 잡알리오 (지방공공기관은 "klid": 클린아이 채용정보, 첨부·상세 API 없음) */
  origin?: "alio" | "klid";
  /** 연봉 (지방공공기관 공고의 "3000만원 이상" 같은 문구) */
  income?: string | null;
  /** 상세 화면에 더 보여 줄 항목 (지방공공기관: 기관형태·직위·근무지·접수방법 등) */
  extra?: { label: string; value: string }[];
  /** 첨부 파일 이름 (지방공공기관: 내려받기는 클린아이 공고에서) */
  fileNames?: string[];
}

export type JobSort = "deadline" | "recent";

/** 공고 첨부파일 (잡알리오 상세 API의 files[]) */
export interface JobAttachment {
  name: string;
  /** alio.go.kr 다운로드 주소 (원문 사이트에서 받기용) */
  url: string;
  /** 우리 서버 프록시로 받을 수 있으면 원본 fileNo, 아니면 null */
  fileNo: string | null;
  /** 파일명에 "직무기술서"가 들어 있으면 true */
  jobDescription: boolean;
}

export interface JobFilters {
  keyword: string;
  regions: string[]; // workRgnLst 코드 (복수 OR)
  hireTypes: string[]; // hireTypeLst 코드 (복수 OR)
  recruitType: string; // recrutSe 코드 (단일. API가 복수값을 지원하지 않음)
  education: string[]; // acbgCondLst 코드 (복수 OR)
  ncs: string[]; // ncsCdLst 코드 (복수 OR)
  ongoingOnly: boolean;
  page: number;
  pageSize: number;
  sort: JobSort;
}

/** 저장해 두는 채용공고 필터 (다음 방문에 자동 적용). 정렬·페이지 등 고정값은 빼고 고른 조건만 */
export type SavedJobFilters = Pick<JobFilters, "keyword" | "regions" | "hireTypes" | "recruitType" | "education" | "ncs">;

/** 지방공공기관 채용 필터 (클린아이 채용정보). 값은 API의 한글 문구 그대로 */
export interface LocalJobFilters {
  keyword: string;
  sido: string[]; // 시도코드 (007001 등)
  entGb: string[]; // 기관형태 (지방공사·지방공단·지방출연기관·지방출자기관)
  jobTypes: string[]; // 고용형태
  recruitType: string; // 채용구분 (신입 / 경력 / 신입+경력)
  fields: string[]; // 모집분야 (NCS 대분류 이름)
}

export interface JobListResult {
  items: JobPosting[];
  total: number;
  page: number;
  pageSize: number;
}

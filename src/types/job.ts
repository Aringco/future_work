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

export interface JobListResult {
  items: JobPosting[];
  total: number;
  page: number;
  pageSize: number;
}

export const QNET_BASE = "http://openapi.q-net.or.kr/api/service/rest/InquiryTestInformationNTQSVC";

/** 종목 목록 API. 서비스명 철자가 "Qualifcation"(i 빠짐)이 맞다 (api-notes 3절) */
export const QNET_ITEMS_URL = "http://openapi.q-net.or.kr/api/service/rest/InquiryListNationalQualifcationSVC/getList";

export type QnetGrade = "PE" | "MC" | "E" | "C";

export const GRADES: { id: QnetGrade; op: string; label: string }[] = [
  { id: "PE", op: "getPEList", label: "기술사" },
  { id: "MC", op: "getMCList", label: "기능장" },
  { id: "E", op: "getEList", label: "기사·산업기사" },
  { id: "C", op: "getCList", label: "기능사" },
];

export const DEFAULT_GRADE: QnetGrade = "E";

/** 한 번에 일정을 조회할 수 있는 최대 종목 수 */
export const MAX_JM_PER_REQUEST = 10;

/**
 * 처음 방문했을 때 보여 줄 관심 종목. 이후에는 사용자가 검색해 추가·삭제한 목록(브라우저 저장)을 쓴다.
 * TODO(사용자): 기본 관심 종목 추가. 예) { jmCd: "2290", label: "정보처리산업기사" }
 */
export const FAVORITE_JM: { jmCd: string; label: string }[] = [{ jmCd: "1320", label: "정보처리기사" }];

/** Q-net이 제공하지 않는 시험 (시행기관이 다름). 검색 시 안내용 */
export const NON_QNET_EXAMS: { keyword: string; name: string; agency: string; url: string }[] = [
  { keyword: "빅데이터", name: "빅데이터분석기사", agency: "한국데이터산업진흥원", url: "https://www.dataq.or.kr" },
  { keyword: "데이터", name: "데이터분석 전문가(ADP/ADsP)·SQL 전문가(SQLP/SQLD)", agency: "한국데이터산업진흥원", url: "https://www.dataq.or.kr" },
  { keyword: "정보보안", name: "정보보안기사·산업기사", agency: "한국인터넷진흥원(KISA)", url: "https://www.kisq.or.kr" },
  { keyword: "컴퓨터활용", name: "컴퓨터활용능력", agency: "대한상공회의소", url: "https://license.korcham.net" },
  { keyword: "워드", name: "워드프로세서", agency: "대한상공회의소", url: "https://license.korcham.net" },
  { keyword: "한국사", name: "한국사능력검정시험", agency: "국사편찬위원회", url: "https://www.historyexam.go.kr" },
];

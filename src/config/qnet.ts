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

/** 일정 API가 한 번에 받는 종목 수 (관심 종목 10개 + 관심 종목에서 뺐지만 달력에 담긴 회차의 종목) */
export const MAX_SCHEDULE_CODES = 20;

/**
 * 처음 방문했을 때 보여 줄 관심 종목. 이후에는 사용자가 검색해 추가·삭제한 목록(브라우저 저장)을 쓴다.
 * TODO(사용자): 기본 관심 종목 추가. 예) { jmCd: "2290", label: "정보처리산업기사" }
 */
export const FAVORITE_JM: { jmCd: string; label: string }[] = [{ jmCd: "1320", label: "정보처리기사" }];

/**
 * 일정을 자동으로 받을 수 없는 시험. 검색하면 시행기관과 이유를 안내하고 ⑤ 일정 추가로 직접 넣게 한다.
 * (자동으로 받는 Q-net 밖 시험은 config/certs.ts)
 */
export const NON_QNET_EXAMS: { keyword: string; name: string; agency: string; url: string; reason: string }[] = [
  {
    keyword: "컴퓨터활용",
    name: "컴퓨터활용능력 1·2급",
    agency: "대한상공회의소",
    url: "https://license.korcham.net",
    reason: "사이트가 자동 수집을 허용하지 않아(robots.txt) 일정을 가져오지 않습니다",
  },
  { keyword: "컴활", name: "컴퓨터활용능력 1·2급", agency: "대한상공회의소", url: "https://license.korcham.net", reason: "사이트가 자동 수집을 허용하지 않아(robots.txt) 일정을 가져오지 않습니다" },
  { keyword: "워드", name: "워드프로세서", agency: "대한상공회의소", url: "https://license.korcham.net", reason: "사이트가 자동 수집을 허용하지 않아(robots.txt) 일정을 가져오지 않습니다" },
  { keyword: "AICE", name: "AICE(인공지능 능력시험)", agency: "KT·한국경제신문", url: "https://aice.study", reason: "공개된 일정 데이터(페이지·API)가 없어 일정을 가져오지 않습니다" },
  {
    keyword: "정보보안",
    name: "정보보안기사·산업기사",
    agency: "한국방송통신전파진흥원(KCA)",
    url: "https://www.cq.or.kr",
    reason: "Q-net·공공데이터포털에 일정 데이터가 없고, 시행기관 사이트가 자동 수집을 허용하지 않아(robots.txt) 가져오지 않습니다",
  },
];

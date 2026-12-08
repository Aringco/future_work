export const QNET_BASE = "http://openapi.q-net.or.kr/api/service/rest/InquiryTestInformationNTQSVC";

export type QnetGrade = "PE" | "MC" | "E" | "C";

export const GRADES: { id: QnetGrade; op: string; label: string }[] = [
  { id: "PE", op: "getPEList", label: "기술사" },
  { id: "MC", op: "getMCList", label: "기능장" },
  { id: "E", op: "getEList", label: "기사·산업기사" },
  { id: "C", op: "getCList", label: "기능사" },
];

export const DEFAULT_GRADE: QnetGrade = "E";

/**
 * 관심 종목 (getJMList). 코드는 Q-net 종목 검색에서 확인한다.
 * TODO(사용자): 관심 종목 코드 추가. 예) { jmCd: "1320", label: "정보처리기사" }
 */
export const FAVORITE_JM: { jmCd: string; label: string }[] = [{ jmCd: "1320", label: "정보처리기사" }];

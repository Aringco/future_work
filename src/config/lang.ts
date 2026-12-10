import type { LangTestId } from "@/types/exam";
import { TOEIC_SCHEDULE_URL } from "./toeic";

/**
 * 어학자격 섹션의 시험 목록 (공공기관 채용에서 흔히 인정하는 어학시험).
 * 수집 근거 (2026-12 확인, docs/api-notes.md 6절):
 * - YBM(TOEIC·TOEIC Speaking·JPT): robots.txt가 /receipt/ 를 막지 않음
 * - TEPS: robots.txt가 /receiption/ 을 막지 않음 (표는 /receiption/scheduleList1 로 따로 불러옴)
 * - HSK: robots.txt "Allow: /"
 * - JLPT: robots.txt가 403 → RFC 9309상 제한 없음으로 해석, 이용약관에 수집 제한 없음. 첫 화면에 이번 회차만 표시
 * - FLEX: robots.txt가 시험일정이 있는 첫 화면을 막지 않음
 */
export interface LangTest {
  id: LangTestId;
  name: string;
  /** 칩·달력 제목용 짧은 이름 */
  short: string;
  agency: string;
  href: string;
  credit: string;
}

export const LANG_TESTS: LangTest[] = [
  { id: "toeic", name: "TOEIC", short: "토익", agency: "YBM 한국TOEIC위원회", href: TOEIC_SCHEDULE_URL, credit: "출처: YBM 한국TOEIC위원회 시험일정" },
  {
    id: "toeic-speaking",
    name: "TOEIC Speaking",
    short: "토익스피킹",
    agency: "YBM 한국TOEIC위원회",
    href: "https://www.toeicswt.co.kr/receipt/examSchList.php",
    credit: "출처: YBM TOEIC Speaking 시험일정",
  },
  { id: "teps", name: "TEPS", short: "TEPS", agency: "서울대학교 TEPS관리위원회", href: "https://www.teps.or.kr/receiption/examschedule", credit: "출처: TEPS관리위원회 시험일정" },
  { id: "jpt", name: "JPT", short: "JPT", agency: "YBM", href: "https://www.jpt.co.kr/receipt/examSchList.php", credit: "출처: YBM JPT 시험일정" },
  { id: "jlpt", name: "JLPT", short: "JLPT", agency: "JLPT 서울실시위원회", href: "https://www.jlpt.or.kr/html/", credit: "출처: JLPT 서울실시위원회 (이번 회차만 공개)" },
  { id: "hsk", name: "HSK (IBT)", short: "HSK", agency: "HSK한국사무국", href: "https://www.hsk.or.kr/?c1=100&c2=002&c3=002&c4=006", credit: "출처: HSK한국사무국 IBT 시험일정" },
  { id: "flex", name: "FLEX", short: "FLEX", agency: "한국외국어대학교", href: "https://flex.hufs.ac.kr/", credit: "출처: 한국외국어대학교 FLEX 시험 일정" },
];

/** 처음 방문했을 때 켜 두는 시험 */
export const DEFAULT_LANG_TESTS: LangTestId[] = ["toeic"];

export function langTestById(id: string): LangTest | undefined {
  return LANG_TESTS.find((t) => t.id === id);
}

/** 일정을 자동으로 받지 않는 어학시험 (안내 + 내 공간의 일정 추가로 직접 입력) */
export const LANG_UNAVAILABLE: { name: string; agency: string; url: string; reason: string }[] = [
  { name: "TOEFL", agency: "ETS", url: "https://www.ets.org/toefl", reason: "한국 시험일이 공개 목록 없이 ETS 계정 안에서만 조회되고, 약관이 내용 저장을 제한합니다" },
  { name: "OPIc", agency: "OPIc(멀티캠퍼스)", url: "https://www.opic.co.kr", reason: "사이트가 자동 수집을 허용하지 않습니다(robots.txt)" },
  { name: "G-TELP", agency: "지텔프코리아", url: "https://gtelp.co.kr", reason: "시험일정 서버(포트 335)에 접속되지 않아 가져올 수 없습니다" },
];

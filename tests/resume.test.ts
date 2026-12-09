import { describe, expect, it } from "vitest";
import {
  capResume,
  CERT_PRESETS,
  daysInclusive,
  fullMonths,
  isEmptyResume,
  mergeCertPresets,
  mergeResume,
  monthSpan,
  monthsLabel,
  qnetPresets,
  RESUME_LIMITS,
  resumeRowCount,
  suggestCertIssuers,
  suggestCertNames,
} from "@/lib/resume";
import { mergeUserData, parseBackup, serializeBackup } from "@/lib/storage/backup";
import { emptyUserData, migrate } from "@/lib/storage/schema";
import type { Resume, UserData } from "@/types/user-data";

const sample: Resume = {
  certs: [{ id: "c1", kind: "국가기술자격", name: "정보처리기사", issuer: "한국산업인력공단", date: "2025-06-13", number: "25201000000A" }],
  schools: [{ id: "s1", level: "대학교(4년제)", status: "졸업", start: "2019-03", end: "2025-02", major: "경영학", gpa: 3.85, gpaMax: 4.5 }],
  courses: [{ id: "k1", name: "회계원리", credits: 3, grade: "A+", content: "재무제표 작성" }],
  trainings: [{ id: "t1", name: "데이터 분석 실무", org: "OO훈련원", start: "2025-03-02", end: "2025-04-30", hours: 120 }],
  experiences: [{ id: "e1", org: "봉사 동아리", role: "총무", start: "2021-03", end: "2021-12", content: "예산 관리" }],
  careers: [{ id: "w1", org: "OO공사", dept: "총무팀", position: "인턴", type: "인턴", start: "2024-07-01", end: "2024-12-31", duty: "문서 관리" }],
};

const withResume = (resume?: Resume): UserData => ({ ...emptyUserData(), ...(resume ? { resume } : {}) });

describe("입사지원 정보 스키마", () => {
  it("올바른 값은 그대로 통과", () => {
    expect(migrate(withResume(sample)).resume).toEqual(sample);
  });

  it("입력 중인 빈 줄도 저장된다", () => {
    const r: Resume = { certs: [{ id: "c", name: "" }], experiences: [{ id: "e", org: "" }] };
    expect(migrate(withResume(r)).resume).toEqual(r);
  });

  it("년월·날짜 형식이 틀리면 거부", () => {
    expect(() => migrate(withResume({ schools: [{ id: "s", start: "2019-13" }] }))).toThrow();
    expect(() => migrate(withResume({ certs: [{ id: "c", name: "x", date: "2025-6-1" }] }))).toThrow();
  });

  it("줄 수·글자 수 제한", () => {
    const many = Array.from({ length: RESUME_LIMITS.certs + 1 }, (_, i) => ({ id: `c${i}`, name: "x" }));
    expect(() => migrate(withResume({ certs: many }))).toThrow();
    expect(() => migrate(withResume({ courses: [{ id: "k", name: "x", content: "가".repeat(501) }] }))).toThrow();
  });

  it("백업 내보내기 → 가져오기 왕복", () => {
    const d = withResume(sample);
    expect(parseBackup(serializeBackup(d)).resume).toEqual(sample);
  });
});

describe("입사지원 정보 병합", () => {
  it("한쪽에만 있으면 그대로 (가져오기·첫 로그인에서 사라지지 않음)", () => {
    expect(mergeUserData(withResume(), withResume(sample)).resume).toEqual(sample);
    expect(mergeUserData(withResume(sample), withResume()).resume).toEqual(sample);
    expect(mergeUserData(withResume(), withResume()).resume).toBeUndefined();
  });

  it("같은 줄(id)은 기존 것, 없는 줄만 뒤에 추가", () => {
    const incoming: Resume = {
      certs: [
        { id: "c1", name: "바뀐 이름" },
        { id: "c2", name: "컴퓨터활용능력 1급" },
      ],
      careers: [{ id: "w2", org: "OO재단" }],
    };
    const merged = mergeResume(sample, incoming)!;
    expect(merged.certs?.map((c) => c.name)).toEqual(["정보처리기사", "컴퓨터활용능력 1급"]);
    expect(merged.careers?.map((c) => c.id)).toEqual(["w1", "w2"]);
    expect(merged.schools).toEqual(sample.schools);
  });

  it("합친 뒤에도 줄 수 제한", () => {
    const rows = (p: string) => Array.from({ length: RESUME_LIMITS.schools }, (_, i) => ({ id: `${p}${i}` }));
    expect(mergeResume({ schools: rows("a") }, { schools: rows("b") })?.schools).toHaveLength(RESUME_LIMITS.schools);
  });

  it("비었는지·줄 수", () => {
    expect(isEmptyResume(undefined)).toBe(true);
    expect(isEmptyResume({ certs: [] })).toBe(true);
    expect(isEmptyResume(sample)).toBe(false);
    expect(resumeRowCount(sample)).toBe(6);
    expect(capResume({ certs: [] })).toEqual({});
  });
});

describe("기간 계산", () => {
  it("근무 개월 수: 끝 날짜 포함, 꽉 찬 달만", () => {
    expect(fullMonths("2024-03-01", "2025-02-28")).toBe(12);
    expect(fullMonths("2024-07-01", "2024-12-31")).toBe(6);
    expect(fullMonths("2024-03-15", "2024-04-13")).toBe(0);
    expect(fullMonths("2024-03-15", "2024-04-14")).toBe(1);
  });

  it("일수 · 년월 개월 수 · 표시", () => {
    expect(daysInclusive("2024-07-01", "2024-12-31")).toBe(184);
    expect(monthSpan("2021-03", "2021-12")).toBe(10);
    expect(monthsLabel(15)).toBe("1년 3개월");
    expect(monthsLabel(24)).toBe("2년");
    expect(monthsLabel(5)).toBe("5개월");
  });
});

describe("자격사항 추천", () => {
  const presets = mergeCertPresets(
    qnetPresets([
      { name: "정보처리기사", professional: false },
      { name: "가스기사", professional: false },
      { name: "공인노무사", professional: true },
      { name: "사회조사분석사2급", professional: false },
    ]),
  );

  it("Q-net 종목을 더하되 같은 이름(공백 무시)은 기본 추천을 남긴다", () => {
    expect(presets.length).toBe(CERT_PRESETS.length + 1);
    expect(presets.find((p) => p.name === "가스기사")).toEqual({ name: "가스기사", kind: "국가기술자격", issuer: "한국산업인력공단" });
  });

  it("고른 자격 구분의 자격만, 앞에서 일치하는 이름 먼저", () => {
    const names = suggestCertNames(presets, "국가기술자격", "정보").map((p) => p.name);
    expect(names.slice(0, 4)).toEqual(["정보보안기사", "정보처리기사", "정보통신기사", "정보처리산업기사"]);
    expect(suggestCertNames(presets, "국가공인민간자격", "정보")).toEqual([]);
    expect(suggestCertNames(presets, "국가공인민간자격", "sqld").map((p) => p.name)).toEqual(["SQL 개발자(SQLD)"]);
    // 구분이 없으면 전부, 기타는 구분 없는 자격
    expect(suggestCertNames(presets, undefined, "한국사").map((p) => p.name)).toEqual(["한국사능력검정시험"]);
    expect(suggestCertNames(presets, "기타", "").map((p) => p.name)).toEqual(["한국사능력검정시험"]);
  });

  it("발급기관: 자격증명에서 아는 기관 먼저, 그다음 구분별 기관", () => {
    expect(suggestCertIssuers(presets, "국가기술자격", "정보통신기사").slice(0, 2)).toEqual(["한국방송통신전파진흥원", "한국산업인력공단"]);
    expect(suggestCertIssuers(presets, "국가공인민간자격", "")[0]).toBe("한국데이터산업진흥원");
    expect(suggestCertIssuers(presets, undefined, "").length).toBeGreaterThan(10);
  });
});

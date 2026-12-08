import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dataqItemId, parseDataqRows, parseHanguksaRows, parseIcqaNetwork, parseKaitLinux, parseShortRange } from "@/lib/sources/cert-parse";

const fixture = (f: string) => readFileSync(join(__dirname, "fixtures", f), "utf8");

describe("parseShortRange (연도 없는 날짜)", () => {
  it("회차 연도 적용, 범위", () => {
    expect(parseShortRange("01.26.(월) ~ 02.06.(금)", 2026)).toEqual({ start: "2026-01-26", end: "2026-02-06" });
  });
  it("명시 연도 '25 / 12월→1월 넘어가기", () => {
    expect(parseShortRange("'25.12.08.(월) ~ 12.17.(수)", 2026)).toEqual({ start: "2025-12-08", end: "2025-12-17" });
    expect(parseShortRange("01.08.(금)", 2026, "2026-12-19")).toEqual({ start: "2027-01-08", end: "2027-01-08" });
  });
  it("날짜가 아니면 null", () => {
    expect(parseShortRange("시험종료 즉시", 2026)).toBeNull();
  });
});

describe("KAIT 리눅스마스터 (실제 페이지 저장본)", () => {
  const items = parseKaitLinux(fixture("kait-linux.html"));
  it("1급 2회차 + 2급 4회차", () => {
    expect(items.filter((s) => s.category === "리눅스마스터 1급")).toHaveLength(2);
    expect(items.filter((s) => s.category === "리눅스마스터 2급")).toHaveLength(4);
  });
  it("rowspan 풀기: 1급 2601회 1차·2차", () => {
    const s = items.find((x) => x.key === "cert:linux-1:2601")!;
    expect(s.dates).toEqual({
      writtenRegistration: [{ start: "2026-01-26", end: "2026-02-06" }],
      writtenExam: [{ start: "2026-03-14", end: "2026-03-14" }],
      writtenResult: [{ start: "2026-04-03", end: "2026-04-03" }],
      practicalRegistration: [{ start: "2026-04-06", end: "2026-04-17" }],
      practicalExam: [{ start: "2026-05-09", end: "2026-05-09" }],
      finalResult: [{ start: "2026-05-29", end: "2026-05-29" }],
    });
    expect(s).toMatchObject({ source: "cert", provider: "kait", name: "리눅스마스터 1급 · 2601회" });
  });
  it("2급 1차 시험일자 범위, '시험종료 즉시'는 발표일 없음", () => {
    const s = items.find((x) => x.key === "cert:linux-2:2601")!;
    expect(s.dates.writtenExam).toEqual([{ start: "2026-01-27", end: "2026-02-05" }]);
    expect(s.dates.writtenResult).toBeUndefined();
  });
});

describe("ICQA 네트워크관리사 (실제 페이지 저장본)", () => {
  const items = parseIcqaNetwork(fixture("icqa-network.html"));
  it("등급·회수별로 필기+실기 묶음", () => {
    const s = items.find((x) => x.key === "cert:network-1:2026-01")!;
    expect(s.name).toBe("네트워크관리사 1급 · 2026년 제1회");
    expect(s.dates.writtenRegistration).toEqual([{ start: "2026-03-10", end: "2026-03-13" }]);
    expect(s.dates.writtenExam).toEqual([{ start: "2026-04-19", end: "2026-04-19" }]);
    expect(s.dates.practicalExam).toEqual([{ start: "2026-05-31", end: "2026-05-31" }]);
    expect(s.dates.finalResult).toEqual([{ start: "2026-06-09", end: "2026-06-09" }]);
  });
  it("2급도 있음", () => {
    expect(items.filter((s) => s.category === "네트워크관리사 2급").length).toBeGreaterThanOrEqual(3);
  });
});

describe("공공데이터포털 행", () => {
  it("한국사: 단일 시험, 취소좌석 접수는 추가 접수", () => {
    const [s] = parseHanguksaRows([
      {
        제목: "제78회 한국사능력검정시험",
        시험연도: 2027,
        회차: 78,
        "원서접수일시(from)": "2027-01-06 10:00",
        "원서접수일시(to)": "2027-01-13 18:00",
        "취소좌석접수일시(from)": "2027-01-27 10:00",
        "취소좌석접수일시(to)": "2027-01-29 18:00",
        시험일시: "2027-02-14 10:00",
        합격자발표: "2027-02-27",
      },
    ]);
    expect(s).toMatchObject({ key: "cert:hanguksa:78", singleStage: true, provider: "hanguksa" });
    expect(s.dates.writtenRegistration).toEqual([{ start: "2027-01-06", end: "2027-01-13" }]);
    expect(s.dates.writtenAdditionalRegistration).toEqual([{ start: "2027-01-27", end: "2027-01-29" }]);
    expect(s.dates.finalResult).toEqual([{ start: "2027-02-27", end: "2027-02-27" }]);
    expect(s.credit).toMatch(/공공누리 제4유형/);
  });

  it("데이터자격검정: 종목 판별", () => {
    expect(dataqItemId("데이터분석 준전문가(ADsP)")).toBe("adsp");
    expect(dataqItemId("데이터분석 전문가")).toBe("adp");
    expect(dataqItemId("SQL개발자")).toBe("sqld");
    expect(dataqItemId("SQL 전문가")).toBe("sqlp");
    expect(dataqItemId("데이터아키텍처 준전문가")).toBe("dasp");
    expect(dataqItemId("빅데이터분석기사")).toBe("bigdata");
    expect(dataqItemId("기타")).toBeNull();
  });

  it("데이터자격검정 (실제 형식): 필기·실기 별도 행을 한 회차로, 실기 없는 종목은 단일", () => {
    const items = parseDataqRows([
      { 순번: 940, 시험구분: "일반검정", 시험명: "데이터 분석 전문가(ADP)", 시험유형: "필기", 회차: 37, 시험일: "2026-08-22", 접수시작일: "2026-07-20", 접수마감일: "2026-07-24", 합격자발표일: "2026-09-11" },
      { 순번: 944, 시험구분: "일반검정", 시험명: "데이터 분석 전문가(ADP)-실기", 시험유형: "실기", 회차: 37, 시험일: "2026-10-17", 접수시작일: "2026-09-14", 접수마감일: "2026-09-18", 합격자발표일: "2026-11-13" },
      { 순번: 945, 시험구분: "일반검정", 시험명: "데이터분석 준전문가(ADsP)", 시험유형: "필기", 회차: 51, 시험일: "2026-10-31", 접수시작일: "2026-09-28", 접수마감일: "2026-10-02", 합격자발표일: "2026-11-20" },
      { 순번: 2, 시험구분: "일반검정", 시험명: "DAP(국가공인 데이터아키텍처 전문가)", 시험유형: "필기", 회차: 1, 시험일: "2006-03-25", 접수시작일: "2005-12-26", 접수마감일: "2006-01-25", 합격자발표일: "2006-04-25" },
    ]);
    const adp = items.find((s) => s.key === "cert:adp:37")!;
    expect(adp).toMatchObject({ singleStage: false, name: "데이터분석 전문가(ADP) · 제37회" });
    expect(adp.dates.writtenExam?.[0].start).toBe("2026-08-22");
    expect(adp.dates.writtenResult?.[0].start).toBe("2026-09-11");
    expect(adp.dates.practicalRegistration).toEqual([{ start: "2026-09-14", end: "2026-09-18" }]);
    expect(adp.dates.finalResult?.[0].start).toBe("2026-11-13");
    const adsp = items.find((s) => s.key === "cert:adsp:51")!;
    expect(adsp.singleStage).toBe(true);
    expect(adsp.dates.finalResult?.[0].start).toBe("2026-11-20");
    expect(items.find((s) => s.key === "cert:dap:1")?.category).toBe("데이터아키텍처 전문가(DAP)");
  });
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { examTitleParts, examToUserEvents, scheduleKeyOf } from "@/lib/calendar/to-events";
import { examTargets } from "@/lib/plan";
import { parseFlex, parseHsk, parseJlpt, parseTeps } from "@/lib/sources/lang-parse";
import { parseToeicSchedule, parseYbmSchedule } from "@/lib/sources/toeic-parse";

const fixture = (f: string) => readFileSync(join(__dirname, "fixtures", f), "utf8");

describe("TEPS (두 자리 연도)", () => {
  const items = parseTeps(fixture("teps-2027.html"));
  it("2027년 21회차, 접수·추가접수·성적발표", () => {
    expect(items).toHaveLength(21);
    const s = items.find((x) => x.key === "lang:teps:414")!;
    expect(s).toMatchObject({ name: "제414회 TEPS", source: "lang", provider: "teps", examTime: "14:20" });
    expect(s.dates).toEqual({
      exam: [{ start: "2027-01-09", end: "2027-01-09" }],
      registration: [{ start: "2026-11-23", end: "2026-12-20" }],
      additionalRegistration: [{ start: "2026-12-23", end: "2027-01-05" }],
      scoreRelease: [{ start: "2027-01-15", end: "2027-01-15" }],
    });
  });
});

describe("HSK IBT (표 제목의 연도, 앞뒤 해 넘어가기)", () => {
  const items = parseHsk(fixture("hsk-ibt.html"));
  it("2026년 12월 1건 + 2027년 1~6급 12건 + 7~9급 2건", () => {
    expect(items.filter((s) => s.key.startsWith("lang:hsk:16:2026"))).toHaveLength(1);
    expect(items.filter((s) => s.key.startsWith("lang:hsk:16:2027"))).toHaveLength(12);
    expect(items.filter((s) => s.key.startsWith("lang:hsk:79:"))).toHaveLength(2);
  });
  it("1월 시험의 접수는 전년도 (연도가 적힌 경우)", () => {
    const s = items.find((x) => x.key === "lang:hsk:16:2027-01-09")!;
    expect(s.dates.registration).toEqual([{ start: "2026-11-25", end: "2026-12-30" }]);
    expect(s.dates.scoreRelease).toEqual([{ start: "2027-01-25", end: "2027-01-25" }]);
  });
  it("괄호 빠진 칸·붙여 쓴 날짜(3월4일)도 읽음", () => {
    const s = items.find((x) => x.key === "lang:hsk:16:2027-03-14")!;
    expect(s.dates.registration).toEqual([{ start: "2027-01-28", end: "2027-03-04" }]);
  });
});

describe("JLPT 첫 화면 (이번 회차만)", () => {
  it("2026년 제2회: 일반·추가접수, 시험일. '1월 말' 성적발표는 날짜가 아니라 없음", () => {
    const [s] = parseJlpt(fixture("jlpt-main.html"));
    expect(s.key).toBe("lang:jlpt:2026-2");
    expect(s.dates).toEqual({
      exam: [{ start: "2026-12-06", end: "2026-12-06" }],
      registration: [{ start: "2026-09-01", end: "2026-09-20" }],
      additionalRegistration: [{ start: "2026-09-28", end: "2026-10-04" }],
    });
  });
});

describe("FLEX 첫 화면", () => {
  it("2026년 1·2회차", () => {
    const items = parseFlex(fixture("flex-home.html"));
    expect(items.map((s) => s.key)).toEqual(["lang:flex:2026-1", "lang:flex:2026-2"]);
    expect(items[1].dates).toEqual({ exam: [{ start: "2026-11-08", end: "2026-11-08" }], registration: [{ start: "2026-10-08", end: "2026-10-14" }] });
  });
});

describe("YBM 공통 표 (TOEIC·JPT·TOEIC Speaking)", () => {
  it("TOEIC은 예전 키·이름 그대로 (저장된 일정과 호환)", () => {
    const s = parseToeicSchedule(fixture("toeic-schedule.html")).items[0];
    expect(s.key).toMatch(/^toeic:\d{4}-\d{2}-\d{2}$/);
    expect(s).toMatchObject({ source: "toeic", category: "TOEIC 정기시험" });
    expect(s.name).toMatch(/^제\d+회 TOEIC$/);
  });
  it("JPT는 lang 키로 (같은 날 TOEIC과 겹치지 않게)", () => {
    const { items } = parseYbmSchedule(fixture("ybm-jpt.html"), { keyPrefix: "lang:jpt", source: "lang", testName: "JPT", category: "JPT 정기시험", provider: "jpt" });
    expect(items[0]).toMatchObject({ key: "lang:jpt:2026-12-20", name: "제416회 JPT", source: "lang", provider: "jpt" });
    expect(items[0].dates.additionalRegistration).toEqual([{ start: "2026-12-15", end: "2026-12-17" }]);
  });
  it("TOEIC Speaking: 회차 열 없음, 라벨 없는 접수기간, 같은 날 같은 줄은 하나로", () => {
    const { items } = parseYbmSchedule(fixture("ybm-toeic-speaking.html"), { keyPrefix: "lang:toeic-speaking", source: "lang", testName: "TOEIC Speaking", category: "TOEIC Speaking" });
    const keys = items.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(items[0]).toMatchObject({ key: "lang:toeic-speaking:2026-11-28", name: "TOEIC Speaking 11.28" });
    expect(items[0].dates.registration).toEqual([{ start: "2026-10-26", end: "2026-11-25" }]);
  });
});

describe("어학 회차 → 달력·연간 계획", () => {
  const teps = parseTeps(fixture("teps-2027.html"))[0];
  it("달력 제목 [TEPS] 제414회, 이벤트 묶음은 어학(toeic)", () => {
    expect(examTitleParts(teps)).toEqual({ prefix: "[TEPS]", shortName: "제414회" });
    const events = examToUserEvents(teps, ["registration", "exam"]);
    expect(events.map((e) => e.title)).toEqual(["[TEPS] 제414회 · 접수", "[TEPS] 제414회 · 시험일"]);
    expect(events.every((e) => e.source === "toeic")).toBe(true);
    expect(scheduleKeyOf(events[0].sourceKey!)).toBe("lang:teps:414");
  });
  it("연간 계획 목표: TEPS 제414회 응시", () => {
    expect(examTargets(teps, ["exam"])).toEqual([{ key: "lang:teps:414", text: "TEPS 제414회 응시", date: "2027-01-09", source: "toeic" }]);
  });
  it("HSK 제목은 시험명 중복 없이", () => {
    const hsk = parseHsk(fixture("hsk-ibt.html"))[0];
    expect(examTitleParts(hsk)).toEqual({ prefix: "[HSK]", shortName: "IBT 1~6급 12.13" });
  });
});

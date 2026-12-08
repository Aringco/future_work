import { describe, expect, it } from "vitest";
import {
  addDays,
  dDayLabel,
  diffDays,
  formatRange,
  formatYmdKo,
  isWithin,
  isYmd,
  monthKey,
  overlapsMonth,
  parseYmd,
  timeKST,
  todayKST,
} from "@/lib/date";

describe("parseYmd", () => {
  it.each([
    [20260130, "2026-01-30"],
    ["20260130", "2026-01-30"],
    ["2026-01-30", "2026-01-30"],
    ["2026.01.30", "2026-01-30"],
    ["2026. 1. 3.", "2026-01-03"],
    ["2026/1/3", "2026-01-03"],
    ["2026.12.13 (일) 09:20", "2026-12-13"],
    ["  2026.10.12\t\t(월)\n10:00", "2026-10-12"],
  ])("%j → %s", (input, expected) => {
    expect(parseYmd(input)).toBe(expected);
  });

  it.each([null, undefined, "", "XXXXXXXX", "2026-13-01", "2026-02-30", "20250229", "abc", 2026])("%j → null", (input) => {
    expect(parseYmd(input)).toBeNull();
  });

  it("윤년 2월 29일은 허용", () => {
    expect(parseYmd("20280229")).toBe("2028-02-29");
  });
});

describe("KST", () => {
  it("UTC 15:00 이후는 KST 다음 날", () => {
    expect(todayKST(new Date("2026-12-31T14:59:59Z"))).toBe("2026-12-31");
    expect(todayKST(new Date("2026-12-31T15:00:00Z"))).toBe("2027-01-01");
  });
  it("timeKST는 HH:mm", () => {
    expect(timeKST(new Date("2026-01-01T00:05:00Z"))).toBe("09:05");
  });
});

describe("날짜 계산", () => {
  it("addDays: 월말·연말·윤년 경계", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("diffDays", () => {
    expect(diffDays("2026-12-08", "2026-12-21")).toBe(13);
    expect(diffDays("2026-12-08", "2026-12-08")).toBe(0);
    expect(diffDays("2026-12-08", "2026-11-20")).toBe(-18);
  });
  it("dDayLabel", () => {
    expect(dDayLabel("2026-12-11", "2026-12-08")).toBe("D-3");
    expect(dDayLabel("2026-12-08", "2026-12-08")).toBe("D-day");
    expect(dDayLabel("2026-12-07", "2026-12-08")).toBe("마감");
    expect(dDayLabel("2026-12-07", "2026-12-08", "종료")).toBe("종료");
  });
  it("isWithin은 양 끝 포함", () => {
    const r = { start: "2026-12-02", end: "2026-12-10" };
    expect(isWithin("2026-12-02", r)).toBe(true);
    expect(isWithin("2026-12-10", r)).toBe(true);
    expect(isWithin("2026-12-11", r)).toBe(false);
  });
  it("monthKey / overlapsMonth", () => {
    expect(monthKey("2026-12-08")).toBe("2026-12");
    expect(overlapsMonth({ start: "2026-11-25", end: "2026-12-02" }, "2026-12")).toBe(true);
    expect(overlapsMonth({ start: "2026-11-25", end: "2026-11-30" }, "2026-12")).toBe(false);
    expect(overlapsMonth({ start: "2026-02-28", end: "2026-02-28" }, "2026-02")).toBe(true);
  });
});

describe("포맷", () => {
  it("formatYmdKo", () => {
    expect(formatYmdKo("2026-12-13")).toBe("2026.12.13 (일)");
  });
  it("formatRange", () => {
    expect(formatRange({ start: "2026-12-02", end: "2026-12-10" })).toBe("12.02~12.10");
    expect(formatRange({ start: "2026-12-13", end: "2026-12-13" })).toBe("12.13");
  });
  it("isYmd", () => {
    expect(isYmd("2026-12-13")).toBe(true);
    expect(isYmd("2026-12-32")).toBe(false);
    expect(isYmd("20261213")).toBe(false);
  });
});

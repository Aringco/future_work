import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lastDate, scheduleStatus } from "@/lib/exam-kinds";
import { groupQnetRows, parseQnetRows } from "@/lib/sources/qnet-parse";

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", name), "utf8");

describe("기사·산업기사 (qnet-e.json, 원본 7행)", () => {
  const rows = parseQnetRows(fixture("qnet-e.json"));
  const items = groupQnetRows(rows, { keyPrefix: "qnet:E", mode: "grade", category: "기사·산업기사" });

  it("7행 → 3개 회차", () => {
    expect(rows).toHaveLength(7);
    expect(items.map((s) => s.name)).toEqual(["기사,산업기사(2026년도 제1회)", "기사,산업기사(2026년도 제2회)", "기사,산업기사(2026년도 제3회)"]);
  });

  it("제1회: 정기 접수 + 빈자리 추가접수 분리, 숫자 날짜 변환", () => {
    const r1 = items[0];
    expect(r1.key).toBe("qnet:E:기사,산업기사(2026년도 제1회)");
    expect(r1.category).toBe("기사·산업기사");
    expect(r1.dates.writtenRegistration).toEqual([{ start: "2026-01-12", end: "2026-01-15" }]);
    expect(r1.dates.writtenAdditionalRegistration).toEqual([{ start: "2026-01-24", end: "2026-01-25" }]);
    expect(r1.dates.writtenExam).toEqual([{ start: "2026-01-30", end: "2026-01-30" }]);
    expect(r1.dates.writtenResult).toEqual([{ start: "2026-03-11", end: "2026-03-11" }]);
    expect(r1.dates.practicalRegistration).toEqual([{ start: "2026-03-23", end: "2026-03-26" }]);
    expect(r1.dates.practicalAdditionalRegistration).toEqual([{ start: "2026-04-12", end: "2026-04-13" }]);
    expect(r1.dates.practicalExam).toEqual([{ start: "2026-04-18", end: "2026-05-06" }]);
    expect(r1.dates.finalResult).toEqual([{ start: "2026-06-05", end: "2026-06-05" }]);
  });

  it("제3회: 필기 접수가 같은 행은 추가접수로 중복되지 않고, 실기 추가접수는 2건", () => {
    const r3 = items[2];
    expect(r3.dates.writtenRegistration).toEqual([{ start: "2026-07-20", end: "2026-07-23" }]);
    expect(r3.dates.writtenAdditionalRegistration).toEqual([{ start: "2026-08-01", end: "2026-08-02" }]);
    expect(r3.dates.practicalRegistration).toEqual([{ start: "2026-09-21", end: "2026-09-23" }]);
    expect(r3.dates.practicalAdditionalRegistration).toEqual([
      { start: "2026-09-28", end: "2026-09-28" },
      { start: "2026-10-18", end: "2026-10-19" },
    ]);
  });
});

describe("기능사 (qnet-c.json): XXXXXXXX 처리", () => {
  const items = groupQnetRows(parseQnetRows(fixture("qnet-c.json")), { keyPrefix: "qnet:C", mode: "grade" });
  it("필기 일정이 없는 '필기면제검정'은 필기 kind를 생략", () => {
    const s = items.find((x) => x.name.includes("필기면제"));
    expect(s).toBeDefined();
    expect(s!.dates.writtenRegistration).toBeUndefined();
    expect(s!.dates.writtenExam).toBeUndefined();
    expect(s!.dates.practicalExam).toEqual([{ start: "2026-06-13", end: "2026-06-24" }]);
  });
  it("모든 날짜가 유효한 YYYY-MM-DD", () => {
    for (const s of items) for (const rs of Object.values(s.dates)) for (const r of rs ?? []) expect(r.start <= r.end && /^\d{4}-\d{2}-\d{2}$/.test(r.start)).toBe(true);
  });
});

describe("종목별 (qnet-jm.json)", () => {
  const items = groupQnetRows(parseQnetRows(fixture("qnet-jm.json")), { keyPrefix: "qnet:jm1320", mode: "jm" });
  it("이름·분류·기간형 필드", () => {
    expect(items).toHaveLength(3);
    const r1 = items[0];
    expect(r1.name).toBe("정보처리기사 · 2026년 정기 기사 1회");
    expect(r1.category).toBe("정보처리기사");
    expect(r1.key).toBe("qnet:jm1320:2026년 정기 기사 1회");
    expect(r1.dates.writtenExam).toEqual([{ start: "2026-01-30", end: "2026-03-03" }]);
    expect(r1.dates.finalResult).toEqual([{ start: "2026-06-12", end: "2026-08-11" }]);
  });
});

describe("응답 정규화", () => {
  const wrap = (items: unknown) => JSON.stringify({ response: { header: { resultCode: "00", resultMsg: "NORMAL SERVICE." }, body: { items } } });
  it("item이 단일 객체면 배열로", () => {
    expect(parseQnetRows(wrap({ item: { description: "x", docexamdt: 20260101 } }))).toHaveLength(1);
  });
  it("items가 빈 문자열이면 빈 배열", () => {
    expect(parseQnetRows(wrap(""))).toEqual([]);
  });
  it("resultCode가 00이 아니면 예외", () => {
    expect(() => parseQnetRows(JSON.stringify({ response: { header: { resultCode: "99", resultMsg: "ERR" } } }))).toThrow();
  });
});

describe("scheduleStatus", () => {
  const [r1] = groupQnetRows(parseQnetRows(fixture("qnet-e.json")), { keyPrefix: "qnet:E", mode: "grade" });
  it("접수 중 / 예정 / 종료", () => {
    expect(scheduleStatus(r1, "2026-01-13")).toEqual({ label: "필기 접수 중", tone: "green" });
    expect(scheduleStatus(r1, "2026-01-01")?.label).toBe("필기 접수 예정");
    expect(scheduleStatus(r1, "2026-02-15")?.label).toBe("실기 접수 예정");
    expect(scheduleStatus(r1, "2026-12-08")).toEqual({ label: "종료", tone: "neutral" });
    expect(lastDate(r1)).toBe("2026-06-05");
  });
});

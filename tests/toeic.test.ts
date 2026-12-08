import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isParseHealthy, parseToeicSchedule } from "@/lib/sources/toeic-parse";

const html = readFileSync(join(__dirname, "fixtures", "toeic-schedule.html"), "utf8");

describe("parseToeicSchedule (실제 페이지 픽스처)", () => {
  const r = parseToeicSchedule(html);

  it("29개 회차를 모두 읽는다", () => {
    expect(r.totalRows).toBe(29);
    expect(r.failedRows).toBe(0);
    expect(r.items).toHaveLength(29);
    expect(isParseHealthy(r)).toBe(true);
  });

  it("제584회: 시험일·시간·성적발표·정기접수·특별추가", () => {
    const s = r.items.find((x) => x.name === "제584회 TOEIC")!;
    expect(s.key).toBe("toeic:2026-11-29");
    expect(s.examTime).toBe("09:20");
    expect(s.dates.exam).toEqual([{ start: "2026-11-29", end: "2026-11-29" }]);
    expect(s.dates.scoreRelease).toEqual([{ start: "2026-12-08", end: "2026-12-08" }]);
    expect(s.dates.registration).toEqual([{ start: "2026-10-12", end: "2026-11-16" }]);
    expect(s.dates.additionalRegistration).toEqual([{ start: "2026-11-18", end: "2026-11-26" }]);
  });

  it("시험일 순 정렬, 키 중복 없음", () => {
    const keys = r.items.map((x) => x.key);
    expect([...keys].sort()).toEqual(keys);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("모든 회차에 정기접수가 있다", () => {
    expect(r.items.every((x) => x.dates.registration?.length === 1)).toBe(true);
  });
});

describe("깨진 입력", () => {
  it("표가 없으면 0건 → 비정상", () => {
    const r = parseToeicSchedule("<html><body><p>점검 중</p></body></html>");
    expect(r.items).toEqual([]);
    expect(isParseHealthy(r)).toBe(false);
  });

  it("날짜를 못 읽는 행이 절반 이상이면 비정상", () => {
    const broken = `<table><thead><tr><th>회차</th><th>시험일시</th><th>성적발표일시</th><th>접수기간</th></tr></thead><tbody>
      <tr><td>제1회</td><td>미정</td><td>-</td><td>-</td></tr>
      <tr><td>제2회</td><td>미정</td><td>-</td><td>-</td></tr>
      <tr><td>제3회</td><td>2027.01.10</td><td>2027.01.20</td><td>정기접수 : 2026.12.01~2026.12.20</td></tr></tbody></table>`;
    const r = parseToeicSchedule(broken);
    expect(r.items).toHaveLength(1);
    expect(r.failedRows).toBe(2);
    expect(isParseHealthy(r)).toBe(false);
  });

  it("열 순서가 바뀌어도 헤더 텍스트로 찾는다", () => {
    const swapped = `<table><thead><tr><th>시험일시</th><th>회차</th><th>접수기간</th><th>성적발표일시</th></tr></thead><tbody>
      <tr><td>2027.01.10 (일) 09:20</td><td>제590회</td><td>정기접수 : 2026.12.01 (화) 10:00~2026.12.20 (일) 10:00</td><td>2027.01.20</td></tr></tbody></table>`;
    const [s] = parseToeicSchedule(swapped).items;
    expect(s.name).toBe("제590회 TOEIC");
    expect(s.dates.exam?.[0].start).toBe("2027-01-10");
    expect(s.dates.registration).toEqual([{ start: "2026-12-01", end: "2026-12-20" }]);
    expect(s.dates.scoreRelease?.[0].start).toBe("2027-01-20");
    expect(s.dates.additionalRegistration).toBeUndefined();
  });
});

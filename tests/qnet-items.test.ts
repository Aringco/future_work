import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeJmCd, parseQnetItems, searchQnetItems } from "@/lib/sources/qnet-items-parse";
import { groupQnetRows, parseQnetRows } from "@/lib/sources/qnet-parse";

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", name), "utf8");

describe("Q-net 종목 목록 (qnet-jm-items.json)", () => {
  const items = parseQnetItems(fixture("qnet-jm-items.json"));

  it("숫자·문자열 jmcd를 4자리 문자열로 정규화", () => {
    expect(normalizeJmCd(1320)).toBe("1320");
    expect(normalizeJmCd("0752")).toBe("0752");
    expect(normalizeJmCd(80)).toBe("0080");
    expect(items.find((i) => i.name === "가스기술사")?.jmCd).toBe("0752");
    expect(items.find((i) => i.name === "정보처리기사")).toMatchObject({ jmCd: "1320", series: "기사", professional: false });
  });

  it("국가전문자격 표시", () => {
    expect(items.find((i) => i.name === "공인중개사")?.professional).toBe(true);
  });

  it("이름 검색: 공백 무시, 앞부분 일치 우선", () => {
    expect(searchQnetItems(items, "정보 처리").map((i) => i.name)).toEqual(["정보처리기사", "정보처리산업기사"]);
    expect(searchQnetItems(items, "기사").length).toBeGreaterThan(2);
    expect(searchQnetItems(items, "빅데이터")).toEqual([]);
    expect(searchQnetItems(items, "  ")).toEqual([]);
  });
});

describe("국가전문자격 종목별 일정 (qnet-jm-pro.json, item이 객체 1건)", () => {
  it("1행 → 회차 1개, 필기·실기 같은 날", () => {
    const rows = parseQnetRows(fixture("qnet-jm-pro.json"));
    expect(rows).toHaveLength(1);
    const [s] = groupQnetRows(rows, { keyPrefix: "qnet:jm9630", mode: "jm" });
    expect(s.category).toBe("공인중개사");
    expect(s.dates.writtenExam?.[0].start).toBe(s.dates.practicalExam?.[0].start);
  });
});

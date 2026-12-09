import { describe, expect, it } from "vitest";
import kcaJson from "../data/kca-schedule.json";
import { CERT_ITEMS } from "@/config/certs";
import { certIdOf } from "@/lib/sources/cert-parse";
import { buildKcaSchedules } from "@/lib/sources/kca-parse";

const items = buildKcaSchedules(kcaJson);
const byId = (id: string) => items.filter((s) => certIdOf(s) === id);
const ORDER = ["writtenRegistration", "writtenExam", "writtenResult", "practicalRegistration", "practicalExam", "finalResult"] as const;

describe("KCA 일정 데이터 (data/kca-schedule.json)", () => {
  it("모든 KCA 종목에 회차가 있고, 키가 겹치지 않는다", () => {
    const ids = CERT_ITEMS.filter((c) => c.provider === "kca").map((c) => c.id);
    expect(ids.length).toBe(15);
    for (const id of ids) expect(byId(id).length, id).toBeGreaterThan(0);
    expect(new Set(items.map((s) => s.key)).size).toBe(items.length);
  });

  it("날짜는 모두 그해 안이고, 접수 → 시험 → 발표 순서", () => {
    for (const s of items) {
      const starts = ORDER.map((k) => s.dates[k]?.[0]?.start).filter(Boolean) as string[];
      expect(
        starts.every((d) => d.startsWith(`${kcaJson.year}-`)),
        s.key,
      ).toBe(true);
      // 기술사의 응시자격 서류·면접 접수는 필기 발표 전후로 겹칠 수 있어 접수 시작만 비교하지 않는다
      expect(s.dates.writtenRegistration![0].end < s.dates.writtenExam![0].start, s.key).toBe(true);
      expect(s.dates.writtenExam![0].end <= s.dates.writtenResult![0].start, s.key).toBe(true);
      expect(s.dates.practicalRegistration![0].end < s.dates.practicalExam![0].start, s.key).toBe(true);
      expect(s.dates.practicalExam![0].end < s.dates.finalResult![0].start, s.key).toBe(true);
    }
  });

  it("공고 표대로: 정보통신기사는 1·2·4회, 실기는 분야별 날짜", () => {
    const ict = byId("kca-ict-e");
    expect(ict.map((s) => s.key)).toEqual(["cert:kca-ict-e:2701", "cert:kca-ict-e:2702", "cert:kca-ict-e:2704"]);
    expect(ict[0].name).toBe("정보통신기사 · 2027년 제1회");
    expect(ict[0].dates.writtenRegistration).toEqual([{ start: "2027-01-25", end: "2027-01-28" }]);
    expect(ict[0].dates.practicalExam).toEqual([{ start: "2027-04-10", end: "2027-04-25" }]);
    // 전파전자통신 분야는 1회 실기가 더 이르다
    expect(byId("kca-rec-e")[0].dates.practicalExam).toEqual([{ start: "2027-03-27", end: "2027-03-28" }]);
    // 2회는 정보보안·정보통신·무선설비(기능사 제외)와 전파전자통신기능사만
    expect(byId("kca-bc-e").map((s) => s.key.split(":")[2])).toEqual(["2701", "2704"]);
    expect(byId("kca-radio-c").map((s) => s.key.split(":")[2])).toEqual(["2701"]);
    expect(byId("kca-rec-c").map((s) => s.key.split(":")[2])).toEqual(["2701", "2702", "27S1", "2704"]);
    expect(byId("kca-ict-pe").map((s) => s.key.split(":")[2])).toEqual(["2701", "2702"]);
  });

  it("모르는 종목 id·같은 회차 중복은 오류", () => {
    const base = { updatedAt: "2026-12-09", year: 2027, source: "https://www.cq.or.kr/" };
    const round = { code: "2701", label: "제1회", dates: { writtenExam: ["2027-02-10"] } };
    expect(() => buildKcaSchedules({ ...base, rounds: [{ ...round, ids: ["kca-nope"] }] })).toThrow(/모르는 종목/);
    expect(() =>
      buildKcaSchedules({
        ...base,
        rounds: [
          { ...round, ids: ["kca-ict-e"] },
          { ...round, ids: ["kca-ict-e"] },
        ],
      }),
    ).toThrow(/중복/);
  });
});

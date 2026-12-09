import { describe, expect, it } from "vitest";
import { certFunnel, deriveGroups, eventsAfterStop, jobFunnel, langBest, newRecord, pendingGroups, recordSummary, shareCounts, stoppedStage } from "@/lib/footprints";
import { isEmptyPlan } from "@/lib/plan";
import { mergeUserData, parseBackup, serializeBackup } from "@/lib/storage/backup";
import * as ops from "@/lib/storage/operations";
import { emptyUserData, MAX_RECORDS, migrate } from "@/lib/storage/schema";
import type { FootprintRecord, UserData, UserEvent } from "@/types/user-data";

const ts = "2026-12-01T00:00:00.000Z";
function ev(id: string, start: string, sourceKey: string | undefined, extra: Partial<UserEvent> = {}): UserEvent {
  return { id, title: `${id} 제목`, start, category: "etc", source: sourceKey ? "toeic" : "manual", ...(sourceKey ? { sourceKey } : {}), createdAt: ts, updatedAt: ts, ...extra };
}

// 토익 585회: 접수(기간) · 시험일 · 성적 발표
const toeic = [
  ev("t-reg", "2026-11-01", "toeic:2026-12-13:registration:0", { end: "2026-11-20", category: "registration", title: "[토익] 제585회 · 정기 접수" }),
  ev("t-exam", "2026-12-13", "toeic:2026-12-13:exam:0", { category: "exam", title: "[토익] 제585회 · 시험일" }),
  ev("t-score", "2026-12-22", "toeic:2026-12-13:scoreRelease:0", { category: "result", title: "[토익] 제585회 · 성적 발표" }),
];
// 채용: 접수 · 서류 · 필기 · 면접
const job = [
  ev("j-apply", "2026-12-01", "job:J1:apply", { end: "2026-12-05", category: "job", source: "job", title: "[채용] 가나공사 · 접수" }),
  ev("j-doc", "2026-12-10", "job:J1:document:2026-12-10", { category: "exam", source: "job", title: "[채용] 가나공사 · 서류전형" }),
  ev("j-written", "2026-12-20", "job:J1:written:2026-12-20", { category: "exam", source: "job", title: "[채용] 가나공사 · 필기·인성검사" }),
  ev("j-int", "2027-01-05", "job:J1:interview:2027-01-05", { category: "exam", source: "job", title: "[채용] 가나공사 · 면접" }),
];

function withTargets(events: UserEvent[]): UserData {
  return {
    ...emptyUserData(),
    events,
    plans: {
      "2026-12": {
        items: [],
        targets: [
          { key: "toeic:2026-12-13", text: "토익 제585회 응시", date: "2026-12-13", source: "toeic" },
          { key: "job:J1", text: "가나공사 지원 마감", date: "2026-12-05", source: "job" },
          { key: "job:J1", text: "가나공사 필기·인성검사", date: "2026-12-20", source: "job" },
        ],
      },
      "2027-01": { items: [], targets: [{ key: "job:J1", text: "가나공사 면접", date: "2027-01-05", source: "job" }] },
    },
  };
}

describe("일정 묶음과 관련 일정 삭제", () => {
  it("groupKeyOf: 시험 회차 · 채용공고 · 직접 입력", () => {
    expect(ops.groupKeyOf(toeic[0])).toBe("toeic:2026-12-13");
    expect(ops.groupKeyOf(job[2])).toBe("job:J1");
    expect(ops.groupKeyOf(ev("m1", "2026-12-01", undefined))).toBe("manual:m1");
    expect(ops.groupKeyOf({ id: "x", sourceKey: "qnet:E:기사(2026년도 제1회):writtenExam:0" })).toBe("qnet:E:기사(2026년도 제1회)");
  });

  it("relatedEvents → removeEvents: 토익 회차 일정 모두와 월 목표가 함께 사라짐", () => {
    const d = withTargets([...toeic, ...job]);
    const rel = ops.relatedEvents(d, "t-exam");
    expect(rel.map((e) => e.id)).toEqual(["t-reg", "t-exam", "t-score"]);
    const next = ops.removeEvents(d, rel.map((e) => e.id));
    expect(next.events.map((e) => e.id)).toEqual(job.map((e) => e.id));
    expect(next.plans["2026-12"].targets?.map((t) => t.text)).toEqual(["가나공사 지원 마감", "가나공사 필기·인성검사"]);
  });
});

describe("목표는 날짜가 맞는 일정에 연결 (pruneTargets)", () => {
  it("지금 형식의 데이터는 정리해도 아무것도 지우지 않음", () => {
    const d = withTargets([...toeic, ...job]);
    expect(ops.pruneTargets(d)).toBe(d);
  });

  it("토익 시험일 일정만 지우면 '응시' 목표만 사라지고 다른 목표는 남음", () => {
    const next = ops.removeEvent(withTargets([...toeic, ...job]), "t-exam");
    expect(next.plans["2026-12"].targets?.map((t) => t.text)).toEqual(["가나공사 지원 마감", "가나공사 필기·인성검사"]);
  });

  it("채용 면접 일정만 지우면 1월 목표만 사라지고, 목표만 있던 달은 통째로 지워짐", () => {
    const next = ops.removeEvent(withTargets([...toeic, ...job]), "j-int");
    expect(next.plans["2027-01"]).toBeUndefined();
    expect(next.plans["2026-12"].targets).toHaveLength(3);
  });

  it("접수 기간 일정(시작~마감)은 마감일 목표와 연결", () => {
    const next = ops.removeEvent(withTargets([...toeic, ...job]), "j-apply");
    expect(next.plans["2026-12"].targets?.map((t) => t.text)).toEqual(["토익 제585회 응시", "가나공사 필기·인성검사"]);
  });
});

describe("저장 형식 (스키마·병합)", () => {
  const rec: FootprintRecord = { kind: "lang", title: "[토익] 제585회", date: "2026-12-13", test: "toeic", applied: true, stages: { exam: { attended: true } }, score: 850, maxScore: 990, note: "LC 보완", updatedAt: ts };
  const full: UserData = {
    ...withTargets(toeic),
    plans: { "2026-12": { items: [], goals: [{ id: "g1", text: "토익 850", done: false }] } },
    space: { home: "plan", hidden: ["year"] },
    records: { "toeic:2026-12-13": rec },
  };

  it("목표 목록·슬라이드 설정·발자취 기록이 저장→읽기에서 살아남음", () => {
    expect(migrate(JSON.parse(JSON.stringify(full)))).toEqual(full);
    expect(parseBackup(serializeBackup(full))).toEqual(full);
  });

  it("목표만 있는 달도 비어 있지 않음", () => {
    expect(isEmptyPlan({ items: [], goals: [{ id: "g", text: "x", done: false }] })).toBe(false);
    expect(ops.setPlan(emptyUserData(), "2026-12", { items: [], goals: [{ id: "g", text: "x", done: false }] }).plans["2026-12"]).toBeDefined();
  });

  it("병합: 기록은 같은 묶음이면 기존 우선, 목표는 id로 합침, 슬라이드 설정은 기존 우선", () => {
    const other: UserData = {
      ...emptyUserData(),
      plans: { "2026-12": { items: [], goals: [{ id: "g2", text: "토익 900", done: false }] } },
      space: { home: "year" },
      records: { "toeic:2026-12-13": { ...rec, score: 700 }, "job:J1": { ...rec, kind: "job", title: "가나공사" } },
    };
    const m = mergeUserData(full, other);
    expect(m.records?.["toeic:2026-12-13"].score).toBe(850);
    expect(Object.keys(m.records ?? {})).toHaveLength(2);
    expect(m.plans["2026-12"].goals?.map((g) => g.id)).toEqual(["g1", "g2"]);
    expect(m.space).toEqual({ home: "plan", hidden: ["year"] });
    expect(mergeUserData(emptyUserData(), other).space).toEqual({ home: "year" });
  });

  it("기록이 너무 많으면 오래된 것부터 뺌", () => {
    let d = emptyUserData();
    for (let i = 0; i < MAX_RECORDS + 3; i++) {
      d = ops.setRecord(d, `manual:${i}`, { kind: "manual", title: `t${i}`, date: `2026-01-${String((i % 28) + 1).padStart(2, "0")}`, updatedAt: ts });
    }
    expect(Object.keys(d.records ?? {})).toHaveLength(MAX_RECORDS);
    expect(() => migrate(JSON.parse(JSON.stringify(d)))).not.toThrow();
  });
});

describe("내 발자취", () => {
  const manual = ev("m1", "2026-12-02", undefined, { category: "study", title: "모의고사 풀기" });
  const groups = deriveGroups([...toeic, ...job, manual], "2026-12-15");

  it("묶음: 대표 날짜와 마감 여부", () => {
    const by = Object.fromEntries(groups.map((g) => [g.key, g]));
    expect(by["toeic:2026-12-13"]).toMatchObject({ kind: "lang", title: "[토익] 제585회", date: "2026-12-13", closed: true, test: "toeic" });
    expect(by["job:J1"]).toMatchObject({ kind: "job", title: "[채용] 가나공사", date: "2026-12-05", closed: true });
    expect(by["manual:m1"]).toMatchObject({ kind: "manual", title: "모의고사 풀기", closed: true, category: "study" });
    expect(deriveGroups(toeic, "2026-12-12")[0].closed).toBe(false);
  });

  it("마감 당일은 아직, 다음 날부터 지난 일정 (예: 12월 9일 마감 공고 → 12월 10일)", () => {
    const deadline = [ev("d-apply", "2026-12-04", "job:D1:apply", { end: "2026-12-09", category: "job", source: "job", title: "[채용] 다라공사 · 접수" })];
    expect(deriveGroups(deadline, "2026-12-09")[0]).toMatchObject({ date: "2026-12-09", closed: false });
    expect(deriveGroups(deadline, "2026-12-10")[0].closed).toBe(true);
    // 시작일이 지났어도 마감 전이면 아님
    expect(deriveGroups(deadline, "2026-12-05")[0].closed).toBe(false);
    // 시험은 시험일 다음 날부터
    expect(deriveGroups(toeic, "2026-12-13")[0].closed).toBe(false);
    expect(deriveGroups(toeic, "2026-12-14")[0].closed).toBe(true);
    // 접수 일정이 없는 예전 채용(마감일 하루)도 마감일 기준
    const old = [ev("o-dead", "2026-12-09", "job:O1:deadline", { category: "job", source: "job", title: "[채용] 마바공사 마감" })];
    expect(deriveGroups(old, "2026-12-09")[0].closed).toBe(false);
    expect(deriveGroups(old, "2026-12-10")[0].closed).toBe(true);
    // 직접 입력 기간 일정은 끝나는 날 다음 날부터
    const range = [ev("r1", "2026-12-01", undefined, { end: "2026-12-09", title: "스터디" })];
    expect(deriveGroups(range, "2026-12-09")[0].closed).toBe(false);
    expect(deriveGroups(range, "2026-12-10")[0].closed).toBe(true);
  });

  it("자격증: 실기 일정이 있으면 필기·실기 두 단계", () => {
    const q = [
      ev("w", "2026-03-01", "qnet:jm1:정보처리기사(2026년 1회):writtenExam:0", { category: "exam", title: "[자격] 정보처리기사 · 2026년 1회 · 필기 시험" }),
      ev("p", "2026-04-20", "qnet:jm1:정보처리기사(2026년 1회):practicalExam:0", { category: "exam", title: "[자격] 정보처리기사 · 2026년 1회 · 실기 시험" }),
    ];
    const g = deriveGroups(q, "2026-05-01")[0];
    expect(g).toMatchObject({ kind: "cert", layout: "double", date: "2026-03-01", title: "[자격] 정보처리기사 · 2026년 1회" });
    // 필기 불합격 → 실기 일정은 지울 후보
    const rec = { ...newRecord(g), stages: { written: { attended: true, result: "fail" as const } } };
    expect(stoppedStage(rec)?.id).toBe("written");
    expect(eventsAfterStop(g, rec, "2026-03-10").map((e) => e.id)).toEqual(["p"]);
  });

  it("채용 서류 탈락 → 서류전형 날짜 뒤의 필기·면접 일정", () => {
    const g = groups.find((x) => x.key === "job:J1")!;
    const rec = { ...newRecord(g), stages: { document: { result: "fail" as const } } };
    expect(eventsAfterStop(g, rec, "2026-12-15").map((e) => e.id)).toEqual(["j-written", "j-int"]);
    // 1차 면접 미응시 → 면접 뒤 일정 없음
    expect(eventsAfterStop(g, { ...rec, stages: { document: { result: "pass" }, interview1: { attended: false } } }, "2026-12-15")).toEqual([]);
    // 일정이 없는 단계(최종 결과)는 오늘 기준
    expect(eventsAfterStop(g, { ...rec, stages: { final: { result: "fail" } } }, "2026-12-15").map((e) => e.id)).toEqual(["j-written", "j-int"]);
  });

  it("기록할 일정·요약·통계", () => {
    const records: Record<string, FootprintRecord> = {
      "toeic:2026-12-13": { ...newRecord(groups.find((g) => g.key === "toeic:2026-12-13")!), stages: { exam: { attended: true } }, score: 850 },
      "job:J1": { ...newRecord(groups.find((g) => g.key === "job:J1")!), stages: { document: { result: "pass" }, written: { attended: true, result: "fail" } } },
      // 달력에서 지워지고 기록만 남은 자격증
      "qnet:old": { kind: "cert", title: "[자격] 컴활", date: "2026-05-01", layout: "single", applied: true, stages: { exam: { attended: true, result: "pass" } }, updatedAt: ts },
    };
    expect(pendingGroups(groups, records).map((g) => g.key)).toEqual(["manual:m1"]);
    expect(recordSummary(records["job:J1"])).toEqual(["서류 합격", "필기 불합격"]);
    expect(recordSummary(records["toeic:2026-12-13"])).toEqual(["시험 응시", "850 / 990점"]);
    expect(shareCounts(groups, records)).toEqual({ cert: 1, lang: 1, job: 1, study: 1, etc: 0 });
    const rs = Object.values(records);
    expect(certFunnel(rs).map((s) => s.count)).toEqual([1, 1, 0, 1]);
    expect(jobFunnel(rs).map((s) => s.count)).toEqual([1, 1, 1, 0, 0, 0]);
    expect(langBest(rs)).toEqual([{ test: "toeic", label: "TOEIC", score: 850, maxScore: 990, attempts: 1, date: "2026-12-13" }]);
  });
});

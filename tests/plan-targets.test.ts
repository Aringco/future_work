import { describe, expect, it } from "vitest";
import { examTargets, jobTarget } from "@/lib/plan";
import { emptyUserData, migrate } from "@/lib/storage/schema";
import * as ops from "@/lib/storage/operations";
import { mergeUserData } from "@/lib/storage/backup";
import type { ExamSchedule } from "@/types/exam";
import type { JobPosting } from "@/types/job";

const toeic: ExamSchedule = {
  key: "toeic:2027-01-10",
  source: "toeic",
  name: "제590회 TOEIC",
  dates: {
    registration: [{ start: "2026-11-10", end: "2026-12-10" }],
    exam: [{ start: "2027-01-10", end: "2027-01-10" }],
    scoreRelease: [{ start: "2027-01-21", end: "2027-01-21" }],
  },
};

const qnet: ExamSchedule = {
  key: "qnet:jm1320:2027년 정기 기사 1회",
  source: "qnet",
  name: "정보처리기사 · 2027년 정기 기사 1회",
  category: "정보처리기사",
  dates: {
    writtenRegistration: [{ start: "2027-01-12", end: "2027-01-15" }],
    writtenExam: [{ start: "2027-02-01", end: "2027-02-20" }],
    practicalRegistration: [{ start: "2027-03-20", end: "2027-03-23" }],
    practicalExam: [{ start: "2027-04-18", end: "2027-05-06" }],
    finalResult: [{ start: "2027-06-11", end: "2027-06-11" }],
  },
};

const job = { id: "123", title: "2027 신입 채용", institution: "한국OO공사", deadline: "2027-01-05", alioUrl: "https://job.alio.go.kr/recruitview.do?idx=123" } as JobPosting;

const QNET_KINDS = ["writtenRegistration", "writtenExam", "practicalRegistration", "practicalExam", "finalResult"] as const;

describe("월 목표 만들기", () => {
  it("토익: 시험일이 있는 달에 '응시' 목표", () => {
    expect(examTargets(toeic, ["registration", "exam", "scoreRelease"])).toEqual([{ key: toeic.key, text: "토익 제590회 응시", date: "2027-01-10", source: "toeic" }]);
    expect(examTargets(toeic, ["registration"])).toEqual([]);
  });

  it("Q-net: 필기·실기가 다른 달이면 2개, 같은 날이면 1개", () => {
    expect(examTargets(qnet, [...QNET_KINDS]).map((t) => [t.text, t.date])).toEqual([
      ["정보처리기사 필기", "2027-02-01"],
      ["정보처리기사 실기", "2027-04-18"],
    ]);
    const same: ExamSchedule = { ...qnet, category: "공인중개사", dates: { writtenExam: [{ start: "2027-10-30", end: "2027-10-30" }], practicalExam: [{ start: "2027-10-30", end: "2027-10-30" }] } };
    expect(examTargets(same, [...QNET_KINDS]).map((t) => t.text)).toEqual(["공인중개사 시험"]);
  });

  it("채용: 마감 달에 '지원' 목표", () => {
    expect(jobTarget(job)).toEqual({ key: "job:123", text: "한국OO공사 지원", date: "2027-01-05", source: "job" });
  });
});

describe("담기 ↔ 월 목표 연동", () => {
  it("담으면 목표가 생기고, 다시 담아도 중복되지 않는다", () => {
    let d = ops.addExam(emptyUserData(), toeic, ["registration", "exam", "scoreRelease"]).data;
    d = ops.addExam(d, toeic, ["registration", "exam", "scoreRelease"]).data;
    expect(d.plans["2027-01"].targets).toHaveLength(1);
  });

  it("회차를 빼면 목표도 사라지고, 목표만 있던 달은 삭제된다", () => {
    let d = ops.addExam(emptyUserData(), qnet, [...QNET_KINDS]).data;
    expect(Object.keys(d.plans).sort()).toEqual(["2027-02", "2027-04"]);
    d = ops.setPlan(d, "2027-02", { ...d.plans["2027-02"], goal: "필기 합격" });
    d = ops.removeExam(d, qnet.key).data;
    expect(d.plans["2027-04"]).toBeUndefined();
    expect(d.plans["2027-02"]).toEqual({ goal: "필기 합격", items: [], targets: [] });
  });

  it("이벤트를 하나만 지우면 같은 회차의 다른 이벤트가 남아 있으므로 목표 유지", () => {
    let d = ops.addExam(emptyUserData(), toeic, ["registration", "exam", "scoreRelease"]).data;
    const reg = d.events.find((e) => e.sourceKey?.endsWith(":registration:0"))!;
    d = ops.removeEvent(d, reg.id);
    expect(d.plans["2027-01"].targets).toHaveLength(1);
    for (const e of [...d.events]) d = ops.removeEvent(d, e.id);
    expect(d.plans["2027-01"]).toBeUndefined();
  });

  it("채용 마감 담기·빼기", () => {
    let d = ops.addJobDeadline(emptyUserData(), job).data;
    expect(d.plans["2027-01"].targets?.[0].key).toBe("job:123");
    d = ops.removeJobDeadline(d, "123");
    expect(d.events).toHaveLength(0);
    expect(d.plans["2027-01"]).toBeUndefined();
  });

  it("목표가 있는 달은 목표·할 일이 비어도 지우지 않는다", () => {
    let d = ops.addExam(emptyUserData(), toeic, ["exam"]).data;
    d = ops.setPlan(d, "2027-01", { ...d.plans["2027-01"], goal: "" });
    expect(d.plans["2027-01"].targets).toHaveLength(1);
  });

  it("저장·가져오기: 스키마 통과, 병합 시 목표 중복 제거", () => {
    const d = ops.addExam(emptyUserData(), toeic, ["exam"]).data;
    const restored = migrate(JSON.parse(JSON.stringify(d)));
    expect(restored.plans["2027-01"].targets?.[0].text).toBe("토익 제590회 응시");
    expect(mergeUserData(d, restored).plans["2027-01"].targets).toHaveLength(1);
  });
});

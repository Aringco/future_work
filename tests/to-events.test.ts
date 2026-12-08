import { describe, expect, it } from "vitest";
import { examToUserEvents, scheduleKeyOf, userEventToFullCalendar } from "@/lib/calendar/to-events";
import { addedKinds, addExam, addJob, markJobsSeen, removeExam, setPlan } from "@/lib/storage/operations";
import { emptyUserData, MAX_SEEN_JOBS } from "@/lib/storage/schema";
import type { ExamSchedule } from "@/types/exam";
import type { JobPosting } from "@/types/job";
import type { UserEvent } from "@/types/user-data";

const NOW = new Date("2026-12-08T01:00:00Z");

const qnet: ExamSchedule = {
  key: "qnet:E:기사,산업기사(2026년도 제1회)",
  source: "qnet",
  name: "기사,산업기사(2026년도 제1회)",
  category: "기사·산업기사",
  dates: {
    writtenRegistration: [{ start: "2026-01-12", end: "2026-01-15" }],
    writtenExam: [{ start: "2026-01-30", end: "2026-01-30" }],
    practicalAdditionalRegistration: [
      { start: "2026-09-28", end: "2026-09-28" },
      { start: "2026-10-18", end: "2026-10-19" },
    ],
  },
};

const toeic: ExamSchedule = {
  key: "toeic:2026-12-13",
  source: "toeic",
  name: "제585회 TOEIC",
  dates: { exam: [{ start: "2026-12-13", end: "2026-12-13" }], registration: [{ start: "2026-10-26", end: "2026-11-30" }] },
  examTime: "09:20",
};

describe("examToUserEvents", () => {
  it("kind의 기간마다 1개, 하루짜리는 end 생략, sourceKey에 index", () => {
    const evs = examToUserEvents(qnet, ["writtenRegistration", "writtenExam", "practicalAdditionalRegistration"], NOW);
    expect(evs).toHaveLength(4);
    expect(evs[0]).toMatchObject({
      title: "[자격] 기사,산업기사(2026년도 제1회) · 필기 접수",
      start: "2026-01-12",
      end: "2026-01-15",
      category: "registration",
      source: "qnet",
      sourceKey: "qnet:E:기사,산업기사(2026년도 제1회):writtenRegistration:0",
      memo: "기사·산업기사",
    });
    expect(evs[1].end).toBeUndefined();
    expect(evs[1].category).toBe("exam");
    expect(evs.slice(2).map((e) => e.title)).toEqual([
      "[자격] 기사,산업기사(2026년도 제1회) · 실기 추가접수 1",
      "[자격] 기사,산업기사(2026년도 제1회) · 실기 추가접수 2",
    ]);
    expect(evs[3].sourceKey).toMatch(/:practicalAdditionalRegistration:1$/);
  });

  it("토익: 짧은 제목과 입실 시간 메모", () => {
    const [exam] = examToUserEvents(toeic, ["exam"], NOW);
    expect(exam.title).toBe("[토익] 제585회 · 시험일");
    expect(exam.memo).toBe("입실 09:20");
    expect(exam.category).toBe("exam");
  });

  it("없는 kind는 무시", () => {
    expect(examToUserEvents(toeic, ["additionalRegistration"], NOW)).toEqual([]);
  });
});

describe("userEventToFullCalendar: end는 배타적(+1일)", () => {
  const base: UserEvent = { id: "1", title: "t", start: "2026-01-12", category: "registration", source: "manual", createdAt: "", updatedAt: "" };
  it("기간: 포함 종료일 + 1일", () => {
    expect(userEventToFullCalendar({ ...base, end: "2026-01-15" })).toMatchObject({ start: "2026-01-12", end: "2026-01-16", allDay: true });
  });
  it("월말·연말 경계", () => {
    expect(userEventToFullCalendar({ ...base, start: "2026-12-30", end: "2026-12-31" }).end).toBe("2027-01-01");
    expect(userEventToFullCalendar({ ...base, start: "2026-02-27", end: "2026-02-28" }).end).toBe("2026-03-01");
  });
  it("하루짜리는 end 없음", () => {
    expect(userEventToFullCalendar(base).end).toBeUndefined();
    expect(userEventToFullCalendar({ ...base, end: "2026-01-12" }).end).toBeUndefined();
  });
  it("색상: 지정색 우선, 없으면 분류 기본색", () => {
    expect(userEventToFullCalendar({ ...base, color: "#123456" }).backgroundColor).toBe("#123456");
    expect(userEventToFullCalendar(base).backgroundColor).toBe("#2563eb");
  });
});

describe("담기 연산", () => {
  it("같은 항목을 다시 담아도 늘어나지 않는다", () => {
    const a = addExam(emptyUserData(), toeic, ["exam", "registration"], NOW);
    expect(a.added).toBe(2);
    const b = addExam(a.data, toeic, ["exam", "registration"], NOW);
    expect(b.added).toBe(0);
    expect(b.skipped).toBe(2);
    expect(b.data).toBe(a.data); // 변화 없으면 같은 객체
    const c = addExam(a.data, toeic, ["exam"], NOW);
    expect(c.data.events).toHaveLength(2);
  });

  it("addedKinds / removeExam은 해당 회차만", () => {
    let d = addExam(emptyUserData(), toeic, ["exam", "registration"], NOW).data;
    d = addExam(d, { ...toeic, key: "toeic:2026-12-27" }, ["exam"], NOW).data;
    expect([...addedKinds(d, "toeic:2026-12-13")].sort()).toEqual(["exam", "registration"]);
    const r = removeExam(d, "toeic:2026-12-13");
    expect(r.removed).toBe(2);
    expect(r.data.events).toHaveLength(1);
    expect(addedKinds(r.data, "toeic:2026-12-13").size).toBe(0);
  });

  it("키가 접두사로 겹치는 회차를 지우지 않는다", () => {
    const s1 = { ...toeic, key: "qnet:jm1320:2026년 정기 기사 1회" };
    const s2 = { ...toeic, key: "qnet:jm1320:2026년 정기 기사 1회차" };
    let d = addExam(emptyUserData(), s1, ["exam"], NOW).data;
    d = addExam(d, s2, ["exam"], NOW).data;
    expect(removeExam(d, s1.key).data.events).toHaveLength(1);
  });

  it("채용공고 담기: 시작일 없으면 마감일 하루 (중복 방지)", () => {
    const job = { id: "307907", title: "공고", institution: "한국농어촌공사", postedAt: null, deadline: "2026-12-21", procedure: null, alioUrl: "https://job.alio.go.kr/recruitview.do?idx=307907" } as JobPosting;
    const a = addJob(emptyUserData(), job, NOW);
    expect(a.added).toHaveLength(1);
    expect(a.data.events[0]).toMatchObject({ title: "[채용] 한국농어촌공사 · 접수 마감", start: "2026-12-21", category: "job", source: "job", sourceKey: "job:307907:apply" });
    expect(addJob(a.data, job, NOW).added).toHaveLength(0);
  });

  it("markJobsSeen: 새 id만 추가, 최대 개수 유지", () => {
    const d = markJobsSeen(emptyUserData(), ["1", "2"]);
    expect(markJobsSeen(d, ["1"])).toBe(d);
    const many = markJobsSeen(d, Array.from({ length: MAX_SEEN_JOBS + 10 }, (_, i) => `x${i}`));
    expect(many.seenJobIds).toHaveLength(MAX_SEEN_JOBS);
    expect(many.seenJobIds.at(-1)).toBe(`x${MAX_SEEN_JOBS + 9}`);
  });

  it("setPlan: 빈 계획은 삭제", () => {
    const d = setPlan(emptyUserData(), "2026-12", { goal: "토익 800", items: [] });
    expect(d.plans["2026-12"].goal).toBe("토익 800");
    expect(setPlan(d, "2026-12", { goal: " ", items: [] }).plans).toEqual({});
  });
});

describe("scheduleKeyOf (이벤트 → 회차 키)", () => {
  it("Q-net·자격·토익 이벤트의 회차 키, 채용·직접 입력은 빈 문자열", () => {
    expect(scheduleKeyOf("qnet:jm1320:2026년 정기 기사 3회:writtenExam:0")).toBe("qnet:jm1320:2026년 정기 기사 3회");
    expect(scheduleKeyOf("cert:linux-1:2601:practicalExam:0")).toBe("cert:linux-1:2601");
    expect(scheduleKeyOf("toeic:2026-12-13:exam:0")).toBe("toeic:2026-12-13");
    expect(scheduleKeyOf("job:307907:apply")).toBe("");
    expect(scheduleKeyOf("")).toBe("");
  });
});

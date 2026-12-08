import { describe, expect, it } from "vitest";
import { emptyForm, eventFromForm, formFromEvent, isImported, validateEventForm } from "@/lib/event-form";
import type { UserEvent } from "@/types/user-data";

const NOW = new Date("2026-12-08T01:00:00Z");

describe("validateEventForm", () => {
  it("필수값", () => {
    expect(validateEventForm(emptyForm())).toEqual({ title: "제목을 입력하세요.", start: "시작일을 선택하세요." });
  });
  it("공백만 있는 제목은 거부", () => {
    expect(validateEventForm({ ...emptyForm("2026-12-08"), title: "   " }).title).toBeDefined();
  });
  it("종료일 < 시작일 거부, 같으면 허용", () => {
    const base = { ...emptyForm("2026-12-08"), title: "t" };
    expect(validateEventForm({ ...base, end: "2026-12-07" }).end).toContain("이후");
    expect(validateEventForm({ ...base, end: "2026-12-08" })).toEqual({});
    expect(validateEventForm({ ...base, end: "2026-12-31" })).toEqual({});
  });
  it("잘못된 날짜·길이 초과·색상", () => {
    const base = { ...emptyForm("2026-02-30"), title: "x".repeat(61), memo: "m".repeat(501), color: "red" };
    const e = validateEventForm(base);
    expect(Object.keys(e).sort()).toEqual(["color", "memo", "start", "title"]);
  });
});

describe("eventFromForm", () => {
  it("추가: manual, 하루 일정은 end 생략, 빈 메모·색상 생략", () => {
    const e = eventFromForm({ ...emptyForm("2026-12-20"), title: " 모의고사 ", end: "2026-12-20" }, null, NOW, () => "new-id");
    expect(e).toEqual({
      id: "new-id",
      title: "모의고사",
      start: "2026-12-20",
      category: "study",
      source: "manual",
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });
  });

  it("수정: id·출처·sourceKey·생성 시각 유지 (새로 생기지 않음)", () => {
    const existing: UserEvent = {
      id: "e1",
      title: "[토익] 제585회 · 시험일",
      start: "2026-12-13",
      category: "exam",
      source: "toeic",
      sourceKey: "toeic:2026-12-13:exam:0",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    };
    const v = { ...formFromEvent(existing), title: "토익 시험!", memo: "신분증", color: "#7c3aed" };
    const e = eventFromForm(v, existing, NOW);
    expect(e).toMatchObject({ id: "e1", source: "toeic", sourceKey: "toeic:2026-12-13:exam:0", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: NOW.toISOString(), title: "토익 시험!", memo: "신분증", color: "#7c3aed" });
    expect(isImported(existing)).toBe(true);
    expect(isImported({ ...existing, source: "manual" })).toBe(false);
  });
});

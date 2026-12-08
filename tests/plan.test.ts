import { describe, expect, it } from "vitest";
import { addItem, emptyPlan, monthExamEvents, monthKeyOf, moveItem, progress, removeItem, updateItem } from "@/lib/plan";
import type { UserEvent } from "@/types/user-data";

const ev = (id: string, start: string, end: string | undefined, category: UserEvent["category"]): UserEvent => ({
  id,
  title: id,
  start,
  end,
  category,
  source: "manual",
  createdAt: "",
  updatedAt: "",
});

describe("plan", () => {
  it("monthKeyOf pads month", () => {
    expect(monthKeyOf(2026, 3)).toBe("2026-03");
  });

  it("addItem trims and ignores blank", () => {
    const p0 = emptyPlan();
    expect(addItem(p0, "   ")).toBe(p0);
    const p1 = addItem(p0, "  공부  ", "a");
    expect(p1.items).toEqual([{ id: "a", text: "공부", done: false }]);
  });

  it("update / remove / move / progress", () => {
    let p = addItem(addItem(addItem(emptyPlan(), "A", "a"), "B", "b"), "C", "c");
    p = updateItem(p, "b", { done: true });
    expect(progress(p)).toEqual({ done: 1, total: 3, percent: 33 });
    p = moveItem(p, "c", -1);
    expect(p.items.map((i) => i.id)).toEqual(["a", "c", "b"]);
    expect(moveItem(p, "a", -1)).toBe(p);
    expect(moveItem(p, "b", 1)).toBe(p);
    p = removeItem(p, "a");
    expect(p.items.map((i) => i.id)).toEqual(["c", "b"]);
    expect(progress(emptyPlan()).percent).toBe(0);
  });

  it("monthExamEvents picks exam/registration overlapping the month, sorted", () => {
    const events = [
      ev("reg", "2026-10-12", "2026-11-16", "registration"),
      ev("exam", "2026-11-29", undefined, "exam"),
      ev("result", "2026-11-10", undefined, "result"),
      ev("dec", "2026-12-01", undefined, "exam"),
      ev("study", "2026-11-01", "2026-11-30", "study"),
    ];
    expect(monthExamEvents(events, "2026-11").map((e) => e.id)).toEqual(["reg", "exam"]);
    expect(monthExamEvents(events, "2026-10").map((e) => e.id)).toEqual(["reg"]);
  });
});

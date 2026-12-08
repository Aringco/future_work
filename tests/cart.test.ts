import { describe, expect, it } from "vitest";
import { applyCart, applySummary, CART_MAX, CART_PENDING_KEY, CART_PENDING_TTL_MS, defaultKinds, examItem, isSaved, jobItem, parseCart, readPending, toggleItem, writePending, type CartItem } from "@/lib/cart";
import { emptyUserData } from "@/lib/storage/schema";
import type { ExamSchedule } from "@/types/exam";
import type { JobPosting } from "@/types/job";

class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  clear() {
    this.m.clear();
  }
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

const NOW = new Date("2026-12-09T03:00:00.000Z");

const toeic = (date: string): ExamSchedule => ({
  key: `toeic:${date}`,
  source: "toeic",
  name: "TOEIC",
  dates: {
    registration: [{ start: "2026-11-01", end: "2026-11-20" }],
    exam: [{ start: date, end: date }],
    scoreRelease: [{ start: "2027-01-02", end: "2027-01-02" }],
  },
});

const job = (id: string, extra: Partial<JobPosting> = {}): JobPosting => ({
  id,
  title: `공고 ${id}`,
  institution: "한국테스트공사",
  hireTypes: ["정규직"],
  recruitType: "신입",
  regions: ["서울"],
  education: ["학력무관"],
  ncs: [],
  headcount: 3,
  postedAt: "2026-12-01",
  deadline: "2026-12-20",
  ongoing: true,
  alioUrl: "https://job.alio.go.kr/x",
  sourceUrl: null,
  qualification: null,
  preference: null,
  procedure: null,
  ...extra,
});

describe("장바구니 담기/빼기", () => {
  it("같은 항목을 다시 누르면 빠진다", () => {
    const a = examItem(toeic("2026-12-13"));
    const r1 = toggleItem([], a);
    expect(r1).toMatchObject({ selected: true });
    expect(r1.items.map((i) => i.key)).toEqual(["toeic:2026-12-13"]);
    const r2 = toggleItem(r1.items, examItem(toeic("2026-12-13")));
    expect(r2).toMatchObject({ items: [], selected: false });
  });

  it(`최대 ${CART_MAX}개까지 (넘치면 그대로)`, () => {
    const full = Array.from({ length: CART_MAX }, (_, i) => jobItem(job(String(i))));
    const r = toggleItem(full, jobItem(job("over")));
    expect(r.items).toBe(full);
    expect(r.selected).toBe(false);
  });

  it("시험 항목은 일정이 있는 기본 항목만 담는다", () => {
    expect(defaultKinds(toeic("2026-12-13"))).toEqual(["registration", "exam", "scoreRelease"]);
    expect(examItem(toeic("2026-12-13")).title).toBe("TOEIC");
    expect(jobItem(job("1")).title).toBe("한국테스트공사 · 공고 1");
  });
});

describe("parseCart (저장된 값 검증)", () => {
  it("올바른 항목은 그대로, 형식이 틀리거나 key가 맞지 않거나 중복이면 뺀다", () => {
    const good: CartItem[] = [examItem(toeic("2026-12-13")), jobItem(job("7"))];
    const raw = JSON.parse(
      JSON.stringify([
        ...good,
        { ...good[0] }, // 중복
        { type: "exam", key: "x", title: "깨짐", schedule: { key: "x", source: "toeic", name: "T", dates: { exam: [{ start: "2026-13-01", end: "x" }] } }, kinds: [] }, // 날짜 형식 오류
        { ...good[1], key: "job:other" }, // key 불일치
        { type: "virus", key: "a" },
        "string",
      ]),
    );
    expect(parseCart(raw).map((i) => i.key)).toEqual(["toeic:2026-12-13", "job:7"]);
  });

  it("배열이 아니면 빈 장바구니", () => {
    expect(parseCart(null)).toEqual([]);
    expect(parseCart({ items: [] })).toEqual([]);
  });
});

describe("applyCart (내 공간에 담기)", () => {
  it("시험·공고를 달력 일정과 연간 계획 목표로 넣는다", () => {
    const r = applyCart(emptyUserData(), [examItem(toeic("2026-12-13")), jobItem(job("1"))], NOW);
    expect(r.saved).toBe(2);
    expect(r.skipped).toBe(0);
    expect(r.events).toBe(r.data.events.length);
    expect(r.data.events.filter((e) => e.source === "toeic")).toHaveLength(3);
    expect(r.data.events.some((e) => e.source === "job")).toBe(true);
    expect(isSaved(r.data, { type: "exam", key: "toeic:2026-12-13" })).toBe(true);
    expect(isSaved(r.data, { type: "job", key: "job:1" })).toBe(true);
    const targets = Object.values(r.data.plans).flatMap((p) => p.targets ?? []);
    expect(targets.some((t) => t.source === "toeic")).toBe(true);
    expect(targets.some((t) => t.source === "job")).toBe(true);
  });

  it("이미 담긴 항목과 날짜가 없는 공고는 건너뛴다", () => {
    const first = applyCart(emptyUserData(), [examItem(toeic("2026-12-13"))], NOW);
    const r = applyCart(first.data, [examItem(toeic("2026-12-13")), jobItem(job("2", { deadline: null, postedAt: null }))], NOW);
    expect(r).toMatchObject({ saved: 0, events: 0, skipped: 2 });
    expect(r.data).toBe(first.data);
  });

  it("결과 문구", () => {
    expect(applySummary({ saved: 2, events: 5, skipped: 0 })).toBe("2개 항목(일정 5개)을 내 공간에 담았습니다.");
    expect(applySummary({ saved: 0, events: 0, skipped: 1 })).toContain("1개는 이미 담겨 있거나");
  });
});

describe("로그인 후 자동 담기 표시", () => {
  it("표시한 뒤 TTL 안에서만 유효", () => {
    const st = new MemoryStorage();
    expect(readPending(st, 1_000)).toBe(false);
    writePending(st, true, 1_000);
    expect(readPending(st, 1_000 + CART_PENDING_TTL_MS - 1)).toBe(true);
    expect(readPending(st, 1_000 + CART_PENDING_TTL_MS)).toBe(false);
    writePending(st, false);
    expect(st.getItem(CART_PENDING_KEY)).toBeNull();
    st.setItem(CART_PENDING_KEY, "abc");
    expect(readPending(st)).toBe(false);
  });
});

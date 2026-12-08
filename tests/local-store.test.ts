import { describe, expect, it, vi } from "vitest";
import { mergeUserData, parseBackup, serializeBackup, backupFileName } from "@/lib/storage/backup";
import { createLocalStore } from "@/lib/storage/local-store";
import { CORRUPT_PREFIX, emptyUserData, STORAGE_KEY } from "@/lib/storage/schema";
import type { UserData, UserEvent } from "@/types/user-data";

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
  keys() {
    return [...this.m.keys()];
  }
}

const ev = (id: string, extra: Partial<UserEvent> = {}): UserEvent => ({
  id,
  title: `e${id}`,
  start: "2026-12-13",
  category: "exam",
  source: "manual",
  createdAt: "2026-12-08T00:00:00.000Z",
  updatedAt: "2026-12-08T00:00:00.000Z",
  ...extra,
});

describe("createLocalStore", () => {
  it("비어 있으면 빈 데이터", () => {
    const s = createLocalStore(new MemoryStorage(), null);
    expect(s.load()).toEqual({ data: emptyUserData() });
  });

  it("저장 → 불러오기 왕복", () => {
    const mem = new MemoryStorage();
    const s = createLocalStore(mem, null);
    const d: UserData = { ...emptyUserData(), events: [ev("1", { end: "2026-12-14" })], plans: { "2026-12": { goal: "g", items: [{ id: "p", text: "t", done: true }] } } };
    s.save(d);
    expect(s.load().data).toEqual(d);
  });

  it("손상된 데이터 → 원본 백업 후 빈 데이터 + 경고", () => {
    const mem = new MemoryStorage();
    mem.setItem(STORAGE_KEY, "{not json");
    const r = createLocalStore(mem, null).load();
    expect(r.data).toEqual(emptyUserData());
    expect(r.warning).toContain(CORRUPT_PREFIX);
    const backupKey = mem.keys().find((k) => k.startsWith(CORRUPT_PREFIX))!;
    expect(mem.getItem(backupKey)).toBe("{not json");
  });

  it("스키마 위반(잘못된 날짜) → 손상 처리", () => {
    const mem = new MemoryStorage();
    mem.setItem(STORAGE_KEY, JSON.stringify({ version: 1, events: [ev("1", { start: "2026-13-45" })] }));
    expect(createLocalStore(mem, null).load().warning).toBeDefined();
  });

  it("종료일 < 시작일 이벤트는 거부", () => {
    const mem = new MemoryStorage();
    mem.setItem(STORAGE_KEY, JSON.stringify({ version: 1, events: [ev("1", { end: "2026-12-01" })] }));
    expect(createLocalStore(mem, null).load().warning).toBeDefined();
  });

  it("버전 필드가 없는 데이터는 v1로 이관", () => {
    const mem = new MemoryStorage();
    mem.setItem(STORAGE_KEY, JSON.stringify({ events: [ev("1")] }));
    const r = createLocalStore(mem, null).load();
    expect(r.warning).toBeUndefined();
    expect(r.data.version).toBe(1);
    expect(r.data.events).toHaveLength(1);
  });

  it("다른 탭의 storage 이벤트를 전달 (다른 키·손상값은 무시)", () => {
    const listeners: ((e: Event) => void)[] = [];
    const target = { addEventListener: (_: string, h: (e: Event) => void) => listeners.push(h), removeEventListener: vi.fn() } as unknown as Window;
    const cb = vi.fn();
    const unsub = createLocalStore(new MemoryStorage(), target).subscribe(cb);
    const fire = (key: string, newValue: string | null) => listeners.forEach((h) => h({ key, newValue } as unknown as Event));
    fire("other", "{}");
    fire(STORAGE_KEY, "{bad");
    fire(STORAGE_KEY, JSON.stringify({ ...emptyUserData(), events: [ev("9")] }));
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb.mock.calls[0][0].events[0].id).toBe("9");
    unsub();
  });
});

describe("백업", () => {
  it("파일명", () => {
    expect(backupFileName("2026-12-08")).toBe("career-dashboard-20261208.json");
  });

  it("내보내기 → 가져오기 왕복 (exportedAt은 무시)", () => {
    const d: UserData = { ...emptyUserData(), events: [ev("1")], seenJobIds: ["a"] };
    expect(parseBackup(serializeBackup(d))).toEqual(d);
  });

  it("형식이 다르면 사용자용 메시지로 거부", () => {
    expect(() => parseBackup("hello")).toThrow("JSON 파일이 아닙니다.");
    expect(() => parseBackup(JSON.stringify({ foo: 1, version: 2 }))).toThrow("백업 파일 형식이 아닙니다");
  });

  it("병합: id·sourceKey 중복 제거, 계획은 항목 합집합", () => {
    const base: UserData = {
      ...emptyUserData(),
      events: [ev("1"), ev("2", { sourceKey: "toeic:2026-12-13:exam:0" })],
      plans: { "2026-12": { goal: "기존", items: [{ id: "a", text: "A", done: false }] } },
      seenJobIds: ["x"],
    };
    const incoming: UserData = {
      ...emptyUserData(),
      events: [ev("1"), ev("3", { sourceKey: "toeic:2026-12-13:exam:0" }), ev("4")],
      plans: {
        "2026-12": { goal: "새것", items: [{ id: "a", text: "A2", done: true }, { id: "b", text: "B", done: false }] },
        "2027-01": { items: [{ id: "c", text: "C", done: false }] },
      },
      seenJobIds: ["x", "y"],
    };
    const m = mergeUserData(base, incoming);
    expect(m.events.map((e) => e.id)).toEqual(["1", "2", "4"]);
    expect(m.plans["2026-12"].goal).toBe("기존");
    expect(m.plans["2026-12"].items.map((i) => i.id)).toEqual(["a", "b"]);
    expect(m.plans["2027-01"].items).toHaveLength(1);
    expect(m.seenJobIds).toEqual(["x", "y"]);
  });
});

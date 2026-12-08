import { describe, expect, it } from "vitest";
import { emptyUserData } from "@/lib/storage/schema";
import { CloudSync, readSyncMeta, SYNC_META_KEY, writeSyncMeta, type RemoteRepo } from "@/lib/sync/cloud-sync";
import { reconcile, sameData, stableStringify, type RemoteRow, type SyncMeta } from "@/lib/sync/reconcile";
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
}

const ev = (id: string, extra: Partial<UserEvent> = {}): UserEvent => ({
  id,
  title: `e${id}`,
  start: "2026-12-20",
  category: "exam",
  source: "manual",
  createdAt: "2026-12-09T00:00:00.000Z",
  updatedAt: "2026-12-09T00:00:00.000Z",
  ...extra,
});

const withEvents = (...ids: string[]): UserData => ({ ...emptyUserData(), events: ids.map((i) => ev(i)) });
const ids = (d: UserData) => d.events.map((e) => e.id).sort();

const U = "user-a";
const OTHER = "user-b";

/** 서버 흉내: 사용자별 1행, rev 조건부 갱신 */
class FakeRepo implements RemoteRepo {
  rows = new Map<string, RemoteRow>();
  calls: string[] = [];
  /** 다음 insert/update 직전에 다른 기기가 끼어들게 하는 훅 */
  beforeWrite?: () => void;

  async fetch(userId: string) {
    this.calls.push("fetch");
    const r = this.rows.get(userId);
    return r ? structuredClone(r) : null;
  }
  async insert(userId: string, data: UserData) {
    this.calls.push("insert");
    this.beforeWrite?.();
    this.beforeWrite = undefined;
    if (this.rows.has(userId)) return "conflict" as const;
    const row = { data: structuredClone(data), rev: 1 };
    this.rows.set(userId, row);
    return structuredClone(row);
  }
  async update(userId: string, data: UserData, baseRev: number) {
    this.calls.push("update");
    this.beforeWrite?.();
    this.beforeWrite = undefined;
    const cur = this.rows.get(userId);
    if (!cur || cur.rev !== baseRev) return "conflict" as const;
    const row = { data: structuredClone(data), rev: baseRev + 1 };
    this.rows.set(userId, row);
    return structuredClone(row);
  }
  async remove(userId: string) {
    this.calls.push("remove");
    this.rows.delete(userId);
  }
  /** 다른 기기가 저장한 것처럼 서버 행을 바꾼다 */
  serverWrite(userId: string, data: UserData) {
    const cur = this.rows.get(userId);
    this.rows.set(userId, { data: structuredClone(data), rev: (cur?.rev ?? 0) + 1 });
  }
}

describe("stableStringify / sameData", () => {
  it("키 순서가 달라도 같은 데이터로 본다 (Postgres jsonb는 키 순서를 바꾼다)", () => {
    expect(stableStringify({ b: 1, a: { d: [1, 2], c: null } })).toBe(stableStringify({ a: { c: null, d: [1, 2] }, b: 1 }));
    expect(sameData({ ...withEvents("1") }, JSON.parse(JSON.stringify(withEvents("1"))))).toBe(true);
    expect(sameData(withEvents("1"), withEvents("2"))).toBe(false);
  });

  it("undefined 속성은 없는 것으로 본다 (JSON 왕복과 같게)", () => {
    expect(stableStringify({ a: 1, b: undefined })).toBe(stableStringify({ a: 1 }));
  });
});

describe("reconcile", () => {
  const remote = (data: UserData, rev: number): RemoteRow => ({ data, rev });
  const meta = (m: Partial<SyncMeta> = {}): SyncMeta => ({ userId: U, rev: 3, dirty: false, ...m });

  it("첫 로그인(주인 없는 사본) + 서버에 행 없음 → 로컬을 새 행으로 올린다", () => {
    const r = reconcile(withEvents("1"), null, U, null);
    expect(ids(r.data)).toEqual(["1"]);
    expect(r).toMatchObject({ push: true, baseRev: null });
  });

  it("첫 로그인 + 로컬도 비어 있음 → 올리지 않는다", () => {
    expect(reconcile(emptyUserData(), null, U, null)).toMatchObject({ push: false, baseRev: null });
  });

  it("첫 로그인(주인 없는 사본) + 서버에 데이터 있음 → 서버 우선 병합 후 올린다", () => {
    const r = reconcile(withEvents("1", "2"), null, U, remote(withEvents("2", "3"), 5));
    expect(ids(r.data)).toEqual(["1", "2", "3"]);
    expect(r).toMatchObject({ push: true, baseRev: 5 });
  });

  it("첫 로그인 + 로컬이 서버에 이미 다 있으면 → 서버 것을 쓰고 올리지 않는다", () => {
    const server = withEvents("1", "2");
    const r = reconcile(withEvents("1"), null, U, remote(server, 5));
    expect(r.data).toBe(server);
    expect(r.push).toBe(false);
  });

  it("같은 계정·서버 그대로·로컬 깨끗 → 로컬 유지, 올리지 않음", () => {
    const local = withEvents("1");
    const r = reconcile(local, meta(), U, remote(withEvents("1"), 3));
    expect(r.data).toBe(local);
    expect(r.push).toBe(false);
  });

  it("같은 계정·서버 그대로·로컬 변경 있음 → 로컬을 올린다 (병합하지 않아 지운 일정이 되살아나지 않음)", () => {
    const r = reconcile(withEvents("1"), meta({ dirty: true }), U, remote(withEvents("1", "2"), 3));
    expect(ids(r.data)).toEqual(["1"]);
    expect(r).toMatchObject({ push: true, baseRev: 3 });
  });

  it("같은 계정·서버가 바뀜·로컬 깨끗 → 서버 것을 그대로 (다른 기기에서 지운 일정이 되살아나지 않음)", () => {
    const server = withEvents("2");
    const r = reconcile(withEvents("1", "2"), meta(), U, remote(server, 4));
    expect(r.data).toBe(server);
    expect(r).toMatchObject({ push: false, baseRev: 4 });
  });

  it("같은 계정·양쪽 모두 바뀜 → 서버 우선 병합 후 올린다", () => {
    const r = reconcile(withEvents("1", "new-local"), meta({ dirty: true }), U, remote(withEvents("1", "new-remote"), 4));
    expect(ids(r.data)).toEqual(["1", "new-local", "new-remote"]);
    expect(r).toMatchObject({ push: true, baseRev: 4 });
  });

  it("다른 계정의 사본 → 버리고 서버 것을 쓴다 (다른 사람 데이터가 섞이지 않음)", () => {
    const server = withEvents("mine");
    const r = reconcile(withEvents("someone-else"), meta({ userId: OTHER, dirty: true }), U, remote(server, 2));
    expect(r.data).toBe(server);
    expect(r.push).toBe(false);
  });

  it("다른 계정의 사본 + 서버에 행 없음 → 빈 데이터로 시작, 다른 사람 데이터를 올리지 않음", () => {
    const r = reconcile(withEvents("someone-else"), meta({ userId: OTHER }), U, null);
    expect(r.data.events).toEqual([]);
    expect(r.push).toBe(false);
  });

  it("같은 계정인데 서버 행이 사라짐(다른 기기에서 초기화) + 로컬 깨끗 → 빈 데이터", () => {
    const r = reconcile(withEvents("1"), meta({ rev: 3 }), U, null);
    expect(r.data.events).toEqual([]);
    expect(r.push).toBe(false);
  });

  it("같은 계정인데 서버 행이 사라짐 + 로컬 변경 있음 → 로컬을 새 행으로 올린다", () => {
    const r = reconcile(withEvents("1"), meta({ rev: 3, dirty: true }), U, null);
    expect(ids(r.data)).toEqual(["1"]);
    expect(r).toMatchObject({ push: true, baseRev: null });
  });

  it("첫 로그인 병합 시 관심 종목·어학 설정은 서버에 없을 때만 로컬 값을 쓴다", () => {
    const local: UserData = { ...withEvents("1"), savedLangTests: ["teps"], savedQnetFilters: { jm: [{ jmCd: "1320", label: "정보처리기사" }] } };
    const r1 = reconcile(local, null, U, remote(withEvents("2"), 1));
    expect(r1.data.savedLangTests).toEqual(["teps"]);
    expect(r1.data.savedQnetFilters?.jm?.[0].jmCd).toBe("1320");
    const r2 = reconcile(local, null, U, remote({ ...withEvents("2"), savedLangTests: ["jlpt"] }, 1));
    expect(r2.data.savedLangTests).toEqual(["jlpt"]);
  });
});

describe("sync meta 저장", () => {
  it("읽기·쓰기·지우기, 깨진 값은 null", () => {
    const st = new MemoryStorage();
    expect(readSyncMeta(st)).toBeNull();
    writeSyncMeta(st, { userId: U, rev: 2, dirty: true, syncedAt: "2026-12-09T00:00:00.000Z" });
    expect(readSyncMeta(st)).toEqual({ userId: U, rev: 2, dirty: true, syncedAt: "2026-12-09T00:00:00.000Z" });
    writeSyncMeta(st, null);
    expect(st.getItem(SYNC_META_KEY)).toBeNull();
    st.setItem(SYNC_META_KEY, "{oops");
    expect(readSyncMeta(st)).toBeNull();
  });
});

describe("CloudSync", () => {
  const setup = () => {
    const repo = new FakeRepo();
    const storage = new MemoryStorage();
    const sync = new CloudSync(repo, storage, U, () => new Date("2026-12-09T05:00:00.000Z"));
    return { repo, storage, sync };
  };

  it("첫 로그인: 로컬 데이터를 새 행으로 올리고 메타에 주인·rev를 남긴다", async () => {
    const { repo, sync } = setup();
    const local = withEvents("1");
    const r = await sync.pull(() => local);
    expect(r.push).toBe(true);
    expect(sync.isDirty()).toBe(true);
    const saved = await sync.push(r.data);
    expect(ids(saved)).toEqual(["1"]);
    expect(repo.rows.get(U)?.rev).toBe(1);
    expect(sync.meta()).toMatchObject({ userId: U, rev: 1, dirty: false });
  });

  it("다시 방문(변경 없음): 서버에서 받기만 하고 쓰지 않는다", async () => {
    const { repo, sync, storage } = setup();
    repo.rows.set(U, { data: withEvents("1"), rev: 7 });
    writeSyncMeta(storage, { userId: U, rev: 7, dirty: false });
    const local = withEvents("1");
    const r = await sync.pull(() => local);
    expect(r.data).toBe(local);
    expect(r.push).toBe(false);
    expect(repo.calls).toEqual(["fetch"]);
  });

  it("받는 동안 사용자가 고쳤으면 그 변경을 살려 올린다", async () => {
    const { repo, sync, storage } = setup();
    repo.rows.set(U, { data: withEvents("1"), rev: 7 });
    writeSyncMeta(storage, { userId: U, rev: 7, dirty: false });
    let local = withEvents("1");
    const pending = sync.pull(() => local);
    local = withEvents("1", "typed-during-fetch");
    const r = await pending;
    expect(ids(r.data)).toEqual(["1", "typed-during-fetch"]);
    expect(r.push).toBe(true);
  });

  it("다른 계정 사본이 있던 브라우저에서 받는 동안 고친 것은 올리지 않는다", async () => {
    const { repo, sync, storage } = setup();
    repo.rows.set(U, { data: withEvents("mine"), rev: 2 });
    writeSyncMeta(storage, { userId: OTHER, rev: 9, dirty: false });
    let local = withEvents("theirs");
    const pending = sync.pull(() => local);
    local = withEvents("theirs", "theirs-2");
    const r = await pending;
    expect(ids(r.data)).toEqual(["mine"]);
    expect(r.push).toBe(false);
    expect(sync.meta()).toMatchObject({ userId: U, rev: 2, dirty: false });
  });

  it("markDirty는 이 계정의 사본으로 확인된 뒤에만 표시한다", () => {
    const { sync, storage } = setup();
    sync.markDirty();
    expect(readSyncMeta(storage)).toBeNull();
    writeSyncMeta(storage, { userId: OTHER, rev: 1, dirty: false });
    sync.markDirty();
    expect(readSyncMeta(storage)?.dirty).toBe(false);
    writeSyncMeta(storage, { userId: U, rev: 1, dirty: false });
    sync.markDirty();
    expect(sync.isDirty()).toBe(true);
    sync.markClean();
    expect(sync.isDirty()).toBe(false);
  });

  it("rev 충돌: 다른 기기가 먼저 저장했으면 서버 우선으로 병합해 다시 올린다", async () => {
    const { repo, sync, storage } = setup();
    repo.rows.set(U, { data: withEvents("1"), rev: 3 });
    writeSyncMeta(storage, { userId: U, rev: 3, dirty: true });
    repo.beforeWrite = () => repo.serverWrite(U, withEvents("1", "from-phone"));
    const saved = await sync.push(withEvents("1", "from-pc"));
    expect(ids(saved)).toEqual(["1", "from-pc", "from-phone"]);
    expect(repo.calls).toEqual(["update", "fetch", "update"]);
    expect(repo.rows.get(U)).toMatchObject({ rev: 5 });
    expect(ids(repo.rows.get(U)!.data)).toEqual(["1", "from-pc", "from-phone"]);
    expect(sync.meta()).toMatchObject({ rev: 5, dirty: false });
  });

  it("insert 경쟁: 두 기기가 동시에 첫 행을 만들면 나중 쪽이 병합해 갱신한다", async () => {
    const { repo, sync } = setup();
    repo.beforeWrite = () => repo.serverWrite(U, withEvents("phone"));
    const saved = await sync.push(withEvents("pc"));
    expect(repo.calls).toEqual(["insert", "fetch", "update"]);
    expect(ids(saved)).toEqual(["pc", "phone"]);
    expect(sync.meta()).toMatchObject({ rev: 2, dirty: false });
  });

  it("충돌 후 병합해도 서버와 같으면 다시 쓰지 않는다", async () => {
    const { repo, sync, storage } = setup();
    repo.rows.set(U, { data: withEvents("1"), rev: 3 });
    writeSyncMeta(storage, { userId: U, rev: 2, dirty: true });
    const saved = await sync.push(withEvents("1"));
    expect(repo.calls).toEqual(["update", "fetch"]);
    expect(ids(saved)).toEqual(["1"]);
    expect(sync.meta()).toMatchObject({ rev: 3, dirty: false });
  });

  it("초기화: 서버 행을 지우고, 다른 기기는 다음 방문 때 빈 데이터를 받는다", async () => {
    const { repo, sync, storage } = setup();
    repo.rows.set(U, { data: withEvents("1"), rev: 3 });
    writeSyncMeta(storage, { userId: U, rev: 3, dirty: false });
    await sync.removeRemote();
    expect(repo.rows.has(U)).toBe(false);
    expect(sync.meta()).toMatchObject({ rev: null, dirty: false });

    // 다른 기기: 예전 rev 3을 기억하는 깨끗한 사본
    const phoneStorage = new MemoryStorage();
    writeSyncMeta(phoneStorage, { userId: U, rev: 3, dirty: false });
    const phone = new CloudSync(repo, phoneStorage, U);
    const phoneLocal = withEvents("1");
    const r = await phone.pull(() => phoneLocal);
    expect(r.data.events).toEqual([]);
    expect(r.push).toBe(false);
  });
});

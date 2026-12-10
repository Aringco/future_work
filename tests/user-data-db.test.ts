// @vitest-environment node
import { describe, expect, it } from "vitest";
import { openUserDataDb } from "@/lib/server/user-data-db";

describe("user-data-db (SQLite 계정 저장소)", () => {
  const json = (n: number) => JSON.stringify({ version: 1, n });

  it("없으면 null, 만들면 rev 1", () => {
    const db = openUserDataDb(":memory:");
    expect(db.fetch("google:1")).toBeNull();
    const row = db.insert("google:1", json(1));
    expect(row).toMatchObject({ data: { n: 1 }, rev: 1 });
    expect(db.fetch("google:1")).toMatchObject({ data: { n: 1 }, rev: 1 });
  });

  it("같은 사용자를 두 번 만들면 conflict", () => {
    const db = openUserDataDb(":memory:");
    db.insert("google:1", json(1));
    expect(db.insert("google:1", json(2))).toBe("conflict");
    expect(db.fetch("google:1")).toMatchObject({ data: { n: 1 }, rev: 1 });
  });

  it("읽은 rev와 같을 때만 고치고 rev+1, 낡은 rev는 conflict", () => {
    const db = openUserDataDb(":memory:");
    db.insert("google:1", json(1));
    expect(db.update("google:1", json(2), 1)).toMatchObject({ data: { n: 2 }, rev: 2 });
    expect(db.update("google:1", json(3), 1)).toBe("conflict");
    expect(db.fetch("google:1")).toMatchObject({ data: { n: 2 }, rev: 2 });
    expect(db.update("google:none", json(1), 1)).toBe("conflict");
  });

  it("삭제는 그 사용자 행만", () => {
    const db = openUserDataDb(":memory:");
    db.insert("google:1", json(1));
    db.insert("google:2", json(2));
    db.remove("google:1");
    expect(db.fetch("google:1")).toBeNull();
    expect(db.fetch("google:2")).not.toBeNull();
  });
});

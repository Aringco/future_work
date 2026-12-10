import "server-only";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { DatabaseSync } from "node:sqlite";

/**
 * 계정 동기화 저장소: 사용자당 1행(JSON)을 SQLite 파일 하나에 둔다.
 * 예전 Supabase의 public.user_data와 같은 규칙 — rev는 "내가 읽은 rev와 같을 때만" 갱신하고 +1 (낙관적 동시성 제어).
 *
 * 파일 위치: CAREER_DB_PATH (Docker: /app/state/career.db, 개발: .data/career.db).
 * WAL 모드라 같은 폴더에 -wal·-shm 파일이 함께 생긴다 → 폴더째 보관·백업한다.
 */

export interface StoredRow {
  data: unknown;
  rev: number;
  updatedAt: string;
}

export interface UserDataDb {
  fetch(userKey: string): StoredRow | null;
  /** 이미 행이 있으면 "conflict" (다른 기기가 먼저 만들었다) */
  insert(userKey: string, json: string): StoredRow | "conflict";
  /** rev가 baseRev와 다르면 "conflict" (그사이 다른 기기가 고쳤다) */
  update(userKey: string, json: string, baseRev: number): StoredRow | "conflict";
  remove(userKey: string): void;
}

interface RawRow {
  data: string;
  rev: number;
  updated_at: string;
}

const toRow = (r: RawRow): StoredRow => ({ data: JSON.parse(r.data), rev: Number(r.rev), updatedAt: r.updated_at });

export function openUserDataDb(path: string): UserDataDb {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  // 번들러가 node:sqlite를 모르는 경우가 있어 런타임 내장 모듈로 직접 읽는다
  const { DatabaseSync: Db } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
  const db: DatabaseSync = new Db(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS user_data (
      user_id    TEXT PRIMARY KEY,
      data       TEXT NOT NULL,
      rev        INTEGER NOT NULL DEFAULT 1 CHECK (rev >= 1),
      updated_at TEXT NOT NULL
    );
  `);

  const sel = db.prepare("SELECT data, rev, updated_at FROM user_data WHERE user_id = ?");
  const ins = db.prepare(
    "INSERT INTO user_data (user_id, data, rev, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT(user_id) DO NOTHING",
  );
  const upd = db.prepare("UPDATE user_data SET data = ?, rev = rev + 1, updated_at = ? WHERE user_id = ? AND rev = ?");
  const del = db.prepare("DELETE FROM user_data WHERE user_id = ?");
  const now = () => new Date().toISOString();
  const get = (key: string) => {
    const r = sel.get(key) as RawRow | undefined;
    return r ? toRow(r) : null;
  };

  return {
    fetch: get,
    insert(key, json) {
      if (Number(ins.run(key, json, now()).changes) === 0) return "conflict";
      return get(key)!;
    },
    update(key, json, baseRev) {
      if (Number(upd.run(json, now(), key, baseRev).changes) === 0) return "conflict";
      return get(key)!;
    },
    remove(key) {
      del.run(key);
    },
  };
}

let shared: UserDataDb | null = null;

/** 서버 전체에서 한 연결만 쓴다 */
export function userDataDb(): UserDataDb {
  shared ??= openUserDataDb(process.env.CAREER_DB_PATH?.trim() || ".data/career.db");
  return shared;
}

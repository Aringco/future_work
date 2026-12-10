import { mergeUserData } from "@/lib/storage/backup";
import { emptyUserData } from "@/lib/storage/schema";
import type { UserData } from "@/types/user-data";

/**
 * 이 브라우저의 로컬 사본이 어느 계정의 것이고, 서버의 어느 버전(rev)에서 왔는지.
 * localStorage에 따로 저장한다 (페이지를 닫는 순간에는 서버 저장을 끝낼 수 없으므로 dirty가 다음 방문까지 남아야 한다).
 */
export interface SyncMeta {
  /** 로컬 사본의 주인 ("google:<Google 계정 고유 ID>") */
  userId: string;
  /** 로컬 사본의 기준이 된 서버 rev. 서버에 아직 행이 없으면 null */
  rev: number | null;
  /** 기준 rev 이후 로컬에서 바뀌었는데 아직 서버에 올리지 못함 */
  dirty: boolean;
  /** 마지막으로 서버와 맞춘 시각 (ISO) */
  syncedAt?: string;
}

export interface RemoteRow {
  data: UserData;
  rev: number;
  updatedAt?: string;
}

export interface ReconcileResult {
  /** 화면과 로컬에 반영할 데이터 */
  data: UserData;
  /** data를 서버에 올려야 하는지 */
  push: boolean;
  /** 올릴 때 기준 rev (null이면 새 행 insert) */
  baseRev: number | null;
}

/** 키 순서와 무관한 직렬화 (Postgres jsonb는 키 순서를 바꾸므로 단순 JSON.stringify로는 비교할 수 없다) */
export function stableStringify(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

export function sameData(a: UserData, b: UserData): boolean {
  return a === b || stableStringify(a) === stableStringify(b);
}

/**
 * 로그인 직후·다시 방문했을 때 로컬 사본과 서버 데이터를 맞춘다.
 *
 * - 같은 계정의 사본이고 서버가 그대로면: 로컬 유지 (dirty면 올림)
 * - 같은 계정의 사본인데 서버가 바뀌었으면: 로컬이 깨끗하면 서버 것을, 둘 다 바뀌었으면 병합해 올림
 *   (병합은 이 경우에만 한다. 평소에 병합하면 다른 기기에서 지운 일정이 되살아난다)
 * - 로그인 전에 쓰던 사본(주인 없음)이면: 서버 데이터에 병합해 올림 (첫 로그인 시 기존 데이터 옮기기)
 * - 다른 계정의 사본이면: 버리고 서버 것을 씀 (다른 사람 데이터가 섞이지 않게)
 */
export function reconcile(local: UserData, meta: SyncMeta | null, userId: string, remote: RemoteRow | null): ReconcileResult {
  const own = meta?.userId === userId;
  const otherUser = meta !== null && !own;

  if (!remote) {
    if (otherUser) return { data: emptyUserData(), push: false, baseRev: null };
    // 이 계정의 사본이었고 서버 행이 있었는데 사라졌다 = 다른 기기에서 데이터를 초기화함
    if (own && meta.rev !== null && !meta.dirty) return { data: emptyUserData(), push: false, baseRev: null };
    return { data: local, push: !sameData(local, emptyUserData()), baseRev: null };
  }

  if (otherUser) return { data: remote.data, push: false, baseRev: remote.rev };

  if (own) {
    if (meta.rev === remote.rev) return { data: local, push: meta.dirty, baseRev: remote.rev };
    if (!meta.dirty) return { data: remote.data, push: false, baseRev: remote.rev };
  }

  // 주인 없는 사본(로그인 전 데이터) 또는 양쪽 모두 바뀜 → 서버 우선 병합
  const merged = mergeUserData(remote.data, local);
  const push = !sameData(merged, remote.data);
  return { data: push ? merged : remote.data, push, baseRev: remote.rev };
}

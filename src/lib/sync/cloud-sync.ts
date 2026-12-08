import { mergeUserData } from "@/lib/storage/backup";
import type { UserData } from "@/types/user-data";
import { reconcile, sameData, type ReconcileResult, type RemoteRow, type SyncMeta } from "./reconcile";

export const SYNC_META_KEY = "career-dashboard:sync";

/** 서버 저장소. 조건부 갱신이 실패하면(다른 기기가 먼저 바꿈) "conflict"를 돌려준다 */
export interface RemoteRepo {
  fetch(userId: string): Promise<RemoteRow | null>;
  insert(userId: string, data: UserData): Promise<RemoteRow | "conflict">;
  update(userId: string, data: UserData, baseRev: number): Promise<RemoteRow | "conflict">;
  remove(userId: string): Promise<void>;
}

/** 서버 데이터가 앱 형식에 맞지 않을 때 (덮어쓰지 않고 동기화를 멈춘다) */
export class RemoteDataError extends Error {
  constructor() {
    super("계정에 저장된 데이터 형식을 읽을 수 없어 동기화를 멈췄습니다. 이 브라우저의 데이터는 그대로 둡니다.");
  }
}

export function readSyncMeta(storage: Storage): SyncMeta | null {
  try {
    const raw = storage.getItem(SYNC_META_KEY);
    if (!raw) return null;
    const m = JSON.parse(raw) as Partial<SyncMeta>;
    if (typeof m.userId !== "string" || !m.userId) return null;
    return { userId: m.userId, rev: typeof m.rev === "number" ? m.rev : null, dirty: m.dirty === true, ...(typeof m.syncedAt === "string" ? { syncedAt: m.syncedAt } : {}) };
  } catch {
    return null;
  }
}

export function writeSyncMeta(storage: Storage, meta: SyncMeta | null): void {
  try {
    if (meta) storage.setItem(SYNC_META_KEY, JSON.stringify(meta));
    else storage.removeItem(SYNC_META_KEY);
  } catch {
    /* 저장소 접근 불가 (사생활 보호 모드 등): 다음 방문 때 다시 맞춘다 */
  }
}

const MAX_CONFLICT_RETRIES = 3;

/**
 * 한 계정의 로컬 사본 ↔ 서버 동기화.
 * 메타(주인·rev·dirty)는 매번 localStorage에서 새로 읽는다 (여러 탭이 같은 메타를 공유하므로).
 */
export class CloudSync {
  constructor(
    private readonly repo: RemoteRepo,
    private readonly storage: Storage,
    readonly userId: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  meta(): SyncMeta | null {
    return readSyncMeta(this.storage);
  }

  /** 이 계정의 사본이 확인된 뒤의 로컬 변경 표시. 확인 전(다른 계정의 사본일 수 있음)에는 아무것도 하지 않는다 */
  markDirty(): void {
    const m = this.meta();
    if (m?.userId !== this.userId || m.dirty) return;
    writeSyncMeta(this.storage, { ...m, dirty: true });
  }

  /** 로컬이 서버와 내용이 같다고 확인되었을 때 (올릴 필요 없음) */
  markClean(): void {
    const m = this.meta();
    if (m?.userId !== this.userId || !m.dirty) return;
    writeSyncMeta(this.storage, { ...m, dirty: false });
  }

  isDirty(): boolean {
    const m = this.meta();
    return m?.userId === this.userId && m.dirty;
  }

  /**
   * 서버에서 받아 로컬과 맞춘다. 결과 data를 화면·로컬에 반영하고, push가 true면 push()를 부른다.
   * @param getLocal 현재 로컬 데이터. 받는 동안 사용자가 고쳤으면 그 변경도 살린다
   */
  async pull(getLocal: () => UserData): Promise<ReconcileResult> {
    const before = getLocal();
    const remote = await this.repo.fetch(this.userId);
    const local = getLocal();
    let meta = this.meta();
    if (local !== before && meta?.userId === this.userId) meta = { ...meta, dirty: true };
    const r = reconcile(local, meta, this.userId, remote);
    writeSyncMeta(this.storage, { userId: this.userId, rev: r.baseRev, dirty: r.push, syncedAt: this.now().toISOString() });
    return r;
  }

  /**
   * 로컬 데이터를 서버에 올린다. 다른 기기가 먼저 바꿨으면 서버 우선으로 병합해 다시 올린다.
   * @returns 서버에 저장된 최종 데이터 (병합이 일어났으면 data와 다르다)
   */
  async push(data: UserData): Promise<UserData> {
    let current = data;
    let baseRev = this.meta()?.userId === this.userId ? (this.meta()?.rev ?? null) : null;
    for (let attempt = 0; attempt <= MAX_CONFLICT_RETRIES; attempt++) {
      const res = baseRev === null ? await this.repo.insert(this.userId, current) : await this.repo.update(this.userId, current, baseRev);
      if (res !== "conflict") {
        writeSyncMeta(this.storage, { userId: this.userId, rev: res.rev, dirty: false, syncedAt: this.now().toISOString() });
        return current;
      }
      // 충돌: 서버 최신본을 받아 병합 후 재시도 (양쪽 모두 바뀐 경우이므로 병합이 맞다)
      const remote = await this.repo.fetch(this.userId);
      if (!remote) {
        baseRev = null;
        continue;
      }
      const merged = mergeUserData(remote.data, current);
      if (sameData(merged, remote.data)) {
        writeSyncMeta(this.storage, { userId: this.userId, rev: remote.rev, dirty: false, syncedAt: this.now().toISOString() });
        return remote.data;
      }
      current = merged;
      baseRev = remote.rev;
    }
    throw new Error("다른 기기와 동시에 저장하는 충돌이 반복되어 잠시 후 다시 시도합니다.");
  }

  /** 서버의 이 계정 데이터를 지운다 (로컬 사본은 호출한 쪽에서 비운다) */
  async removeRemote(): Promise<void> {
    await this.repo.remove(this.userId);
    writeSyncMeta(this.storage, { userId: this.userId, rev: null, dirty: false, syncedAt: this.now().toISOString() });
  }
}

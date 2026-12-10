"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { applyCart, type ApplyResult, type CartItem } from "@/lib/cart";
import { mergeUserData } from "@/lib/storage/backup";
import { createLocalStore } from "@/lib/storage/local-store";
import * as ops from "@/lib/storage/operations";
import { emptyUserData } from "@/lib/storage/schema";
import type { UserDataStore } from "@/lib/storage/store";
import { getSupabase } from "@/lib/supabase/client";
import { CloudSync, readSyncMeta, RemoteDataError, writeSyncMeta, type RemoteRepo } from "@/lib/sync/cloud-sync";
import { stableStringify } from "@/lib/sync/reconcile";
import { createSupabaseRepo } from "@/lib/sync/supabase-repo";
import type { ExamDateKind, ExamSchedule } from "@/types/exam";
import type { JobPosting, LocalJobFilters, SavedJobFilters } from "@/types/job";
import type { JobScheduleItem } from "@/lib/job-schedule";
import { capResume, isEmptyResume } from "@/lib/resume";
import type { FootprintRecord, MonthlyPlan, QnetFavorite, Resume, SpacePrefs, UserData, UserEvent } from "@/types/user-data";

/**
 * 계정 동기화 상태.
 * off: 로그인하지 않음(이 브라우저에만 저장) · syncing: 서버와 주고받는 중 · synced: 서버와 같음
 * pending: 바뀐 내용을 곧 올림 · error: 실패 (다음 기회에 다시 시도)
 */
export type SyncStatus = "off" | "syncing" | "synced" | "pending" | "error";

export interface SyncState {
  status: SyncStatus;
  /** 마지막으로 서버와 맞춘 시각 (ISO) */
  lastSyncedAt: string | null;
  error: string | null;
}

export interface UserDataApi {
  data: UserData;
  /** localStorage에서 읽기 전에는 false (SSR·첫 렌더) */
  loaded: boolean;
  warning: string | null;
  dismissWarning: () => void;
  /** 이번 방문을 시작할 때 이미 본 공고 id. 첫 방문이면 undefined (모든 공고에 NEW가 붙지 않도록) */
  initialSeenJobIds: ReadonlySet<string> | undefined;

  upsertEvent: (e: UserEvent) => void;
  removeEvent: (id: string) => void;
  /** 여러 일정 한 번에 삭제 (관련 일정 일괄 삭제) */
  removeEvents: (ids: string[]) => void;
  /** 내 발자취 기록 저장(null이면 삭제). removeIds가 있으면 그 일정도 달력에서 함께 지운다 */
  setRecord: (key: string, rec: FootprintRecord | null, removeIds?: string[]) => void;
  /** 내 공간 슬라이드 설정 */
  setSpace: (space: SpacePrefs) => void;
  /** 입사지원 정보 저장 (모두 비면 필드를 지운다) */
  setResume: (resume: Resume) => void;
  addExam: (s: ExamSchedule, kinds: ExamDateKind[]) => { added: number; skipped: number };
  removeExam: (scheduleKey: string) => number;
  addedKinds: (scheduleKey: string) => ReadonlySet<ExamDateKind>;
  /** 공고의 모든 일정 담기. 담긴 일정 목록 (이미 담겼거나 일정이 없으면 빈 배열) */
  addJob: (job: JobPosting) => JobScheduleItem[];
  removeJob: (jobId: string) => void;
  isJobAdded: (jobId: string) => boolean;
  markJobsSeen: (ids: string[]) => void;
  setPlan: (month: string, plan: MonthlyPlan) => void;
  importData: (incoming: UserData, mode: "merge" | "replace") => void;
  /** Q-net 관심 종목 저장 (null이면 기본값으로) */
  setQnetFavorites: (list: QnetFavorite[] | null) => void;
  /** 어학자격 섹션에서 켜 둔 시험 저장 */
  setLangTests: (ids: string[]) => void;
  /** 채용공고 필터 저장 (null이면 지운다 → 기본 필터) */
  setJobFilters: (f: SavedJobFilters | null) => void;
  setLocalJobFilters: (f: LocalJobFilters | null) => void;

  /** 담을 항목(장바구니)을 달력·연간 계획에 넣는다 */
  applyCart: (items: CartItem[]) => Omit<ApplyResult, "data">;

  sync: SyncState;
  /**
   * 로그인한 계정의 첫 맞추기가 끝났는지. 끝나기 전에 고치면 다른 계정 사본으로 판정되어 버려질 수 있으므로
   * 담기 같은 큰 변경은 이 값이 true일 때만 한다 (로그인하지 않았으면 false)
   */
  syncReady: boolean;
  /** 지금 서버와 맞추기 (로그인 중일 때만) */
  syncNow: () => Promise<void>;
  /**
   * 올리지 못한 변경을 먼저 올린 뒤 로그아웃하고, 이 브라우저의 사본을 지운다 (데이터는 계정에 남는다).
   * 올리지 못한 변경이 남으면 로그아웃하지 않고 false. force면 그 변경을 버리고 로그아웃한다
   */
  signOut: (opts?: { force?: boolean }) => Promise<boolean>;
  /** 모든 데이터 초기화: 이 브라우저의 사본과, 로그인 중이면 계정에 저장된 데이터까지 지운다 */
  resetAll: () => Promise<void>;
}

/** 저장 필드 하나를 바꾼다 (null이면 지운다). 값이 같으면 같은 객체를 돌려줘 저장·동기화를 건너뛴다 */
function withField<K extends "savedJobFilters" | "savedLocalJobFilters">(d: UserData, key: K, value: UserData[K] | null): UserData {
  if (stableStringify(d[key] ?? null) === stableStringify(value ?? null)) return d;
  const next: UserData = { ...d };
  if (value) next[key] = value;
  else delete next[key];
  return next;
}

const UserDataContext = createContext<UserDataApi | null>(null);

const SAVE_DEBOUNCE_MS = 300;
/** 서버로 올리기 전 대기 (연달아 고칠 때 한 번에 올림) */
const PUSH_DEBOUNCE_MS = 2000;
/** 창으로 돌아왔을 때 다른 기기의 변경을 확인하는 최소 간격 */
const PULL_INTERVAL_MS = 30_000;
/** 실패 후 다시 시도 */
const RETRY_MS = 30_000;

const SYNC_OFF: SyncState = { status: "off", lastSyncedAt: null, error: null };

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "알 수 없는 오류";
}

export function UserDataProvider({ children, store: injected, repo: injectedRepo }: { children: ReactNode; store?: UserDataStore; repo?: RemoteRepo }) {
  const auth = useAuth();
  const userId = auth.user?.id ?? null;
  const authSignOut = auth.signOut;

  const [data, setData] = useState<UserData>(emptyUserData);
  const [loaded, setLoaded] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [initialSeenJobIds, setInitialSeen] = useState<ReadonlySet<string> | undefined>(undefined);
  const [sync, setSync] = useState<SyncState>(SYNC_OFF);
  const storeRef = useRef<UserDataStore | null>(null);
  const dataRef = useRef(data);
  /** 이미 로컬에 저장돼 있거나(불러온 값·다른 탭의 값) 서버에서 받은 값. 이것과 같으면 저장·업로드하지 않는다 */
  const persisted = useRef<UserData | null>(null);

  // ── 계정 동기화 상태 (렌더와 무관하므로 ref) ──
  const syncRef = useRef<CloudSync | null>(null);
  /** 현재 계정의 첫 맞추기(pull)가 끝났는지. 끝나기 전에는 올리지 않는다 */
  const syncReady = useRef(false);
  const [syncReadyState, setSyncReadyState] = useState(false);
  const markReady = useCallback((v: boolean) => {
    syncReady.current = v;
    setSyncReadyState(v);
  }, []);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pushing = useRef<Promise<void> | null>(null);
  const pushAgain = useRef(false);
  const pulling = useRef(false);
  const lastPullAt = useRef(0);
  /** 서버와 같다고 확인된 내용 (같은 내용이면 다시 올리지 않음) */
  const syncedJson = useRef<string | null>(null);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  /** 화면에 반영하되 사용자 변경으로 치지 않는다 (서버·다른 탭에서 온 값) */
  const adopt = useCallback((d: UserData, saveLocal: boolean) => {
    if (d === dataRef.current) return;
    if (saveLocal) storeRef.current?.save(d);
    persisted.current = d;
    dataRef.current = d;
    setData(d);
  }, []);

  // 하이드레이션 이후에만 읽는다 (서버 렌더와 첫 클라이언트 렌더는 빈 상태)
  useEffect(() => {
    const store = injected ?? createLocalStore(window.localStorage);
    storeRef.current = store;
    const res = store.load();
    persisted.current = res.data;
    dataRef.current = res.data;
    setData(res.data);
    setWarning(res.warning ?? null);
    setInitialSeen(res.data.seenJobIds.length ? new Set(res.data.seenJobIds) : undefined);
    setLoaded(true);
    // 다른 탭에서 바뀌면 따라간다 (그 탭이 저장·업로드하므로 여기서는 다시 하지 않음)
    return store.subscribe((d) => adopt(d, false));
  }, [injected, adopt]);

  const setSyncError = useCallback((e: unknown) => {
    setSync((s) => ({ ...s, status: "error", error: errorMessage(e) }));
  }, []);

  /** 바뀐 로컬 데이터를 서버에 올린다. 이미 올리는 중이면 끝난 뒤 한 번 더 */
  const runPush = useCallback((): Promise<void> => {
    clearTimeout(pushTimer.current);
    const s = syncRef.current;
    if (!s || !syncReady.current) return Promise.resolve();
    if (pushing.current) {
      pushAgain.current = true;
      return pushing.current;
    }
    const snapshot = dataRef.current;
    if (!s.isDirty()) return Promise.resolve();
    if (syncedJson.current !== null && stableStringify(snapshot) === syncedJson.current) {
      // 고쳤다가 원래대로 되돌린 경우 등: 올릴 필요 없음
      s.markClean();
      setSync((st) => ({ ...st, status: "synced", error: null }));
      return Promise.resolve();
    }
    setSync((st) => ({ ...st, status: "syncing", error: null }));
    const job = (async () => {
      try {
        const saved = await s.push(snapshot);
        if (syncRef.current !== s) return;
        syncedJson.current = stableStringify(saved);
        if (dataRef.current === snapshot) {
          // 다른 기기 변경과 병합되었으면 그 결과를 반영
          adopt(saved, true);
        } else {
          // 올리는 동안 또 고쳤다: 병합이 있었다면 합쳐서, 아니면 그대로 다시 올린다
          if (saved !== snapshot) {
            const next = mergeUserData(saved, dataRef.current);
            dataRef.current = next;
            setData(next);
          }
          s.markDirty();
          pushAgain.current = true;
        }
        setSync({ status: s.isDirty() ? "pending" : "synced", lastSyncedAt: new Date().toISOString(), error: null });
      } catch (e) {
        if (syncRef.current !== s) return;
        setSyncError(e);
        clearTimeout(retryTimer.current);
        retryTimer.current = setTimeout(() => void runPush(), RETRY_MS);
      } finally {
        pushing.current = null;
        if (pushAgain.current && syncRef.current === s) {
          pushAgain.current = false;
          clearTimeout(pushTimer.current);
          pushTimer.current = setTimeout(() => void runPush(), PUSH_DEBOUNCE_MS);
        }
      }
    })();
    pushing.current = job;
    return job;
  }, [adopt, setSyncError]);

  /** 서버에서 받아 맞춘다 (로그인 직후·창으로 돌아왔을 때) */
  const runPull = useCallback(async () => {
    const s = syncRef.current;
    if (!s || pulling.current || pushing.current) return;
    pulling.current = true;
    setSync((st) => ({ ...st, status: "syncing", error: null }));
    try {
      const r = await s.pull(() => dataRef.current);
      if (syncRef.current !== s) return;
      lastPullAt.current = Date.now();
      adopt(r.data, true);
      markReady(true);
      if (r.push) {
        pulling.current = false;
        await runPush();
      } else {
        syncedJson.current = stableStringify(r.data);
        setSync({ status: "synced", lastSyncedAt: new Date().toISOString(), error: null });
      }
    } catch (e) {
      if (syncRef.current !== s) return;
      setSyncError(e);
      clearTimeout(retryTimer.current);
      // 형식 오류는 다시 받아도 같으므로 재시도하지 않는다 ("지금 동기화"로 수동 재시도 가능)
      if (!(e instanceof RemoteDataError)) retryTimer.current = setTimeout(() => void runPull(), RETRY_MS);
    } finally {
      pulling.current = false;
    }
  }, [adopt, runPush, setSyncError, markReady]);

  // 로그인한 계정이 바뀌면 동기화를 새로 시작한다
  useEffect(() => {
    if (!loaded) return;
    const sb = injectedRepo ? null : getSupabase();
    const repo = injectedRepo ?? (sb ? createSupabaseRepo(sb) : null);
    if (!userId || !repo) {
      syncRef.current = null;
      markReady(false);
      setSync(SYNC_OFF);
      return;
    }
    const s = new CloudSync(repo, window.localStorage, userId);
    syncRef.current = s;
    markReady(false);
    syncedJson.current = null;
    const meta = readSyncMeta(window.localStorage);
    setSync({ status: "syncing", lastSyncedAt: meta?.userId === userId ? (meta.syncedAt ?? null) : null, error: null });
    void runPull();

    // 다른 기기에서 고친 내용 확인: 창으로 돌아오거나 인터넷이 다시 연결될 때
    const refresh = () => {
      if (syncRef.current !== s) return;
      if (!syncReady.current) return void runPull();
      if (s.isDirty()) return void runPush();
      if (Date.now() - lastPullAt.current >= PULL_INTERVAL_MS) void runPull();
    };
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refresh);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refresh);
      clearTimeout(pushTimer.current);
      clearTimeout(retryTimer.current);
      if (syncRef.current === s) syncRef.current = null;
      markReady(false);
    };
  }, [loaded, userId, injectedRepo, runPull, runPush, markReady]);

  // 사용자가 바꾸면: 로컬 저장(debounce) + 계정에 올릴 표시 + 업로드 예약. 페이지를 떠날 때는 로컬에 즉시 저장
  useEffect(() => {
    if (!loaded || data === persisted.current) return;
    const s = syncRef.current;
    if (s) {
      s.markDirty();
      if (syncReady.current) {
        setSync((st) => (st.status === "syncing" ? st : { ...st, status: "pending" }));
        clearTimeout(pushTimer.current);
        pushTimer.current = setTimeout(() => void runPush(), PUSH_DEBOUNCE_MS);
      }
    } else {
      // 로그인이 풀린 채(세션 만료·로그인 확인 전) 고친 계정 사본: 같은 계정으로 다시 로그인하면 올리도록 표시
      const m = readSyncMeta(window.localStorage);
      if (m && !m.dirty) writeSyncMeta(window.localStorage, { ...m, dirty: true });
    }
    const t = setTimeout(() => {
      storeRef.current?.save(data);
      persisted.current = data;
    }, SAVE_DEBOUNCE_MS);
    const flush = () => storeRef.current?.save(dataRef.current);
    window.addEventListener("pagehide", flush);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pagehide", flush);
    };
  }, [data, loaded, runPush]);

  /** 동기적으로 결과가 필요한 연산: 최신 값(dataRef)으로 계산 후 반영 */
  const apply = useCallback((next: UserData) => {
    if (next === dataRef.current) return;
    dataRef.current = next;
    setData(next);
  }, []);

  const syncNow = useCallback(async () => {
    const s = syncRef.current;
    if (!s) return;
    if (syncReady.current && s.isDirty()) await runPush();
    else await runPull();
  }, [runPull, runPush]);

  const signOut = useCallback(
    async (opts?: { force?: boolean }) => {
      const s = syncRef.current;
      if (s && !opts?.force) {
        if (pushing.current) await pushing.current;
        if (s.isDirty() && syncReady.current) await runPush();
        if (s.isDirty()) return false;
      }
      await authSignOut();
      syncRef.current = null;
      markReady(false);
      // 공용 PC를 생각해 이 브라우저의 사본을 지운다 (데이터는 계정에 남아 있다)
      writeSyncMeta(window.localStorage, null);
      adopt(emptyUserData(), true);
      setInitialSeen(undefined);
      return true;
    },
    [authSignOut, runPush, adopt, markReady],
  );

  const resetAll = useCallback(async () => {
    const s = syncRef.current;
    if (s) {
      clearTimeout(pushTimer.current);
      if (pushing.current) await pushing.current;
      await s.removeRemote();
      syncedJson.current = stableStringify(emptyUserData());
      setSync({ status: "synced", lastSyncedAt: new Date().toISOString(), error: null });
    }
    adopt(emptyUserData(), true);
  }, [adopt]);

  const api = useMemo<UserDataApi>(
    () => ({
      data,
      loaded,
      warning,
      dismissWarning: () => setWarning(null),
      initialSeenJobIds,
      upsertEvent: (e) => apply(ops.upsertEvent(dataRef.current, e)),
      removeEvent: (id) => apply(ops.removeEvent(dataRef.current, id)),
      removeEvents: (ids) => apply(ops.removeEvents(dataRef.current, ids)),
      setRecord: (key, rec, removeIds) => {
        const next = ops.setRecord(dataRef.current, key, rec);
        apply(removeIds?.length ? ops.removeEvents(next, removeIds) : next);
      },
      setSpace: (space) => apply({ ...dataRef.current, space }),
      setResume: (resume) => {
        const { resume: _old, ...rest } = dataRef.current;
        void _old;
        apply(isEmptyResume(resume) ? rest : { ...rest, resume: capResume(resume) });
      },
      addExam: (s, kinds) => {
        const r = ops.addExam(dataRef.current, s, kinds);
        apply(r.data);
        return { added: r.added, skipped: r.skipped };
      },
      removeExam: (key) => {
        const r = ops.removeExam(dataRef.current, key);
        apply(r.data);
        return r.removed;
      },
      addedKinds: (key) => ops.addedKinds(data, key),
      addJob: (job) => {
        const r = ops.addJob(dataRef.current, job);
        apply(r.data);
        return r.added;
      },
      removeJob: (id) => apply(ops.removeJob(dataRef.current, id)),
      isJobAdded: (id) => ops.isJobAdded(data, id),
      markJobsSeen: (ids) => apply(ops.markJobsSeen(dataRef.current, ids)),
      setPlan: (month, plan) => apply(ops.setPlan(dataRef.current, month, plan)),
      importData: (incoming, mode) => apply(mode === "replace" ? incoming : mergeUserData(dataRef.current, incoming)),
      setQnetFavorites: (list) => {
        const cur = dataRef.current;
        const { jm: _old, ...rest } = cur.savedQnetFilters ?? {};
        void _old;
        apply({ ...cur, savedQnetFilters: list ? { ...rest, jm: list } : rest });
      },
      setLangTests: (ids) => apply({ ...dataRef.current, savedLangTests: ids }),
      setJobFilters: (f) => apply(withField(dataRef.current, "savedJobFilters", f)),
      setLocalJobFilters: (f) => apply(withField(dataRef.current, "savedLocalJobFilters", f)),
      applyCart: (items) => {
        const { data: next, ...summary } = applyCart(dataRef.current, items);
        apply(next);
        return summary;
      },
      sync,
      syncReady: syncReadyState,
      syncNow,
      signOut,
      resetAll,
    }),
    [data, loaded, warning, initialSeenJobIds, apply, sync, syncReadyState, syncNow, signOut, resetAll],
  );

  return <UserDataContext.Provider value={api}>{children}</UserDataContext.Provider>;
}

export function useUserData(): UserDataApi {
  const ctx = useContext(UserDataContext);
  if (!ctx) throw new Error("useUserData는 UserDataProvider 안에서만 쓸 수 있습니다.");
  return ctx;
}

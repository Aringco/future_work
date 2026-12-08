"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { mergeUserData } from "@/lib/storage/backup";
import { createLocalStore } from "@/lib/storage/local-store";
import * as ops from "@/lib/storage/operations";
import { emptyUserData } from "@/lib/storage/schema";
import type { UserDataStore } from "@/lib/storage/store";
import type { ExamDateKind, ExamSchedule } from "@/types/exam";
import type { JobPosting } from "@/types/job";
import type { JobScheduleItem } from "@/lib/job-schedule";
import type { MonthlyPlan, QnetFavorite, UserData, UserEvent } from "@/types/user-data";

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
}

const UserDataContext = createContext<UserDataApi | null>(null);

const SAVE_DEBOUNCE_MS = 300;

export function UserDataProvider({ children, store: injected }: { children: ReactNode; store?: UserDataStore }) {
  const [data, setData] = useState<UserData>(emptyUserData);
  const [loaded, setLoaded] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [initialSeenJobIds, setInitialSeen] = useState<ReadonlySet<string> | undefined>(undefined);
  const storeRef = useRef<UserDataStore | null>(null);
  const dataRef = useRef(data);
  const skipNextSave = useRef(false);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  // 하이드레이션 이후에만 읽는다 (서버 렌더와 첫 클라이언트 렌더는 빈 상태)
  useEffect(() => {
    const store = injected ?? createLocalStore(window.localStorage);
    storeRef.current = store;
    const res = store.load();
    skipNextSave.current = true;
    dataRef.current = res.data;
    setData(res.data);
    setWarning(res.warning ?? null);
    setInitialSeen(res.data.seenJobIds.length ? new Set(res.data.seenJobIds) : undefined);
    setLoaded(true);
    // 다른 탭에서 바뀌면 따라간다 (다시 저장하지 않음)
    return store.subscribe((d) => {
      skipNextSave.current = true;
      dataRef.current = d;
      setData(d);
    });
  }, [injected]);

  // 변경 시 저장 (입력 중 과도한 쓰기를 막기 위해 debounce) + 페이지를 떠날 때 즉시 저장
  useEffect(() => {
    if (!loaded) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    const t = setTimeout(() => storeRef.current?.save(data), SAVE_DEBOUNCE_MS);
    const flush = () => storeRef.current?.save(dataRef.current);
    window.addEventListener("pagehide", flush);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pagehide", flush);
    };
  }, [data, loaded]);

  /** 동기적으로 결과가 필요한 연산: 최신 값(dataRef)으로 계산 후 반영 */
  const apply = useCallback((next: UserData) => {
    if (next === dataRef.current) return;
    dataRef.current = next;
    setData(next);
  }, []);

  const api = useMemo<UserDataApi>(
    () => ({
      data,
      loaded,
      warning,
      dismissWarning: () => setWarning(null),
      initialSeenJobIds,
      upsertEvent: (e) => apply(ops.upsertEvent(dataRef.current, e)),
      removeEvent: (id) => apply(ops.removeEvent(dataRef.current, id)),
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
    }),
    [data, loaded, warning, initialSeenJobIds, apply],
  );

  return <UserDataContext.Provider value={api}>{children}</UserDataContext.Provider>;
}

export function useUserData(): UserDataApi {
  const ctx = useContext(UserDataContext);
  if (!ctx) throw new Error("useUserData는 UserDataProvider 안에서만 쓸 수 있습니다.");
  return ctx;
}

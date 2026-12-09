"use client";

import { useMemo } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useUserData } from "@/hooks/useUserData";
import { todayKST } from "@/lib/date";
import { deriveGroups, pendingGroups } from "@/lib/footprints";

/**
 * 내 발자취에서 기록할 일정 수 (상단 메뉴 배지용).
 * 로그인이 필요한데 로그인하지 않았거나 데이터를 아직 읽지 않았으면 0.
 */
export function usePendingFootprints(): number {
  const auth = useAuth();
  const ud = useUserData();
  const today = todayKST();
  const blocked = auth.configured && (!auth.ready || !auth.user);
  return useMemo(() => {
    if (blocked || !ud.loaded) return 0;
    return pendingGroups(deriveGroups(ud.data.events, today), ud.data.records).length;
  }, [blocked, ud.loaded, ud.data.events, ud.data.records, today]);
}

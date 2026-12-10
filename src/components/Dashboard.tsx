"use client";

import Stack from "@mui/material/Stack";
import { useCallback, useMemo } from "react";
import { CartBar } from "@/components/CartBar";
import { JobSection } from "@/components/sections/JobSection";
import { LanguageSection } from "@/components/sections/LanguageSection";
import { LocalJobSection } from "@/components/sections/LocalJobSection";
import { QnetSection } from "@/components/sections/QnetSection";
import type { ExamPickBridge } from "@/components/sections/exam-shared";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Feedback";
import { useToast } from "@/components/ui/Toast";
import { FAVORITE_JM } from "@/config/qnet";
import { useCart } from "@/hooks/useCart";
import { useUserData } from "@/hooks/useUserData";
import { jobCartKey } from "@/lib/cart";
import { scheduleKeyOf } from "@/lib/calendar/to-events";

/**
 * 메인 화면: ①~④에서 카드를 골라 담을 항목에 모으고, 아래 [내 공간에 담기]로 내 공간(달력·연간 계획)에 넣는다.
 * 알림·로그인·사용자 데이터·담을 항목은 레이아웃의 Providers가 준다.
 */
export function Dashboard() {
  const ud = useUserData();
  const cart = useCart();
  const toast = useToast();

  // 내 공간에 담겼거나 담을 항목에 있는 시험 회차 (관심 종목에서 빼도 그 카드는 계속 보이게)
  const keepKeys = useMemo(() => {
    const keys = new Set(ud.data.events.filter((e) => e.source === "qnet" || e.source === "toeic").map((e) => scheduleKeyOf(e.sourceKey ?? "")).filter(Boolean));
    for (const it of cart.items) if (it.type === "exam") keys.add(it.key);
    return keys;
  }, [ud.data.events, cart.items]);

  const ready = ud.loaded && cart.loaded;
  const { stateOf, toggleExam, toggleJob } = cart;
  const bridge = useMemo<ExamPickBridge | undefined>(
    () => (ready ? { stateOf: (key) => stateOf(key, "exam"), toggle: toggleExam, keepKeys } : undefined),
    [ready, stateOf, toggleExam, keepKeys],
  );
  const jobPickState = useCallback((id: string) => stateOf(jobCartKey(id), "job"), [stateOf]);

  const { markJobsSeen, setQnetFavorites, setJobFilters, setLocalJobFilters } = ud;
  const onSeen = useCallback((ids: string[]) => markJobsSeen(ids), [markJobsSeen]);
  const qnetFavorites = ud.data.savedQnetFilters?.jm ?? FAVORITE_JM;

  return (
    <>
      {ud.warning && (
        <Notice>
          <Stack direction="row" sx={{ alignItems: "flex-start", justifyContent: "space-between", gap: 1.5 }}>
            <span>{ud.warning}</span>
            <Button size="sm" variant="ghost" onClick={ud.dismissWarning}>
              닫기
            </Button>
          </Stack>
        </Notice>
      )}
      <JobSection
        seenIds={ud.initialSeenJobIds}
        onSeen={ud.loaded ? onSeen : undefined}
        onPick={ready ? toggleJob : undefined}
        pickState={jobPickState}
        onToast={toast}
        savedFilters={ud.loaded ? (ud.data.savedJobFilters ?? null) : undefined}
        onSaveFilters={ud.loaded ? setJobFilters : undefined}
      />
      <LocalJobSection
        seenIds={ud.initialSeenJobIds}
        onSeen={ud.loaded ? onSeen : undefined}
        onPick={ready ? toggleJob : undefined}
        pickState={jobPickState}
        onToast={toast}
        savedFilters={ud.loaded ? (ud.data.savedLocalJobFilters ?? null) : undefined}
        onSaveFilters={ud.loaded ? setLocalJobFilters : undefined}
      />
      <QnetSection bridge={bridge} onToast={toast} favorites={qnetFavorites} onFavoritesChange={ud.loaded ? setQnetFavorites : undefined} />
      <LanguageSection bridge={bridge} onToast={toast} selected={ud.data.savedLangTests} onSelectedChange={ud.loaded ? ud.setLangTests : undefined} />
      <CartBar />
    </>
  );
}

"use client";

import Stack from "@mui/material/Stack";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarSection } from "@/components/sections/CalendarSection";
import { EventFormSection } from "@/components/sections/EventFormSection";
import { JobSection } from "@/components/sections/JobSection";
import { QnetSection } from "@/components/sections/QnetSection";
import { LanguageSection } from "@/components/sections/LanguageSection";
import type { ExamCalendarBridge } from "@/components/sections/exam-shared";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Feedback";
import { YearPlanSection } from "@/components/sections/YearPlanSection";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { UserDataProvider, useUserData } from "@/hooks/useUserData";
import { FAVORITE_JM } from "@/config/qnet";
import { scheduleKeyOf } from "@/lib/calendar/to-events";
import type { JobPosting } from "@/types/job";

export function Dashboard() {
  return (
    <ToastProvider>
      <UserDataProvider>
        <DashboardSections />
      </UserDataProvider>
    </ToastProvider>
  );
}

function DashboardSections() {
  const ud = useUserData();
  const toast = useToast();

  // 달력에 담긴 시험 회차 키 (관심 종목에서 빼도 담긴 회차 카드는 계속 보이게)
  const addedScheduleKeys = useMemo(
    () => new Set(ud.data.events.filter((e) => e.source === "qnet" || e.source === "toeic").map((e) => scheduleKeyOf(e.sourceKey ?? "")).filter(Boolean)),
    [ud.data.events],
  );
  const bridge = useMemo<ExamCalendarBridge | undefined>(
    () => (ud.loaded ? { addedKinds: ud.addedKinds, onAdd: ud.addExam, onRemove: ud.removeExam, addedScheduleKeys } : undefined),
    [ud.loaded, ud.addedKinds, ud.addExam, ud.removeExam, addedScheduleKeys],
  );

  // 달력 ↔ 일정 추가 폼 ↔ 연간 계획 사이의 연결 상태
  const [editingId, setEditingId] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<{ date: string; nonce: number } | null>(null);
  const [calendarFocus, setCalendarFocus] = useState<{ date: string; nonce: number } | null>(null);
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const startEdit = useCallback((id: string) => {
    setEditingId(id);
    requestAnimationFrame(() => scrollTo("add-event"));
  }, []);
  const pickDate = useCallback((date: string) => {
    setEditingId(null);
    setPrefill({ date, nonce: Date.now() });
    requestAnimationFrame(() => scrollTo("add-event"));
  }, []);
  const focusCalendar = useCallback((date: string) => {
    setCalendarFocus({ date, nonce: Date.now() });
    requestAnimationFrame(() => scrollTo("calendar"));
  }, []);
  // 수정 중인 이벤트가 다른 곳(다른 탭·달력)에서 삭제되면 수정 모드를 해제
  const editingEvent = editingId ? (ud.data.events.find((e) => e.id === editingId) ?? null) : null;
  useEffect(() => {
    if (editingId && ud.loaded && !editingEvent) setEditingId(null);
  }, [editingId, editingEvent, ud.loaded]);

  const { markJobsSeen, addJob, removeJob, isJobAdded, setQnetFavorites } = ud;
  const onSeen = useCallback((ids: string[]) => markJobsSeen(ids), [markJobsSeen]);
  const onToggleDeadline = useCallback(
    (job: JobPosting) => {
      const name = job.institution || job.title;
      if (isJobAdded(job.id)) {
        removeJob(job.id);
        toast(`${name} 채용 일정을 달력과 연간 계획에서 뺐습니다.`);
        return;
      }
      const added = addJob(job);
      if (added.length) toast(`${name} 채용 일정 ${added.length}개(${added.map((i) => i.label).join(", ")})를 달력과 연간 계획에 담았습니다.`);
    },
    [addJob, removeJob, isJobAdded, toast],
  );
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
      <JobSection seenIds={ud.initialSeenJobIds} onSeen={ud.loaded ? onSeen : undefined} onToggleDeadline={ud.loaded ? onToggleDeadline : undefined} isDeadlineAdded={isJobAdded} />
      <QnetSection bridge={bridge} onToast={toast} favorites={qnetFavorites} onFavoritesChange={ud.loaded ? setQnetFavorites : undefined} />
      <LanguageSection bridge={bridge} onToast={toast} selected={ud.data.savedLangTests} onSelectedChange={ud.loaded ? ud.setLangTests : undefined} />
      <CalendarSection
        events={ud.data.events}
        loaded={ud.loaded}
        onEdit={startEdit}
        onDelete={(id) => {
          ud.removeEvent(id);
          toast("일정을 삭제했습니다.");
        }}
        onPickDate={pickDate}
        focus={calendarFocus}
      />
      <EventFormSection
        editing={editingEvent}
        prefill={prefill}
        onSave={(e, mode) => {
          ud.upsertEvent(e);
          setEditingId(null);
          setCalendarFocus({ date: e.start, nonce: Date.now() }); // 달력을 해당 월로 (스크롤은 하지 않음)
          toast(mode === "edit" ? "일정을 수정했습니다." : "달력에 일정을 추가했습니다.");
        }}
        onCancelEdit={() => setEditingId(null)}
      />
      <YearPlanSection data={ud.data} loaded={ud.loaded} setPlan={ud.setPlan} onFocusMonth={focusCalendar} importData={ud.importData} onToast={toast} />
    </>
  );
}

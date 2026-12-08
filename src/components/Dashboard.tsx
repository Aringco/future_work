"use client";

import { useCallback, useMemo } from "react";
import { JobSection } from "@/components/sections/JobSection";
import { QnetSection } from "@/components/sections/QnetSection";
import { ToeicSection } from "@/components/sections/ToeicSection";
import type { ExamCalendarBridge } from "@/components/sections/exam-shared";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Feedback";
import { Section } from "@/components/ui/Section";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { UserDataProvider, useUserData } from "@/hooks/useUserData";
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

  const bridge = useMemo<ExamCalendarBridge | undefined>(
    () => (ud.loaded ? { addedKinds: ud.addedKinds, onAdd: ud.addExam, onRemove: ud.removeExam } : undefined),
    [ud.loaded, ud.addedKinds, ud.addExam, ud.removeExam],
  );

  const { markJobsSeen, addJobDeadline } = ud;
  const onSeen = useCallback((ids: string[]) => markJobsSeen(ids), [markJobsSeen]);
  const onAddDeadline = useCallback(
    (job: JobPosting) => {
      if (addJobDeadline(job)) toast("채용 마감일을 달력에 담았습니다.");
    },
    [addJobDeadline, toast],
  );

  return (
    <>
      {ud.warning && (
        <Notice>
          <div className="flex items-start justify-between gap-3">
            <span>{ud.warning}</span>
            <Button size="sm" variant="ghost" onClick={ud.dismissWarning}>
              닫기
            </Button>
          </div>
        </Notice>
      )}
      <JobSection seenIds={ud.initialSeenJobIds} onSeen={ud.loaded ? onSeen : undefined} onAddDeadline={ud.loaded ? onAddDeadline : undefined} isDeadlineAdded={ud.isJobDeadlineAdded} />
      <QnetSection bridge={bridge} onToast={toast} />
      <ToeicSection bridge={bridge} onToast={toast} />
      <Section id="calendar" index={4} title="내 시험 일정 달력">
        담은 일정 {ud.data.events.length}개
      </Section>
      <Section id="add-event" index={5} title="일정 추가">
        준비 중
      </Section>
      <Section id="year-plan" index={6} title="연간 월별 계획">
        준비 중
      </Section>
    </>
  );
}

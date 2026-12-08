"use client";

import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import { useMemo, useState } from "react";
import { AccordionSection } from "@/components/ui/AccordionSection";
import { Badge } from "@/components/ui/Badge";
import { CardCarousel } from "@/components/ui/CardCarousel";
import { EmptyState, ErrorBox, Notice, SkeletonRows } from "@/components/ui/Feedback";
import { InfoCard } from "@/components/ui/InfoCard";
import { LastUpdated } from "@/components/ui/LastUpdated";
import { TOEIC_SCHEDULE_URL } from "@/config/toeic";
import { useApi } from "@/hooks/useApi";
import { daysUntil, dDayLabel, formatYmdKo, todayKST } from "@/lib/date";
import type { ExamSchedule } from "@/types/exam";
import { ExamDetailModal, rangeLine, StatusBadge, toggleExam, type ExamCalendarBridge } from "./exam-shared";

export function ToeicSection({ bridge, onToast }: { bridge?: ExamCalendarBridge; onToast?: (msg: string) => void }) {
  return (
    <AccordionSection id="toeic" index={3} title="토익 시험 일정" description="YBM 한국TOEIC위원회 · 다가오는 시험부터 · 하루 1회 수집">
      <ToeicBody bridge={bridge} onToast={onToast} />
    </AccordionSection>
  );
}

function ToeicBody({ bridge, onToast }: { bridge?: ExamCalendarBridge; onToast?: (msg: string) => void }) {
  const [detail, setDetail] = useState<ExamSchedule | null>(null);
  const { data, meta, error, loading, reload } = useApi<ExamSchedule[]>("/api/toeic/schedules");
  const today = todayKST();

  // 시험일이 오늘 이후인 회차만, 가까운 순 (공개된 마지막 회차까지)
  const upcoming = useMemo(
    () => (data ?? []).filter((s) => (s.dates.exam?.[0].start ?? "") >= today).sort((a, b) => (a.dates.exam?.[0].start ?? "").localeCompare(b.dates.exam?.[0].start ?? "")),
    [data, today],
  );

  return (
    <>
      <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "center", gap: 1, mb: 1.5 }}>
        {meta?.source === "fallback" && <Badge tone="amber">수동 데이터</Badge>}
        <LastUpdated fetchedAt={meta?.fetchedAt} loading={loading} onRefresh={() => reload(true)} />
      </Box>
      {meta?.notice && (
        <Box sx={{ mb: 1.5 }}>
          <Notice>
            {meta.notice}{" "}
            <Link href={TOEIC_SCHEDULE_URL} target="_blank" rel="noopener noreferrer" color="inherit" sx={{ fontWeight: 500, display: "inline-flex", alignItems: "center", gap: 0.25 }}>
              공식 일정 확인 <OpenInNewIcon sx={{ fontSize: 14 }} />
            </Link>
          </Notice>
        </Box>
      )}

      {error ? (
        <ErrorBox message={error} onRetry={() => reload()} />
      ) : !data ? (
        <SkeletonRows rows={3} />
      ) : upcoming.length === 0 ? (
        <EmptyState>다가오는 시험 일정이 없습니다.</EmptyState>
      ) : (
        <CardCarousel
          label="토익 시험 일정"
          items={upcoming}
          getKey={(s) => s.key}
          renderCard={(s) => {
            const exam = s.dates.exam![0].start;
            const left = daysUntil(exam, today);
            return (
              <InfoCard
                title={s.name}
                badges={
                  <>
                    <Badge tone={left <= 7 ? "red" : "brand"}>{dDayLabel(exam, today)}</Badge>
                    <StatusBadge schedule={s} today={today} />
                  </>
                }
                lines={[
                  { label: "시험일", value: `${formatYmdKo(exam)}${s.examTime ? ` ${s.examTime}` : ""}` },
                  rangeLine("정기 접수", s.dates.registration, today),
                  rangeLine("특별추가", s.dates.additionalRegistration, today),
                  rangeLine("성적 발표", s.dates.scoreRelease, today),
                ]}
                added={bridge ? bridge.addedKinds(s.key).size > 0 : undefined}
                onToggle={bridge ? () => onToast?.(toggleExam(bridge, s)) : undefined}
                onDetail={() => setDetail(s)}
              />
            );
          }}
        />
      )}

      <ExamDetailModal schedule={detail} today={today} link={{ href: TOEIC_SCHEDULE_URL, label: "YBM 토익 접수 일정" }} onClose={() => setDetail(null)} />
    </>
  );
}

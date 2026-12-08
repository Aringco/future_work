"use client";

import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { InfoLine } from "@/components/ui/InfoCard";
import { Modal } from "@/components/ui/Modal";
import { formatRange, isWithin, type DateRange } from "@/lib/date";
import type { PickState } from "@/lib/cart";
import { isLangSchedule, kindLabel, lastDate, QNET_KIND_ORDER, TOEIC_KIND_ORDER, scheduleStatus } from "@/lib/exam-kinds";
import type { ExamSchedule } from "@/types/exam";

/** 시험 섹션 ↔ 담을 항목(장바구니)·내 공간 연결 */
export interface ExamPickBridge {
  /** 회차의 담기 상태 (none · selected · saved) */
  stateOf: (scheduleKey: string) => PickState;
  /** 카드 담기/빼기. 알림으로 보여 줄 문구 (없으면 null) */
  toggle: (schedule: ExamSchedule) => string | null;
  /** 내 공간에 담겼거나 담을 항목에 있는 회차 키 (관심 종목에서 빼도 카드를 계속 보여 준다) */
  keepKeys: ReadonlySet<string>;
}

/**
 * 카드 순서: 아직 끝나지 않은 회차를 가까운 순으로, 끝난 회차는 그 뒤에 최근 순으로.
 * (Q-net은 올해 일정만 주므로 연말에는 끝난 회차만 남는다)
 */
export function orderSchedules(list: ExamSchedule[], today: string, nextDate: (s: ExamSchedule) => string | null): { s: ExamSchedule; past: boolean }[] {
  const withPast = list.map((s) => ({ s, past: (lastDate(s) ?? "9999") < today }));
  const live = withPast.filter((x) => !x.past).sort((a, b) => (nextDate(a.s) ?? "9999").localeCompare(nextDate(b.s) ?? "9999"));
  const done = withPast.filter((x) => x.past).sort((a, b) => (lastDate(b.s) ?? "").localeCompare(lastDate(a.s) ?? ""));
  return [...live, ...done];
}

/** 일정 중 오늘 이후 가장 가까운 날짜 (진행 중이면 오늘) */
export function nextRelevantDate(s: ExamSchedule, today: string): string | null {
  const ranges = Object.values(s.dates).flatMap((r) => r ?? []);
  if (ranges.some((r) => isWithin(today, r))) return today;
  const future = ranges.map((r) => r.start).filter((d) => d >= today).sort();
  return future[0] ?? null;
}

export function rangeLine(label: string, ranges: DateRange[] | undefined, today: string): InfoLine {
  return {
    label,
    value: ranges?.length ? ranges.map(formatRange).join(", ") : "–",
    highlight: !!ranges?.some((r) => isWithin(today, r)),
  };
}

export function StatusBadge({ schedule, today }: { schedule: ExamSchedule; today: string }) {
  const st = scheduleStatus(schedule, today);
  return st ? <Badge tone={st.tone}>{st.label}</Badge> : null;
}

/** 상세보기: 회차의 모든 일정 + 공식 사이트 (일정에 자체 링크가 있으면 그것을, 출처 표시가 있으면 함께) */
export function ExamDetailModal({ schedule, today, link, onClose }: { schedule: ExamSchedule | null; today: string; link: { href: string; label: string }; onClose: () => void }) {
  const order = schedule && isLangSchedule(schedule) ? TOEIC_KIND_ORDER : QNET_KIND_ORDER;
  return (
    <Modal
      open={!!schedule}
      title="일정 상세"
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          닫기
        </Button>
      }
    >
      {schedule && (
        <>
          <Typography sx={{ fontWeight: 700 }}>{schedule.name}</Typography>
          {schedule.category && schedule.category !== schedule.name && (
            <Typography variant="body2" color="text.secondary">
              {schedule.category}
            </Typography>
          )}
          <Box sx={{ mt: 1 }}>
            <StatusBadge schedule={schedule} today={today} />
          </Box>
          <Box component="dl" sx={{ mt: 1.5, mb: 0, display: "grid", gridTemplateColumns: "7rem 1fr", rowGap: 0.75, fontSize: 14, "& dt": { color: "text.secondary" }, "& dd": { m: 0, fontVariantNumeric: "tabular-nums" } }}>
            {order
              .filter((k) => schedule.dates[k]?.length)
              .map((k) => (
                <Box key={k} sx={{ display: "contents" }}>
                  <dt>{kindLabel(schedule, k)}</dt>
                  <Box component="dd" sx={schedule.dates[k]!.some((r) => isWithin(today, r)) ? { color: "var(--app-success-text)", fontWeight: 600 } : undefined}>
                    {schedule.dates[k]!.map(formatRange).join(", ")}
                    {k === "exam" && schedule.examTime ? ` · ${schedule.examTime} 입실` : ""}
                  </Box>
                </Box>
              ))}
          </Box>
          <Link
            href={(schedule.link ?? link).href}
            target="_blank"
            rel="noopener noreferrer"
            underline="hover"
            sx={{ mt: 2, display: "inline-flex", alignItems: "center", gap: 0.5, fontSize: 14 }}
          >
            {(schedule.link ?? link).label} <OpenInNewIcon sx={{ fontSize: 14 }} />
          </Link>
          {schedule.credit && (
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
              {schedule.credit}
            </Typography>
          )}
        </>
      )}
    </Modal>
  );
}

"use client";

import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState, ErrorBox, Notice, SkeletonRows } from "@/components/ui/Feedback";
import { LastUpdated } from "@/components/ui/LastUpdated";
import { Section } from "@/components/ui/Section";
import { TOEIC_SCHEDULE_URL } from "@/config/toeic";
import { useApi } from "@/hooks/useApi";
import { dDayLabel, formatYmdKo, todayKST } from "@/lib/date";
import { lastDate } from "@/lib/exam-kinds";
import type { ExamSchedule } from "@/types/exam";
import { AddButton, AddExamModal, HiddenHeadCell, RangeCell, scheduleScrollSx, scheduleTableSx, StatusBadge, type ExamCalendarBridge } from "./exam-shared";

export function ToeicSection({ bridge, onToast }: { bridge?: ExamCalendarBridge; onToast?: (msg: string) => void }) {
  const [showPast, setShowPast] = useState(false);
  const [modal, setModal] = useState<ExamSchedule | null>(null);
  const { data, meta, error, loading, reload } = useApi<ExamSchedule[]>("/api/toeic/schedules");

  const today = todayKST();
  const all = data ?? [];
  // 성적 발표까지 끝난 회차 = 지난 회차
  const isPast = (s: ExamSchedule) => (lastDate(s) ?? "9999") < today;
  const pastCount = all.filter(isPast).length;
  const visible = showPast ? all : all.filter((s) => !isPast(s));

  return (
    <Section
      id="toeic"
      index={3}
      title="토익 시험 일정"
      description="YBM 한국TOEIC위원회 · 하루 1회 수집"
      actions={
        <>
          {meta?.source === "fallback" && <Badge tone="amber">수동 데이터</Badge>}
          <LastUpdated fetchedAt={meta?.fetchedAt} loading={loading} onRefresh={() => reload(true)} />
        </>
      }
    >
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
        <SkeletonRows rows={4} />
      ) : visible.length === 0 ? (
        <EmptyState>표시할 시험 일정이 없습니다.</EmptyState>
      ) : (
        <Box sx={{ ...scheduleScrollSx, maxHeight: 512, overflowY: "auto", opacity: loading ? 0.5 : 1 }}>
          <Table size="small" stickyHeader sx={{ ...scheduleTableSx, minWidth: 704, "& thead th": { ...scheduleTableSx["& thead th"], bgcolor: "#fff" } }}>
            <TableHead>
              <TableRow>
                <TableCell scope="col">회차</TableCell>
                <TableCell scope="col">시험일</TableCell>
                <TableCell scope="col">정기 접수</TableCell>
                <TableCell scope="col">특별추가 접수</TableCell>
                <TableCell scope="col">성적 발표</TableCell>
                <HiddenHeadCell scope="col">달력</HiddenHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {visible.map((s) => {
                const exam = s.dates.exam?.[0].start;
                const past = isPast(s);
                return (
                  <TableRow key={s.key} sx={{ "& > *": { color: past ? "text.secondary" : "#334155" } }}>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 500 }}>
                      <Box sx={{ color: past ? undefined : "text.primary" }}>{s.name.replace(" TOEIC", "")}</Box>
                      <Box sx={{ mt: 0.5 }}>
                        <StatusBadge schedule={s} today={today} />
                      </Box>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                      {exam && (
                        <>
                          <Box sx={past ? undefined : { fontWeight: 600, color: "text.primary" }}>{formatYmdKo(exam)}</Box>
                          <Box sx={{ fontSize: 12, color: "text.secondary" }}>{[s.examTime && `${s.examTime} 입실`, exam >= today && dDayLabel(exam, today)].filter(Boolean).join(" · ")}</Box>
                        </>
                      )}
                    </TableCell>
                    <TableCell>
                      <RangeCell ranges={s.dates.registration} today={today} />
                    </TableCell>
                    <TableCell>
                      <RangeCell ranges={s.dates.additionalRegistration} today={today} />
                    </TableCell>
                    <TableCell>
                      <RangeCell ranges={s.dates.scoreRelease} today={today} />
                    </TableCell>
                    <TableCell align="right">
                      <AddButton schedule={s} bridge={bridge} onOpen={setModal} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      )}

      {data && pastCount > 0 && (
        <Link component="button" type="button" underline="hover" variant="body2" sx={{ mt: 1.5 }} onClick={() => setShowPast((v) => !v)}>
          {showPast ? "지난 회차 숨기기" : `지난 회차 ${pastCount}개 보기`}
        </Link>
      )}

      <AddExamModal schedule={modal} bridge={bridge} onClose={() => setModal(null)} onDone={(m) => onToast?.(m)} />
    </Section>
  );
}

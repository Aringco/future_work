"use client";

import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { EmptyState, ErrorBox, Notice, SkeletonRows } from "@/components/ui/Feedback";
import { LastUpdated } from "@/components/ui/LastUpdated";
import { Section } from "@/components/ui/Section";
import { DEFAULT_GRADE, FAVORITE_JM, GRADES } from "@/config/qnet";
import { useApi } from "@/hooks/useApi";
import { todayKST } from "@/lib/date";
import { lastDate } from "@/lib/exam-kinds";
import type { ExamSchedule } from "@/types/exam";
import { AddButton, AddExamModal, HiddenHeadCell, RangeCell, scheduleScrollSx, scheduleTableSx, StatusBadge, type ExamCalendarBridge } from "./exam-shared";

type TabDef = { id: string; label: string; query: string };

const TABS: TabDef[] = [
  ...GRADES.map((g) => ({ id: g.id, label: g.label, query: `grade=${g.id}` })),
  ...FAVORITE_JM.map((j) => ({ id: `jm${j.jmCd}`, label: `★ ${j.label}`, query: `jmCd=${j.jmCd}` })),
];

const COLS = ["필기 접수", "필기 시험", "필기 발표", "실기 접수", "실기 시험", "최종 발표"];

export function QnetSection({ bridge, onToast }: { bridge?: ExamCalendarBridge; onToast?: (msg: string) => void }) {
  const [tab, setTab] = useState<string>(DEFAULT_GRADE);
  const [showPast, setShowPast] = useState(false);
  const [modal, setModal] = useState<ExamSchedule | null>(null);
  const current = TABS.find((t) => t.id === tab) ?? TABS[0];
  const { data, meta, error, loading, reload } = useApi<ExamSchedule[]>(`/api/qnet/schedules?${current.query}`);

  const today = todayKST();
  const all = data ?? [];
  const past = all.filter((s) => (lastDate(s) ?? "9999") < today);
  const visible = showPast ? all : all.filter((s) => !past.includes(s));

  return (
    <Section
      id="qnet"
      index={2}
      title="국가기술자격 시험 일정"
      description="한국산업인력공단 Q-net · 올해 시행 일정"
      actions={<LastUpdated fetchedAt={meta?.fetchedAt} loading={loading} onRefresh={() => reload(true)} />}
    >
      <Tabs
        value={tab}
        onChange={(_, v: string) => setTab(v)}
        aria-label="자격 등급"
        variant="scrollable"
        scrollButtons={false}
        sx={{ minHeight: 40, borderBottom: 1, borderColor: "divider", "& .MuiTab-root": { minHeight: 40, py: 1, fontSize: 14 } }}
      >
        {TABS.map((t) => (
          <Tab key={t.id} value={t.id} label={t.label} id={`qnet-tab-${t.id}`} aria-controls="qnet-tabpanel" />
        ))}
      </Tabs>

      <Box sx={{ mt: 1.5 }} role="tabpanel" id="qnet-tabpanel" aria-labelledby={`qnet-tab-${current.id}`}>
        {error ? (
          <ErrorBox message={error} onRetry={() => reload()} />
        ) : !data ? (
          <SkeletonRows rows={3} />
        ) : all.length === 0 ? (
          <EmptyState>공개된 일정이 없습니다.</EmptyState>
        ) : (
          <>
            {visible.length === 0 ? (
              <EmptyState>올해 남은 회차가 없습니다. 내년 일정은 공개되면 자동으로 표시됩니다.</EmptyState>
            ) : (
              <Box sx={{ ...scheduleScrollSx, opacity: loading ? 0.5 : 1 }}>
                <Table size="small" sx={{ ...scheduleTableSx, minWidth: 896 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell scope="col">회차</TableCell>
                      {COLS.map((c) => (
                        <TableCell key={c} scope="col">
                          {c}
                        </TableCell>
                      ))}
                      <HiddenHeadCell scope="col">달력</HiddenHeadCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {visible.map((s) => {
                      const isPast = past.includes(s);
                      return (
                        <TableRow key={s.key} sx={{ "& > *": { color: isPast ? "text.secondary" : "#334155" } }}>
                          <TableCell component="th" scope="row" sx={{ fontWeight: 500 }}>
                            <Box sx={{ color: isPast ? undefined : "text.primary" }}>{s.name}</Box>
                            <Box sx={{ mt: 0.5 }}>
                              <StatusBadge schedule={s} today={today} />
                            </Box>
                          </TableCell>
                          <TableCell>
                            <RangeCell ranges={s.dates.writtenRegistration} extra={s.dates.writtenAdditionalRegistration} today={today} />
                          </TableCell>
                          <TableCell>
                            <RangeCell ranges={s.dates.writtenExam} today={today} />
                          </TableCell>
                          <TableCell>
                            <RangeCell ranges={s.dates.writtenResult} today={today} />
                          </TableCell>
                          <TableCell>
                            <RangeCell ranges={s.dates.practicalRegistration} extra={s.dates.practicalAdditionalRegistration} today={today} />
                          </TableCell>
                          <TableCell>
                            <RangeCell ranges={s.dates.practicalExam} today={today} />
                          </TableCell>
                          <TableCell>
                            <RangeCell ranges={s.dates.finalResult} today={today} />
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
            <Stack direction="row" useFlexGap sx={{ mt: 1.5, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
              {past.length > 0 ? (
                <Link component="button" type="button" underline="hover" variant="body2" onClick={() => setShowPast((v) => !v)}>
                  {showPast ? "지난 회차 숨기기" : `지난 회차 ${past.length}개 보기`}
                </Link>
              ) : (
                <span />
              )}
              <Typography variant="caption" color="text.secondary">
                “추가”는 빈자리 추가접수 기간입니다.
              </Typography>
            </Stack>
          </>
        )}
        <Box sx={{ mt: 1.5 }}>
          <Notice tone="sky">Q-net API는 올해 시행 일정만 제공합니다. 다음 해 일정은 공단이 공고하면 자동으로 반영됩니다.</Notice>
        </Box>
      </Box>

      <AddExamModal schedule={modal} bridge={bridge} onClose={() => setModal(null)} onDone={(m) => onToast?.(m)} />
    </Section>
  );
}

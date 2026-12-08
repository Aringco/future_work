"use client";

import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import TableCell, { type TableCellProps } from "@mui/material/TableCell";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { srOnly } from "@/components/ui/a11y";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { formatRange, isWithin, type DateRange } from "@/lib/date";
import { DEFAULT_ADD_KINDS, KIND_LABEL, QNET_KIND_ORDER, TOEIC_KIND_ORDER, scheduleStatus } from "@/lib/exam-kinds";
import type { ExamDateKind, ExamSchedule } from "@/types/exam";

/** 시험 섹션 ↔ 사용자 달력 연결 */
export interface ExamCalendarBridge {
  /** 해당 회차에서 이미 달력에 담긴 kind */
  addedKinds: (scheduleKey: string) => ReadonlySet<ExamDateKind>;
  onAdd: (schedule: ExamSchedule, kinds: ExamDateKind[]) => { added: number; skipped: number };
  onRemove: (scheduleKey: string) => number;
}

/** 일정 표 공통 스타일 */
export const scheduleTableSx = {
  minWidth: 0,
  "& th, & td": { fontSize: 14, verticalAlign: "top", px: 1, py: 1.25 },
  "& th:first-of-type, & td:first-of-type": { pl: { xs: 2.5, sm: 0 } },
  "& th:last-of-type, & td:last-of-type": { pr: { xs: 2.5, sm: 0 } },
  "& thead th": { fontSize: 12, fontWeight: 500, color: "text.secondary", py: 1 },
} as const;

/** 표 컨테이너: 모바일에서는 섹션 패딩까지 꽉 채워 가로 스크롤 */
export const scheduleScrollSx = { position: "relative", mx: { xs: -2.5, sm: 0 }, overflowX: "auto" } as const;

/** 스크린리더 전용 헤더 셀 */
export function HiddenHeadCell({ children, ...rest }: TableCellProps) {
  return (
    <TableCell {...rest}>
      <Box component="span" sx={srOnly}>
        {children}
      </Box>
    </TableCell>
  );
}

/** 표 셀: 기간 목록 (오늘이 포함되면 강조) */
export function RangeCell({ ranges, extra, today }: { ranges?: DateRange[]; extra?: DateRange[]; today: string }) {
  if (!ranges?.length && !extra?.length)
    return (
      <Box component="span" sx={{ color: "#cbd5e1" }}>
        –
      </Box>
    );
  return (
    <Stack spacing={0.25}>
      {ranges?.map((r, i) => (
        <Box key={i} sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", ...(isWithin(today, r) && { fontWeight: 600, color: "#047857" }) }}>
          {formatRange(r)}
        </Box>
      ))}
      {extra?.map((r, i) => (
        <Box key={`x${i}`} sx={{ whiteSpace: "nowrap", fontSize: 12, fontVariantNumeric: "tabular-nums", ...(isWithin(today, r) ? { fontWeight: 600, color: "#047857" } : { color: "text.secondary" }) }}>
          추가 {formatRange(r)}
        </Box>
      ))}
    </Stack>
  );
}

export function StatusBadge({ schedule, today }: { schedule: ExamSchedule; today: string }) {
  const st = scheduleStatus(schedule, today);
  return st ? <Badge tone={st.tone}>{st.label}</Badge> : null;
}

/** 행의 [담기] 버튼 */
export function AddButton({ schedule, bridge, onOpen }: { schedule: ExamSchedule; bridge?: ExamCalendarBridge; onOpen: (s: ExamSchedule) => void }) {
  if (!bridge) return null;
  const added = bridge.addedKinds(schedule.key).size > 0;
  return (
    <Button size="sm" variant={added ? "secondary" : "primary"} onClick={() => onOpen(schedule)} aria-label={`${schedule.name} ${added ? "담은 일정 관리" : "달력에 담기"}`}>
      {added ? "담김 ✓" : "담기"}
    </Button>
  );
}

/** 담을 항목을 고르는 모달 */
export function AddExamModal({ schedule, bridge, onClose, onDone }: { schedule: ExamSchedule | null; bridge?: ExamCalendarBridge; onClose: () => void; onDone: (msg: string) => void }) {
  const [checked, setChecked] = useState<Set<ExamDateKind>>(new Set());
  const order = schedule?.source === "toeic" ? TOEIC_KIND_ORDER : QNET_KIND_ORDER;
  const kinds = schedule ? order.filter((k) => schedule.dates[k]?.length) : [];
  const added = schedule && bridge ? bridge.addedKinds(schedule.key) : new Set<ExamDateKind>();

  useEffect(() => {
    if (!schedule) return;
    const defaults = DEFAULT_ADD_KINDS[schedule.source];
    setChecked(new Set(order.filter((k) => schedule.dates[k]?.length && defaults.includes(k))));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 모달이 열릴 때만 초기화
  }, [schedule?.key]);

  if (!schedule || !bridge) return null;
  const toAdd = kinds.filter((k) => checked.has(k) && !added.has(k));

  const submit = () => {
    const { added: n, skipped } = bridge.onAdd(schedule, toAdd);
    onDone(skipped ? `${n}개 일정을 담았습니다 (${skipped}개는 이미 담겨 있음).` : `${n}개 일정을 달력에 담았습니다.`);
    onClose();
  };
  const removeAll = () => {
    const n = bridge.onRemove(schedule.key);
    onDone(`${n}개 일정을 달력에서 뺐습니다.`);
    onClose();
  };

  return (
    <Modal
      open
      title="달력에 담기"
      onClose={onClose}
      footer={
        <>
          {added.size > 0 && (
            <Button variant="danger" onClick={removeAll} sx={{ mr: "auto" }}>
              담은 일정 모두 빼기
            </Button>
          )}
          <Button onClick={onClose}>취소</Button>
          <Button variant="primary" disabled={toAdd.length === 0} onClick={submit}>
            {toAdd.length}개 담기
          </Button>
        </>
      }
    >
      <Typography sx={{ fontWeight: 600 }}>{schedule.name}</Typography>
      {schedule.category && (
        <Typography variant="body2" color="text.secondary">
          {schedule.category}
        </Typography>
      )}
      <Box component="fieldset" sx={{ position: "relative", border: 0, m: 0, mt: 1.5, p: 0 }}>
        <Box component="legend" sx={srOnly}>
          담을 일정
        </Box>
        <Stack spacing={0.5}>
          {kinds.map((k) => {
            const isAdded = added.has(k);
            return (
              <FormControlLabel
                key={k}
                disabled={isAdded}
                sx={{ m: 0, alignItems: "flex-start", borderRadius: 2, px: 0.5, py: 0.25, bgcolor: isAdded ? "#f8fafc" : undefined, "&:hover": { bgcolor: "#f8fafc" }, "& .Mui-disabled": { color: "inherit" } }}
                control={
                  <Checkbox
                    size="small"
                    sx={{ p: 0.5, mr: 1 }}
                    checked={isAdded || checked.has(k)}
                    onChange={(e) =>
                      setChecked((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.add(k);
                        else next.delete(k);
                        return next;
                      })
                    }
                  />
                }
                label={
                  <Box sx={{ fontSize: 14, pt: 0.5 }}>
                    <Box component="span" sx={{ fontWeight: 500, color: "#1e293b" }}>
                      {KIND_LABEL[k]}
                    </Box>
                    {isAdded && (
                      <Badge tone="green" sx={{ ml: 0.75 }}>
                        담김
                      </Badge>
                    )}
                    <Box component="span" sx={{ display: "block", fontSize: 12, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
                      {schedule.dates[k]!.map(formatRange).join(", ")}
                    </Box>
                  </Box>
                }
              />
            );
          })}
        </Stack>
      </Box>
    </Modal>
  );
}

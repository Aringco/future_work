"use client";

import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CloseIcon from "@mui/icons-material/Close";
import FlagIcon from "@mui/icons-material/Flag";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Checkbox from "@mui/material/Checkbox";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import InputBase from "@mui/material/InputBase";
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Section } from "@/components/ui/Section";
import { eventColor } from "@/lib/calendar/to-events";
import { formatRange, todayKST } from "@/lib/date";
import { addItem, emptyPlan, GOAL_MAX, monthEvents, monthKeyOf, moveItem, PLAN_ITEM_MAX, progress, removeItem, updateItem } from "@/lib/plan";
import { backupFileName, parseBackup, serializeBackup } from "@/lib/storage/backup";
import type { MonthlyPlan, PlanItem, UserData, UserEvent } from "@/types/user-data";
import { ColorDot } from "./CalendarSection";

export interface YearPlanSectionProps {
  data: UserData;
  loaded: boolean;
  setPlan: (month: string, plan: MonthlyPlan) => void;
  onFocusMonth: (firstDay: string) => void;
  /** 이 달(YYYY-MM)은 다른 곳(이번 달 계획)에서 편집하므로 자리만 표시 */
  hideMonth?: string;
}

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const GRID = { display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(4, 1fr)" } } as const;

/** 연간 월별 계획 (12개월) */
export function YearPlanSection({ data, loaded, setPlan, onFocusMonth, hideMonth }: YearPlanSectionProps) {
  const today = todayKST();
  const thisYear = Number(today.slice(0, 4));
  const thisMonth = today.slice(0, 7);
  const [year, setYear] = useState(thisYear);

  return (
    <Section
      id="year-plan"
      title="연간 월별 계획"
      description="담은 시험·채용 일정이 해당 달의 목표로 자동으로 들어가고, 달력에서 지우면 함께 사라집니다 · 입력하면 자동 저장"
      actions={
        <Stack direction="row" role="group" aria-label="연도 선택" sx={{ alignItems: "center" }}>
          <IconButton size="small" aria-label="이전 연도" onClick={() => setYear((y) => y - 1)} disabled={year <= thisYear - 1}>
            <ChevronLeftIcon />
          </IconButton>
          <Typography aria-live="polite" sx={{ minWidth: 72, textAlign: "center", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
            {year}년
          </Typography>
          <IconButton size="small" aria-label="다음 연도" onClick={() => setYear((y) => y + 1)} disabled={year >= thisYear + 1}>
            <ChevronRightIcon />
          </IconButton>
        </Stack>
      }
    >
      {!loaded ? (
        <Box sx={GRID}>
          {MONTHS.map((m) => (
            <Skeleton key={m} variant="rounded" height={224} />
          ))}
        </Box>
      ) : (
        <Box sx={GRID}>
          {MONTHS.map((m) => {
            const key = monthKeyOf(year, m);
            if (hideMonth && key === hideMonth) {
              return (
                <Paper key={key} variant="outlined" sx={{ p: 2, borderRadius: 2, borderStyle: "dashed", borderColor: "primary.main", display: "flex", flexDirection: "column", justifyContent: "center", gap: 0.5, minHeight: 120 }}>
                  <Typography sx={{ fontWeight: 700 }}>{m}월 · 이번 달</Typography>
                  <Typography variant="body2" color="text.secondary">
                    위의 <b>이번 달 계획</b>에서 편집합니다.
                  </Typography>
                </Paper>
              );
            }
            return (
              <MonthCard
                key={key}
                month={m}
                monthKey={key}
                isCurrent={key === thisMonth}
                isPast={key < thisMonth}
                plan={data.plans[key] ?? emptyPlan()}
                events={data.events}
                onChange={(p) => setPlan(key, p)}
                onFocusMonth={() => onFocusMonth(`${key}-01`)}
                onFocusDate={onFocusMonth}
              />
            );
          })}
        </Box>
      )}
    </Section>
  );
}

export interface ThisMonthPlanProps {
  data: UserData;
  loaded: boolean;
  setPlan: (month: string, plan: MonthlyPlan) => void;
  onFocusMonth: (firstDay: string) => void;
  /** 연간 월별 계획 보기 (같은 화면 아래로 스크롤) */
  onShowYear: () => void;
}

/** 이번 달 계획만. [연간 계획 보기]로 바로 아래 연간 월별 계획으로 내려간다 */
export function ThisMonthPlan({ data, loaded, setPlan, onFocusMonth, onShowYear }: ThisMonthPlanProps) {
  const today = todayKST();
  const key = today.slice(0, 7);
  const month = Number(key.slice(5, 7));
  return (
    <Section
      id="this-month"
      title={`이번 달 계획 (${month}월)`}
      description="담은 일정은 목표(🚩)로 자동 표시 · 달력에서 지우면 함께 사라집니다"
      actions={
        <Button size="sm" onClick={onShowYear}>
          연간 계획 보기 ↓
        </Button>
      }
    >
      {!loaded ? (
        <Skeleton variant="rounded" height={224} />
      ) : (
        <MonthCard
          month={month}
          monthKey={key}
          isCurrent
          isPast={false}
          plan={data.plans[key] ?? emptyPlan()}
          events={data.events}
          onChange={(p) => setPlan(key, p)}
          onFocusMonth={() => onFocusMonth(`${key}-01`)}
          onFocusDate={onFocusMonth}
        />
      )}
    </Section>
  );
}

export interface BackupControlsProps {
  data: UserData;
  loaded: boolean;
  importData: (incoming: UserData, mode: "merge" | "replace") => void;
  onToast: (msg: string, tone?: "info" | "error") => void;
}

/** JSON 백업 내보내기·가져오기 (합치기/덮어쓰기) */
export function BackupControls({ data, loaded, importData, onToast }: BackupControlsProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<UserData | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);

  const exportJson = () => {
    const blob = new Blob([serializeBackup(data)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = backupFileName(todayKST());
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast("백업 파일을 내려받았습니다.");
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onToast("파일이 너무 큽니다 (최대 5MB).", "error");
      return;
    }
    try {
      setPendingImport(parseBackup(await file.text()));
      setConfirmReplace(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "가져오기에 실패했습니다.", "error");
    }
  };

  const doImport = (mode: "merge" | "replace") => {
    if (!pendingImport) return;
    importData(pendingImport, mode);
    onToast(mode === "replace" ? "백업 데이터로 바꿨습니다." : "백업 데이터를 합쳤습니다.");
    setPendingImport(null);
  };

  return (
    <>
      <Button onClick={exportJson} disabled={!loaded}>
        JSON 내보내기
      </Button>
      <Button onClick={() => fileRef.current?.click()} disabled={!loaded}>
        JSON 가져오기
      </Button>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} aria-label="백업 파일 선택" />

      <Modal
        open={!!pendingImport}
        title="백업 가져오기"
        onClose={() => setPendingImport(null)}
        footer={
          confirmReplace ? (
            <>
              <Typography variant="body2" sx={{ mr: "auto", color: "var(--app-danger-text)" }}>
                현재 데이터가 모두 지워집니다.
              </Typography>
              <Button onClick={() => setConfirmReplace(false)}>취소</Button>
              <Button variant="danger" onClick={() => doImport("replace")}>
                덮어쓰기
              </Button>
            </>
          ) : (
            <>
              <Button variant="danger" sx={{ mr: "auto" }} onClick={() => setConfirmReplace(true)}>
                덮어쓰기…
              </Button>
              <Button onClick={() => setPendingImport(null)}>취소</Button>
              <Button variant="primary" onClick={() => doImport("merge")}>
                합치기
              </Button>
            </>
          )
        }
      >
        {pendingImport && (
          <Stack spacing={1} sx={{ fontSize: 14, color: "var(--app-text)" }}>
            <Typography variant="body2">
              파일에 일정 <strong>{pendingImport.events.length}</strong>개, 월별 계획 <strong>{Object.keys(pendingImport.plans).length}</strong>개월이 있습니다.
            </Typography>
            <Box component="ul" sx={{ m: 0, pl: 2.5, "& li + li": { mt: 0.5 } }}>
              <li>
                <strong>합치기</strong>: 지금 데이터는 그대로 두고 없는 항목만 추가합니다 (권장).
              </li>
              <li>
                <strong>덮어쓰기</strong>: 지금 데이터를 지우고 파일 내용으로 바꿉니다.
              </li>
            </Box>
          </Stack>
        )}
      </Modal>
    </>
  );
}

interface MonthCardProps {
  month: number;
  monthKey: string;
  isCurrent: boolean;
  isPast: boolean;
  plan: MonthlyPlan;
  events: UserEvent[];
  onChange: (p: MonthlyPlan) => void;
  onFocusMonth: () => void;
  onFocusDate: (date: string) => void;
}

const inlineInputSx = {
  width: "100%",
  fontSize: 14,
  px: 0.75,
  borderRadius: 1,
  border: "1px solid transparent",
  "&:hover": { borderColor: "var(--app-border)" },
  "&.Mui-focused": { borderColor: "var(--app-border-strong)", bgcolor: "background.paper" },
} as const;

function MonthCard({ month, monthKey, isCurrent, isPast, plan, events, onChange, onFocusMonth, onFocusDate }: MonthCardProps) {
  const [draft, setDraft] = useState("");
  const [goalDraft, setGoalDraft] = useState("");
  const [memoOpen, setMemoOpen] = useState(!!plan.memo);
  const { done, total, percent } = progress(plan);
  const monthList = useMemo(() => monthEvents(events, monthKey), [events, monthKey]);
  const goals = goalsOf(plan);
  // 예전 형식(goal 한 줄)은 처음 고칠 때 목록으로 옮긴다
  const setGoals = (next: PlanItem[]) => {
    const { goal: _legacy, ...rest } = plan;
    void _legacy;
    onChange({ ...rest, goals: next });
  };
  const addGoal = () => {
    const t = goalDraft.trim().slice(0, GOAL_MAX);
    if (!t) return;
    setGoals([...goals, { id: crypto.randomUUID(), text: t, done: false }]);
    setGoalDraft("");
  };
  const headingId = `plan-${monthKey}`;

  const add = () => {
    const next = addItem(plan, draft);
    if (next !== plan) onChange(next);
    setDraft("");
  };
  const onDraftKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      add();
    }
  };

  return (
    <Paper
      component="article"
      aria-labelledby={headingId}
      variant="outlined"
      sx={{
        display: "flex",
        flexDirection: "column",
        p: 1.5,
        borderRadius: 3,
        minWidth: 0,
        ...(isCurrent ? { borderColor: "primary.light", boxShadow: "0 0 0 1px var(--app-ring)", bgcolor: "var(--app-current-month)" } : isPast ? { bgcolor: "var(--app-subtle)" } : {}),
      }}
    >
      <Stack direction="row" component="header" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        <Typography component="h3" id={headingId} sx={{ fontSize: 16, fontWeight: 700, color: isPast ? "text.secondary" : "text.primary" }}>
          {month}월
        </Typography>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
          {isCurrent && <Badge tone="brand">이번 달</Badge>}
          {total > 0 && (
            <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
              {done}/{total}
            </Typography>
          )}
        </Stack>
      </Stack>

      {!!plan.targets?.length && (
        <Box component="ul" aria-label={`${month}월 목표 일정`} sx={{ listStyle: "none", m: 0, mt: 1, p: 0, display: "grid", gap: 0.5 }}>
          {plan.targets.map((t) => (
            <li key={`${t.key}|${t.date}`}>
              <ButtonBase
                onClick={() => onFocusDate(t.date)}
                title={`${t.text} · 달력에서 보기`}
                sx={{ width: "100%", justifyContent: "flex-start", gap: 0.5, px: 0.75, py: 0.25, borderRadius: 1, bgcolor: "var(--app-brand-soft)", color: "var(--app-brand-text)", fontSize: 13, fontWeight: 600, textAlign: "left", "&:hover": { bgcolor: "var(--app-brand-soft-hover)" } }}
              >
                <FlagIcon sx={{ fontSize: 14, flexShrink: 0 }} />
                <Box component="span" sx={{ minWidth: 0, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {t.text}
                </Box>
                <Box component="span" sx={{ flexShrink: 0, fontWeight: 400, fontVariantNumeric: "tabular-nums" }}>
                  {Number(t.date.slice(5, 7))}.{Number(t.date.slice(8, 10))}
                </Box>
              </ButtonBase>
            </li>
          ))}
        </Box>
      )}

      {goals.length > 0 && (
        <Box component="ul" aria-label={`${month}월 직접 입력한 목표`} sx={{ listStyle: "none", m: 0, mt: 0.5, p: 0, display: "grid", gap: 0.25 }}>
          {goals.map((g, idx) => (
            <Box component="li" key={g.id} sx={{ display: "flex", alignItems: "center", gap: 0.25, "& .item-actions": { opacity: { xs: 1, sm: 0 } }, "&:hover .item-actions, &:focus-within .item-actions": { opacity: 1 } }}>
              <FlagIcon aria-hidden="true" sx={{ fontSize: 14, ml: 0.75, color: "primary.main", flexShrink: 0 }} />
              <InputBase
                value={g.text}
                onChange={(e) => setGoals(goals.map((x) => (x.id === g.id ? { ...x, text: e.target.value.slice(0, GOAL_MAX) } : x)))}
                onBlur={(e) => !e.target.value.trim() && setGoals(goals.filter((x) => x.id !== g.id))}
                slotProps={{ input: { maxLength: GOAL_MAX, "aria-label": `${month}월 목표 ${idx + 1}` } }}
                sx={{ ...inlineInputSx, flex: 1, minWidth: 0, fontWeight: 600 }}
              />
              <Box className="item-actions" sx={{ flexShrink: 0, transition: "opacity .15s" }}>
                <SmallIcon label={`목표 ${g.text} 삭제`} onClick={() => setGoals(goals.filter((x) => x.id !== g.id))}>
                  <CloseIcon sx={{ fontSize: 14 }} />
                </SmallIcon>
              </Box>
            </Box>
          ))}
        </Box>
      )}
      <Stack direction="row" spacing={0.5} sx={{ mt: 0.75 }}>
        <TextField
          value={goalDraft}
          onChange={(e) => setGoalDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              addGoal();
            }
          }}
          placeholder="🚩 목표 입력"
          fullWidth
          slotProps={{ htmlInput: { maxLength: GOAL_MAX, "aria-label": `${month}월 목표 입력` } }}
          sx={{ "& .MuiInputBase-root": { height: 30, fontSize: 14, fontWeight: 600, bgcolor: "background.paper" } }}
        />
        <Button size="sm" onClick={addGoal} disabled={!goalDraft.trim()} aria-label={`${month}월 목표 추가`}>
          추가
        </Button>
      </Stack>

      <LinearProgress variant="determinate" value={percent} aria-label={`${month}월 진행률`} sx={{ mt: 0.75, height: 6, borderRadius: 3, bgcolor: "var(--app-border)" }} />

      <Box component="ul" sx={{ listStyle: "none", m: 0, mt: 1, p: 0 }}>
        {plan.items.map((item, idx) => (
          <Box
            component="li"
            key={item.id}
            sx={{ display: "flex", alignItems: "center", gap: 0.25, "& .item-actions": { opacity: { xs: 1, sm: 0 } }, "&:hover .item-actions, &:focus-within .item-actions": { opacity: 1 } }}
          >
            <Checkbox size="small" sx={{ p: 0.5 }} checked={item.done} onChange={(e) => onChange(updateItem(plan, item.id, { done: e.target.checked }))} slotProps={{ input: { "aria-label": `${item.text} 완료` } }} />
            <InputBase
              value={item.text}
              onChange={(e) => onChange(updateItem(plan, item.id, { text: e.target.value }))}
              onBlur={(e) => !e.target.value.trim() && onChange(removeItem(plan, item.id))}
              slotProps={{ input: { maxLength: PLAN_ITEM_MAX, "aria-label": `${month}월 할 일 ${idx + 1}` } }}
              sx={{ ...inlineInputSx, flex: 1, minWidth: 0, px: 0.5, ...(item.done && { color: "text.secondary", textDecoration: "line-through" }) }}
            />
            <Stack direction="row" className="item-actions" sx={{ flexShrink: 0, transition: "opacity .15s" }}>
              <SmallIcon label="위로" disabled={idx === 0} onClick={() => onChange(moveItem(plan, item.id, -1))}>
                <ArrowUpwardIcon sx={{ fontSize: 14 }} />
              </SmallIcon>
              <SmallIcon label="아래로" disabled={idx === plan.items.length - 1} onClick={() => onChange(moveItem(plan, item.id, 1))}>
                <ArrowDownwardIcon sx={{ fontSize: 14 }} />
              </SmallIcon>
              <SmallIcon label="삭제" onClick={() => onChange(removeItem(plan, item.id))}>
                <CloseIcon sx={{ fontSize: 14 }} />
              </SmallIcon>
            </Stack>
          </Box>
        ))}
      </Box>

      <Stack direction="row" spacing={0.5} sx={{ mt: 0.5 }}>
        <TextField
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onDraftKey}
          placeholder="+ 할 일 추가"
          fullWidth
          slotProps={{ htmlInput: { maxLength: PLAN_ITEM_MAX, "aria-label": `${month}월 할 일 추가` } }}
          sx={{ "& .MuiInputBase-root": { height: 30, fontSize: 14, bgcolor: "background.paper" }, "& fieldset": { borderStyle: "dashed" } }}
        />
        {draft.trim() && (
          <Button size="sm" onClick={add}>
            추가
          </Button>
        )}
      </Stack>

      {monthList.length > 0 && (
        <ButtonBase
          onClick={onFocusMonth}
          aria-label={`${month}월 일정 ${monthList.length}건, 달력에서 보기`}
          sx={{ mt: 1, p: 0.75, display: "block", textAlign: "left", borderRadius: 1.5, bgcolor: "background.paper", border: "1px solid var(--app-border)", fontSize: 12, "&:hover": { borderColor: "primary.light" } }}
        >
          <Box component="span" sx={{ fontWeight: 600, color: "var(--app-text)" }}>
            이달 일정 {monthList.length}건
          </Box>
          <Box component="ul" sx={{ listStyle: "none", m: 0, mt: 0.25, p: 0 }}>
            {monthList.slice(0, 3).map((e) => (
              <Box component="li" key={e.id} sx={{ display: "flex", alignItems: "center", gap: 0.5, color: "var(--app-text-muted)" }}>
                <ColorDot color={eventColor(e)} size={8} />
                <Box component="span" sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {e.title}
                </Box>
                <Box component="span" sx={{ ml: "auto", flexShrink: 0, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
                  {formatRange({ start: e.start, end: e.end ?? e.start })}
                </Box>
              </Box>
            ))}
            {monthList.length > 3 && (
              <Box component="li" sx={{ color: "text.secondary" }}>
                외 {monthList.length - 3}건 · 달력에서 보기 →
              </Box>
            )}
          </Box>
        </ButtonBase>
      )}

      <Box sx={{ mt: 1 }}>
        <Link component="button" type="button" underline="hover" color="text.secondary" aria-expanded={memoOpen} onClick={() => setMemoOpen((o) => !o)} sx={{ fontSize: 12 }}>
          메모 {memoOpen ? "▴" : "▾"}
        </Link>
        <Collapse in={memoOpen} unmountOnExit>
          <TextField
            value={plan.memo ?? ""}
            onChange={(e) => onChange({ ...plan, memo: e.target.value })}
            multiline
            minRows={3}
            fullWidth
            slotProps={{ htmlInput: { maxLength: 2000, "aria-label": `${month}월 메모` } }}
            sx={{ mt: 0.5, "& .MuiInputBase-root": { fontSize: 14, bgcolor: "background.paper" } }}
          />
        </Collapse>
      </Box>
    </Paper>
  );
}

/** 직접 입력한 목표 목록 (예전 형식의 goal 한 줄도 목록 첫 줄로) */
function goalsOf(plan: MonthlyPlan): PlanItem[] {
  if (plan.goals) return plan.goals;
  const legacy = plan.goal?.trim();
  return legacy ? [{ id: "goal-legacy", text: legacy, done: false }] : [];
}

function SmallIcon({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <IconButton size="small" aria-label={label} title={label} disabled={disabled} onClick={onClick} sx={{ width: 24, height: 24, color: "text.secondary", "&:hover": { color: "var(--app-text)" } }}>
      {children}
    </IconButton>
  );
}

"use client";

import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { srOnly } from "@/components/ui/a11y";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState, SkeletonRows } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { Section } from "@/components/ui/Section";
import { CATEGORY_META, CATEGORY_ORDER, SOURCE_LABEL, eventColor, userEventToFullCalendar } from "@/lib/calendar/to-events";
import { addDays, daysUntil, dDayLabel, formatYmdKo, todayKST } from "@/lib/date";
import type { EventSource, UserEvent } from "@/types/user-data";
import type { CalendarViewProps } from "./CalendarView";

const CalendarView = dynamic<CalendarViewProps>(() => import("./CalendarView"), {
  ssr: false,
  loading: () => <SkeletonRows rows={5} />,
});

const SOURCES: EventSource[] = ["qnet", "toeic", "manual", "job"];
const UPCOMING_DAYS = 30;
const UPCOMING_MAX = 10;

/** 색상 네모 표시 */
export function ColorDot({ color, size = 10 }: { color: string; size?: number }) {
  return <Box component="span" aria-hidden="true" sx={{ display: "inline-block", width: size, height: size, flexShrink: 0, borderRadius: "3px", bgcolor: color }} />;
}

export interface CalendarSectionProps {
  events: UserEvent[];
  loaded: boolean;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onPickDate: (ymd: string) => void;
  focus?: { date: string; nonce: number } | null;
}

export function CalendarSection({ events, loaded, onEdit, onDelete, onPickDate, focus }: CalendarSectionProps) {
  const [hidden, setHidden] = useState<Set<EventSource>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const today = todayKST();

  const visible = useMemo(() => events.filter((e) => !hidden.has(e.source)), [events, hidden]);
  const fcEvents = useMemo(() => visible.map(userEventToFullCalendar), [visible]);
  const counts = useMemo(() => Object.fromEntries(SOURCES.map((s) => [s, events.filter((e) => e.source === s).length])) as Record<EventSource, number>, [events]);

  const upcoming = useMemo(() => {
    const until = addDays(today, UPCOMING_DAYS);
    return visible
      .filter((e) => (e.end ?? e.start) >= today && e.start <= until)
      .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title))
      .slice(0, UPCOMING_MAX);
  }, [visible, today]);

  const selected = events.find((e) => e.id === selectedId) ?? null;
  const close = () => {
    setSelectedId(null);
    setConfirmDelete(false);
  };

  const toggleSource = (s: EventSource) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  return (
    <Section id="calendar" index={4} title="내 시험 일정 달력" description="위에서 담은 시험 일정과 직접 추가한 일정 · 날짜를 누르면 그 날짜로 일정을 추가합니다">
      <Stack direction="row" useFlexGap sx={{ mb: 1.5, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 1.5 }}>
        <Box component="fieldset" sx={{ position: "relative", border: 0, m: 0, p: 0, display: "flex", flexWrap: "wrap", columnGap: 1.5 }}>
          <Box component="legend" sx={srOnly}>
            표시할 일정
          </Box>
          {SOURCES.map((s) => (
            <FormControlLabel
              key={s}
              sx={{ m: 0 }}
              control={<Checkbox size="small" sx={{ p: 0.5 }} checked={!hidden.has(s)} onChange={() => toggleSource(s)} />}
              label={
                <Box component="span" sx={{ fontSize: 14, color: "var(--app-text)" }}>
                  {SOURCE_LABEL[s]}{" "}
                  <Box component="span" sx={{ fontSize: 12, color: "text.secondary" }}>
                    {counts[s]}
                  </Box>
                </Box>
              }
            />
          ))}
        </Box>
        <Box component="ul" aria-label="색상 범례" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexWrap: "wrap", columnGap: 1.5, rowGap: 0.5, fontSize: 12, color: "var(--app-text-muted)" }}>
          {CATEGORY_ORDER.map((c) => (
            <Box component="li" key={c} sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
              <ColorDot color={CATEGORY_META[c].color} />
              {CATEGORY_META[c].label}
            </Box>
          ))}
        </Box>
      </Stack>

      <div className="career-calendar">
        {loaded ? <CalendarView events={fcEvents} onEventClick={setSelectedId} onDateClick={onPickDate} focus={focus} /> : <SkeletonRows rows={5} />}
      </div>

      <Box sx={{ mt: 2.5 }}>
        <Typography component="h3" sx={{ fontSize: 14, fontWeight: 700, color: "var(--app-text-strong)" }}>
          다가오는 일정 ({UPCOMING_DAYS}일 이내)
        </Typography>
        {!loaded ? null : upcoming.length === 0 ? (
          <Box sx={{ mt: 1 }}>
            <EmptyState>다가오는 일정이 없습니다. 위 시험 일정에서 [담기]를 누르거나 아래에서 직접 추가하세요.</EmptyState>
          </Box>
        ) : (
          <Box component="ul" sx={{ listStyle: "none", m: 0, mt: 1, p: 0, "& > li + li": { borderTop: 1, borderColor: "var(--app-border-soft)" } }}>
            {upcoming.map((e) => {
              const ongoing = e.start <= today;
              return (
                <li key={e.id}>
                  <ButtonBase onClick={() => setSelectedId(e.id)} sx={{ width: "100%", justifyContent: "flex-start", gap: 1.5, py: 1, px: 0.5, borderRadius: 1, textAlign: "left", "&:hover": { bgcolor: "var(--app-subtle)" } }}>
                    <Box sx={{ width: 64, flexShrink: 0 }}>
                      <Badge tone={ongoing ? "green" : daysUntil(e.start, today) <= 3 ? "red" : "brand"}>{ongoing ? "진행 중" : dDayLabel(e.start, today)}</Badge>
                    </Box>
                    <ColorDot color={eventColor(e)} />
                    <Box component="span" sx={{ minWidth: 0, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 14, color: "var(--app-text-strong)" }}>
                      {e.title}
                    </Box>
                    <Box component="span" sx={{ flexShrink: 0, fontSize: 12, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
                      {e.end && e.end !== e.start ? `${e.start.slice(5).replace("-", ".")}~${e.end.slice(5).replace("-", ".")}` : e.start.slice(5).replace("-", ".")}
                    </Box>
                  </ButtonBase>
                </li>
              );
            })}
          </Box>
        )}
      </Box>

      <Modal
        open={!!selected}
        title="일정 상세"
        onClose={close}
        footer={
          selected &&
          (confirmDelete ? (
            <>
              <Typography variant="body2" sx={{ mr: "auto", color: "var(--app-danger-text)" }}>
                이 일정을 삭제할까요?
              </Typography>
              <Button onClick={() => setConfirmDelete(false)}>취소</Button>
              <Button
                variant="danger"
                onClick={() => {
                  onDelete(selected.id);
                  close();
                }}
              >
                삭제
              </Button>
            </>
          ) : (
            <>
              <Button variant="danger" sx={{ mr: "auto" }} onClick={() => setConfirmDelete(true)}>
                삭제
              </Button>
              <Button onClick={close}>닫기</Button>
              <Button
                variant="primary"
                onClick={() => {
                  onEdit(selected.id);
                  close();
                }}
              >
                수정
              </Button>
            </>
          ))
        }
      >
        {selected && (
          <Stack spacing={1.5} sx={{ fontSize: 14 }}>
            <Typography sx={{ display: "flex", alignItems: "center", gap: 1, fontWeight: 600, fontSize: 16 }}>
              <ColorDot color={eventColor(selected)} size={12} />
              {selected.title}
            </Typography>
            <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: "4.5rem 1fr", rowGap: 0.75, "& dt": { color: "text.secondary" }, "& dd": { m: 0 } }}>
              <dt>기간</dt>
              <dd>
                {formatYmdKo(selected.start)}
                {selected.end && selected.end !== selected.start && <> ~ {formatYmdKo(selected.end)}</>}
              </dd>
              <dt>분류</dt>
              <dd>
                {CATEGORY_META[selected.category].label} · {SOURCE_LABEL[selected.source]}
              </dd>
              {selected.memo && (
                <>
                  <dt>메모</dt>
                  <Box component="dd" sx={{ wordBreak: "break-all" }}>
                    {selected.memo.split("\n").map((line, i) =>
                      /^https?:\/\/\S+$/.test(line) ? (
                        <Link key={i} href={line} target="_blank" rel="noopener noreferrer" underline="hover" sx={{ display: "block" }}>
                          {line}
                        </Link>
                      ) : (
                        <Box component="span" key={i} sx={{ display: "block", minHeight: "1em" }}>
                          {line}
                        </Box>
                      ),
                    )}
                  </Box>
                </>
              )}
            </Box>
          </Stack>
        )}
      </Modal>
    </Section>
  );
}

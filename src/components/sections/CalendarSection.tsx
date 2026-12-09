"use client";

import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { srOnly } from "@/components/ui/a11y";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState, SkeletonRows } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { Section } from "@/components/ui/Section";
import { SplitPane } from "@/components/ui/SplitPane";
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

export interface ScheduleSectionProps {
  events: UserEvent[];
  loaded: boolean;
  /** 숨긴 출처 (다가오는 일정과 함께 쓴다) */
  hidden: ReadonlySet<EventSource>;
  onToggleSource: (s: EventSource) => void;
  onSelect: (id: string) => void;
  onPickDate: (ymd: string) => void;
  focus?: { date: string; nonce: number } | null;
}

/**
 * 내 일정: 한 상자 안에 [달력 | 다가오는 일정]. 가운데 막대를 끌어 너비를 바꾼다 (좁은 화면은 위아래).
 * 달력 아래(같은 슬라이드)에 일정 추가 폼이 있어 날짜를 누르면 그쪽으로 내려간다.
 */
export function ScheduleSection(props: ScheduleSectionProps) {
  const theme = useTheme();
  // 좁은 화면(md 미만)은 합치지 않고 카드 두 장으로: [내 일정 달력] / [다가오는 일정]
  const narrow = useMediaQuery(theme.breakpoints.down("md"), { noSsr: true });
  const upcoming = { events: props.events, loaded: props.loaded, hidden: props.hidden, onSelect: props.onSelect };
  if (narrow) {
    return (
      <Stack spacing={3}>
        <Section id="calendar" title="내 일정" description="담은 일정과 직접 추가한 일정 · 날짜를 누르면 아래 일정 추가로 이동합니다">
          <CalendarPanel {...props} />
        </Section>
        <Section id="upcoming" title={`다가오는 일정 (${UPCOMING_DAYS}일 이내)`} description="누르면 일정 상세를 봅니다">
          <UpcomingList {...upcoming} />
        </Section>
      </Stack>
    );
  }
  return (
    <Section id="calendar" title="내 일정" description="담은 일정과 직접 추가한 일정 · 날짜를 누르면 아래 일정 추가로 이동합니다">
      <SplitPane
        storageKey="career-dashboard:split:schedule"
        label="달력과 다가오는 일정 너비 조절"
        defaultRatio={0.64}
        min={0.45}
        max={0.8}
        left={<CalendarPanel {...props} />}
        right={<UpcomingPanel {...upcoming} />}
      />
    </Section>
  );
}

/** 달력 (출처별 보기 + 색상 범례) */
function CalendarPanel({ events, loaded, hidden, onToggleSource, onSelect, onPickDate, focus }: ScheduleSectionProps) {
  const visible = useMemo(() => events.filter((e) => !hidden.has(e.source)), [events, hidden]);
  const fcEvents = useMemo(() => visible.map(userEventToFullCalendar), [visible]);
  const counts = useMemo(() => Object.fromEntries(SOURCES.map((s) => [s, events.filter((e) => e.source === s).length])) as Record<EventSource, number>, [events]);

  return (
    <>
      <Stack direction="row" useFlexGap sx={{ mb: 1.5, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 1.5 }}>
        <Box component="fieldset" sx={{ position: "relative", border: 0, m: 0, p: 0, display: "flex", flexWrap: "wrap", columnGap: 1.5 }}>
          <Box component="legend" sx={srOnly}>
            표시할 일정
          </Box>
          {SOURCES.map((s) => (
            <FormControlLabel
              key={s}
              sx={{ m: 0 }}
              control={<Checkbox size="small" sx={{ p: 0.5 }} checked={!hidden.has(s)} onChange={() => onToggleSource(s)} />}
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
        {loaded ? <CalendarView events={fcEvents} onEventClick={onSelect} onDateClick={onPickDate} focus={focus} /> : <SkeletonRows rows={5} />}
      </div>
    </>
  );
}

interface UpcomingPanelProps {
  events: UserEvent[];
  loaded: boolean;
  hidden: ReadonlySet<EventSource>;
  onSelect: (id: string) => void;
}

/** 다가오는 일정 (오늘부터 30일, 달력 오른쪽) — 제목 포함 */
function UpcomingPanel(props: UpcomingPanelProps) {
  return (
    <Box component="section" id="upcoming" aria-labelledby="upcoming-title">
      <Typography component="h3" id="upcoming-title" sx={{ fontSize: 16, fontWeight: 700 }}>
        다가오는 일정 ({UPCOMING_DAYS}일 이내)
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, mb: 1.5 }}>
        누르면 일정 상세를 봅니다
      </Typography>
      <UpcomingList {...props} />
    </Box>
  );
}

/** 다가오는 일정 목록 */
function UpcomingList({ events, loaded, hidden, onSelect }: UpcomingPanelProps) {
  const today = todayKST();
  const upcoming = useMemo(() => {
    const until = addDays(today, UPCOMING_DAYS);
    return events
      .filter((e) => !hidden.has(e.source) && (e.end ?? e.start) >= today && e.start <= until)
      .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title))
      .slice(0, UPCOMING_MAX);
  }, [events, hidden, today]);

  return (
    <>
      {!loaded ? (
        <SkeletonRows rows={4} />
      ) : upcoming.length === 0 ? (
        <EmptyState>다가오는 일정이 없습니다. 메인 화면에서 일정을 담거나 일정 추가에서 직접 넣으세요.</EmptyState>
      ) : (
        <Box component="ul" aria-label="다가오는 일정" sx={{ listStyle: "none", m: 0, p: 0, "& > li + li": { borderTop: 1, borderColor: "var(--app-border-soft)" } }}>
          {upcoming.map((e) => {
            const ongoing = e.start <= today;
            return (
              <li key={e.id}>
                <ButtonBase onClick={() => onSelect(e.id)} sx={{ width: "100%", justifyContent: "flex-start", gap: 1.25, py: 1, px: 0.5, borderRadius: 1, textAlign: "left", "&:hover": { bgcolor: "var(--app-subtle)" } }}>
                  <Box sx={{ width: 60, flexShrink: 0 }}>
                    <Badge tone={ongoing ? "green" : daysUntil(e.start, today) <= 3 ? "red" : "brand"}>{ongoing ? "진행 중" : dDayLabel(e.start, today)}</Badge>
                  </Box>
                  <ColorDot color={eventColor(e)} />
                  <Box component="span" sx={{ minWidth: 0, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 14, color: "var(--app-text-strong)" }}>
                    {e.title}
                  </Box>
                  <Box component="span" sx={{ flexShrink: 0, fontSize: 12, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
                    {shortRange(e)}
                  </Box>
                </ButtonBase>
              </li>
            );
          })}
        </Box>
      )}
    </>
  );
}

const md = (ymd: string) => ymd.slice(5).replace("-", ".");
const shortRange = (e: Pick<UserEvent, "start" | "end">) => (e.end && e.end !== e.start ? `${md(e.start)}~${md(e.end)}` : md(e.start));

export interface EventDetailModalProps {
  event: UserEvent | null;
  /** 같은 시험 회차·채용공고의 일정 (자기 자신 포함, 시작일 순) */
  related: UserEvent[];
  onClose: () => void;
  onEdit: (id: string) => void;
  /** 지울 일정 id들 */
  onDelete: (ids: string[]) => void;
}

/** 일정 상세: 수정 · 삭제 (같은 회차·공고의 일정이 더 있으면 "관련 일정 일괄 삭제", 기본 체크) */
export function EventDetailModal({ event, related, onClose, onEdit, onDelete }: EventDetailModalProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [withRelated, setWithRelated] = useState(true);
  const [shown, setShown] = useState<string | null>(null);
  // 다른 일정을 열면 확인 상태를 처음으로
  if ((event?.id ?? null) !== shown) {
    setShown(event?.id ?? null);
    setConfirmDelete(false);
    setWithRelated(true);
  }
  const others = event ? related.filter((e) => e.id !== event.id) : [];
  const close = () => {
    setConfirmDelete(false);
    onClose();
  };
  const ids = event ? (withRelated && others.length ? related.map((e) => e.id) : [event.id]) : [];

  return (
    <Modal
      open={!!event}
      title="일정 상세"
      onClose={close}
      footer={
        event &&
        (confirmDelete ? (
          <>
            <Typography variant="body2" sx={{ mr: "auto", color: "var(--app-danger-text)" }}>
              {ids.length > 1 ? `일정 ${ids.length}개를 삭제할까요?` : "이 일정을 삭제할까요?"}
            </Typography>
            <Button onClick={() => setConfirmDelete(false)}>취소</Button>
            <Button
              variant="danger"
              onClick={() => {
                onDelete(ids);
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
                onEdit(event.id);
                close();
              }}
            >
              수정
            </Button>
          </>
        ))
      }
    >
      {event && (
        <Stack spacing={1.5} sx={{ fontSize: 14 }}>
          <Typography sx={{ display: "flex", alignItems: "center", gap: 1, fontWeight: 600, fontSize: 16 }}>
            <ColorDot color={eventColor(event)} size={12} />
            {event.title}
          </Typography>
          <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: "4.5rem 1fr", rowGap: 0.75, "& dt": { color: "text.secondary" }, "& dd": { m: 0 } }}>
            <dt>기간</dt>
            <dd>
              {formatYmdKo(event.start)}
              {event.end && event.end !== event.start && <> ~ {formatYmdKo(event.end)}</>}
            </dd>
            <dt>분류</dt>
            <dd>
              {CATEGORY_META[event.category].label} · {SOURCE_LABEL[event.source]}
            </dd>
            {event.memo && (
              <>
                <dt>메모</dt>
                <Box component="dd" sx={{ wordBreak: "break-all" }}>
                  {event.memo.split("\n").map((line, i) =>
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
          {others.length > 0 && (
            <Box sx={{ p: 1.25, borderRadius: 2, bgcolor: "var(--app-subtle)" }}>
              <FormControlLabel
                sx={{ m: 0 }}
                control={<Checkbox size="small" sx={{ p: 0.5 }} checked={withRelated} onChange={(e) => setWithRelated(e.target.checked)} />}
                label={<Box component="span" sx={{ fontSize: 14, fontWeight: 600 }}>{`관련 일정 일괄 삭제 (${others.length}개 더)`}</Box>}
              />
              <Box component="ul" aria-label="관련 일정" sx={{ m: 0, mt: 0.5, pl: 4, fontSize: 13, color: "text.secondary" }}>
                {others.map((e) => (
                  <li key={e.id}>
                    {e.title} · {shortRange(e)}
                  </li>
                ))}
              </Box>
            </Box>
          )}
        </Stack>
      )}
    </Modal>
  );
}

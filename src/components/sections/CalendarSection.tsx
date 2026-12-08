"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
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
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <fieldset className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
          <legend className="sr-only">표시할 일정</legend>
          {SOURCES.map((s) => (
            <label key={s} className="flex cursor-pointer items-center gap-1.5 text-slate-700">
              <input type="checkbox" className="size-4 accent-brand-600" checked={!hidden.has(s)} onChange={() => toggleSource(s)} />
              {SOURCE_LABEL[s]} <span className="text-xs text-slate-400">{counts[s]}</span>
            </label>
          ))}
        </fieldset>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600" aria-label="색상 범례">
          {CATEGORY_ORDER.map((c) => (
            <li key={c} className="flex items-center gap-1">
              <span className="inline-block size-2.5 rounded-sm" style={{ background: CATEGORY_META[c].color }} aria-hidden="true" />
              {CATEGORY_META[c].label}
            </li>
          ))}
        </ul>
      </div>

      <div className="career-calendar">
        {loaded ? <CalendarView events={fcEvents} onEventClick={setSelectedId} onDateClick={onPickDate} focus={focus} /> : <SkeletonRows rows={5} />}
      </div>

      <div className="mt-5">
        <h3 className="text-sm font-bold text-slate-800">다가오는 일정 ({UPCOMING_DAYS}일 이내)</h3>
        {!loaded ? null : upcoming.length === 0 ? (
          <div className="mt-2">
            <EmptyState>다가오는 일정이 없습니다. 위 시험 일정에서 [담기]를 누르거나 아래에서 직접 추가하세요.</EmptyState>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {upcoming.map((e) => {
              const ongoing = e.start <= today;
              return (
                <li key={e.id}>
                  <button type="button" onClick={() => setSelectedId(e.id)} className="flex w-full items-center gap-3 py-2 text-left hover:bg-slate-50">
                    <span className="w-14 shrink-0">
                      <Badge tone={ongoing ? "green" : daysUntil(e.start, today) <= 3 ? "red" : "brand"}>{ongoing ? "진행 중" : dDayLabel(e.start, today)}</Badge>
                    </span>
                    <span className="inline-block size-2.5 shrink-0 rounded-sm" style={{ background: eventColor(e) }} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-sm text-slate-800">{e.title}</span>
                    <span className="shrink-0 text-xs tabular-nums text-slate-500">{e.end && e.end !== e.start ? `${e.start.slice(5).replace("-", ".")}~${e.end.slice(5).replace("-", ".")}` : e.start.slice(5).replace("-", ".")}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Modal
        open={!!selected}
        title="일정 상세"
        onClose={close}
        footer={
          selected &&
          (confirmDelete ? (
            <>
              <span className="mr-auto self-center text-sm text-red-700">이 일정을 삭제할까요?</span>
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
              <Button variant="danger" className="mr-auto" onClick={() => setConfirmDelete(true)}>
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
          <div className="space-y-3 text-sm">
            <p className="flex items-start gap-2 text-base font-semibold text-slate-900">
              <span className="mt-1.5 inline-block size-3 shrink-0 rounded-sm" style={{ background: eventColor(selected) }} aria-hidden="true" />
              {selected.title}
            </p>
            <dl className="grid grid-cols-[4.5rem_1fr] gap-y-1.5">
              <dt className="text-slate-500">기간</dt>
              <dd>
                {formatYmdKo(selected.start)}
                {selected.end && selected.end !== selected.start && <> ~ {formatYmdKo(selected.end)}</>}
              </dd>
              <dt className="text-slate-500">분류</dt>
              <dd>
                {CATEGORY_META[selected.category].label} · {SOURCE_LABEL[selected.source]}
              </dd>
              {selected.memo && (
                <>
                  <dt className="text-slate-500">메모</dt>
                  <dd className="whitespace-pre-line break-all">
                    {selected.memo.split("\n").map((line, i) =>
                      /^https?:\/\/\S+$/.test(line) ? (
                        <a key={i} href={line} target="_blank" rel="noopener noreferrer" className="block text-brand-600 hover:underline">
                          {line}
                        </a>
                      ) : (
                        <span key={i} className="block">
                          {line}
                        </span>
                      ),
                    )}
                  </dd>
                </>
              )}
            </dl>
          </div>
        )}
      </Modal>
    </Section>
  );
}

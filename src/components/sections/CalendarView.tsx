"use client";

import type { DateClickArg } from "@fullcalendar/interaction";
import type { EventClickArg, EventInput } from "@fullcalendar/core";
import koLocale from "@fullcalendar/core/locales/ko";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import FullCalendar from "@fullcalendar/react";
import { useEffect, useRef } from "react";

export interface CalendarViewProps {
  events: EventInput[];
  onEventClick: (id: string) => void;
  onDateClick: (ymd: string) => void;
  /** 이 날짜가 있는 달로 이동 (nonce가 바뀔 때마다) */
  focus?: { date: string; nonce: number } | null;
}

/** FullCalendar 래퍼. 브라우저 전용이므로 next/dynamic(ssr:false)으로 불러온다 */
export default function CalendarView({ events, onEventClick, onDateClick, focus }: CalendarViewProps) {
  const ref = useRef<FullCalendar>(null);

  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focus) ref.current?.getApi().gotoDate(focus.date);
  }, [focus]);

  // FullCalendar는 창 크기 변화만 본다 → 칸 너비 조절·슬라이드 전환으로 바뀐 컨테이너 크기도 반영
  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => ref.current?.getApi().updateSize());
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, []);

  return (
    <div ref={wrap}>
      <FullCalendar
        ref={ref}
        plugins={[dayGridPlugin, interactionPlugin]}
        initialView="dayGridMonth"
        locale={koLocale}
        timeZone="local"
        firstDay={0}
        height="auto"
        fixedWeekCount={false}
        dayMaxEvents={3}
        headerToolbar={{ left: "prev,next today", center: "title", right: "" }}
        buttonText={{ today: "오늘" }}
        events={events}
        eventDisplay="block"
        eventClick={(arg: EventClickArg) => {
          arg.jsEvent.preventDefault();
          onEventClick(arg.event.id);
        }}
        dateClick={(arg: DateClickArg) => onDateClick(arg.dateStr)}
        dayCellContent={(arg) => arg.dayNumberText.replace("일", "")}
      />
    </div>
  );
}

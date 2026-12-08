import type { EventInput } from "@fullcalendar/core";
import { addDays } from "@/lib/date";
import { langTestById } from "@/config/lang";
import { KIND_CATEGORY, kindLabel } from "@/lib/exam-kinds";
import type { ExamDateKind, ExamSchedule } from "@/types/exam";
import type { EventCategory, EventSource, UserEvent } from "@/types/user-data";

export const CATEGORY_META: Record<EventCategory, { label: string; color: string }> = {
  exam: { label: "시험", color: "#dc2626" },
  registration: { label: "접수", color: "#2563eb" },
  result: { label: "발표", color: "#059669" },
  study: { label: "공부", color: "#7c3aed" },
  job: { label: "채용", color: "#d97706" },
  etc: { label: "기타", color: "#475569" },
};

export const CATEGORY_ORDER: EventCategory[] = ["exam", "registration", "result", "study", "job", "etc"];

export const SOURCE_LABEL: Record<EventSource, string> = {
  qnet: "자격증",
  // 저장 값은 "toeic" 그대로, TOEIC 외 어학시험도 이 묶음
  toeic: "어학",
  manual: "직접 입력",
  job: "채용",
};

/** 사용자가 고를 수 있는 색상 팔레트 */
export const COLOR_PALETTE = ["#dc2626", "#ea580c", "#d97706", "#059669", "#0891b2", "#2563eb", "#7c3aed", "#db2777", "#475569"];

export function examSourceKey(scheduleKey: string, kind: ExamDateKind, index: number): string {
  return `${scheduleKey}:${kind}:${index}`;
}

/** examSourceKey의 반대: 이벤트 sourceKey → 회차 키 (시험 이벤트가 아니면 "") */
export function scheduleKeyOf(sourceKey: string): string {
  const m = /^(.+):[A-Za-z]+:\d+$/.exec(sourceKey);
  return m && /^(qnet|toeic|cert|lang):/.test(m[1]) ? m[1] : "";
}

/** 달력 제목 머리말과 짧은 이름: [토익] 제585회 / [TEPS] 제414회 / [HSK] IBT 1~6급 01.09 / [자격] … */
export function examTitleParts(schedule: ExamSchedule): { prefix: string; shortName: string } {
  if (schedule.source === "toeic") return { prefix: "[토익]", shortName: schedule.name.replace(/\s*TOEIC$/, "") };
  if (schedule.source === "lang") {
    const t = langTestById(schedule.provider ?? "");
    if (!t) return { prefix: "[어학]", shortName: schedule.name };
    const stripped = [t.name, t.short].reduce((n, w) => n.split(w).join(" "), schedule.name).replace(/\s+/g, " ").trim();
    return { prefix: `[${t.short}]`, shortName: stripped || schedule.name };
  }
  return { prefix: "[자격]", shortName: schedule.name };
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** 시험 일정의 선택한 kind → 달력 이벤트 (kind의 기간마다 1개) */
export function examToUserEvents(schedule: ExamSchedule, kinds: ExamDateKind[], now: Date = new Date()): UserEvent[] {
  const ts = now.toISOString();
  const { prefix, shortName } = examTitleParts(schedule);
  const events: UserEvent[] = [];
  for (const kind of kinds) {
    const ranges = schedule.dates[kind] ?? [];
    ranges.forEach((r, i) => {
      const suffix = ranges.length > 1 ? ` ${i + 1}` : "";
      const memo = [schedule.category, kind === "exam" && schedule.examTime ? `입실 ${schedule.examTime}` : ""].filter(Boolean).join(" · ");
      events.push({
        id: newId(),
        title: `${prefix} ${shortName} · ${kindLabel(schedule, kind)}${suffix}`,
        start: r.start,
        ...(r.end !== r.start ? { end: r.end } : {}),
        category: KIND_CATEGORY[kind],
        // Q-net 밖 자격(cert)은 "자격증", TOEIC 외 어학(lang)은 "어학"(=toeic) 묶음으로 (저장 형식은 그대로)
        source: schedule.source === "toeic" || schedule.source === "lang" ? "toeic" : "qnet",
        sourceKey: examSourceKey(schedule.key, kind, i),
        ...(memo ? { memo } : {}),
        createdAt: ts,
        updatedAt: ts,
      });
    });
  }
  return events;
}

export function eventColor(e: Pick<UserEvent, "color" | "category">): string {
  return e.color ?? CATEGORY_META[e.category].color;
}

/**
 * 달력 라이브러리용 변환. FullCalendar의 end는 "배타적(exclusive)"이므로 포함 종료일 + 1일로 바꾼다.
 * 이 변환은 이 함수 한 곳에서만 한다.
 */
export function userEventToFullCalendar(e: UserEvent): EventInput {
  const color = eventColor(e);
  return {
    id: e.id,
    title: e.title,
    start: e.start,
    ...(e.end && e.end !== e.start ? { end: addDays(e.end, 1) } : {}),
    allDay: true,
    backgroundColor: color,
    borderColor: color,
    textColor: "#ffffff",
    extendedProps: { source: e.source, category: e.category },
  };
}

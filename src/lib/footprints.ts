/**
 * 내 발자취 (순수 함수): 달력 일정을 묶음(시험 회차·채용공고·직접 입력 일정)으로 모아 마감 여부를 판단하고,
 * 기록(응시·결과·점수·소감)으로 통계를 만든다.
 */
import { groupKeyOf } from "@/lib/storage/operations";
import type { EventCategory, FootprintKind, FootprintRecord, StageRecord, UserData, UserEvent } from "@/types/user-data";

export interface FootprintGroup {
  key: string;
  kind: FootprintKind;
  title: string;
  /** 시작일 순 */
  events: UserEvent[];
  /** 대표 날짜(마감일): 시험은 첫 시험일, 채용은 접수 마감일, 직접 입력은 일정 마지막 날 */
  date: string;
  /** 지난 일정인지: 마감일 다음 날부터 (마감 당일에는 아직 진행 중으로 본다. 예: 12월 9일 15:30 마감 → 12월 10일부터) */
  closed: boolean;
  layout?: "single" | "double";
  test?: string;
  category?: EventCategory;
}

export const KIND_LABEL: Record<FootprintKind, string> = { cert: "자격증", lang: "어학", job: "채용", manual: "직접 입력" };

export function kindOfKey(key: string): FootprintKind {
  if (/^(qnet|cert):/.test(key)) return "cert";
  if (/^(toeic|lang):/.test(key)) return "lang";
  if (key.startsWith("job:")) return "job";
  return "manual";
}

/** 어학 회차 키 → 시험 id ("toeic:2026-12-13" → toeic, "lang:teps:414" → teps) */
export function testOfKey(key: string): string | undefined {
  if (key.startsWith("toeic:")) return "toeic";
  const m = /^lang:([a-z-]+):/.exec(key);
  return m?.[1];
}

/** 시험 일정의 항목 종류 (sourceKey "회차:kind:번호"의 kind). 채용은 "job:{id}:kind[:날짜]"의 kind */
export function eventKind(e: Pick<UserEvent, "sourceKey">): string {
  const k = e.sourceKey ?? "";
  const exam = /:([A-Za-z]+):\d+$/.exec(k);
  if (exam && /^(qnet|toeic|cert|lang):/.test(k)) return exam[1];
  const job = /^job:[^:]+:([a-z]+)/.exec(k);
  return job?.[1] ?? "";
}

/** "[토익] 제585회 · 시험일" → "[토익] 제585회" (마지막 " · " 앞) */
function groupTitle(e: UserEvent, kind: FootprintKind): string {
  if (kind === "manual") return e.title;
  const i = e.title.lastIndexOf(" · ");
  return i > 0 ? e.title.slice(0, i) : e.title;
}

const lastDay = (e: UserEvent) => e.end ?? e.start;

/** 달력 일정 → 묶음 목록 (대표 날짜가 최근인 순) */
export function deriveGroups(events: UserEvent[], today: string): FootprintGroup[] {
  const byKey = new Map<string, UserEvent[]>();
  for (const e of events) {
    const k = groupKeyOf(e);
    const list = byKey.get(k);
    if (list) list.push(e);
    else byKey.set(k, [e]);
  }
  const out: FootprintGroup[] = [];
  for (const [key, list] of byKey) {
    const evs = [...list].sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
    const kind = kindOfKey(key);
    let date: string;
    if (kind === "cert" || kind === "lang") {
      date = evs.find((e) => e.category === "exam")?.start ?? lastDay(evs[evs.length - 1]);
    } else if (kind === "job") {
      const apply = evs.find((e) => /^(apply|deadline)$/.test(eventKind(e)));
      date = apply ? lastDay(apply) : lastDay(evs[0]);
    } else {
      date = lastDay(evs[0]);
    }
    out.push({
      key,
      kind,
      title: groupTitle(evs[0], kind),
      events: evs,
      date,
      closed: date < today,
      ...(kind === "cert" ? { layout: evs.some((e) => eventKind(e).startsWith("practical")) ? ("double" as const) : ("single" as const) } : {}),
      ...(kind === "lang" ? { test: testOfKey(key) } : {}),
      ...(kind === "manual" ? { category: evs[0].category } : {}),
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

// ── 단계 정의 ──
export interface StageDef {
  id: string;
  label: string;
  /** 응시/미응시를 묻는지 */
  attend: boolean;
  /** 합격/불합격을 묻는지 */
  result: boolean;
}

export function stagesFor(rec: Pick<FootprintRecord, "kind" | "layout">): StageDef[] {
  switch (rec.kind) {
    case "cert":
      return rec.layout === "single"
        ? [{ id: "exam", label: "시험", attend: true, result: true }]
        : [
            { id: "written", label: "필기", attend: true, result: true },
            { id: "practical", label: "실기", attend: true, result: true },
          ];
    case "lang":
      return [{ id: "exam", label: "시험", attend: true, result: false }];
    case "job":
      return [
        { id: "document", label: "서류", attend: false, result: true },
        { id: "written", label: "필기", attend: true, result: true },
        { id: "interview1", label: "1차 면접", attend: true, result: true },
        { id: "interview2", label: "2차 면접", attend: true, result: true },
        { id: "final", label: "최종 결과", attend: false, result: true },
      ];
    default:
      return [];
  }
}

/** 어학시험 만점 기본값 (바꿀 수 있음. HSK는 3~6급 300점, 1~2급 200점) */
export const LANG_MAX_SCORE: Record<string, number> = {
  toeic: 990,
  "toeic-speaking": 200,
  teps: 600,
  jpt: 990,
  jlpt: 180,
  hsk: 300,
  flex: 1000,
};

export const LANG_TEST_LABEL: Record<string, string> = {
  toeic: "TOEIC",
  "toeic-speaking": "TOEIC Speaking",
  teps: "TEPS",
  jpt: "JPT",
  jlpt: "JLPT",
  hsk: "HSK",
  flex: "FLEX",
};

/** 처음 기록할 때의 빈 기록 (묶음 정보를 복사해 두어 달력 일정이 지워져도 남게) */
export function newRecord(g: FootprintGroup, now = new Date()): FootprintRecord {
  return {
    kind: g.kind,
    title: g.title.slice(0, 200),
    date: g.date,
    ...(g.layout ? { layout: g.layout } : {}),
    ...(g.test ? { test: g.test, maxScore: LANG_MAX_SCORE[g.test] } : {}),
    ...(g.category ? { category: g.category } : {}),
    ...(g.kind === "manual" ? {} : { applied: true }),
    stages: {},
    updatedAt: now.toISOString(),
  };
}

// ── 결과에 따른 이후 일정 정리 ──
/** 단계에 해당하는 일정의 날짜 (없으면 null) */
export function stageDate(g: Pick<FootprintGroup, "kind" | "events">, stageId: string): string | null {
  const byKind = (...kinds: string[]) => g.events.filter((e) => kinds.includes(eventKind(e)));
  if (g.kind === "cert") {
    const ev = stageId === "practical" ? byKind("practicalExam") : byKind("writtenExam", "exam");
    return ev[0] ? lastDay(ev[0]) : null;
  }
  if (g.kind === "lang") return byKind("exam")[0]?.start ?? null;
  if (g.kind === "job") {
    if (stageId === "document") return byKind("document")[0]?.start ?? null;
    if (stageId === "written") return byKind("written")[0]?.start ?? null;
    if (stageId === "interview1") return byKind("interview")[0]?.start ?? null;
    if (stageId === "interview2") return byKind("interview")[1]?.start ?? null;
  }
  return null;
}

/** 불합격 또는 미응시로 끝난 가장 이른 단계 (없으면 null) */
export function stoppedStage(rec: Pick<FootprintRecord, "kind" | "layout" | "stages">): StageDef | null {
  for (const s of stagesFor(rec)) {
    const r = rec.stages?.[s.id];
    if (r?.result === "fail" || r?.attended === false) return s;
  }
  return null;
}

/**
 * 불합격·미응시한 단계 뒤의 일정 (달력에서 함께 지울 후보).
 * 기준은 그 단계의 일정 날짜이고, 그 단계의 일정이 없으면 오늘.
 */
export function eventsAfterStop(g: Pick<FootprintGroup, "kind" | "events">, rec: Pick<FootprintRecord, "kind" | "layout" | "stages">, today: string): UserEvent[] {
  const stop = stoppedStage(rec);
  if (!stop) return [];
  const cutoff = stageDate(g, stop.id) ?? today;
  return g.events.filter((e) => e.start > cutoff);
}

// ── 요약 ──
const STAGE_RESULT: Record<string, string> = { pass: "합격", fail: "불합격" };

export function stageSummary(s: StageDef, r: StageRecord | undefined): string | null {
  if (!r) return null;
  if (r.attended === false) return `${s.label} 미응시`;
  if (r.result) return `${s.label} ${STAGE_RESULT[r.result]}`;
  if (r.attended) return `${s.label} 응시`;
  return null;
}

/** 보관함 카드에 보일 한 줄 요약들 */
export function recordSummary(rec: FootprintRecord): string[] {
  const out: string[] = [];
  if (rec.kind === "manual") return [rec.done ? "해냄" : "못 함"];
  if (rec.applied === false) out.push(rec.kind === "job" ? "지원 안 함" : "접수 안 함");
  for (const s of stagesFor(rec)) {
    const t = stageSummary(s, rec.stages?.[s.id]);
    if (t) out.push(t);
  }
  if (rec.kind === "lang" && rec.score !== undefined) out.push(`${rec.score}${rec.maxScore ? ` / ${rec.maxScore}` : ""}점`);
  return out;
}

// ── 통계 ──
export type ShareId = "cert" | "lang" | "job" | "study" | "etc";
export const SHARE_LABEL: Record<ShareId, string> = { cert: "자격시험", lang: "어학시험", job: "채용", study: "공부", etc: "기타" };
export const SHARE_ORDER: ShareId[] = ["cert", "lang", "job", "study", "etc"];

function shareOf(kind: FootprintKind, category?: EventCategory): ShareId {
  if (kind !== "manual") return kind;
  if (category === "study") return "study";
  if (category === "job") return "job";
  return "etc";
}

/** 내 일정 비율: 지금 달력의 묶음 + 기록만 남은 묶음 (같은 키는 한 번) */
export function shareCounts(groups: FootprintGroup[], records: Record<string, FootprintRecord>): Record<ShareId, number> {
  const counts: Record<ShareId, number> = { cert: 0, lang: 0, job: 0, study: 0, etc: 0 };
  const seen = new Set<string>();
  for (const g of groups) {
    seen.add(g.key);
    counts[shareOf(g.kind, g.category ?? records[g.key]?.category)]++;
  }
  for (const [k, r] of Object.entries(records)) if (!seen.has(k)) counts[shareOf(r.kind, r.category)]++;
  return counts;
}

export interface FunnelStep {
  label: string;
  count: number;
}

const st = (r: FootprintRecord, id: string) => r.stages?.[id];

/** 자격증: 접수 → 필기 응시 → 실기 응시 → 최종 합격 (한 번 보는 시험은 "시험"을 필기로 센다) */
export function certFunnel(records: FootprintRecord[]): FunnelStep[] {
  const rs = records.filter((r) => r.kind === "cert");
  const written = (r: FootprintRecord) => st(r, r.layout === "single" ? "exam" : "written");
  return [
    { label: "접수", count: rs.filter((r) => r.applied !== false).length },
    { label: "필기(시험) 응시", count: rs.filter((r) => written(r)?.attended === true).length },
    { label: "실기 응시", count: rs.filter((r) => r.layout !== "single" && st(r, "practical")?.attended === true).length },
    { label: "최종 합격", count: rs.filter((r) => (r.layout === "single" ? st(r, "exam") : st(r, "practical"))?.result === "pass").length },
  ];
}

/** 채용: 지원 → 서류 합격 → 필기 응시 → 1차 면접 → 2차 면접 → 최종 합격 */
export function jobFunnel(records: FootprintRecord[]): FunnelStep[] {
  const rs = records.filter((r) => r.kind === "job");
  return [
    { label: "지원", count: rs.filter((r) => r.applied !== false).length },
    { label: "서류 합격", count: rs.filter((r) => st(r, "document")?.result === "pass").length },
    { label: "필기 응시", count: rs.filter((r) => st(r, "written")?.attended === true).length },
    { label: "1차 면접 응시", count: rs.filter((r) => st(r, "interview1")?.attended === true).length },
    { label: "2차 면접 응시", count: rs.filter((r) => st(r, "interview2")?.attended === true).length },
    { label: "최종 합격", count: rs.filter((r) => st(r, "final")?.result === "pass").length },
  ];
}

export interface LangBest {
  test: string;
  label: string;
  score: number;
  maxScore: number;
  /** 몇 번 응시했는지 */
  attempts: number;
  date: string;
}

/** 어학: 시험별 최고 점수 (만점 대비) */
export function langBest(records: FootprintRecord[]): LangBest[] {
  const by = new Map<string, LangBest>();
  for (const r of records) {
    if (r.kind !== "lang" || r.score === undefined) continue;
    const test = r.test ?? "etc";
    const max = r.maxScore ?? LANG_MAX_SCORE[test];
    if (!max) continue;
    const cur = by.get(test);
    const attempts = (cur?.attempts ?? 0) + 1;
    if (!cur || r.score / max > cur.score / cur.maxScore) by.set(test, { test, label: LANG_TEST_LABEL[test] ?? test, score: r.score, maxScore: max, attempts, date: r.date });
    else by.set(test, { ...cur, attempts });
  }
  return [...by.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** 직접 입력 일정: 기록한 것 중 해낸 비율 */
export function manualDone(records: FootprintRecord[]): { done: number; total: number } {
  const rs = records.filter((r) => r.kind === "manual");
  return { done: rs.filter((r) => r.done).length, total: rs.length };
}

/** 기록할 일정 (마감됐고 아직 기록이 없는 묶음) */
export function pendingGroups(groups: FootprintGroup[], records: UserData["records"]): FootprintGroup[] {
  return groups.filter((g) => g.closed && !records?.[g.key]);
}

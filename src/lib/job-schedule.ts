/**
 * 채용공고 일정 뽑기 (순수 함수).
 * - 접수 기간: API의 공고 시작일~마감일 (확실한 값)
 * - 전형 일정: 전형절차(scrnprcdrMthdExpln) 문구에 적힌 날짜를 찾아, 바로 앞의 단어로 단계를 정한다.
 *   예) "서류전형: 2026. 12. 23.(수)", "면접전형: 2027. 1. 5.(화)", "임용예정일: 2027.1.4."
 *   상세 API의 steps[].rsnOcrnYmd는 대부분 비어 있어 쓰지 않는다 (2026-12 확인).
 * 문구 형식이 기관마다 달라서 찾지 못하는 일정이 있을 수 있다 → 화면에 "공고문 확인" 안내.
 */
import type { JobPosting } from "@/types/job";

export type JobStageKind = "apply" | "document" | "written" | "interview" | "result" | "check" | "start";

export interface JobScheduleItem {
  kind: JobStageKind;
  label: string;
  start: string; // YYYY-MM-DD
  end?: string; // 기간이면 종료일 (포함)
}

/**
 * 단계 판별 단어. 날짜 바로 앞 "구절"(글머리표·번호 뒤부터 날짜까지)에서 가장 뒤에 나온 단어를 쓰고,
 * 위치가 같으면 목록에서 뒤에 있는 것이 이긴다 ("서류등록"은 서류전형이 아니라 서류 등록).
 */
const STAGES: { kind: JobStageKind; label: string; re: RegExp }[] = [
  { kind: "apply", label: "접수", re: /접수|원서|지원서\s*제출|응시원서/g },
  { kind: "document", label: "서류전형", re: /서류\s*(?:전형|심사|평가)?/g },
  { kind: "written", label: "필기·인성검사", re: /필기|인적성|인성\s*검사|NCS|직업기초/g },
  { kind: "interview", label: "면접", re: /면접/g },
  { kind: "check", label: "서류 등록·검증", re: /서류\s*(?:등록|제출)|증빙|신체\s*검사|채용\s*검증|결격/g },
  { kind: "start", label: "임용 예정", re: /임용|입사\s*(?:예정)?일?|근무\s*(?:시작|개시)|근로\s*(?:개시|계약)/g },
];

/** 발표 문구는 다른 단어보다 우선 ("서류전형 합격자 발표 및 면접안내" → 서류 합격 발표) */
const RESULT_RE = /합격\s*자?\s*(?:발표|통보|공고)|발표/;

/** 글머리표·번호 (○ □ ㅇ ※ - 1. 가. 1) ① 등) */
const CLAUSE_SEP = /[\n○□ㅇ※•▶◦■◆①-⑳?]|\s[-–]\s?|(?:^|\s)\d{1,2}[.)](?=\s)|(?:^|\s)[가-하][.)](?=\s)|\s\d{1,2}\)/g;

/** 날짜 앞 구절. 구절에 글자가 없으면("항목명⏎ : 날짜"처럼 줄이 나뉜 경우) 한 구절 앞까지 */
function clauseOf(context: string): string {
  const starts = [0];
  for (const m of context.matchAll(CLAUSE_SEP)) starts.push(m.index! + m[0].length);
  const last = context.slice(starts[starts.length - 1]);
  if (/[가-힣]/.test(last) || starts.length < 2) return last;
  return context.slice(starts[starts.length - 2]);
}

/** 발표 앞의 단어로 무슨 발표인지 */
function resultLabel(before: string): string {
  if (/서류/.test(before)) return "서류 합격 발표";
  if (/필기|인적성/.test(before)) return "필기 합격 발표";
  if (/면접/.test(before)) return "면접 합격 발표";
  if (/최종/.test(before)) return "최종 합격 발표";
  return "합격 발표";
}

function classify(clause: string): { kind: JobStageKind; label: string } | null {
  const r = RESULT_RE.exec(clause);
  if (r) return { kind: "result", label: resultLabel(clause.slice(0, r.index)) };
  let best: { kind: JobStageKind; label: string; at: number } | null = null;
  for (const s of STAGES) {
    for (const m of clause.matchAll(s.re)) {
      if (!best || m.index! >= best.at) best = { kind: s.kind, label: s.label, at: m.index! };
    }
  }
  return best && { kind: best.kind, label: best.label };
}

const pad = (n: number) => String(n).padStart(2, "0");

function ymd(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null; // 2월 30일 등
  return `${y}-${pad(m)}-${pad(d)}`;
}

/**
 * 날짜 표기: 2026. 12. 23. / 2026.12.15 / 2026-12-15 / '26.12.7. / ‘26.12.7 / 2026년 12월 23일 / 12. 8.(화) / 12월 8일
 * (연도 없는 표기는 공고 시작 연도 기준, 시작 달보다 이르면 다음 해)
 */
const DATE_RE = /(?:(20\d{2})\s*[.\-/년]\s*|[‘'’`](\d{2})\s*\.\s*)?(1[0-2]|0?[1-9])\s*[.\-/월]\s*(3[01]|[12]\d|0?[1-9])(?=\s*[.일)(\s~∼〜-]|$)(?:\s*일|\.)?/g;

interface FoundDate {
  date: string;
  index: number;
  length: number;
  explicitYear: boolean;
}

function findDates(text: string, baseYear: number, baseMonth: number): FoundDate[] {
  const out: FoundDate[] = [];
  for (const m of text.matchAll(DATE_RE)) {
    // 1: 네 자리 연도, 2: 두 자리 연도, 3: 월, 4: 일
    const g = { y4: m[1], y2: m[2], m: m[3], d: m[4] };
    const month = Number(g.m);
    const day = Number(g.d);
    const explicit = !!(g.y4 || g.y2);
    // 연도 없는 "1. 서류전형"같은 번호 매기기와 구분: 연도가 없으면 "월 일" 또는 "M. D.(요일)" 형태만 인정
    if (!explicit) {
      const raw = m[0];
      const after = text.slice(m.index! + raw.length, m.index! + raw.length + 4);
      if (!/월/.test(raw) && !/^\s*\.?\s*\(/.test(after)) continue;
    }
    const year = g.y4 ? Number(g.y4) : g.y2 ? 2000 + Number(g.y2) : month < baseMonth ? baseYear + 1 : baseYear;
    const date = ymd(year, month, day);
    if (date) out.push({ date, index: m.index!, length: m[0].length, explicitYear: explicit });
  }
  return out;
}

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 공고의 일정 목록 (날짜순, 같은 단계·날짜는 한 번) */
export function jobScheduleItems(job: Pick<JobPosting, "postedAt" | "deadline" | "procedure">): JobScheduleItem[] {
  const items: JobScheduleItem[] = [];
  const base = job.postedAt ?? job.deadline;
  if (job.deadline) {
    items.push(
      job.postedAt && job.postedAt < job.deadline
        ? { kind: "apply", label: "접수", start: job.postedAt, end: job.deadline }
        : { kind: "apply", label: "접수 마감", start: job.deadline },
    );
  }
  if (!base || !job.procedure) return items;

  const text = job.procedure.replace(/\r/g, "");
  const baseYear = Number(base.slice(0, 4));
  const baseMonth = Number(base.slice(5, 7));
  // 공고 시작 전 날짜(오타·지난 공고 문구)와 1년 넘게 뒤 날짜는 버린다
  const min = base;
  const max = addDays(base, 365);
  const dates = findDates(text, baseYear, baseMonth);

  for (let i = 0; i < dates.length; i++) {
    const cur = dates[i];
    if (cur.date < min || cur.date > max) continue;
    // "A ~ B" 범위: 뒤 날짜는 이 항목의 끝으로 쓰고 건너뛴다
    const next = dates[i + 1];
    // 요일 "(화)"와 시각 "10:00"은 범위 판단에서 무시
    const between = next ? text.slice(cur.index + cur.length, next.index).replace(/\(\s*[월화수목금토일]\s*\)|\d{1,2}\s*[:시]\s*\d{0,2}분?/g, "") : "";
    const isRange = !!next && /^[^가-힣\n]{0,20}[~∼〜-][^가-힣\n]{0,6}$/.test(between) && next.date >= cur.date;

    const prevEnd = i > 0 ? dates[i - 1].index + dates[i - 1].length : 0;
    const context = text.slice(Math.max(prevEnd, cur.index - 60), cur.index);
    const stage = classify(clauseOf(context));
    if (isRange) i++;
    if (!stage) continue; // 무슨 일정인지 모르는 날짜는 담지 않는다
    // 접수는 API 값(확실)으로 이미 넣었다. 마감 전에 시작하는 전형은 사실상 접수 기간이라 뺀다
    if (stage.kind === "apply" || (job.deadline && cur.date < job.deadline)) continue;
    const end = isRange && next.date > cur.date && next.date <= max ? next.date : undefined;
    items.push({ ...stage, start: cur.date, ...(end ? { end } : {}) });
  }

  const seen = new Set<string>();
  return items
    .filter((it) => {
      const k = `${it.label}|${it.start}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.start.localeCompare(b.start) || (a.kind === "apply" ? -1 : b.kind === "apply" ? 1 : 0));
}

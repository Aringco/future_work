/**
 * Q-net 국가기술자격 시험일정 응답 파싱 (순수 함수, 테스트 대상). 근거: docs/api-notes.md 3절
 * - 날짜는 숫자 20260130, 미정은 "XXXXXXXX"
 * - 같은 회차가 여러 행으로 온다 (정기 접수 + 빈자리 추가접수) → 회차 단위로 묶는다
 */
import { z } from "zod";
import { parseYmd, type DateRange } from "@/lib/date";
import type { ExamDateKind, ExamSchedule } from "@/types/exam";

const dateVal = z.union([z.number(), z.string()]).nullish();

const rowSchema = z.object({
  // 등급별 오퍼레이션
  description: z.string().nullish(),
  docexamdt: dateVal,
  // 종목별 오퍼레이션
  implplannm: z.string().nullish(),
  jmfldnm: z.string().nullish(),
  docexamstartdt: dateVal,
  docexamenddt: dateVal,
  pracpassstartdt: dateVal,
  pracpassenddt: dateVal,
  // 공통
  docregstartdt: dateVal,
  docregenddt: dateVal,
  docpassdt: dateVal,
  pracregstartdt: dateVal,
  pracregenddt: dateVal,
  pracexamstartdt: dateVal,
  pracexamenddt: dateVal,
  pracpassdt: dateVal,
});

type Row = z.infer<typeof rowSchema>;

const responseSchema = z.object({
  response: z.object({
    header: z.object({ resultCode: z.union([z.string(), z.number()]), resultMsg: z.string().nullish() }),
    body: z
      .object({
        // 결과가 없으면 items가 "" 로 오기도 한다. item은 1건이면 객체일 수 있다
        items: z.union([z.object({ item: z.union([z.array(rowSchema), rowSchema]).nullish() }), z.string(), z.null()]).nullish(),
      })
      .nullish(),
  }),
});

export class QnetResponseError extends Error {}

/** 응답 본문 → 행 배열 (정규화) */
export function parseQnetRows(body: string): Row[] {
  const json = responseSchema.parse(JSON.parse(body));
  const { resultCode, resultMsg } = json.response.header;
  if (String(resultCode) !== "00") throw new QnetResponseError(`Q-net resultCode=${resultCode} ${resultMsg ?? ""}`);
  const items = json.response.body?.items;
  if (!items || typeof items === "string") return [];
  const item = items.item;
  if (!item) return [];
  return Array.isArray(item) ? item : [item];
}

function range(start: unknown, end?: unknown): DateRange | null {
  const s = parseYmd(start);
  const e = end === undefined ? s : parseYmd(end);
  if (!s && !e) return null;
  const a = s ?? e!;
  const b = e ?? s!;
  return a <= b ? { start: a, end: b } : { start: b, end: a };
}

interface RowDates {
  name: string;
  /** 고유키에 쓰는 이름 (종목별은 종목명 없이 시행계획명만) */
  keyName: string;
  category?: string;
  writtenReg: DateRange | null;
  writtenExam: DateRange | null;
  writtenResult: DateRange | null;
  practicalReg: DateRange | null;
  practicalExam: DateRange | null;
  finalResult: DateRange | null;
}

function rowDates(r: Row, mode: "grade" | "jm"): RowDates {
  if (mode === "jm") {
    const plan = (r.implplannm ?? "").trim();
    const jm = (r.jmfldnm ?? "").trim();
    return {
      name: jm ? `${jm} · ${plan}` : plan,
      keyName: plan,
      category: jm || undefined,
      writtenReg: range(r.docregstartdt, r.docregenddt),
      writtenExam: range(r.docexamstartdt, r.docexamenddt),
      writtenResult: range(r.docpassdt),
      practicalReg: range(r.pracregstartdt, r.pracregenddt),
      practicalExam: range(r.pracexamstartdt, r.pracexamenddt),
      finalResult: range(r.pracpassstartdt, r.pracpassenddt) ?? range(r.pracpassdt),
    };
  }
  const name = (r.description ?? "").trim();
  return {
    name,
    keyName: name,
    writtenReg: range(r.docregstartdt, r.docregenddt),
    writtenExam: range(r.docexamdt),
    writtenResult: range(r.docpassdt),
    practicalReg: range(r.pracregstartdt, r.pracregenddt),
    practicalExam: range(r.pracexamstartdt, r.pracexamenddt),
    finalResult: range(r.pracpassdt),
  };
}

const sameRange = (a: DateRange, b: DateRange) => a.start === b.start && a.end === b.end;

function pushUnique(list: DateRange[], r: DateRange | null, exclude: DateRange[]) {
  if (!r) return;
  if (exclude.some((x) => sameRange(x, r)) || list.some((x) => sameRange(x, r))) return;
  list.push(r);
}

/**
 * 행들을 회차 단위로 묶는다.
 * 접수 시작일이 가장 이른 행(동률이면 원래 순서)의 접수기간 = 정기 접수, 나머지 행의 다른 접수기간 = 추가접수.
 * 시험·발표일은 그 행 기준이며, 비어 있으면 다른 행에서 보충한다.
 */
export function groupQnetRows(rows: Row[], opts: { keyPrefix: string; mode: "grade" | "jm"; category?: string }): ExamSchedule[] {
  const groups = new Map<string, RowDates[]>();
  for (const r of rows) {
    const d = rowDates(r, opts.mode);
    if (!d.name) continue;
    const list = groups.get(d.name) ?? [];
    list.push(d);
    groups.set(d.name, list);
  }

  const schedules: ExamSchedule[] = [];
  for (const [name, list] of groups) {
    const ordered = list
      .map((d, i) => ({ d, i }))
      .sort((a, b) => {
        const sa = (a.d.writtenReg ?? a.d.practicalReg)?.start ?? "9999";
        const sb = (b.d.writtenReg ?? b.d.practicalReg)?.start ?? "9999";
        return sa.localeCompare(sb) || a.i - b.i;
      })
      .map((x) => x.d);
    const primary = ordered[0];
    const pick = (f: (d: RowDates) => DateRange | null) => f(primary) ?? ordered.map(f).find(Boolean) ?? null;

    const dates: Partial<Record<ExamDateKind, DateRange[]>> = {};
    const set = (k: ExamDateKind, r: DateRange | null) => {
      if (r) dates[k] = [r];
    };
    const wReg = pick((d) => d.writtenReg);
    const pReg = pick((d) => d.practicalReg);
    set("writtenRegistration", wReg);
    set("writtenExam", pick((d) => d.writtenExam));
    set("writtenResult", pick((d) => d.writtenResult));
    set("practicalRegistration", pReg);
    set("practicalExam", pick((d) => d.practicalExam));
    set("finalResult", pick((d) => d.finalResult));

    const wAdd: DateRange[] = [];
    const pAdd: DateRange[] = [];
    for (const d of ordered.slice(1)) {
      pushUnique(wAdd, d.writtenReg, wReg ? [wReg] : []);
      pushUnique(pAdd, d.practicalReg, pReg ? [pReg] : []);
    }
    if (wAdd.length) dates.writtenAdditionalRegistration = wAdd.sort((a, b) => a.start.localeCompare(b.start));
    if (pAdd.length) dates.practicalAdditionalRegistration = pAdd.sort((a, b) => a.start.localeCompare(b.start));

    if (Object.keys(dates).length === 0) continue;
    schedules.push({ key: `${opts.keyPrefix}:${primary.keyName}`, source: "qnet", name, category: primary.category ?? opts.category, dates });
  }

  // 가장 이른 일정 순
  const first = (s: ExamSchedule) =>
    Object.values(s.dates)
      .flatMap((r) => r ?? [])
      .map((r) => r.start)
      .sort()[0] ?? "9999";
  return schedules.sort((a, b) => first(a).localeCompare(first(b)));
}

/**
 * 한국방송통신전파진흥원(KCA) 국가기술자격 일정 (data/kca-schedule.json) → 회차 일정 (순수 함수).
 * 연간시험일정 공고를 옮겨 적은 데이터: 한 회차를 같은 날짜로 치르는 종목들을 묶어 적고, 여기서 종목별로 풀어낸다.
 */
import { z } from "zod";
import { CERT_ITEMS, CERT_SOURCES } from "@/config/certs";
import type { DateRange, ExamDateKind, ExamSchedule, QnetDateKind } from "@/types/exam";

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const range = z.union([z.tuple([ymd]), z.tuple([ymd, ymd])]);
const KINDS = [
  "writtenRegistration",
  "writtenExam",
  "writtenResult",
  "practicalRegistration",
  "practicalExam",
  "finalResult",
] as const satisfies readonly QnetDateKind[];

export const kcaDataSchema = z.object({
  updatedAt: ymd,
  year: z.number().int(),
  source: z.string().url(),
  note: z.string().optional(),
  rounds: z.array(
    z.object({
      /** 회차 코드 (키에 쓰임). 예) "2701", 수시 "27S1" */
      code: z.string().regex(/^[0-9A-Z]{3,6}$/),
      label: z.string(),
      ids: z.array(z.string()).min(1),
      dates: z.object(Object.fromEntries(KINDS.map((k) => [k, range.optional()])) as Record<(typeof KINDS)[number], z.ZodOptional<typeof range>>),
    }),
  ),
});
export type KcaData = z.infer<typeof kcaDataSchema>;

const KCA_NAMES = new Map(CERT_ITEMS.filter((c) => c.provider === "kca").map((c) => [c.id, c.name]));

/** 종목별 회차 일정. 모르는 종목 id·같은 종목의 같은 회차가 두 번 나오면 데이터 오류로 본다 */
export function buildKcaSchedules(input: unknown): ExamSchedule[] {
  const data = kcaDataSchema.parse(input);
  const out: ExamSchedule[] = [];
  const seen = new Set<string>();
  for (const r of data.rounds) {
    const dates: Partial<Record<ExamDateKind, DateRange[]>> = {};
    for (const k of KINDS) {
      const v = r.dates[k];
      if (!v) continue;
      const [start, end = start] = v;
      if (end < start) throw new Error(`KCA 일정 날짜 순서 오류: ${r.code} ${k}`);
      dates[k] = [{ start, end }];
    }
    for (const id of r.ids) {
      const name = KCA_NAMES.get(id);
      if (!name) throw new Error(`KCA 일정에 모르는 종목: ${id}`);
      const key = `cert:${id}:${r.code}`;
      if (seen.has(key)) throw new Error(`KCA 일정 회차 중복: ${key}`);
      seen.add(key);
      out.push({
        key,
        source: "cert",
        provider: "kca",
        name: `${name} · ${data.year}년 ${r.label}`,
        category: name,
        dates: structuredClone(dates),
        link: { href: CERT_SOURCES.kca.href, label: CERT_SOURCES.kca.label },
        credit: CERT_SOURCES.kca.credit,
      });
    }
  }
  return out;
}

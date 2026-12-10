import type { MonthlyPlan, UserData } from "@/types/user-data";
import { mergeResume } from "@/lib/resume";
import { capRecords } from "./operations";
import { MAX_SEEN_JOBS, migrate } from "./schema";

export function backupFileName(today: string): string {
  return `career-dashboard-${today.replaceAll("-", "")}.json`;
}

export function serializeBackup(d: UserData, exportedAt = new Date()): string {
  return JSON.stringify({ ...d, exportedAt: exportedAt.toISOString() }, null, 2);
}

/** 백업 파일 내용 → UserData. 형식이 맞지 않으면 사용자에게 보여줄 메시지로 예외 */
export function parseBackup(text: string): UserData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("JSON 파일이 아닙니다.");
  }
  // 내보낼 때 붙인 시각은 데이터가 아니다
  if (raw && typeof raw === "object" && "exportedAt" in raw) {
    const { exportedAt: _drop, ...rest } = raw as Record<string, unknown>;
    void _drop;
    raw = rest;
  }
  try {
    return migrate(raw);
  } catch {
    throw new Error("커리어 대시보드 백업 파일 형식이 아닙니다.");
  }
}

function mergePlan(a: MonthlyPlan, b: MonthlyPlan): MonthlyPlan {
  const ids = new Set(a.items.map((i) => i.id));
  const targetIds = new Set((a.targets ?? []).map((t) => `${t.key}|${t.date}|${t.text}`));
  const targets = [...(a.targets ?? []), ...(b.targets ?? []).filter((t) => !targetIds.has(`${t.key}|${t.date}|${t.text}`))];
  const goalIds = new Set((a.goals ?? []).map((g) => g.id));
  const goals = [...(a.goals ?? []), ...(b.goals ?? []).filter((g) => !goalIds.has(g.id))];
  return {
    ...b,
    ...a,
    goal: a.goal?.trim() ? a.goal : b.goal,
    ...(goals.length ? { goals } : {}),
    items: [...a.items, ...b.items.filter((i) => !ids.has(i.id))],
    memo: a.memo?.trim() ? a.memo : b.memo,
    ...(targets.length ? { targets: targets.sort((x, y) => x.date.localeCompare(y.date)) } : {}),
  };
}

/** 병합: 기존 데이터를 우선하고, 가져온 데이터 중 없는 것만 추가한다 (id·sourceKey 기준 중복 제거) */
export function mergeUserData(base: UserData, incoming: UserData): UserData {
  const ids = new Set(base.events.map((e) => e.id));
  const keys = new Set(base.events.map((e) => e.sourceKey).filter(Boolean));
  const events = [...base.events, ...incoming.events.filter((e) => !ids.has(e.id) && !(e.sourceKey && keys.has(e.sourceKey)))];

  const plans = { ...base.plans };
  for (const [m, p] of Object.entries(incoming.plans)) plans[m] = plans[m] ? mergePlan(plans[m], p) : p;

  const seen = [...new Set([...base.seenJobIds, ...incoming.seenJobIds])];
  // 관심 종목·어학 시험 설정·저장한 필터는 기존 값이 없을 때만 가져온 값을 쓴다
  const savedQnetFilters = base.savedQnetFilters ?? incoming.savedQnetFilters;
  const savedLangTests = base.savedLangTests ?? incoming.savedLangTests;
  const savedJobFilters = base.savedJobFilters ?? incoming.savedJobFilters;
  const savedLocalJobFilters = base.savedLocalJobFilters ?? incoming.savedLocalJobFilters;
  // 슬라이드 설정은 기존 값 우선, 발자취 기록은 같은 묶음이면 기존 기록 우선
  const space = base.space ?? incoming.space;
  const records = base.records || incoming.records ? capRecords({ ...incoming.records, ...base.records }) : undefined;
  // 입사지원 정보는 같은 줄(id)이면 기존 것, 없는 줄만 추가
  const resume = mergeResume(base.resume, incoming.resume);
  return {
    ...base,
    events,
    plans,
    seenJobIds: seen.length > MAX_SEEN_JOBS ? seen.slice(seen.length - MAX_SEEN_JOBS) : seen,
    ...(savedQnetFilters ? { savedQnetFilters } : {}),
    ...(savedLangTests ? { savedLangTests } : {}),
    ...(savedJobFilters ? { savedJobFilters } : {}),
    ...(savedLocalJobFilters ? { savedLocalJobFilters } : {}),
    ...(space ? { space } : {}),
    ...(records ? { records } : {}),
    ...(resume ? { resume } : {}),
  };
}

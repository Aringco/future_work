import type { MonthlyPlan, UserData } from "@/types/user-data";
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
  return {
    goal: a.goal?.trim() ? a.goal : b.goal,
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
  // 관심 종목·어학 시험 설정은 기존 값이 없을 때만 가져온 값을 쓴다
  const savedQnetFilters = base.savedQnetFilters ?? incoming.savedQnetFilters;
  const savedLangTests = base.savedLangTests ?? incoming.savedLangTests;
  return {
    ...base,
    events,
    plans,
    seenJobIds: seen.length > MAX_SEEN_JOBS ? seen.slice(seen.length - MAX_SEEN_JOBS) : seen,
    ...(savedQnetFilters ? { savedQnetFilters } : {}),
    ...(savedLangTests ? { savedLangTests } : {}),
  };
}

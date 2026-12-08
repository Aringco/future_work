import "server-only";
import { revalidateTag } from "next/cache";
import { MANUAL_REFRESH_MIN_INTERVAL } from "@/config/site";

const lastRefresh = new Map<string, number>();

/**
 * 수동 새로고침 요청 시 캐시 태그를 무효화한다. 같은 태그는 최소 간격 안에 한 번만 무효화한다.
 * (서버 인스턴스 단위의 간단한 보호 장치. 원본 서버 반복 호출 방지 목적)
 * @returns 실제로 무효화했으면 true
 */
export function tryManualRefresh(tag: string, now = Date.now()): boolean {
  const last = lastRefresh.get(tag) ?? 0;
  if (now - last < MANUAL_REFRESH_MIN_INTERVAL * 1000) return false;
  lastRefresh.set(tag, now);
  revalidateTag(tag);
  return true;
}

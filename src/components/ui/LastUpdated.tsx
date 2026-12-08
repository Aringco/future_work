"use client";

import { timeKST, todayKST } from "@/lib/date";
import { Button } from "./Button";

/** 섹션 헤더용: "마지막 갱신 HH:mm" + 새로고침 버튼 */
export function LastUpdated({ fetchedAt, loading, onRefresh }: { fetchedAt?: string | null; loading?: boolean; onRefresh: () => void }) {
  let label = "";
  if (fetchedAt) {
    const d = new Date(fetchedAt);
    const sameDay = todayKST(d) === todayKST();
    label = sameDay ? timeKST(d) : `${todayKST(d).slice(5).replace("-", ".")} ${timeKST(d)}`;
  }
  return (
    <>
      {label && (
        <span className="text-xs text-slate-500" title="원본 서버에서 받아온 시각 (서버 캐시 기준)">
          마지막 갱신 {label}
        </span>
      )}
      <Button size="sm" onClick={onRefresh} disabled={loading} aria-label="새로고침">
        <span aria-hidden="true" className={loading ? "inline-block animate-spin" : ""}>
          ↻
        </span>
        새로고침
      </Button>
    </>
  );
}

"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState, ErrorBox, Notice, SkeletonRows } from "@/components/ui/Feedback";
import { LastUpdated } from "@/components/ui/LastUpdated";
import { Section } from "@/components/ui/Section";
import { useApi } from "@/hooks/useApi";
import { dDayLabel, formatYmdKo, todayKST } from "@/lib/date";
import { lastDate } from "@/lib/exam-kinds";
import { TOEIC_SCHEDULE_URL } from "@/config/toeic";
import type { ExamSchedule } from "@/types/exam";
import { AddButton, AddExamModal, RangeCell, StatusBadge, type ExamCalendarBridge } from "./exam-shared";

export function ToeicSection({ bridge, onToast }: { bridge?: ExamCalendarBridge; onToast?: (msg: string) => void }) {
  const [showPast, setShowPast] = useState(false);
  const [modal, setModal] = useState<ExamSchedule | null>(null);
  const { data, meta, error, loading, reload } = useApi<ExamSchedule[]>("/api/toeic/schedules");

  const today = todayKST();
  const all = data ?? [];
  // 성적 발표까지 끝난 회차 = 지난 회차
  const isPast = (s: ExamSchedule) => (lastDate(s) ?? "9999") < today;
  const pastCount = all.filter(isPast).length;
  const visible = showPast ? all : all.filter((s) => !isPast(s));

  return (
    <Section
      id="toeic"
      index={3}
      title="토익 시험 일정"
      description="YBM 한국TOEIC위원회 · 하루 1회 수집"
      actions={
        <>
          {meta?.source === "fallback" && <Badge tone="amber">수동 데이터</Badge>}
          <LastUpdated fetchedAt={meta?.fetchedAt} loading={loading} onRefresh={() => reload(true)} />
        </>
      }
    >
      {meta?.notice && (
        <div className="mb-3">
          <Notice>
            {meta.notice}{" "}
            <a href={TOEIC_SCHEDULE_URL} target="_blank" rel="noopener noreferrer" className="font-medium underline">
              공식 일정 확인 ↗
            </a>
          </Notice>
        </div>
      )}

      {error ? (
        <ErrorBox message={error} onRetry={() => reload()} />
      ) : !data ? (
        <SkeletonRows rows={4} />
      ) : visible.length === 0 ? (
        <EmptyState>표시할 시험 일정이 없습니다.</EmptyState>
      ) : (
        <div className={`-mx-5 max-h-[32rem] overflow-auto sm:mx-0 ${loading ? "opacity-50" : ""}`}>
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-white text-xs text-slate-500">
              <tr>
                <th scope="col" className="px-5 py-2 font-medium sm:pl-0">
                  회차
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  시험일
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  정기 접수
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  특별추가 접수
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  성적 발표
                </th>
                <th scope="col" className="px-5 py-2 sm:pr-0">
                  <span className="sr-only">달력</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((s) => {
                const exam = s.dates.exam?.[0].start;
                const past = isPast(s);
                return (
                  <tr key={s.key} className={`align-top ${past ? "text-slate-400" : "text-slate-700"}`}>
                    <th scope="row" className="px-5 py-2.5 font-medium sm:pl-0">
                      <div className={past ? "" : "text-slate-900"}>{s.name.replace(" TOEIC", "")}</div>
                      <div className="mt-1">
                        <StatusBadge schedule={s} today={today} />
                      </div>
                    </th>
                    <td className="whitespace-nowrap px-2 py-2.5 tabular-nums">
                      {exam && (
                        <>
                          <div className={past ? "" : "font-semibold text-slate-900"}>{formatYmdKo(exam)}</div>
                          <div className="text-xs text-slate-500">
                            {s.examTime ? `${s.examTime} 입실 · ` : ""}
                            {exam >= today && dDayLabel(exam, today)}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="px-2 py-2.5">
                      <RangeCell ranges={s.dates.registration} today={today} />
                    </td>
                    <td className="px-2 py-2.5">
                      <RangeCell ranges={s.dates.additionalRegistration} today={today} />
                    </td>
                    <td className="px-2 py-2.5">
                      <RangeCell ranges={s.dates.scoreRelease} today={today} />
                    </td>
                    <td className="px-5 py-2.5 text-right sm:pr-0">
                      <AddButton schedule={s} bridge={bridge} onOpen={setModal} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {data && pastCount > 0 && (
        <button type="button" className="mt-3 text-sm text-brand-600 hover:underline" onClick={() => setShowPast((v) => !v)}>
          {showPast ? "지난 회차 숨기기" : `지난 회차 ${pastCount}개 보기`}
        </button>
      )}

      <AddExamModal schedule={modal} bridge={bridge} onClose={() => setModal(null)} onDone={(m) => onToast?.(m)} />
    </Section>
  );
}

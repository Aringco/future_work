"use client";

import { useState } from "react";
import { EmptyState, ErrorBox, Notice, SkeletonRows } from "@/components/ui/Feedback";
import { LastUpdated } from "@/components/ui/LastUpdated";
import { Section } from "@/components/ui/Section";
import { DEFAULT_GRADE, FAVORITE_JM, GRADES } from "@/config/qnet";
import { useApi } from "@/hooks/useApi";
import { todayKST } from "@/lib/date";
import { lastDate } from "@/lib/exam-kinds";
import type { ExamSchedule } from "@/types/exam";
import { AddButton, AddExamModal, RangeCell, StatusBadge, type ExamCalendarBridge } from "./exam-shared";

type Tab = { id: string; label: string; query: string };

const TABS: Tab[] = [
  ...GRADES.map((g) => ({ id: g.id, label: g.label, query: `grade=${g.id}` })),
  ...FAVORITE_JM.map((j) => ({ id: `jm${j.jmCd}`, label: `★ ${j.label}`, query: `jmCd=${j.jmCd}` })),
];

export function QnetSection({ bridge, onToast }: { bridge?: ExamCalendarBridge; onToast?: (msg: string) => void }) {
  const [tab, setTab] = useState<string>(DEFAULT_GRADE);
  const [showPast, setShowPast] = useState(false);
  const [modal, setModal] = useState<ExamSchedule | null>(null);
  const current = TABS.find((t) => t.id === tab) ?? TABS[0];
  const { data, meta, error, loading, reload } = useApi<ExamSchedule[]>(`/api/qnet/schedules?${current.query}`);

  const today = todayKST();
  const all = data ?? [];
  const past = all.filter((s) => (lastDate(s) ?? "9999") < today);
  const visible = showPast ? all : all.filter((s) => !past.includes(s));

  return (
    <Section
      id="qnet"
      index={2}
      title="국가기술자격 시험 일정"
      description="한국산업인력공단 Q-net · 올해 시행 일정"
      actions={<LastUpdated fetchedAt={meta?.fetchedAt} loading={loading} onRefresh={() => reload(true)} />}
    >
      <div role="tablist" aria-label="자격 등급" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={t.id === tab}
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${t.id === tab ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-3" role="tabpanel" aria-label={current.label}>
        {error ? (
          <ErrorBox message={error} onRetry={() => reload()} />
        ) : !data ? (
          <SkeletonRows rows={3} />
        ) : all.length === 0 ? (
          <EmptyState>공개된 일정이 없습니다.</EmptyState>
        ) : (
          <>
            {visible.length === 0 ? (
              <EmptyState>올해 남은 회차가 없습니다. 내년 일정은 공개되면 자동으로 표시됩니다.</EmptyState>
            ) : (
              <div className={`relative -mx-5 overflow-x-auto sm:mx-0 ${loading ? "opacity-50" : ""}`}>
                <table className="w-full min-w-[56rem] text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th scope="col" className="px-5 py-2 font-medium sm:pl-0">
                        회차
                      </th>
                      <th scope="col" className="px-2 py-2 font-medium">
                        필기 접수
                      </th>
                      <th scope="col" className="px-2 py-2 font-medium">
                        필기 시험
                      </th>
                      <th scope="col" className="px-2 py-2 font-medium">
                        필기 발표
                      </th>
                      <th scope="col" className="px-2 py-2 font-medium">
                        실기 접수
                      </th>
                      <th scope="col" className="px-2 py-2 font-medium">
                        실기 시험
                      </th>
                      <th scope="col" className="px-2 py-2 font-medium">
                        최종 발표
                      </th>
                      <th scope="col" className="px-5 py-2 sm:pr-0">
                        <span className="sr-only">달력</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visible.map((s) => {
                      const isPast = past.includes(s);
                      return (
                        <tr key={s.key} className={`align-top ${isPast ? "text-slate-400" : "text-slate-700"}`}>
                          <th scope="row" className="px-5 py-2.5 font-medium sm:pl-0">
                            <div className={isPast ? "" : "text-slate-900"}>{s.name}</div>
                            <div className="mt-1">
                              <StatusBadge schedule={s} today={today} />
                            </div>
                          </th>
                          <td className="px-2 py-2.5">
                            <RangeCell ranges={s.dates.writtenRegistration} extra={s.dates.writtenAdditionalRegistration} today={today} />
                          </td>
                          <td className="px-2 py-2.5">
                            <RangeCell ranges={s.dates.writtenExam} today={today} />
                          </td>
                          <td className="px-2 py-2.5">
                            <RangeCell ranges={s.dates.writtenResult} today={today} />
                          </td>
                          <td className="px-2 py-2.5">
                            <RangeCell ranges={s.dates.practicalRegistration} extra={s.dates.practicalAdditionalRegistration} today={today} />
                          </td>
                          <td className="px-2 py-2.5">
                            <RangeCell ranges={s.dates.practicalExam} today={today} />
                          </td>
                          <td className="px-2 py-2.5">
                            <RangeCell ranges={s.dates.finalResult} today={today} />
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
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              {past.length > 0 ? (
                <button type="button" className="text-sm text-brand-600 hover:underline" onClick={() => setShowPast((v) => !v)}>
                  {showPast ? "지난 회차 숨기기" : `지난 회차 ${past.length}개 보기`}
                </button>
              ) : (
                <span />
              )}
              <span className="text-xs text-slate-400">“추가”는 빈자리 추가접수 기간입니다.</span>
            </div>
          </>
        )}
        <div className="mt-3">
          <Notice tone="sky">Q-net API는 올해 시행 일정만 제공합니다. 다음 해 일정은 공단이 공고하면 자동으로 반영됩니다.</Notice>
        </div>
      </div>

      <AddExamModal schedule={modal} bridge={bridge} onClose={() => setModal(null)} onDone={(m) => onToast?.(m)} />
    </Section>
  );
}

"use client";

import { useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Section } from "@/components/ui/Section";
import { eventColor } from "@/lib/calendar/to-events";
import { formatRange, todayKST } from "@/lib/date";
import { addItem, emptyPlan, GOAL_MAX, monthExamEvents, monthKeyOf, moveItem, PLAN_ITEM_MAX, progress, removeItem, updateItem } from "@/lib/plan";
import { backupFileName, parseBackup, serializeBackup } from "@/lib/storage/backup";
import type { MonthlyPlan, UserData, UserEvent } from "@/types/user-data";

export interface YearPlanSectionProps {
  data: UserData;
  loaded: boolean;
  setPlan: (month: string, plan: MonthlyPlan) => void;
  onFocusMonth: (firstDay: string) => void;
  importData: (incoming: UserData, mode: "merge" | "replace") => void;
  onToast: (msg: string, tone?: "info" | "error") => void;
}

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

export function YearPlanSection({ data, loaded, setPlan, onFocusMonth, importData, onToast }: YearPlanSectionProps) {
  const today = todayKST();
  const thisYear = Number(today.slice(0, 4));
  const thisMonth = today.slice(0, 7);
  const [year, setYear] = useState(thisYear);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<UserData | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);

  const exportJson = () => {
    const blob = new Blob([serializeBackup(data)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = backupFileName(today);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast("백업 파일을 내려받았습니다.");
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onToast("파일이 너무 큽니다 (최대 5MB).", "error");
      return;
    }
    try {
      setPendingImport(parseBackup(await file.text()));
      setConfirmReplace(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "가져오기에 실패했습니다.", "error");
    }
  };

  const doImport = (mode: "merge" | "replace") => {
    if (!pendingImport) return;
    importData(pendingImport, mode);
    onToast(mode === "replace" ? "백업 데이터로 바꿨습니다." : "백업 데이터를 합쳤습니다.");
    setPendingImport(null);
  };

  return (
    <Section
      id="year-plan"
      index={6}
      title="연간 월별 계획"
      description="달마다 목표와 할 일을 적고 진행률을 확인합니다 · 입력하면 자동 저장"
      actions={
        <div className="flex items-center gap-1" role="group" aria-label="연도 선택">
          <Button size="sm" variant="ghost" aria-label="이전 연도" onClick={() => setYear((y) => y - 1)} disabled={year <= thisYear - 1}>
            ‹
          </Button>
          <span className="min-w-[4.5rem] text-center font-bold tabular-nums text-slate-900" aria-live="polite">
            {year}년
          </span>
          <Button size="sm" variant="ghost" aria-label="다음 연도" onClick={() => setYear((y) => y + 1)} disabled={year >= thisYear + 1}>
            ›
          </Button>
        </div>
      }
    >
      {!loaded ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MONTHS.map((m) => (
            <div key={m} className="h-56 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MONTHS.map((m) => {
            const key = monthKeyOf(year, m);
            return (
              <MonthCard
                key={key}
                month={m}
                monthKey={key}
                isCurrent={key === thisMonth}
                isPast={key < thisMonth}
                plan={data.plans[key] ?? emptyPlan()}
                events={data.events}
                onChange={(p) => setPlan(key, p)}
                onFocusMonth={() => onFocusMonth(`${key}-01`)}
              />
            );
          })}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
        <span className="mr-auto text-xs text-slate-500">일정·계획은 이 브라우저에만 저장됩니다. 다른 기기로 옮기거나 백업하려면 JSON 파일을 쓰세요.</span>
        <Button size="sm" onClick={exportJson} disabled={!loaded}>
          JSON 내보내기
        </Button>
        <Button size="sm" onClick={() => fileRef.current?.click()} disabled={!loaded}>
          JSON 가져오기
        </Button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onFile} aria-label="백업 파일 선택" />
      </div>

      <Modal
        open={!!pendingImport}
        title="백업 가져오기"
        onClose={() => setPendingImport(null)}
        footer={
          confirmReplace ? (
            <>
              <span className="mr-auto self-center text-sm text-red-700">현재 데이터가 모두 지워집니다.</span>
              <Button onClick={() => setConfirmReplace(false)}>취소</Button>
              <Button variant="danger" onClick={() => doImport("replace")}>
                덮어쓰기
              </Button>
            </>
          ) : (
            <>
              <Button variant="danger" className="mr-auto" onClick={() => setConfirmReplace(true)}>
                덮어쓰기…
              </Button>
              <Button onClick={() => setPendingImport(null)}>취소</Button>
              <Button variant="primary" onClick={() => doImport("merge")}>
                합치기
              </Button>
            </>
          )
        }
      >
        {pendingImport && (
          <div className="space-y-2 text-sm text-slate-700">
            <p>
              파일에 일정 <strong>{pendingImport.events.length}</strong>개, 월별 계획 <strong>{Object.keys(pendingImport.plans).length}</strong>개월이 있습니다.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>합치기</strong>: 지금 데이터는 그대로 두고 없는 항목만 추가합니다 (권장).
              </li>
              <li>
                <strong>덮어쓰기</strong>: 지금 데이터를 지우고 파일 내용으로 바꿉니다.
              </li>
            </ul>
          </div>
        )}
      </Modal>
    </Section>
  );
}

interface MonthCardProps {
  month: number;
  monthKey: string;
  isCurrent: boolean;
  isPast: boolean;
  plan: MonthlyPlan;
  events: UserEvent[];
  onChange: (p: MonthlyPlan) => void;
  onFocusMonth: () => void;
}

function MonthCard({ month, monthKey, isCurrent, isPast, plan, events, onChange, onFocusMonth }: MonthCardProps) {
  const [draft, setDraft] = useState("");
  const { done, total, percent } = progress(plan);
  const examEvents = useMemo(() => monthExamEvents(events, monthKey), [events, monthKey]);
  const headingId = `plan-${monthKey}`;

  const add = () => {
    const next = addItem(plan, draft);
    if (next !== plan) onChange(next);
    setDraft("");
  };
  const onDraftKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      add();
    }
  };

  return (
    <article aria-labelledby={headingId} className={`flex flex-col rounded-xl border p-3 ${isCurrent ? "border-brand-500 bg-brand-50/40 ring-1 ring-brand-500" : "border-slate-200"} ${isPast ? "bg-slate-50/60" : ""}`}>
      <header className="flex items-center justify-between gap-2">
        <h3 id={headingId} className={`text-base font-bold ${isPast ? "text-slate-500" : "text-slate-900"}`}>
          {month}월
        </h3>
        <div className="flex items-center gap-1.5">
          {isCurrent && <Badge tone="brand">이번 달</Badge>}
          {total > 0 && (
            <span className="text-xs tabular-nums text-slate-500">
              {done}/{total}
            </span>
          )}
        </div>
      </header>

      <label className="sr-only" htmlFor={`${headingId}-goal`}>
        {month}월 목표
      </label>
      <input
        id={`${headingId}-goal`}
        value={plan.goal ?? ""}
        maxLength={GOAL_MAX}
        onChange={(e) => onChange({ ...plan, goal: e.target.value })}
        placeholder="이달의 목표"
        className="mt-2 h-8 w-full rounded-md border border-transparent bg-transparent px-1.5 text-sm font-semibold text-slate-800 placeholder:font-normal placeholder:text-slate-400 hover:border-slate-200 focus:border-slate-300 focus:bg-white"
      />

      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label={`${month}월 진행률`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-brand-600 transition-[width]" style={{ width: `${percent}%` }} />
      </div>

      <ul className="mt-2 space-y-0.5">
        {plan.items.map((item, idx) => (
          <li key={item.id} className="group flex items-center gap-1.5">
            <input type="checkbox" className="size-4 shrink-0 accent-brand-600" checked={item.done} onChange={(e) => onChange(updateItem(plan, item.id, { done: e.target.checked }))} aria-label={`${item.text} 완료`} />
            <input
              value={item.text}
              maxLength={PLAN_ITEM_MAX}
              onChange={(e) => onChange(updateItem(plan, item.id, { text: e.target.value }))}
              onBlur={(e) => !e.target.value.trim() && onChange(removeItem(plan, item.id))}
              aria-label={`${month}월 할 일 ${idx + 1}`}
              className={`h-7 min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 text-sm hover:border-slate-200 focus:border-slate-300 focus:bg-white ${item.done ? "text-slate-400 line-through" : "text-slate-700"}`}
            />
            <span className="flex shrink-0 opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
              <IconButton label="위로" disabled={idx === 0} onClick={() => onChange(moveItem(plan, item.id, -1))}>
                ↑
              </IconButton>
              <IconButton label="아래로" disabled={idx === plan.items.length - 1} onClick={() => onChange(moveItem(plan, item.id, 1))}>
                ↓
              </IconButton>
              <IconButton label="삭제" onClick={() => onChange(removeItem(plan, item.id))}>
                ✕
              </IconButton>
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-1 flex gap-1">
        <label className="sr-only" htmlFor={`${headingId}-new`}>
          {month}월 할 일 추가
        </label>
        <input
          id={`${headingId}-new`}
          value={draft}
          maxLength={PLAN_ITEM_MAX}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onDraftKey}
          placeholder="+ 할 일 추가"
          className="h-7 min-w-0 flex-1 rounded border border-dashed border-slate-300 bg-white px-1.5 text-sm placeholder:text-slate-400"
        />
        {draft.trim() && (
          <Button size="sm" className="h-7" onClick={add}>
            추가
          </Button>
        )}
      </div>

      {examEvents.length > 0 && (
        <button type="button" onClick={onFocusMonth} className="mt-2 rounded-md bg-white/70 p-1.5 text-left text-xs ring-1 ring-slate-200 hover:ring-brand-500" aria-label={`${month}월 시험·접수 일정 ${examEvents.length}건, 달력에서 보기`}>
          <span className="font-semibold text-slate-700">시험·접수 {examEvents.length}건</span>
          <ul className="mt-0.5 space-y-0.5">
            {examEvents.slice(0, 3).map((e) => (
              <li key={e.id} className="flex items-center gap-1 text-slate-600">
                <span className="inline-block size-2 shrink-0 rounded-sm" style={{ background: eventColor(e) }} aria-hidden="true" />
                <span className="truncate">{e.title}</span>
                <span className="ml-auto shrink-0 tabular-nums text-slate-400">{formatRange({ start: e.start, end: e.end ?? e.start })}</span>
              </li>
            ))}
            {examEvents.length > 3 && <li className="text-slate-400">외 {examEvents.length - 3}건 · 달력에서 보기 →</li>}
          </ul>
        </button>
      )}

      <details className="mt-2 text-sm" open={!!plan.memo}>
        <summary className="cursor-pointer text-xs text-slate-500 hover:text-slate-700">메모</summary>
        <textarea
          value={plan.memo ?? ""}
          maxLength={2000}
          rows={3}
          onChange={(e) => onChange({ ...plan, memo: e.target.value })}
          aria-label={`${month}월 메모`}
          className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-sm"
        />
      </details>
    </article>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="flex size-6 items-center justify-center rounded text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30">
      {children}
    </button>
  );
}

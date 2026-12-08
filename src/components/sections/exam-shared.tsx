"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { formatRange, isWithin, type DateRange } from "@/lib/date";
import { DEFAULT_ADD_KINDS, KIND_LABEL, QNET_KIND_ORDER, TOEIC_KIND_ORDER, scheduleStatus } from "@/lib/exam-kinds";
import type { ExamDateKind, ExamSchedule } from "@/types/exam";

/** 시험 섹션 ↔ 사용자 달력 연결 */
export interface ExamCalendarBridge {
  /** 해당 회차에서 이미 달력에 담긴 kind */
  addedKinds: (scheduleKey: string) => ReadonlySet<ExamDateKind>;
  onAdd: (schedule: ExamSchedule, kinds: ExamDateKind[]) => { added: number; skipped: number };
  onRemove: (scheduleKey: string) => number;
}

/** 표 셀: 기간 목록 (오늘이 포함되면 강조) */
export function RangeCell({ ranges, extra, today }: { ranges?: DateRange[]; extra?: DateRange[]; today: string }) {
  if (!ranges?.length && !extra?.length) return <span className="text-slate-300">–</span>;
  return (
    <div className="space-y-0.5">
      {ranges?.map((r, i) => (
        <div key={i} className={`whitespace-nowrap tabular-nums ${isWithin(today, r) ? "font-semibold text-emerald-700" : ""}`}>
          {formatRange(r)}
        </div>
      ))}
      {extra?.map((r, i) => (
        <div key={`x${i}`} className={`whitespace-nowrap text-xs tabular-nums ${isWithin(today, r) ? "font-semibold text-emerald-700" : "text-slate-400"}`}>
          추가 {formatRange(r)}
        </div>
      ))}
    </div>
  );
}

export function StatusBadge({ schedule, today }: { schedule: ExamSchedule; today: string }) {
  const st = scheduleStatus(schedule, today);
  return st ? <Badge tone={st.tone}>{st.label}</Badge> : null;
}

/** 행의 [담기] 버튼 */
export function AddButton({ schedule, bridge, onOpen }: { schedule: ExamSchedule; bridge?: ExamCalendarBridge; onOpen: (s: ExamSchedule) => void }) {
  if (!bridge) return null;
  const added = bridge.addedKinds(schedule.key).size > 0;
  return (
    <Button size="sm" variant={added ? "secondary" : "primary"} onClick={() => onOpen(schedule)} aria-label={`${schedule.name} ${added ? "담은 일정 관리" : "달력에 담기"}`}>
      {added ? "담김 ✓" : "담기"}
    </Button>
  );
}

/** 담을 항목을 고르는 모달 */
export function AddExamModal({ schedule, bridge, onClose, onDone }: { schedule: ExamSchedule | null; bridge?: ExamCalendarBridge; onClose: () => void; onDone: (msg: string) => void }) {
  const [checked, setChecked] = useState<Set<ExamDateKind>>(new Set());
  const order = schedule?.source === "toeic" ? TOEIC_KIND_ORDER : QNET_KIND_ORDER;
  const kinds = schedule ? order.filter((k) => schedule.dates[k]?.length) : [];
  const added = schedule && bridge ? bridge.addedKinds(schedule.key) : new Set<ExamDateKind>();

  useEffect(() => {
    if (!schedule) return;
    const defaults = DEFAULT_ADD_KINDS[schedule.source];
    setChecked(new Set(order.filter((k) => schedule.dates[k]?.length && defaults.includes(k))));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 모달이 열릴 때만 초기화
  }, [schedule?.key]);

  if (!schedule || !bridge) return null;
  const toAdd = kinds.filter((k) => checked.has(k) && !added.has(k));

  const submit = () => {
    const { added: n, skipped } = bridge.onAdd(schedule, toAdd);
    onDone(skipped ? `${n}개 일정을 담았습니다 (${skipped}개는 이미 담겨 있음).` : `${n}개 일정을 달력에 담았습니다.`);
    onClose();
  };
  const removeAll = () => {
    const n = bridge.onRemove(schedule.key);
    onDone(`${n}개 일정을 달력에서 뺐습니다.`);
    onClose();
  };

  return (
    <Modal
      open
      title="달력에 담기"
      onClose={onClose}
      footer={
        <>
          {added.size > 0 && (
            <Button variant="danger" onClick={removeAll} className="mr-auto">
              담은 일정 모두 빼기
            </Button>
          )}
          <Button onClick={onClose}>취소</Button>
          <Button variant="primary" disabled={toAdd.length === 0} onClick={submit}>
            {toAdd.length}개 담기
          </Button>
        </>
      }
    >
      <p className="font-semibold text-slate-900">{schedule.name}</p>
      {schedule.category && <p className="text-sm text-slate-500">{schedule.category}</p>}
      <fieldset className="mt-3 space-y-1">
        <legend className="sr-only">담을 일정</legend>
        {kinds.map((k) => {
          const isAdded = added.has(k);
          return (
            <label key={k} className={`flex items-start gap-2.5 rounded-lg px-2 py-1.5 ${isAdded ? "bg-slate-50" : "cursor-pointer hover:bg-slate-50"}`}>
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-brand-600"
                checked={isAdded || checked.has(k)}
                disabled={isAdded}
                onChange={(e) =>
                  setChecked((prev) => {
                    const next = new Set(prev);
                    if (e.target.checked) next.add(k);
                    else next.delete(k);
                    return next;
                  })
                }
              />
              <span className="flex-1 text-sm">
                <span className="font-medium text-slate-800">{KIND_LABEL[k]}</span>
                {isAdded && (
                  <Badge tone="green" className="ml-1.5">
                    담김
                  </Badge>
                )}
                <span className="block text-xs tabular-nums text-slate-500">{schedule.dates[k]!.map(formatRange).join(", ")}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
    </Modal>
  );
}

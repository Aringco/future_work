"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { CATEGORY_META, CATEGORY_ORDER, COLOR_PALETTE, SOURCE_LABEL } from "@/lib/calendar/to-events";
import { todayKST } from "@/lib/date";
import { emptyForm, eventFromForm, formFromEvent, isImported, MEMO_MAX, TITLE_MAX, validateEventForm, type EventFormErrors, type EventFormValues } from "@/lib/event-form";
import type { EventCategory, UserEvent } from "@/types/user-data";

export interface EventFormSectionProps {
  /** 수정 중인 이벤트 (없으면 추가 모드) */
  editing: UserEvent | null;
  /** 달력에서 날짜를 눌렀을 때 시작일 채우기 */
  prefill: { date: string; nonce: number } | null;
  onSave: (e: UserEvent, mode: "add" | "edit") => void;
  onCancelEdit: () => void;
}

export function EventFormSection({ editing, prefill, onSave, onCancelEdit }: EventFormSectionProps) {
  const [values, setValues] = useState<EventFormValues>(() => emptyForm());
  const [errors, setErrors] = useState<EventFormErrors>({});
  const titleRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const locked = isImported(editing);

  // 수정 모드 진입
  useEffect(() => {
    if (!editing) return;
    setValues(formFromEvent(editing));
    setErrors({});
    titleRef.current?.focus({ preventScroll: true });
  }, [editing]);

  // 달력 날짜 클릭 → 시작일 채우기
  useEffect(() => {
    if (!prefill) return;
    setValues((v) => ({ ...v, start: prefill.date, end: v.end && v.end < prefill.date ? "" : v.end }));
    setErrors((e) => ({ ...e, start: undefined, end: undefined }));
    titleRef.current?.focus({ preventScroll: true });
  }, [prefill]);

  const set = <K extends keyof EventFormValues>(k: K, val: EventFormValues[K]) => {
    setValues((v) => ({ ...v, [k]: val }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const reset = () => {
    setValues(emptyForm());
    setErrors({});
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs = validateEventForm(values);
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      const first = Object.keys(errs)[0];
      document.getElementById(`${uid}-${first}`)?.focus();
      return;
    }
    onSave(eventFromForm(values, editing), editing ? "edit" : "add");
    reset();
  };

  const cancel = () => {
    reset();
    onCancelEdit();
  };

  return (
    <Section id="add-event" index={5} title={editing ? "일정 수정" : "일정 추가"} description={editing ? undefined : "시험 준비, 스터디, 개인 일정 등을 달력에 추가합니다"}>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {editing && (
          <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700 sm:col-span-2">
            <strong>“{editing.title}”</strong> 수정 중 · 출처: {SOURCE_LABEL[editing.source]}
            {locked && " · 담아 온 일정은 날짜와 분류를 바꿀 수 없습니다."}
          </p>
        )}

        <Field id={`${uid}-title`} label="제목" required error={errors.title} className="sm:col-span-2">
          <input
            ref={titleRef}
            id={`${uid}-title`}
            value={values.title}
            onChange={(e) => set("title", e.target.value)}
            maxLength={TITLE_MAX}
            placeholder="예: 정보처리기사 필기 모의고사"
            aria-invalid={!!errors.title}
            aria-describedby={errors.title ? `${uid}-title-err` : undefined}
            className={inputCls(!!errors.title)}
          />
        </Field>

        <Field id={`${uid}-category`} label="분류">
          <select id={`${uid}-category`} value={values.category} disabled={locked} onChange={(e) => set("category", e.target.value as EventCategory)} className={inputCls(false)}>
            {CATEGORY_ORDER.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_META[c].label}
              </option>
            ))}
          </select>
        </Field>

        <fieldset className="min-w-0">
          <legend className="mb-1 text-sm font-medium text-slate-700">색상</legend>
          <div className="flex flex-wrap items-center gap-1.5">
            <ColorSwatch label="분류 기본색" color={CATEGORY_META[values.category].color} selected={!values.color} onSelect={() => set("color", "")} isDefault />
            {COLOR_PALETTE.map((c) => (
              <ColorSwatch key={c} label={c} color={c} selected={values.color === c} onSelect={() => set("color", c)} />
            ))}
          </div>
        </fieldset>

        <Field id={`${uid}-start`} label="시작일" required error={errors.start}>
          <input
            id={`${uid}-start`}
            type="date"
            value={values.start}
            disabled={locked}
            onChange={(e) => set("start", e.target.value)}
            aria-invalid={!!errors.start}
            aria-describedby={errors.start ? `${uid}-start-err` : undefined}
            className={inputCls(!!errors.start)}
          />
        </Field>

        <Field id={`${uid}-end`} label="종료일" hint="하루 일정이면 비워 두세요" error={errors.end}>
          <input
            id={`${uid}-end`}
            type="date"
            value={values.end}
            min={values.start || undefined}
            disabled={locked}
            onChange={(e) => set("end", e.target.value)}
            aria-invalid={!!errors.end}
            aria-describedby={errors.end ? `${uid}-end-err` : `${uid}-end-hint`}
            className={inputCls(!!errors.end)}
          />
        </Field>

        <Field id={`${uid}-memo`} label="메모" error={errors.memo} hint={`${values.memo.length}/${MEMO_MAX}`} className="sm:col-span-2">
          <textarea
            id={`${uid}-memo`}
            value={values.memo}
            onChange={(e) => set("memo", e.target.value)}
            maxLength={MEMO_MAX}
            rows={3}
            aria-invalid={!!errors.memo}
            className={`${inputCls(!!errors.memo)} h-auto py-2`}
          />
        </Field>

        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <Button type="submit" variant="primary">
            {editing ? "수정 저장" : "달력에 추가"}
          </Button>
          {editing ? (
            <Button onClick={cancel}>수정 취소</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={reset}>
                초기화
              </Button>
              {!values.start && (
                <Button variant="ghost" onClick={() => set("start", todayKST())}>
                  오늘로 시작
                </Button>
              )}
            </>
          )}
        </div>
      </form>
    </Section>
  );
}

function inputCls(invalid: boolean) {
  return `h-10 w-full rounded-lg border px-3 text-sm disabled:bg-slate-100 disabled:text-slate-500 ${invalid ? "border-red-400 bg-red-50/40" : "border-slate-300 bg-white"}`;
}

function Field({ id, label, required, error, hint, className = "", children }: { id: string; label: string; required?: boolean; error?: string; hint?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1 flex items-baseline justify-between text-sm font-medium text-slate-700">
        <span>
          {label}
          {required && (
            <span className="ml-0.5 text-red-600" aria-hidden="true">
              *
            </span>
          )}
        </span>
        {hint && !error && (
          <span id={`${id}-hint`} className="text-xs font-normal text-slate-400">
            {hint}
          </span>
        )}
      </label>
      {children}
      {error && (
        <p id={`${id}-err`} role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

function ColorSwatch({ label, color, selected, onSelect, isDefault }: { label: string; color: string; selected: boolean; onSelect: () => void; isDefault?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      title={label}
      onClick={onSelect}
      className={`flex size-7 items-center justify-center rounded-full border-2 text-[10px] font-bold text-white ${selected ? "border-slate-900" : "border-transparent"}`}
      style={{ background: color }}
    >
      {isDefault ? "기본" : selected ? "✓" : ""}
    </button>
  );
}

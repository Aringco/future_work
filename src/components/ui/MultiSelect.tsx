"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { CodeOption } from "@/config/job-filters";

interface MultiSelectProps {
  label: string;
  options: CodeOption[];
  value: string[];
  onChange: (next: string[]) => void;
}

/** 체크박스 드롭다운. 바깥 클릭/ESC로 닫힌다 */
export function MultiSelect({ label, options, value, onChange }: MultiSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const selectedLabels = options.filter((o) => value.includes(o.code)).map((o) => o.label);
  const summary = selectedLabels.length === 0 ? "전체" : selectedLabels.length <= 2 ? selectedLabels.join(", ") : `${selectedLabels[0]} 외 ${selectedLabels.length - 1}`;

  const toggle = (code: string) => onChange(value.includes(code) ? value.filter((c) => c !== code) : [...value, code]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className={`flex h-9 max-w-[14rem] items-center gap-1.5 rounded-lg border px-3 text-sm ${value.length ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-300 bg-white text-slate-700"}`}
      >
        <span className="font-medium">{label}</span>
        <span className="truncate text-xs opacity-80">{summary}</span>
        <span aria-hidden="true" className="text-xs">
          ▾
        </span>
      </button>
      {open && (
        <div id={panelId} role="group" aria-label={`${label} 선택`} className="absolute left-0 z-30 mt-1 max-h-72 w-60 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
          <div className="mb-1 flex justify-between px-1 text-xs">
            <span className="text-slate-500">복수 선택 시 하나라도 해당</span>
            {value.length > 0 && (
              <button type="button" className="text-brand-600 hover:underline" onClick={() => onChange([])}>
                해제
              </button>
            )}
          </div>
          {options.map((o) => (
            <label key={o.code} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-slate-50">
              <input type="checkbox" className="size-4 accent-brand-600" checked={value.includes(o.code)} onChange={() => toggle(o.code)} />
              {o.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

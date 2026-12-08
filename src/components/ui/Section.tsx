import type { ReactNode } from "react";

interface SectionProps {
  id: string;
  index: number;
  title: string;
  description?: string;
  /** 제목 오른쪽 영역 (마지막 갱신 시각, 새로고침 버튼 등) */
  actions?: ReactNode;
  children: ReactNode;
}

const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"];

export function Section({ id, index, title, description, actions, children }: SectionProps) {
  const headingId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={headingId} className="relative rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id={headingId} className="text-lg font-bold tracking-tight text-slate-900">
            <span className="mr-1.5 text-brand-600" aria-hidden="true">
              {CIRCLED[index - 1] ?? index}
            </span>
            {title}
          </h2>
          {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </section>
  );
}

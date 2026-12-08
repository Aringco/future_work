import { Dashboard } from "@/components/Dashboard";

const NAV = [
  { id: "jobs", label: "채용공고" },
  { id: "qnet", label: "자격증" },
  { id: "toeic", label: "토익" },
  { id: "calendar", label: "달력" },
  { id: "add-event", label: "일정 추가" },
  { id: "year-plan", label: "연간 계획" },
];

export default function Home() {
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
          <a href="#" className="shrink-0 font-extrabold tracking-tight text-slate-900">
            커리어 대시보드
          </a>
          <nav aria-label="섹션 바로가기" className="-mx-1 flex min-w-0 gap-1 overflow-x-auto">
            {NAV.map((n) => (
              <a key={n.id} href={`#${n.id}`} className="whitespace-nowrap rounded-md px-2 py-1 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900">
                {n.label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <Dashboard />
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-10 text-xs text-slate-400 sm:px-6">
        데이터 출처: 공공데이터포털(잡알리오), 한국산업인력공단 Q-net, YBM 한국TOEIC위원회. 개인 일정·계획은 이 브라우저에만 저장됩니다.
      </footer>
    </>
  );
}

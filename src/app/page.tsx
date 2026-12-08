import { Section } from "@/components/ui/Section";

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
        <Section id="jobs" index={1} title="공공기관 채용공고" description="잡알리오 · 1시간마다 갱신">
          준비 중
        </Section>
        <Section id="qnet" index={2} title="국가기술자격 시험 일정" description="한국산업인력공단 Q-net">
          준비 중
        </Section>
        <Section id="toeic" index={3} title="토익 시험 일정" description="YBM 한국TOEIC위원회">
          준비 중
        </Section>
        <Section id="calendar" index={4} title="내 시험 일정 달력">
          준비 중
        </Section>
        <Section id="add-event" index={5} title="일정 추가">
          준비 중
        </Section>
        <Section id="year-plan" index={6} title="연간 월별 계획">
          준비 중
        </Section>
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-10 text-xs text-slate-400 sm:px-6">
        데이터 출처: 공공데이터포털(잡알리오), 한국산업인력공단 Q-net, YBM 한국TOEIC위원회. 개인 일정·계획은 이 브라우저에만 저장됩니다.
      </footer>
    </>
  );
}

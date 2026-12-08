/**
 * 배포 후 점검: 배포된 사이트의 각 API가 실제 데이터를 받아오는지 확인한다.
 * (해외 리전 서버에서 공공 API·토익 사이트 접근이 막히는지 확인하는 용도)
 *
 * 실행: npm run check:deploy -- https://career-dashboard.onrender.com
 */
const base = (process.argv[2] ?? "").replace(/\/$/, "");
if (!/^https?:\/\//.test(base)) {
  console.error("사용법: npm run check:deploy -- https://<서비스 주소>");
  process.exit(2);
}

type Check = { name: string; path: string; verify: (body: Record<string, unknown>) => string | null };

const checks: Check[] = [
  {
    name: "헬스체크 · 키 설정",
    path: "/api/health",
    verify: (b) => ((b.data as { hasKey?: boolean })?.hasKey ? null : "DATA_GO_KR_SERVICE_KEY 환경변수가 비어 있습니다"),
  },
  {
    name: "잡알리오 채용공고",
    path: "/api/jobs?size=1",
    verify: (b) => (typeof (b.data as { total?: number })?.total === "number" ? null : "응답 형식이 다릅니다"),
  },
  {
    name: "Q-net 종목 목록 (검색)",
    path: "/api/qnet/items",
    verify: (b) => (Array.isArray(b.data) && b.data.length > 100 ? null : "종목 목록이 비어 있습니다"),
  },
  {
    name: "Q-net 자격 일정",
    path: "/api/qnet/schedules?jmCd=1320",
    verify: (b) => (Array.isArray(b.data) ? null : "응답 형식이 다릅니다"),
  },
  {
    name: "토익 일정",
    path: "/api/toeic/schedules",
    verify: (b) => {
      if (!Array.isArray(b.data)) return "응답 형식이 다릅니다";
      return b.source === "fallback" ? "실시간 수집 실패 → 수동(fallback) 데이터로 표시 중 (사이트가 해외 IP를 막는지 확인)" : null;
    },
  },
];

async function main() {
  let failed = 0;
  for (const c of checks) {
    const started = Date.now();
    try {
      // 무료 플랜은 잠들어 있을 수 있으므로 넉넉히 기다린다
      const res = await fetch(base + c.path, { signal: AbortSignal.timeout(90_000), headers: { "user-agent": "career-dashboard-deploy-check" } });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const problem = !res.ok ? `HTTP ${res.status} ${(body.error as { code?: string; message?: string })?.code ?? ""} ${(body.error as { message?: string })?.message ?? ""}`.trim() : c.verify(body);
      const ms = Date.now() - started;
      if (problem) failed++;
      console.log(`${problem ? "❌" : "✅"} ${c.name} (${ms}ms)${problem ? ` — ${problem}` : ""}`);
    } catch (e) {
      failed++;
      console.log(`❌ ${c.name} — ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  console.log(failed ? `\n${failed}개 항목 확인 필요` : "\n모두 정상");
  process.exitCode = failed ? 1 : 0;
}

main();

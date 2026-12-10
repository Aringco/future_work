/**
 * 브라우저 E2E 스모크 테스트 (로컬 설치된 Edge/Chrome 사용, 브라우저 별도 다운로드 없음).
 *
 * 실행: npm run dev 로 서버를 띄운 뒤
 *       npm run e2e                         (기본 http://localhost:3000)
 *       npm run e2e -- http://localhost:3123 [스크린샷 저장 폴더]
 *
 * 확인 항목: 메인 ①②③ + 담을 항목 막대, 접기/펼치기와 카드 로딩, 카드 담기(선택)·해제,
 *            [내 공간에 담기 →]로 달력·연간 계획 목표에 들어가는지(로그인 기능 미설정 = 이 브라우저 저장),
 *            공고 첨부문서, Q-net 종목 검색, 내 공간(/my) 슬라이드(내 일정·월별 계획·내 발자취·입사지원 정보, 첫 화면·보이는 화면),
 *            관련 일정 일괄 삭제, 내 발자취 슬라이드 기록·이후 일정 삭제·보관함, 입사지원 정보 입력·저장,
 *            새로고침 유지, 콘솔 오류/하이드레이션 경고 없음
 * 채용공고·Q-net 카드는 .env.local의 공공데이터포털 키가 있어야 나온다 (어학은 키 없이 동작)
 */
import { chromium, type Locator, type Page } from "playwright-core";

const BASE = process.argv[2] ?? "http://localhost:3000";
const SHOT_DIR = process.argv[3];
const STORAGE_KEY = "career-dashboard:v1";

const results: { name: string; ok: boolean; detail?: string }[] = [];
function check(name: string, ok: boolean, detail?: string) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "✅" : "❌"} ${name}${detail ? ` — ${detail}` : ""}`);
}

type Stored = {
  events: { title: string; start: string; source: string; sourceKey?: string }[];
  savedLangTests?: string[];
  plans: Record<string, { targets?: { key: string; text: string; date: string; source: string }[] }>;
  savedQnetFilters?: { jm?: { jmCd: string; label: string }[] };
  savedJobFilters?: { keyword?: string };
  savedLocalJobFilters?: { keyword?: string };
};

async function stored(page: Page): Promise<Stored> {
  return page.evaluate((k) => ({ events: [], plans: {}, ...JSON.parse(localStorage.getItem(k) ?? "{}") }), STORAGE_KEY);
}

const allTargets = (s: Stored) => Object.values(s.plans).flatMap((p) => p.targets ?? []);

/** 담을 항목(장바구니)의 key 목록 */
async function cartKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => (JSON.parse(localStorage.getItem("career-dashboard:cart") ?? "[]") as { key: string }[]).map((i) => i.key));
}

async function expand(page: Page, id: string) {
  const header = page.locator(`#${id}-header`);
  // 하이드레이션 전에 누르면 무시되므로 펼쳐질 때까지 다시 시도
  for (let i = 0; i < 20 && (await header.getAttribute("aria-expanded")) !== "true"; i++) {
    await header.click();
    await page.waitForTimeout(500);
  }
}

const cards = (page: Page, id: string): Locator => page.locator(`#${id} [role=list] > [role=listitem]`);

async function main() {
  const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? "msedge", headless: true });
  const context = await browser.newContext({ locale: "ko-KR", timezoneId: "Asia/Seoul", viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  // 외부 공식 사이트는 실제로 열지 않고 가짜 응답 (링크 동작만 확인)
  await context.route(/license.korcham.net/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<title>external</title>" }));
  const page = await context.newPage();
  const consoleProblems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" || (m.type() === "warning" && /hydrat/i.test(m.text()))) consoleProblems.push(`[${m.type()}] ${m.text().slice(0, 200)}`);
  });
  page.on("pageerror", (e) => consoleProblems.push(`[pageerror] ${e.message.slice(0, 200)}`));

  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "domcontentloaded" });

  // 1) 섹션 순서 · 처음에는 접혀 있음
  const ids = await page.$$eval("main section[id]", (els) => els.map((e) => e.id));
  check("메인 섹션: ①~④ + 담을 항목", JSON.stringify(ids) === JSON.stringify(["jobs", "local-jobs", "qnet", "toeic", "cart"]), ids.join(","));
  await page.locator("#jobs-header").waitFor();
  const collapsed = await Promise.all(["jobs", "local-jobs", "qnet", "toeic"].map((id) => page.locator(`#${id}-header`).getAttribute("aria-expanded")));
  check("①~④ 처음에는 접힘", collapsed.every((v) => v === "false"), collapsed.join(","));

  // 공공데이터포털 키가 없으면 채용공고·자격사항은 카드가 나오지 않으므로 건너뛴다
  const health = await page.evaluate(() => fetch("/api/health").then((r) => r.json()).catch(() => null));
  const hasKey = !!health?.data?.hasKey;
  let s = await stored(page);
  if (!hasKey) console.log("⏭  채용공고·자격사항: 공공데이터포털 키(.env.local)가 없어 건너뜀");
  if (hasKey) {
  // 2) 채용공고: 펼치면 카드, 전체 기준 마감 임박순
  await expand(page, "jobs");
  await cards(page, "jobs").first().waitFor({ timeout: 60_000 }).catch(() => {});
  const jobCount = await cards(page, "jobs").count();
  check("채용공고 카드 표시 (최대 50)", jobCount > 0 && jobCount <= 50, `${jobCount}장`);
  const deadlines: string[] = await page.evaluate(async () => {
    const r = await fetch("/api/jobs?ongoing=1&size=50&sort=deadline").then((x) => x.json());
    return (r.data?.items ?? []).map((j: { deadline: string | null }) => j.deadline ?? "9999");
  });
  check("마감 임박순 정렬", deadlines.length > 0 && deadlines.every((d, i) => i === 0 || deadlines[i - 1] <= d), `${deadlines[0]} … ${deadlines[deadlines.length - 1]}`);
  const visibleJobs = await page.evaluate(() => {
    const list = document.querySelector("#jobs [role=list]") as HTMLElement | null;
    if (!list) return 0;
    const box = list.getBoundingClientRect();
    return Array.from(list.children).filter((c) => {
      const r = c.getBoundingClientRect();
      return r.left >= box.left - 1 && r.right <= box.right + 1;
    }).length;
  });
  check("데스크톱에서 한 화면에 5장", visibleJobs === 5, `${visibleJobs}장`);
  await page.locator("#jobs").getByRole("button", { name: "채용공고 다음" }).click();
  await page.waitForTimeout(700);
  check("화살표로 다음 페이지", (await page.locator("#jobs [aria-current=true]").getAttribute("aria-label")) === "2페이지");

  // 공고 담기 → 담을 항목에만 들어가고 달력에는 아직 없음, 다시 누르면 빠짐
  const firstJob = cards(page, "jobs").first();
  await firstJob.getByRole("button", { name: / 담기$/ }).click();
  await page.waitForTimeout(300);
  s = await stored(page);
  const jobKeys = (await cartKeys(page)).filter((k) => k.startsWith("job:"));
  check("공고 담기 → 담을 항목(달력에는 아직 없음)", jobKeys.length === 1 && !s.events.some((e) => e.source === "job"), jobKeys.join(","));
  await firstJob.getByRole("button", { name: /선택 해제$/ }).click();
  await page.waitForTimeout(300);
  check("다시 누르면 담을 항목에서 빠짐", (await cartKeys(page)).length === 0);

  // 카드 아무 곳(제목)이나 눌러도 선택·해제
  await firstJob.locator("h3").click();
  await page.waitForTimeout(300);
  check("카드를 누르면 선택", (await firstJob.getByRole("button", { name: /선택 해제$/ }).getAttribute("aria-pressed")) === "true" && (await cartKeys(page)).length === 1);
  await firstJob.locator("h3").click();
  await page.waitForTimeout(300);
  check("카드를 다시 누르면 해제", (await cartKeys(page)).length === 0);
  await firstJob.locator("h3").click(); // 아래에서 한 번에 내 공간에 담는다
  await page.waitForTimeout(300);

  // 공고 상세 → 첨부문서
  await firstJob.getByRole("button", { name: /상세보기$/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await dialog.getByText(/첨부문서가 없습니다|첨부문서를 불러오지 못했습니다/).or(dialog.getByRole("list", { name: "첨부문서" })).first().waitFor({ timeout: 20_000 }).catch(() => {});
  const noFiles = await dialog.getByText("첨부문서가 없습니다.").count();
  const fileItems = dialog.getByRole("list", { name: "첨부문서" }).getByRole("listitem");
  check("공고 상세: 첨부문서 목록", (await fileItems.count()) > 0 || noFiles > 0, `${await fileItems.count()}개`);
  const scheduleItems = await dialog.getByRole("list", { name: "채용 일정" }).getByRole("listitem").allTextContents();
  check("공고 상세: 채용 일정 목록", scheduleItems.length >= 1, scheduleItems.join(" | "));

  // 첨부문서 미리보기: 모달이 넓어지고 오른쪽에 문서(HWP는 쪽 이미지, PDF는 iframe)가 보인다
  const previewBtn = dialog.getByRole("button", { name: /\.(hwpx?|pdf) 미리보기$/i }).first();
  if ((await previewBtn.count()) > 0) {
    const widthBefore = (await dialog.boundingBox())?.width ?? 0;
    await previewBtn.click();
    const viewer = dialog.getByRole("region", { name: / 미리보기$/ });
    await viewer.locator("img[alt$='1쪽'], iframe").first().waitFor({ timeout: 90_000 }).catch(() => {});
    const shown = await viewer.locator("img[alt$='1쪽'], iframe").count();
    const widthAfter = (await dialog.boundingBox())?.width ?? 0;
    const errText = shown ? "" : ((await viewer.getByRole("alert").textContent().catch(() => "")) ?? "");
    check("첨부문서 미리보기 (모달 확장 + 1쪽 표시)", shown > 0 && widthAfter > widthBefore + 100, `${Math.round(widthBefore)}→${Math.round(widthAfter)}px ${errText}`);
    if (SHOT_DIR) await page.screenshot({ path: `${SHOT_DIR}/e2e-attachment-preview.png` });
    // HWP는 쪽 이동 도구: "1 / N쪽", 다음 쪽 → 2쪽
    const pager = viewer.getByRole("toolbar", { name: "쪽 이동" });
    if ((await pager.count()) > 0) {
      const label = ((await pager.textContent()) ?? "").replace(/\s+/g, " ");
      const totalPages = Number(/\/\s*(\d+)쪽/.exec(label)?.[1] ?? 0);
      if (totalPages > 1) {
        await pager.getByRole("button", { name: "다음 쪽" }).click();
        await viewer.locator("img[alt$='2쪽']").waitFor({ timeout: 20_000 }).catch(() => {});
        const on2 = (await viewer.locator("img[alt$='2쪽']").count()) > 0 && (await viewer.locator("img[alt$='1쪽']").count()) === 0;
        await pager.getByRole("button", { name: "이전 쪽" }).click();
        await viewer.locator("img[alt$='1쪽']").waitFor({ timeout: 20_000 }).catch(() => {});
        check("미리보기 쪽 이동 (다음 → 2쪽, 이전 → 1쪽)", on2 && (await viewer.locator("img[alt$='1쪽']").count()) > 0, label);
      } else {
        check("미리보기 쪽 이동 도구 표시 (1쪽짜리 문서)", /1\s*\/\s*1쪽/.test(label), label);
      }
    }
  } else {
    check("첨부문서 미리보기 (미리볼 HWP/PDF 없음 → 건너뜀)", true);
  }
  // 프록시 내려받기: 200 + 파일 형식 헤더
  const dl = await page.evaluate(async () => {
    const first = (await fetch(location.origin + "/api/jobs?ongoing=1&size=20&sort=deadline").then((r) => r.json())).data.items as { id: string }[];
    for (const j of first) {
      const files = (await fetch(`/api/jobs/${j.id}/files`).then((r) => r.json())).data as { fileNo: string | null }[];
      const f = files.find((x) => x.fileNo);
      if (!f) continue;
      const r = await fetch(`/api/jobs/${j.id}/files/${f.fileNo}`);
      return { status: r.status, type: r.headers.get("content-type"), disp: (r.headers.get("content-disposition") ?? "").slice(0, 40), size: (await r.arrayBuffer()).byteLength };
    }
    return null;
  });
  check("첨부파일 프록시 내려받기", !!dl && dl.status === 200 && dl.size > 0 && !/html|json/.test(dl.type ?? ""), JSON.stringify(dl));
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached", timeout: 2000 }).catch(() => {});
  check("ESC로 모달 닫힘", (await page.getByRole("dialog").count()) === 0);

  // 필터 기억: 바꾸면 저장 → 다음 방문(주소창에 필터 없음)에 복원, 주소창 필터가 우선하고 저장값은 그대로, 초기화하면 지움
  await page.locator("#job-keyword").fill("사무");
  await page.locator("#job-keyword").press("Enter");
  await page.waitForTimeout(500);
  check("채용 필터 저장", (await stored(page)).savedJobFilters?.keyword === "사무", JSON.stringify((await stored(page)).savedJobFilters));
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await expand(page, "jobs");
  await page.waitForFunction(() => (document.querySelector("#job-keyword") as HTMLInputElement | null)?.value === "사무", null, { timeout: 15_000 }).catch(() => {});
  check("다음 방문에 저장한 채용 필터 적용", (await page.locator("#job-keyword").inputValue()) === "사무" && new URL(page.url()).searchParams.get("q") === "사무", page.url());
  await page.goto(`${BASE}/?q=${encodeURIComponent("전산")}`, { waitUntil: "domcontentloaded" });
  await expand(page, "jobs");
  await page.waitForFunction(() => (document.querySelector("#job-keyword") as HTMLInputElement | null)?.value === "전산", null, { timeout: 15_000 }).catch(() => {});
  check("주소창 필터가 우선, 저장값은 그대로", (await page.locator("#job-keyword").inputValue()) === "전산" && (await stored(page)).savedJobFilters?.keyword === "사무");
  await page.locator("#jobs").getByRole("button", { name: "필터 초기화" }).click();
  await page.waitForTimeout(500);
  check("필터 초기화 → 저장한 필터 삭제", (await stored(page)).savedJobFilters === undefined && !new URL(page.url()).searchParams.has("q"), page.url());

  // 지방공공기관 채용공고: 카드, 상세(클린아이 링크), 필터 기억
  await expand(page, "local-jobs");
  await cards(page, "local-jobs").first().waitFor({ timeout: 90_000 }).catch(() => {});
  const localCount = await cards(page, "local-jobs").count();
  check("지방공공기관 채용공고 카드 (최대 50)", localCount > 0 && localCount <= 50, `${localCount}장`);
  if (SHOT_DIR) await page.locator("#local-jobs").screenshot({ path: `${SHOT_DIR}/e2e-local-jobs.png` });
  const localApi = await page.evaluate(() => fetch("/api/local-jobs").then((r) => r.json()));
  const localDeadlines: string[] = (localApi.data?.items ?? []).map((j: { deadline: string | null }) => j.deadline ?? "9999");
  check(
    "지방: 마감 임박순 + 전체 건수",
    localDeadlines.length > 0 && localDeadlines.every((d, i) => i === 0 || localDeadlines[i - 1] <= d) && localApi.data.total >= localDeadlines.length,
    `${localApi.data?.total}건 · 실패 시도 ${JSON.stringify(localApi.data?.failed)}`,
  );
  await cards(page, "local-jobs").first().getByRole("button", { name: /상세보기$/ }).click();
  const localDialog = page.getByRole("dialog");
  await localDialog.waitFor();
  const cleaneye = await localDialog.getByRole("link", { name: /클린아이 공고/ }).getAttribute("href");
  check("지방 상세: 클린아이 공고 링크 + 연봉", /^https:\/\/job\.cleaneye\.go\.kr\//.test(cleaneye ?? "") && (await localDialog.getByText("연봉", { exact: true }).count()) === 1, cleaneye ?? "");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached", timeout: 2000 }).catch(() => {});
  await page.locator("#local-job-keyword").fill("공사");
  await page.locator("#local-job-keyword").press("Enter");
  await page.waitForTimeout(500);
  check("지방 필터 저장 (주소창 키 lq)", (await stored(page)).savedLocalJobFilters?.keyword === "공사" && new URL(page.url()).searchParams.get("lq") === "공사", page.url());
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await expand(page, "local-jobs");
  await page.waitForFunction(() => (document.querySelector("#local-job-keyword") as HTMLInputElement | null)?.value === "공사", null, { timeout: 15_000 }).catch(() => {});
  check("다음 방문에 저장한 지방 필터 적용", (await page.locator("#local-job-keyword").inputValue()) === "공사");
  await page.locator("#local-jobs").getByRole("button", { name: "필터 초기화" }).click();
  await page.waitForTimeout(500);
  check("지방 필터 초기화 → 저장값 삭제", (await stored(page)).savedLocalJobFilters === undefined);

  // 신입 초봉 순위: 지방공기업 순위표 + 국가 공공기관 기관별 순위 + 유형별 표
  await page.locator("#local-jobs").getByRole("button", { name: "신입 초봉 순위" }).click();
  const salary = page.getByRole("dialog", { name: "공공기관 신입사원 초봉 순위" });
  await salary.waitFor();
  const localPay = salary.getByRole("table", { name: /지방공기업 신입사원 평균임금 순위/ });
  await localPay.waitFor({ timeout: 30_000 }).catch(() => {});
  const payRows = await localPay.locator("tbody tr").count();
  const firstPay = ((await localPay.locator("tbody tr").first().textContent()) ?? "").replace(/\s+/g, " ");
  check("초봉 순위: 지방공기업 기관별 (100곳 이상)", payRows >= 100 && /^1/.test(firstPay), `${payRows}곳 · ${firstPay.slice(0, 40)}`);
  if (SHOT_DIR) await page.screenshot({ path: `${SHOT_DIR}/e2e-salary-local.png` });
  await salary.getByRole("tab", { name: "국가 공공기관", exact: true }).click();
  const instPay = salary.getByRole("table", { name: /국가 공공기관 신입사원 초임 순위/ });
  await instPay.waitFor({ timeout: 60_000 }).catch(() => {});
  const instRows = await instPay.locator("tbody tr").count();
  const firstInst = ((await instPay.locator("tbody tr").first().textContent().catch(() => "")) ?? "").replace(/\s+/g, " ");
  check("초봉 순위: 국가 공공기관 기관별 (300곳 이상)", instRows >= 300 && /^1/.test(firstInst) && /만원/.test(firstInst), `${instRows}곳 · ${firstInst.slice(0, 40)}`);
  await salary.getByRole("combobox", { name: "유형" }).click();
  await page.getByRole("option", { name: "공기업", exact: true }).click();
  const pubRows = await instPay.locator("tbody tr").count();
  const pubTypes = await instPay.locator("tbody tr td.name").allTextContents();
  check("초봉 순위: 기관별 유형 필터 (공기업)", pubRows > 0 && pubRows < instRows && pubTypes.every((t) => t.includes("공기업(")), `${pubRows}곳`);
  if (SHOT_DIR) await page.screenshot({ path: `${SHOT_DIR}/e2e-salary-institutions.png` });
  await salary.getByRole("tab", { name: "국가 공공기관 유형별 순위" }).click();
  const natPay = salary.getByRole("table", { name: "기관 유형별 신입사원 평균초임" });
  await natPay.waitFor({ timeout: 30_000 }).catch(() => {});
  const natText = ((await natPay.textContent().catch(() => "")) ?? "").replace(/\s+/g, " ");
  check("초봉 순위: 국가 공공기관 유형별", /전체/.test(natText) && /공기업/.test(natText) && /만원/.test(natText), natText.slice(0, 60));
  if (SHOT_DIR) await page.screenshot({ path: `${SHOT_DIR}/e2e-salary.png` });
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached", timeout: 2000 }).catch(() => {});

  // 3) Q-net: 기본 관심 종목 카드, 검색으로 종목 추가, Q-net 밖 시험 안내
  await expand(page, "qnet");
  await cards(page, "qnet").first().waitFor({ timeout: 60_000 }).catch(() => {});
  const qnetBefore = await cards(page, "qnet").count();
  check("Q-net 관심 종목(정보처리기사) 카드", qnetBefore > 0, `${qnetBefore}장`);
  const combo = page.locator("#qnet").getByRole("combobox");
  await combo.fill("정보처리산업");
  await page.getByRole("option", { name: /정보처리산업기사/ }).click({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  s = await stored(page);
  const qnetAfter = await cards(page, "qnet").count();
  check("종목 검색 → 관심 종목 추가", !!s.savedQnetFilters?.jm?.some((j) => j.jmCd === "2290") && qnetAfter > qnetBefore, `${qnetBefore}→${qnetAfter}장`);

  // Q-net 밖 자격(리눅스마스터)도 같은 검색창에서 추가 → 카드
  await combo.fill("리눅스");
  await page.getByRole("option", { name: /리눅스마스터 1급/ }).click({ timeout: 20_000 });
  await page.locator("#qnet [role=listitem] h3", { hasText: "리눅스마스터 1급" }).first().waitFor({ timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(800); // 저장은 300ms 뒤에 (debounce)
  s = await stored(page);
  const linuxCards = await page.locator("#qnet [role=listitem] h3", { hasText: "리눅스마스터 1급" }).count();
  check("리눅스마스터 검색 → 관심 종목 + 회차 카드", !!s.savedQnetFilters?.jm?.some((j) => j.jmCd === "cert:linux-1") && linuxCards > 0, `${linuxCards}장`);

  // 관심 종목(태그)을 지워도 담을 항목에 있는 회차 카드는 남고, 빼면 사라진다
  const linuxCard = page.locator("#qnet [role=listitem]", { has: page.locator("h3", { hasText: "리눅스마스터 1급" }) }).first();
  await linuxCard.getByRole("button", { name: / 담기$/ }).click();
  await page.waitForTimeout(600);
  await page.locator('#qnet [aria-label="리눅스마스터 1급 관심 종목에서 삭제"]').click();
  await page.waitForTimeout(1500);
  const linuxLeft = page.locator("#qnet [role=listitem]", { has: page.locator("h3", { hasText: "리눅스마스터 1급" }) });
  const leftCount = await linuxLeft.count();
  const leftSelected = leftCount ? await linuxLeft.first().getByRole("button", { name: /선택 해제$/ }).count() : 0;
  check("태그를 지워도 담을 항목의 회차 카드는 남음", leftCount === 1 && leftSelected === 1, `${linuxCards}장 → ${leftCount}장`);
  await linuxLeft.first().getByRole("button", { name: /선택 해제$/ }).click();
  await page.waitForTimeout(1500);
  check("담을 항목에서 빼면 그 카드도 사라짐", (await linuxLeft.count()) === 0);

  // KCA 시행 국가기술자격(정보통신기사): 옮겨 적은 연간 일정으로 회차 카드
  await combo.fill("정보통신기사");
  await page.getByRole("option", { name: /^정보통신기사/ }).first().click({ timeout: 20_000 });
  const kcaCards = page.locator("#qnet [role=listitem]", { has: page.locator("h3", { hasText: /^정보통신기사$/ }) });
  await kcaCards.first().waitFor({ timeout: 60_000 }).catch(() => {});
  const kcaText = (await kcaCards.first().textContent().catch(() => "")) ?? "";
  check("정보통신기사(KCA) 검색 → 회차 카드", (await kcaCards.count()) >= 1 && /\d{4}년 제\d회/.test(kcaText) && /한국방송통신전파진흥원/.test((await page.locator("#qnet").textContent()) ?? ""), `${await kcaCards.count()}장 · ${kcaText.slice(0, 60)}`);
  await page.locator('#qnet [aria-label="정보통신기사 관심 종목에서 삭제"]').click();
  await page.waitForTimeout(800);

  // 자동 수집이 안 되는 시험(컴활): 안내 + 공식 사이트 링크가 새 탭으로 열림 (검색어가 지워지지 않아야 함)
  await combo.fill("컴퓨터활용");
  await page.waitForTimeout(400);
  check("컴퓨터활용능력 → 자동 수집 불가 안내", (await page.locator("#qnet").getByText(/대한상공회의소/).count()) > 0);
  check("안내가 보일 때 빈 드롭다운이 안내를 가리지 않음", (await page.locator(".MuiAutocomplete-popper").count()) === 0);
  const popupP = context.waitForEvent("page", { timeout: 5000 }).catch(() => null);
  await page.locator("#qnet").getByRole("link", { name: /공식 사이트/ }).first().click();
  const popup = await popupP;
  check("안내의 공식 사이트 링크가 새 탭으로 열림", !!popup && /korcham/.test(popup.url()) && (await combo.inputValue()) === "컴퓨터활용", popup?.url() ?? "열리지 않음");
  await popup?.close();
  await combo.fill("");
  await page.keyboard.press("Escape");

  const qnetCard = cards(page, "qnet").first();
  await qnetCard.getByRole("button", { name: / 담기$/ }).click();
  await page.waitForTimeout(300);
  check("자격 회차 담기 → 담을 항목", (await cartKeys(page)).some((k) => k.startsWith("qnet:")));

  }

  // 4) 토익: 다가오는 시험 카드, 담기 → 목표
  await expand(page, "toeic");
  await cards(page, "toeic").first().waitFor({ timeout: 60_000 }).catch(() => {});
  const toeicCount = await cards(page, "toeic").count();
  check("토익 다가오는 시험 카드", toeicCount > 0, `${toeicCount}장`);
  await cards(page, "toeic").first().getByRole("button", { name: / 담기$/ }).click();
  await page.waitForTimeout(300);
  check("토익 담기 → 선택됨", (await cards(page, "toeic").first().getByRole("button", { name: /선택 해제$/ }).getAttribute("aria-pressed")) === "true");

  // 어학자격: TEPS를 켜면 TEPS 회차 카드, 고른 뒤 끄면 고른 카드만 남고, 빼면 사라짐
  const tepsChip = page.locator("#toeic").getByRole("button", { name: "TEPS", exact: true });
  await tepsChip.click();
  const tepsCards = page.locator("#toeic [role=listitem]", { has: page.locator("h3", { hasText: /TEPS$/ }) });
  await tepsCards.first().waitFor({ timeout: 60_000 }).catch(() => {});
  const tepsCount = await tepsCards.count();
  await page.waitForTimeout(800); // 저장은 300ms 뒤에 (debounce)
  s = await stored(page);
  check("어학시험 선택(TEPS) → 회차 카드 + 저장", tepsCount > 0 && !!s.savedLangTests?.includes("teps"), `${tepsCount}장`);
  await tepsCards.first().getByRole("button", { name: / 담기$/ }).click();
  await page.waitForTimeout(300);
  await tepsChip.click();
  await page.waitForTimeout(800);
  check("TEPS를 꺼도 고른 회차 카드는 남음", (await tepsCards.count()) === 1, `${tepsCount}장 → ${await tepsCards.count()}장`);
  await tepsCards.first().getByRole("button", { name: /선택 해제$/ }).click();
  await page.waitForTimeout(800);
  check("담을 항목에서 빼면 TEPS 카드도 사라짐", (await tepsCards.count()) === 0);
  check("자동 수집 안 되는 어학시험 안내(TOEFL·OPIc·G-TELP)", (await page.locator("#toeic").getByText(/TOEFL|OPIc|G-TELP/).count()) >= 3);

  // 담을 항목 → [내 공간에 담기 →] (로그인 기능 미설정이면 이 브라우저에 저장) → /my
  const picked = await cartKeys(page);
  const cartText = (await page.locator("#cart").textContent()) ?? "";
  check("담을 항목 막대에 고른 개수 표시", picked.length >= 1 && cartText.includes(`${picked.length}개`), picked.join(", "));
  await page.locator("#cart").getByRole("button", { name: "내 공간에 담기 →" }).click();
  await page.waitForURL(/\/my$/, { timeout: 30_000 });
  await page.waitForTimeout(800);
  s = await stored(page);
  const toeicEvents = s.events.filter((e) => e.source === "toeic");
  check("내 공간에 담기 → 토익 접수·시험·발표 + 목표", toeicEvents.length >= 2 && !!allTargets(s).find((t) => t.source === "toeic"), `${toeicEvents.length}개`);
  if (picked.some((k) => k.startsWith("job:"))) check("내 공간에 담기 → 공고 일정 + 목표", s.events.some((e) => e.source === "job") && allTargets(s).some((t) => t.source === "job"));
  if (picked.some((k) => k.startsWith("qnet:"))) {
    const qTargets = allTargets(s).filter((t) => t.source === "qnet");
    check("내 공간에 담기 → 자격 회차 + 시험 달 목표", s.events.some((e) => e.source === "qnet") && qTargets.length >= 1, qTargets.map((t) => `${t.date.slice(0, 7)} ${t.text}`).join(", "));
  }
  check("담은 뒤 담을 항목 비움", (await cartKeys(page)).length === 0);
  // 탭 글자에서 배지 숫자는 뺀다
  const tabs = (await page.getByRole("tab").allTextContents()).map((t) => t.replace(/\d+\+?$/, "").trim());
  check("내 공간: 슬라이드 4장 (내 일정 · 월별 계획 · 내 발자취 · 입사지원 정보)", JSON.stringify(tabs) === JSON.stringify(["내 일정", "월별 계획", "내 발자취", "입사지원 정보"]), tabs.join(" | "));
  check("처음 화면은 내 일정", (await page.locator("[role=tabpanel][data-active=true]").getAttribute("data-slide")) === "schedule");
  const calBox = await page.locator("#calendar .fc").boundingBox();
  const upBox = await page.locator("#upcoming").boundingBox();
  check("달력은 왼쪽, 다가오는 일정은 오른쪽", !!calBox && !!upBox && calBox.x + calBox.width <= upBox.x);
  const order = await page.locator("main").evaluate((m) => [...m.querySelectorAll("#space-deck, #data")].map((e) => e.id));
  check("데이터 관리는 슬라이드 아래에 따로", JSON.stringify(order) === JSON.stringify(["space-deck", "data"]), order.join(","));

  // 메인으로 돌아가면 담은 카드는 '내 공간에 담김'
  await page.getByRole("link", { name: "어학자격" }).click();
  await page.waitForURL((u) => u.pathname === "/", { timeout: 30_000 });
  await expand(page, "toeic");
  await cards(page, "toeic").first().waitFor({ timeout: 60_000 }).catch(() => {});
  check("담은 카드는 '내 공간에 담김'", (await cards(page, "toeic").first().getByRole("button", { name: /내 공간에 담김$/ }).count()) === 1);

  // 5) 새로고침 후 유지
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(800);
  const persisted = await stored(page);
  check("새로고침 후에도 유지", persisted.events.filter((e) => e.source === "toeic").length === toeicEvents.length && !!allTargets(persisted).find((t) => t.source === "toeic"), `${persisted.events.length}개`);

  // 6) 내 공간 검사 (계정 메뉴로 이동 → 달력·일정 추가·이번 달/연간 계획). 끝나면 메인으로 돌아온다
  await page.getByRole("button", { name: /^(계정 메뉴|내 계정)/ }).click();
  await page.getByRole("menuitem", { name: "내 공간" }).click();
  await page.waitForURL(/\/my$/, { timeout: 30_000 });
  await page.getByRole("heading", { name: "내 공간", level: 1 }).waitFor({ timeout: 30_000 });
  const accountText = (await page.locator("main").textContent()) ?? "";
  check("내 공간: 로그인 기능 미설정 안내", /로그인 기능이 아직 설정되지 않아/.test(accountText));
  const extra = await import("./e2e-extra").catch(() => null);
  if (extra?.run) await extra.run(page, check);
  // 6-1) 이용약관·개인정보처리방침: 로그인 없이 열리고(Google 브랜딩에 넣는 주소), 메인 바닥글에서 링크한다
  for (const [path, title] of [["/privacy", "개인정보처리방침"], ["/terms", "이용약관"]] as const) {
    const res = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    const h1 = await page.getByRole("heading", { level: 1 }).textContent();
    check(`${title} 페이지 (${path})`, res?.status() === 200 && h1 === title && (await page.getByText("시행일").count()) > 0, `${res?.status()} ${h1}`);
  }
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.locator("#jobs-header").waitFor();
  const legalNav = page.getByRole("navigation", { name: "약관 및 정책" });
  check(
    "메인 바닥글에 이용약관·개인정보처리방침 링크",
    (await legalNav.getByRole("link", { name: "개인정보처리방침" }).getAttribute("href")) === "/privacy" && (await legalNav.getByRole("link", { name: "이용약관" }).getAttribute("href")) === "/terms",
  );

  // 7) 라이트/다크: 상단 스위치로 바꾸면 html 클래스가 바뀌고 새로고침 후에도 유지, 운영체제와 같은 쪽으로 돌리면 "system"
  const themeSwitch = page.getByRole("switch", { name: "다크 모드" });
  const htmlClass = () => page.evaluate(() => document.documentElement.className);
  const startDark = (await htmlClass()).includes("dark");
  await themeSwitch.click();
  await page.waitForTimeout(300);
  const toggled = (await htmlClass()).includes("dark") !== startDark;
  await page.reload({ waitUntil: "networkidle" });
  const kept = (await htmlClass()).includes("dark") !== startDark && (await themeSwitch.isChecked()) !== startDark;
  check("테마 스위치 → 색 구성 전환·새로고침 후 유지", toggled && kept, await htmlClass());
  if (SHOT_DIR) {
    for (const id of ["jobs", "local-jobs", "qnet", "toeic"]) await expand(page, id);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOT_DIR}/e2e-desktop-${startDark ? "light" : "dark"}.png`, fullPage: true });
  }
  await themeSwitch.click();
  await page.waitForTimeout(300);
  check("운영체제와 같은 쪽으로 돌리면 자동(system)", (await page.evaluate(() => localStorage.getItem("mui-mode"))) === "system");

  if (SHOT_DIR) {
    for (const id of ["jobs", "local-jobs", "qnet", "toeic"]) await expand(page, id);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOT_DIR}/e2e-desktop.png`, fullPage: true });
    await page.setViewportSize({ width: 375, height: 800 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOT_DIR}/e2e-mobile.png`, fullPage: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check("모바일 375px 가로 넘침 없음", overflow <= 1, `넘침 ${overflow}px`);

    // 모바일: 채용 필터 드롭다운은 한 줄에 하나씩 (같은 높이에 두 개가 놓이지 않음)
    await expand(page, "jobs");
    const filterTops = await page.locator("#jobs .MuiFormControl-root").evaluateAll((els) => els.filter((e) => !e.closest("form")).map((e) => Math.round(e.getBoundingClientRect().top)));
    check("모바일: 채용 필터 드롭다운 한 줄에 하나씩", filterTops.length >= 5 && new Set(filterTops).size === filterTops.length, filterTops.join(","));

    // 모바일: 상단 메뉴는 ☰ → 옆에서 나오는 메뉴(사이드바)
    const sectionNav = page.getByRole("navigation", { name: "섹션 바로가기" });
    const menuBtn = page.getByRole("button", { name: "메뉴 열기" });
    await menuBtn.click();
    const drawer = page.locator("#nav-drawer");
    await drawer.getByRole("navigation", { name: "메뉴" }).waitFor({ timeout: 5000 }).catch(() => {});
    const drawerLinks = await drawer.getByRole("navigation", { name: "메뉴" }).getByRole("link").allTextContents();
    check("모바일: 상단 메뉴 숨김 → ☰ 사이드바에 메뉴 (내 발자취는 내 공간 안)", !(await sectionNav.isVisible()) && JSON.stringify(drawerLinks.map((t) => t.replace(/\d+$/, ""))) === JSON.stringify(["채용공고", "지방 채용", "자격사항", "어학자격", "내 공간"]), drawerLinks.join(","));
    await drawer.getByRole("link", { name: /^내 공간/ }).click();
    await page.waitForURL(/\/my$/, { timeout: 30_000 });
    await page.locator("#calendar").waitFor({ timeout: 30_000 });
    await page.waitForTimeout(500);
    // 모바일 내 공간: 달력과 다가오는 일정이 서로 다른 카드 (너비 조절 막대 없음)
    const calCard = page.locator("section#calendar");
    const upCard = page.locator("section#upcoming");
    check(
      "모바일: 내 일정 달력과 다가오는 일정은 따로 카드",
      (await upCard.count()) === 1 && (await calCard.locator("#upcoming").count()) === 0 && (await page.getByRole("separator", { name: /너비 조절/ }).count()) === 0,
    );
    await page.screenshot({ path: `${SHOT_DIR}/e2e-mobile-my.png`, fullPage: true });
    console.log(`스크린샷: ${SHOT_DIR}`);
  }

  // 키가 없으면 채용공고·Q-net API가 500을 주는 것은 예상된 결과이므로 제외
  const problems = hasKey ? consoleProblems : consoleProblems.filter((p) => !/status of 500/.test(p));
  check("콘솔 오류·하이드레이션 경고 없음", problems.length === 0, problems.join(" | ").slice(0, 500));
  await browser.close();

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} 통과`);
  if (failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

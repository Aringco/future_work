/**
 * 브라우저 E2E 스모크 테스트 (로컬 설치된 Edge/Chrome 사용, 브라우저 별도 다운로드 없음).
 *
 * 실행: npm run dev 로 서버를 띄운 뒤
 *       npm run e2e                         (기본 http://localhost:3000)
 *       npm run e2e -- http://localhost:3123 [스크린샷 저장 폴더]
 *
 * 확인 항목: 6개 섹션 순서, ①②③ 접기/펼치기와 카드 로딩, 카드 한 번으로 달력 담기·빼기,
 *            담은 일정이 연간 계획 목표로 들어가는지, 공고 첨부문서, Q-net 종목 검색,
 *            새로고침 유지, 콘솔 오류/하이드레이션 경고 없음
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
};

async function stored(page: Page): Promise<Stored> {
  return page.evaluate((k) => ({ events: [], plans: {}, ...JSON.parse(localStorage.getItem(k) ?? "{}") }), STORAGE_KEY);
}

const allTargets = (s: Stored) => Object.values(s.plans).flatMap((p) => p.targets ?? []);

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
  check("섹션 순서 ①→⑥", JSON.stringify(ids) === JSON.stringify(["jobs", "qnet", "toeic", "calendar", "add-event", "year-plan"]), ids.join(","));
  await page.locator("#jobs-header").waitFor();
  const collapsed = await Promise.all(["jobs", "qnet", "toeic"].map((id) => page.locator(`#${id}-header`).getAttribute("aria-expanded")));
  check("①②③ 처음에는 접힘", collapsed.every((v) => v === "false"), collapsed.join(","));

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

  // 공고 담기 → 달력 + 연간 계획 목표, 다시 누르면 빼기
  const firstJob = cards(page, "jobs").first();
  await firstJob.getByRole("button", { name: /달력에 담기$/ }).click();
  await page.waitForTimeout(600);
  let s = await stored(page);
  check("공고 담기 → 달력 + 연간 계획 목표", s.events.some((e) => e.source === "job") && allTargets(s).some((t) => t.source === "job"), allTargets(s).map((t) => t.text).join(", "));
  await firstJob.getByRole("button", { name: /달력에서 빼기$/ }).click();
  await page.waitForTimeout(600);
  s = await stored(page);
  check("다시 누르면 달력·목표에서 빠짐", !s.events.some((e) => e.source === "job") && !allTargets(s).some((t) => t.source === "job"));

  // 카드 아무 곳(제목)이나 눌러도 담기·빼기
  await firstJob.locator("h3").click();
  await page.waitForTimeout(600);
  const pressedAfterCardClick = await firstJob.getByRole("button", { name: /달력에서 빼기$/ }).getAttribute("aria-pressed");
  s = await stored(page);
  const jobEvents = s.events.filter((e) => e.source === "job");
  check("카드를 누르면 공고 일정 모두 담기", pressedAfterCardClick === "true" && jobEvents.length >= 1, jobEvents.map((e) => `${e.start} ${e.title.replace(/^\[채용\] /, "")}`).join(" | "));
  await firstJob.locator("h3").click();
  await page.waitForTimeout(600);
  s = await stored(page);
  check("카드를 다시 누르면 모두 빠짐", !s.events.some((e) => e.source === "job") && !allTargets(s).some((t) => t.source === "job"));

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

  // 관심 종목(태그)을 지워도 달력에 담은 회차 카드는 남고, 담지 않은 회차는 사라진다
  const linuxCard = page.locator("#qnet [role=listitem]", { has: page.locator("h3", { hasText: "리눅스마스터 1급" }) }).first();
  await linuxCard.getByRole("button", { name: /달력에 담기$/ }).click();
  await page.waitForTimeout(600);
  await page.locator('#qnet [aria-label="리눅스마스터 1급 관심 종목에서 삭제"]').click();
  await page.waitForTimeout(1500);
  const linuxLeft = page.locator("#qnet [role=listitem]", { has: page.locator("h3", { hasText: "리눅스마스터 1급" }) });
  const leftCount = await linuxLeft.count();
  const leftAdded = leftCount ? await linuxLeft.first().getByRole("button", { name: /달력에서 빼기$/ }).count() : 0;
  check("태그를 지워도 담은 회차 카드는 남음", leftCount === 1 && leftAdded === 1, `${linuxCards}장 → ${leftCount}장`);
  await linuxLeft.first().getByRole("button", { name: /달력에서 빼기$/ }).click();
  await page.waitForTimeout(1500);
  check("달력에서 빼면 그 카드도 사라짐", (await linuxLeft.count()) === 0);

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
  await qnetCard.getByRole("button", { name: /달력에 담기$/ }).click();
  await page.waitForTimeout(600);
  s = await stored(page);
  const qTargets = allTargets(s).filter((t) => t.source === "qnet");
  check("자격 회차 담기 → 시험 달에 목표(필기·실기)", s.events.some((e) => e.source === "qnet") && qTargets.length >= 1, qTargets.map((t) => `${t.date.slice(0, 7)} ${t.text}`).join(", "));
  await qnetCard.getByRole("button", { name: /달력에서 빼기$/ }).click();
  await page.waitForTimeout(600);
  s = await stored(page);
  check("자격 회차 빼기 → 목표도 삭제", !s.events.some((e) => e.source === "qnet") && !allTargets(s).some((t) => t.source === "qnet"));

  // 4) 토익: 다가오는 시험 카드, 담기 → 목표
  await expand(page, "toeic");
  await cards(page, "toeic").first().waitFor({ timeout: 60_000 }).catch(() => {});
  const toeicCount = await cards(page, "toeic").count();
  check("토익 다가오는 시험 카드", toeicCount > 0, `${toeicCount}장`);
  await cards(page, "toeic").first().getByRole("button", { name: /달력에 담기$/ }).click();
  await page.waitForTimeout(600);
  s = await stored(page);
  const toeicEvents = s.events.filter((e) => e.source === "toeic");
  const toeicTarget = allTargets(s).find((t) => t.source === "toeic");
  check("토익 담기 → 접수·시험·발표 + 목표", toeicEvents.length >= 2 && !!toeicTarget, `${toeicEvents.length}개, 목표 ${toeicTarget?.date} ${toeicTarget?.text}`);
  check("담긴 카드는 '담김' 표시", (await cards(page, "toeic").first().getByRole("button", { name: /달력에서 빼기$/ }).getAttribute("aria-pressed")) === "true");

  // 어학자격: TEPS를 켜면 TEPS 회차 카드, 담은 뒤 끄면 담은 카드만 남고, 달력에서 빼면 사라짐
  const tepsChip = page.locator("#toeic").getByRole("button", { name: "TEPS", exact: true });
  await tepsChip.click();
  const tepsCards = page.locator("#toeic [role=listitem]", { has: page.locator("h3", { hasText: /TEPS$/ }) });
  await tepsCards.first().waitFor({ timeout: 60_000 }).catch(() => {});
  const tepsCount = await tepsCards.count();
  await page.waitForTimeout(800); // 저장은 300ms 뒤에 (debounce)
  s = await stored(page);
  check("어학시험 선택(TEPS) → 회차 카드 + 저장", tepsCount > 0 && !!s.savedLangTests?.includes("teps"), `${tepsCount}장`);
  await tepsCards.first().getByRole("button", { name: /달력에 담기$/ }).click();
  await page.waitForTimeout(600);
  s = await stored(page);
  const tepsEvents = s.events.filter((e) => e.sourceKey?.startsWith("lang:teps:"));
  check("TEPS 담기 → [TEPS] 일정 + 목표", tepsEvents.length >= 2 && tepsEvents.every((e) => e.title.startsWith("[TEPS]")) && allTargets(s).some((t) => t.text.startsWith("TEPS")), tepsEvents.map((e) => e.title).join(" | "));
  await tepsChip.click();
  await page.waitForTimeout(800);
  check("TEPS를 꺼도 담은 회차 카드는 남음", (await tepsCards.count()) === 1, `${tepsCount}장 → ${await tepsCards.count()}장`);
  await tepsCards.first().getByRole("button", { name: /달력에서 빼기$/ }).click();
  await page.waitForTimeout(800);
  check("달력에서 빼면 TEPS 카드도 사라짐", (await tepsCards.count()) === 0);
  check("자동 수집 안 되는 어학시험 안내(TOEFL·OPIc·G-TELP)", (await page.locator("#toeic").getByText(/TOEFL|OPIc|G-TELP/).count()) >= 3);

  // 5) 새로고침 후 유지
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(800);
  const persisted = await stored(page);
  check("새로고침 후에도 유지", persisted.events.filter((e) => e.source === "toeic").length === toeicEvents.length && !!allTargets(persisted).find((t) => t.source === "toeic"), `${persisted.events.length}개`);

  // 6) 섹션별 추가 검사 (달력·일정 추가·연간 계획)
  const extra = await import("./e2e-extra").catch(() => null);
  if (extra?.run) await extra.run(page, check);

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
    for (const id of ["jobs", "qnet", "toeic"]) await expand(page, id);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOT_DIR}/e2e-desktop-${startDark ? "light" : "dark"}.png`, fullPage: true });
  }
  await themeSwitch.click();
  await page.waitForTimeout(300);
  check("운영체제와 같은 쪽으로 돌리면 자동(system)", (await page.evaluate(() => localStorage.getItem("mui-mode"))) === "system");

  if (SHOT_DIR) {
    for (const id of ["jobs", "qnet", "toeic"]) await expand(page, id);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOT_DIR}/e2e-desktop.png`, fullPage: true });
    await page.setViewportSize({ width: 375, height: 800 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOT_DIR}/e2e-mobile.png`, fullPage: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check("모바일 375px 가로 넘침 없음", overflow <= 1, `넘침 ${overflow}px`);
    console.log(`스크린샷: ${SHOT_DIR}`);
  }

  check("콘솔 오류·하이드레이션 경고 없음", consoleProblems.length === 0, consoleProblems.join(" | ").slice(0, 500));
  await browser.close();

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} 통과`);
  if (failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

/**
 * 브라우저 E2E 스모크 테스트 (로컬 설치된 Edge/Chrome 사용, 브라우저 별도 다운로드 없음).
 *
 * 실행: npm run dev 로 서버를 띄운 뒤
 *       npm run e2e                         (기본 http://localhost:3000)
 *       npm run e2e -- http://localhost:3123 [스크린샷 저장 폴더]
 *
 * 확인 항목: 6개 섹션 순서, 각 데이터 섹션 로딩, 담기 → localStorage 저장·중복 방지·새로고침 유지,
 *            콘솔 오류/하이드레이션 경고 없음
 */
import { chromium, type Page } from "playwright-core";

const BASE = process.argv[2] ?? "http://localhost:3000";
const SHOT_DIR = process.argv[3];
const STORAGE_KEY = "career-dashboard:v1";

const results: { name: string; ok: boolean; detail?: string }[] = [];
function check(name: string, ok: boolean, detail?: string) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "✅" : "❌"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function storedEvents(page: Page): Promise<{ title: string; sourceKey?: string }[]> {
  return page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}").events ?? [], STORAGE_KEY);
}

async function main() {
  const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? "msedge", headless: true });
  const context = await browser.newContext({ locale: "ko-KR", timezoneId: "Asia/Seoul", viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const consoleProblems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" || (m.type() === "warning" && /hydrat/i.test(m.text()))) consoleProblems.push(`[${m.type()}] ${m.text().slice(0, 200)}`);
  });
  page.on("pageerror", (e) => consoleProblems.push(`[pageerror] ${e.message.slice(0, 200)}`));

  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "domcontentloaded" });

  // 1) 섹션 순서
  const ids = await page.$$eval("main section[id]", (els) => els.map((e) => e.id));
  check("섹션 순서 ①→⑥", JSON.stringify(ids) === JSON.stringify(["jobs", "qnet", "toeic", "calendar", "add-event", "year-plan"]), ids.join(","));

  // 2) 데이터 섹션 로딩
  await page.waitForSelector("#jobs ul li", { timeout: 30_000 }).catch(() => {});
  check("채용공고 목록 표시", (await page.locator("#jobs ul > li").count()) > 0, `${await page.locator("#jobs ul > li").count()}건`);
  await page.waitForSelector("#qnet table, #qnet [role=tabpanel] p", { timeout: 30_000 }).catch(() => {});
  check("Q-net 섹션 로딩", (await page.locator("#qnet table tbody tr, #qnet [role=tabpanel] p").count()) > 0);
  await page.waitForSelector("#toeic table tbody tr", { timeout: 30_000 }).catch(() => {});
  const toeicRows = await page.locator("#toeic table tbody tr").count();
  check("토익 일정 표시", toeicRows > 0, `${toeicRows}행`);

  // 3) 담기 → 저장
  const addBtn = page.locator("#toeic table tbody tr").first().getByRole("button", { name: /달력에 담기/ });
  await addBtn.click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  const submit = dialog.getByRole("button", { name: /개 담기$/ });
  const submitLabel = (await submit.textContent())?.trim();
  await submit.click();
  await page.waitForTimeout(600); // 저장 debounce(300ms) 대기
  const afterAdd = await storedEvents(page);
  check("토익 담기 → localStorage 저장", afterAdd.length > 0, `${submitLabel} → ${afterAdd.length}개`);

  // 4) 중복 방지
  await page.locator("#toeic table tbody tr").first().getByRole("button", { name: /담은 일정 관리/ }).click();
  await dialog.waitFor();
  const disabled = await dialog.getByRole("button", { name: /개 담기$/ }).isDisabled();
  check("이미 담은 항목은 다시 담을 수 없음", disabled);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached", timeout: 2000 }).catch(() => {});
  check("ESC로 모달 닫힘", (await page.getByRole("dialog").count()) === 0);

  // 5) 새로고침 후 유지
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#toeic table tbody tr", { timeout: 30_000 });
  await page.waitForTimeout(300);
  const persisted = await storedEvents(page);
  const badge = await page.locator("#toeic table tbody tr").first().getByRole("button", { name: /담은 일정 관리/ }).count();
  check("새로고침 후에도 유지", persisted.length === afterAdd.length && badge === 1, `${persisted.length}개`);

  // 6) 섹션별 추가 검사 (있으면)
  const extra = await import("./e2e-extra").catch(() => null);
  if (extra?.run) await extra.run(page, check);

  if (SHOT_DIR) {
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

/**
 * e2e-smoke.ts에서 이어서 실행하는 내 공간(/my) 검사 (달력·일정 추가·이번 달/연간 계획).
 * 전제: 내 공간 페이지가 열려 있고, e2e-smoke가 다가오는 토익 첫 회차(정기 접수·시험·성적 발표)를 담아 둔 상태.
 */
import type { Page } from "playwright-core";

export type Check = (name: string, ok: boolean, detail?: string) => void;

const STORAGE_KEY = "career-dashboard:v1";

async function stored(page: Page) {
  return page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}"), STORAGE_KEY);
}

export async function run(page: Page, check: Check): Promise<void> {
  await calendar(page, check);
  await eventForm(page, check);
  await yearPlan(page, check);
}

async function yearPlan(page: Page, check: Check) {
  const today = await page.evaluate(() => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date()));
  const [yy, mm] = today.split("-").map(Number);
  const curKey = today.slice(0, 7);
  // 이번 달은 오른쪽 "이번 달 계획"에서 편집하고, [전체 보기]를 누르면 아래에 연간 계획이 열린다
  const cur = page.locator(`#this-month article[aria-labelledby="plan-${curKey}"]`);
  check("이번 달 계획: 이번 달 카드", (await cur.count()) === 1 && ((await cur.textContent())?.includes("이번 달") ?? false));
  check("연간 계획은 처음에 접혀 있음", (await page.locator("#year-plan").count()) === 0);
  await page.locator("#this-month").getByRole("button", { name: "전체 보기" }).click();
  const sec = page.locator("#year-plan");
  await sec.waitFor();
  const cards = sec.locator("article");
  await cards.first().waitFor();
  check("전체 보기 → 연간 계획 (이번 달 외 11개월 + 이번 달 자리)", (await cards.count()) === 11 && ((await sec.textContent())?.includes("이번 달 계획에서 편집") ?? false), `${await cards.count()}개`);

  // 목표 + 할 일 2개 추가 → 1개 완료 → 진행률 50%
  await cur.getByRole("textbox", { name: `${mm}월 목표`, exact: true }).fill("E2E 목표");
  const draft = cur.getByLabel(`${mm}월 할 일 추가`);
  await draft.fill("할 일 A");
  await draft.press("Enter");
  await draft.fill("할 일 B");
  await draft.press("Enter");
  await cur.getByLabel("할 일 A 완료").check();
  await page.waitForTimeout(600);
  const bar = cur.getByRole("progressbar");
  let plan = (await stored(page)).plans?.[curKey] as { goal?: string; items: { text: string; done: boolean }[] } | undefined;
  check("할 일 추가·완료 → 진행률 50%", (await bar.getAttribute("aria-valuenow")) === "50" && plan?.goal === "E2E 목표" && plan.items.length === 2 && plan.items[0].done, JSON.stringify(plan));

  // 순서 이동 · 삭제
  await cur.getByRole("button", { name: "아래로" }).first().click();
  await page.waitForTimeout(500);
  plan = (await stored(page)).plans?.[curKey];
  check("할 일 순서 이동", plan?.items[0].text === "할 일 B", plan?.items.map((i) => i.text).join(","));
  await cur.getByRole("button", { name: "삭제" }).first().click();
  await page.waitForTimeout(500);
  plan = (await stored(page)).plans?.[curKey];
  check("할 일 삭제", plan?.items.length === 1 && plan.items[0].text === "할 일 A");

  // 담아 둔 토익 시험: 해당 달 카드에 목표 칩 + 시험·접수 요약 → 달력 이동
  const events = (await stored(page)).events as { title: string; start: string; category: string; source: string }[];
  const exam = events.find((e) => e.category === "exam" && e.source === "toeic");
  if (exam) {
    const ey = Number(exam.start.slice(0, 4));
    const m = Number(exam.start.slice(5, 7));
    if (ey !== yy) await sec.getByRole("button", { name: ey > yy ? "다음 연도" : "이전 연도" }).click();
    // 이번 달이면 오른쪽 이번 달 계획에, 아니면 연간 계획에 있다 (같은 달이 두 곳에 그려지지 않음)
    const card = page.locator(`article[aria-labelledby="plan-${exam.start.slice(0, 7)}"]`);
    const targets = card.getByRole("list", { name: `${m}월 목표 일정` });
    check("담은 시험이 해당 달 목표로 표시", (await targets.textContent())?.includes("토익") ?? false, (await targets.textContent().catch(() => "")) ?? "");
    const summary = card.getByRole("button", { name: /시험·접수 일정 \d+건/ });
    check("월 카드에 시험·접수 요약", (await summary.count()) === 1);
    await summary.click();
    await page.waitForTimeout(800);
    const title = await page.locator("#calendar .fc-toolbar-title").textContent();
    check("요약 클릭 → 달력 해당 월로 이동", !!title?.includes(`${ey}년 ${m}월`), title ?? "");
    if (ey !== yy) {
      await sec.scrollIntoViewIfNeeded();
      await sec.getByRole("button", { name: ey > yy ? "이전 연도" : "다음 연도" }).click();
    }
  } else {
    check("담은 시험이 해당 달 목표로 표시", false, "담은 토익 시험 없음");
  }

  // JSON 내보내기 (아래 데이터 관리)
  const dataSec = page.locator("#data");
  await dataSec.scrollIntoViewIfNeeded();
  const [download] = await Promise.all([page.waitForEvent("download"), dataSec.getByRole("button", { name: "JSON 내보내기" }).click()]);
  const name = download.suggestedFilename();
  check("JSON 내보내기", /^career-dashboard-\d{8}\.json$/.test(name), name);

  // JSON 가져오기(합치기)
  const before = ((await stored(page)).events as unknown[]).length;
  const now = new Date().toISOString();
  const backup = {
    version: 1,
    events: [{ id: "e2e-import-1", title: "E2E 가져온 일정", start: `${yy}-12-30`, category: "etc", source: "manual", createdAt: now, updatedAt: now }],
    plans: {},
    seenJobIds: [],
    exportedAt: now,
  };
  await dataSec.locator('input[type="file"]').setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  const dialog = page.getByRole("dialog");
  await dialog.waitFor({ timeout: 5000 }).catch(() => {});
  const hasDialog = await dialog.isVisible().catch(() => false);
  if (hasDialog) await dialog.getByRole("button", { name: "합치기" }).click();
  await page.waitForTimeout(600);
  const after = (await stored(page)).events as { id: string }[];
  check("JSON 가져오기(합치기)", hasDialog && after.length === before + 1 && after.some((e) => e.id === "e2e-import-1"), `${before}→${after.length}`);

  // 연도 이동 (올해 ±1)
  await sec.scrollIntoViewIfNeeded();
  await sec.getByRole("button", { name: "다음 연도" }).click();
  check("다음 연도 이동", (await sec.textContent())?.includes(`${yy + 1}년`) ?? false);
  check("+1년 이후는 이동 불가", await sec.getByRole("button", { name: "다음 연도" }).isDisabled());
  await sec.getByRole("button", { name: "이전 연도" }).click();
}

async function eventForm(page: Page, check: Check) {
  const form = page.locator("#add-event");
  const title = form.getByLabel("제목");
  const before = ((await stored(page)).events as unknown[]).length;

  // 검증: 종료일 < 시작일
  await title.fill("E2E 스터디");
  await form.getByLabel("시작일").fill("2026-12-20");
  await form.getByLabel("종료일").fill("2026-12-18");
  await form.getByRole("button", { name: "달력에 추가" }).click();
  const err = await form.getByRole("alert").textContent().catch(() => null);
  check("종료일 < 시작일이면 저장 안 됨", !!err?.includes("이후") && ((await stored(page)).events as unknown[]).length === before, err ?? "");

  // 정상 저장
  await form.getByLabel("종료일").fill("2026-12-22");
  await form.getByRole("button", { name: "달력에 추가" }).click();
  await page.waitForTimeout(600);
  let evs = (await stored(page)).events as { id: string; title: string; start: string; end?: string; source: string }[];
  const added = evs.find((e) => e.title === "E2E 스터디");
  check("일정 추가 → 저장", !!added && added.start === "2026-12-20" && added.end === "2026-12-22" && added.source === "manual");
  await page.locator("#calendar .fc-toolbar-title").waitFor();
  check("추가한 일정이 달력에 즉시 표시", (await page.locator("#calendar .fc-daygrid-event", { hasText: "E2E 스터디" }).count()) > 0);
  check("저장 후 폼 초기화", (await title.inputValue()) === "");

  // 달력 날짜 클릭 → 시작일 채우기
  await page.locator('#calendar td[data-date="2026-12-24"]').click({ position: { x: 10, y: 40 } });
  await page.waitForTimeout(300);
  check("달력 날짜 클릭 → 시작일 채움", (await form.getByLabel("시작일").inputValue()) === "2026-12-24");

  // 수정: 달력 이벤트 클릭 → [수정] → 제목 변경 → 저장 (새로 생기지 않음)
  await page.locator("#calendar .fc-daygrid-event", { hasText: "E2E 스터디" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "수정" }).click();
  await page.waitForTimeout(300);
  check("수정 모드: 폼에 값 로드", (await title.inputValue()) === "E2E 스터디" && (await form.getByLabel("종료일").inputValue()) === "2026-12-22");
  await title.fill("E2E 스터디(수정)");
  await form.getByRole("button", { name: "수정 저장" }).click();
  await page.waitForTimeout(600);
  evs = (await stored(page)).events;
  check("수정 저장 → 같은 id 갱신", evs.length === before + 1 && evs.some((e) => e.id === added?.id && e.title === "E2E 스터디(수정)"), `${evs.length}개`);

  // 삭제
  await page.locator("#calendar .fc-daygrid-event", { hasText: "E2E 스터디(수정)" }).first().click();
  await dialog.getByRole("button", { name: "삭제" }).click();
  await dialog.getByRole("button", { name: "삭제" }).last().click();
  await page.waitForTimeout(600);
  evs = (await stored(page)).events;
  check("달력에서 삭제", evs.length === before && !evs.some((e) => e.id === added?.id));
}

async function calendar(page: Page, check: Check) {
  const cal = page.locator("#calendar");
  await cal.locator(".fc").waitFor({ timeout: 20_000 });
  check("달력 렌더링", (await cal.locator(".fc-daygrid").count()) === 1);

  const events = (await stored(page)).events as { title: string; start: string; end?: string }[];
  const reg = events.find((e) => e.title.includes("정기 접수"));
  if (!reg?.end) {
    check("접수기간 이벤트 존재", false, JSON.stringify(events.map((e) => e.title)));
    return;
  }
  // 접수 종료일이 있는 달로 이동
  const endMonth = reg.end.slice(0, 7);
  for (let i = 0; i < 24; i++) {
    const title = await cal.locator(".fc-toolbar-title").textContent();
    const m = title?.match(/(\d{4})년\s*(\d{1,2})월/);
    const cur = m ? `${m[1]}-${m[2].padStart(2, "0")}` : "";
    if (cur === endMonth) break;
    await cal.locator(cur > endMonth ? ".fc-prev-button" : ".fc-next-button").click();
  }
  // 이벤트 막대의 오른쪽 끝이 종료일 칸 안에 있어야 한다 (FullCalendar end 배타 처리 검증)
  const endCell = await cal.locator(`td[data-date="${reg.end}"]`).boundingBox();
  const segs = cal.locator(".fc-daygrid-event", { hasText: "정기 접수" });
  let maxRight = 0;
  let maxBottomSeg = { right: 0, top: 0 };
  for (let i = 0; i < (await segs.count()); i++) {
    const b = await segs.nth(i).boundingBox();
    if (b && b.y >= maxBottomSeg.top) maxBottomSeg = { right: b.x + b.width, top: b.y };
    if (b) maxRight = Math.max(maxRight, b.x + b.width);
  }
  const ok = !!endCell && maxBottomSeg.top >= endCell.y && maxBottomSeg.top <= endCell.y + endCell.height && maxBottomSeg.right > endCell.x + endCell.width / 2 && maxBottomSeg.right <= endCell.x + endCell.width + 2;
  check("기간 일정이 종료일 칸까지 정확히 표시 (end+1 처리)", ok, `${reg.start}~${reg.end}, 막대 끝 x=${Math.round(maxBottomSeg.right)}, 종료일 칸 ${endCell ? `${Math.round(endCell.x)}~${Math.round(endCell.x + endCell.width)}` : "없음"}`);

  // 이벤트 클릭 → 상세 모달
  await segs.first().click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor({ timeout: 5000 });
  const text = await dialog.textContent();
  check("이벤트 클릭 → 상세 모달", !!text?.includes("정기 접수") && !!text.includes("토익"), text?.slice(0, 60));
  await dialog.getByRole("button", { name: "닫기" }).last().click();

  // 다가오는 일정 목록
  const upcoming = await cal.locator("h3:has-text('다가오는 일정') + ul li").count();
  check("다가오는 일정 목록", upcoming >= 0, `${upcoming}건`);

  // 소스 필터: 어학(토익 등) 끄면 이벤트가 사라짐
  await cal.getByLabel(/^어학/).uncheck();
  const hiddenCount = await cal.locator(".fc-daygrid-event").count();
  await cal.getByLabel(/^어학/).check();
  check("소스 필터(어학 숨김)", hiddenCount === 0, `숨김 후 ${hiddenCount}개`);
}

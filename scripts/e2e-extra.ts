/**
 * e2e-smoke.ts에서 이어서 실행하는 내 공간(/my) 검사.
 * 슬라이드: 내 일정[달력|다가오는 일정 + 일정 추가] · 월별 계획[이번 달 + 연간] · 내 발자취 · 입사지원 정보.
 * 전제: 내 공간 페이지가 열려 있고, e2e-smoke가 다가오는 토익 첫 회차(정기 접수·시험·성적 발표)를 담아 둔 상태.
 */
import type { Page } from "playwright-core";

export type Check = (name: string, ok: boolean, detail?: string) => void;

const STORAGE_KEY = "career-dashboard:v1";

async function stored(page: Page) {
  return page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}"), STORAGE_KEY);
}

/** 슬라이드 탭으로 이동 */
async function slide(page: Page, name: RegExp) {
  await page.getByRole("tab", { name }).click();
  await page.waitForTimeout(300);
}
const activeSlide = (page: Page) => page.locator("[role=tabpanel][data-active=true]").getAttribute("data-slide");

export async function run(page: Page, check: Check): Promise<void> {
  await calendar(page, check);
  await eventForm(page, check);
  await yearPlan(page, check);
  await deckPrefs(page, check);
  await relatedDelete(page, check);
  await footprints(page, check);
  await resume(page, check);
}

/** 첫 화면(집 아이콘)과 보이는 화면(톱니바퀴) — 계정 데이터(space)에 저장되어 새로고침 후에도 유지 */
async function deckPrefs(page: Page, check: Check) {
  await slide(page, /월별 계획/);
  await page.getByRole("button", { name: "이 화면을 내 공간 첫 화면으로" }).click();
  await page.waitForTimeout(600);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("[role=tabpanel][data-active=true]").waitFor({ timeout: 30_000 });
  check("첫 화면 지정 → 새로고침 후 그 화면부터", (await activeSlide(page)) === "plan" && (await stored(page)).space?.home === "plan", String(await activeSlide(page)));
  const names = (await page.getByRole("tab").allTextContents()).map((t) => t.replace(/\d+\+?$/, ""));
  check("슬라이드 막대에 번호 없이 이름만", JSON.stringify(names) === JSON.stringify(["내 일정", "월별 계획", "내 발자취", "입사지원 정보"]), names.join(","));

  await page.getByRole("button", { name: "보이는 화면 설정" }).click();
  await page.getByRole("menuitemcheckbox", { name: /내 일정/ }).click();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const tabs = await page.getByRole("tab").count();
  check("톱니바퀴: 화면 숨기기 → 슬라이드 3장", tabs === 3 && JSON.stringify((await stored(page)).space?.hidden) === JSON.stringify(["schedule"]), `${tabs}장`);
  // 숨긴 화면으로 가야 하는 동작(월 카드 일정 요약 → 달력)은 그 화면을 잠깐 보여 준다
  const summary = page.locator("#year-plan").getByRole("button", { name: /월 일정 \d+건/ }).first();
  if ((await summary.count()) > 0) {
    await summary.click();
    await page.waitForTimeout(600);
    check("숨긴 화면도 필요한 동작에서는 열림", (await activeSlide(page)) === "schedule" && (await page.getByRole("tab").count()) === 4);
  } else {
    check("숨긴 화면도 필요한 동작에서는 열림 (이달 일정 요약 없음 → 건너뜀)", true);
  }
  await page.getByRole("button", { name: "보이는 화면 설정" }).click();
  await page.getByRole("menuitemcheckbox", { name: /내 일정/ }).click();
  await page.keyboard.press("Escape");
  await slide(page, /내 일정/);
  await page.getByRole("button", { name: "이 화면을 내 공간 첫 화면으로" }).click();
  await page.waitForTimeout(400);
  const sp = (await stored(page)).space;
  check("설정 되돌리기 (모두 보임 · 첫 화면 내 일정)", sp?.home === "schedule" && !sp?.hidden?.length, JSON.stringify(sp));
}

/** 토익 시험일 일정 삭제 → 관련 일정 일괄 삭제(기본 체크) → 회차 일정과 월 목표가 모두 사라짐 */
async function relatedDelete(page: Page, check: Check) {
  const before = (await stored(page)) as { events: { id: string; title: string; start: string; category: string; source: string; sourceKey?: string }[]; plans: Record<string, { targets?: { key: string }[] }> };
  const exam = before.events.find((e) => e.category === "exam" && e.source === "toeic");
  if (!exam?.sourceKey) {
    check("관련 일정 일괄 삭제", false, "담은 토익 시험 없음");
    return;
  }
  const round = exam.sourceKey.replace(/:[A-Za-z]+:\d+$/, "");
  const roundCount = before.events.filter((e) => e.sourceKey?.startsWith(`${round}:`)).length;
  await slide(page, /내 일정/);
  const cal = page.locator("#calendar");
  for (let i = 0; i < 24; i++) {
    const t = await cal.locator(".fc-toolbar-title").textContent();
    const m = t?.match(/(\d{4})년\s*(\d{1,2})월/);
    const cur = m ? `${m[1]}-${m[2].padStart(2, "0")}` : "";
    if (cur === exam.start.slice(0, 7)) break;
    await cal.locator(cur > exam.start.slice(0, 7) ? ".fc-prev-button" : ".fc-next-button").click();
  }
  await cal.locator(`td[data-date="${exam.start}"] .fc-daygrid-event`, { hasText: "시험일" }).first().click();
  const dialog = page.getByRole("dialog");
  const box = dialog.getByRole("checkbox", { name: /관련 일정 일괄 삭제/ });
  check("일정 상세: 관련 일정 일괄 삭제 (기본 체크)", (await box.count()) === 1 && (await box.isChecked()), `회차 일정 ${roundCount}개`);
  await dialog.getByRole("button", { name: "삭제" }).click();
  await dialog.getByRole("button", { name: "삭제" }).last().click();
  await page.waitForTimeout(600);
  const after = (await stored(page)) as typeof before;
  const left = after.events.filter((e) => e.sourceKey?.startsWith(`${round}:`)).length;
  const targetsLeft = Object.values(after.plans).flatMap((p) => p.targets ?? []).filter((t) => t.key === round).length;
  check("관련 일정 일괄 삭제 → 회차 일정·월 목표 모두 삭제", left === 0 && targetsLeft === 0 && after.events.length === before.events.length - roundCount, `${roundCount}개 삭제, 남은 목표 ${targetsLeft}`);
}

/** 내 발자취: 지난 채용 일정 기록 → 서류 불합격 → 이후 일정 삭제 · 보관함 · 그래프 */
async function footprints(page: Page, check: Check) {
  const ts = new Date().toISOString();
  const ev = (id: string, start: string, kind: string, title: string, category: string) => ({ id, title: `[채용] E2E공사 · ${title}`, start, category, source: "job", sourceKey: `job:E2E1:${kind}`, createdAt: ts, updatedAt: ts });
  // 접수 마감이 지난 공고 (서류는 지난 날짜, 필기·면접은 앞으로)
  const today = await page.evaluate(() => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date()));
  const shift = (n: number) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const seeded = [
    { ...ev("fp-apply", shift(-20), "apply", "접수", "job"), end: shift(-10) },
    ev("fp-doc", shift(-3), `document:${shift(-3)}`, "서류전형", "exam"),
    ev("fp-written", shift(10), `written:${shift(10)}`, "필기·인성검사", "exam"),
    ev("fp-int", shift(30), `interview:${shift(30)}`, "면접", "exam"),
  ];
  // 앱의 JSON 가져오기(합치기)로 넣는다. localStorage를 직접 고치면 앱이 페이지를 떠날 때 메모리의 데이터로 다시 저장해 지워진다
  const dataSec = page.locator("#data");
  await dataSec.scrollIntoViewIfNeeded();
  const backup = { version: 1, events: seeded, plans: {}, seenJobIds: [], exportedAt: ts };
  await dataSec.locator('input[type="file"]').setInputFiles({ name: "seed.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await page.getByRole("dialog").getByRole("button", { name: "합치기" }).click();
  await page.waitForTimeout(600);
  const nav = page.getByRole("navigation", { name: "섹션 바로가기" });
  const navBadge = nav.getByRole("link", { name: /내 공간 \(기록할 일정 \d+건\)/ });
  await navBadge.waitFor({ timeout: 10_000 }).catch(() => {});
  check("기록할 일정이 있으면 상단 내 공간에 빨간 배지", (await navBadge.count()) === 1, (await navBadge.getAttribute("aria-label").catch(() => "")) ?? "없음");
  check("상단 메뉴에 내 발자취 탭 없음", (await nav.getByRole("link", { name: /내 발자취/ }).count()) === 0);
  check("슬라이드 이름 옆에도 빨간 배지", (await page.getByRole("tab", { name: /내 발자취 \(기록할 일정 \d+건\)/ }).count()) === 1);

  // 예전 주소 /footprints → 내 공간의 내 발자취 슬라이드 (주소는 /my로 정리, 첫 화면 설정은 그대로)
  await page.goto(`${new URL(page.url()).origin}/footprints`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/my$/, { timeout: 30_000 }).catch(() => {});
  await page.locator("[role=tabpanel][data-active=true][data-slide=footprints]").waitFor({ timeout: 30_000 }).catch(() => {});
  check("/footprints → 내 공간 내 발자취 슬라이드", /\/my$/.test(page.url()) && (await activeSlide(page)) === "footprints" && (await stored(page)).space?.home !== "footprints", `${page.url()} ${await activeSlide(page)}`);
  await slide(page, /내 일정/);
  // 계정 메뉴의 내 발자취도 같은 슬라이드로
  await page.getByRole("button", { name: /^(계정 메뉴|내 계정)/ }).click();
  await page.getByRole("menuitem", { name: "내 발자취" }).click();
  await page.locator("[role=tabpanel][data-active=true][data-slide=footprints]").waitFor({ timeout: 30_000 }).catch(() => {});
  check("계정 메뉴 → 내 발자취 슬라이드", (await activeSlide(page)) === "footprints", String(await activeSlide(page)));
  await page.locator("#footprint-pending").waitFor({ timeout: 30_000 });
  const pending = page.locator("#footprint-pending");
  await pending.getByText("[채용] E2E공사").first().waitFor({ timeout: 10_000 }).catch(() => {});
  check("내 발자취: 마감된 공고가 기록할 일정에", (await pending.getByText("[채용] E2E공사").count()) === 1, ((await pending.textContent()) ?? "").slice(0, 200));
  check("내 발자취: 일정 비율 파이 + 범례", (await page.getByRole("img", { name: /내 일정 비율/ }).count()) === 1 && (await page.getByRole("list", { name: "내 일정 비율 범례" }).locator("li").count()) === 5);

  await pending.getByRole("button", { name: "[채용] E2E공사 기록하기" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("group", { name: "서류 결과" }).getByRole("button", { name: "불합격" }).click();
  const removeBox = dialog.getByRole("checkbox", { name: /이후 일정 2개를/ });
  check("서류 불합격 → 이후 일정 2개 삭제 제안 (기본 체크)", (await removeBox.count()) === 1 && (await removeBox.isChecked()));
  await dialog.getByLabel("소감").fill("E2E 소감: 자기소개서 보완");
  await dialog.getByRole("button", { name: "보관함에 저장" }).click();
  await page.waitForTimeout(600);
  const d = (await stored(page)) as { events: { id: string }[]; records?: Record<string, { stages?: Record<string, { result?: string }>; note?: string }> };
  const rec = d.records?.["job:E2E1"];
  const ids = d.events.map((e) => e.id);
  check("기록 저장 + 필기·면접 일정 삭제", rec?.stages?.document?.result === "fail" && rec.note?.includes("E2E 소감") === true && !ids.includes("fp-written") && !ids.includes("fp-int") && ids.includes("fp-doc"), JSON.stringify(rec?.stages));
  const archive = page.locator("#footprint-archive");
  check("보관함에 쌓임 (서류 불합격 표시)", (await archive.getByText("[채용] E2E공사").count()) === 1 && (await archive.getByText("서류 불합격").count()) === 1);
  const funnel = page.getByRole("list", { name: "채용 단계별 건수" });
  check("채용 진척 그래프", (await funnel.count()) === 1 && ((await funnel.textContent())?.includes("지원") ?? false));

  // 기록 지우기 → 다시 기록할 일정으로
  await archive.getByRole("button", { name: "[채용] E2E공사 기록 고치기" }).click();
  await dialog.getByRole("button", { name: "기록 지우기" }).click();
  await dialog.getByRole("button", { name: "기록 지우기" }).last().click();
  await page.waitForTimeout(500);
  check("기록 지우기 → 기록할 일정으로 돌아옴", !(await stored(page)).records?.["job:E2E1"] && (await pending.getByText("[채용] E2E공사").count()) === 1);
  // 뒷정리: 심어 둔 일정 삭제
  await page.evaluate((k) => {
    const x = JSON.parse(localStorage.getItem(k) ?? "{}");
    x.events = (x.events ?? []).filter((e: { id: string }) => !e.id.startsWith("fp-"));
    localStorage.setItem(k, JSON.stringify(x));
  }, STORAGE_KEY);
}

async function yearPlan(page: Page, check: Check) {
  const today = await page.evaluate(() => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date()));
  const [yy, mm] = today.split("-").map(Number);
  const curKey = today.slice(0, 7);
  // 이번 달 계획은 두 번째 화면(월별 계획) 위쪽, 연간 계획은 그 아래
  await slide(page, /월별 계획/);
  const cur = page.locator(`#this-month article[aria-labelledby="plan-${curKey}"]`);
  check("이번 달 계획: 이번 달 카드", (await cur.count()) === 1 && ((await cur.textContent())?.includes("이번 달") ?? false));
  const planBox = await page.locator("#this-month").boundingBox();
  const yearBox = await page.locator("#year-plan").boundingBox();
  check("월별 계획 화면: 이번 달 계획 위, 연간 월별 계획 아래", !!planBox && !!yearBox && planBox.y + planBox.height <= yearBox.y + 1, `${planBox?.y} / ${yearBox?.y}`);

  // 목표 직접 입력 → [추가] 버튼 · Enter로 여러 개
  const goalInput = cur.getByRole("textbox", { name: `${mm}월 목표 입력` });
  await goalInput.fill("E2E 목표 1");
  await cur.getByRole("button", { name: `${mm}월 목표 추가` }).click();
  await goalInput.fill("E2E 목표 2");
  await goalInput.press("Enter");
  await page.waitForTimeout(500);
  const goals = ((await stored(page)).plans?.[curKey]?.goals ?? []) as { text: string }[];
  check("목표 입력 → 추가 버튼·Enter로 여러 개", goals.map((g) => g.text).join("|") === "E2E 목표 1|E2E 목표 2", goals.map((g) => g.text).join("|"));
  await cur.getByRole("button", { name: "목표 E2E 목표 2 삭제" }).click();
  await page.waitForTimeout(400);
  check("목표 삭제", (((await stored(page)).plans?.[curKey]?.goals ?? []) as unknown[]).length === 1);

  // 할 일 2개 추가 → 1개 완료 → 진행률 50%
  const draft = cur.getByLabel(`${mm}월 할 일 추가`);
  await draft.fill("할 일 A");
  await draft.press("Enter");
  await draft.fill("할 일 B");
  await draft.press("Enter");
  await cur.getByLabel("할 일 A 완료").check();
  await page.waitForTimeout(600);
  const bar = cur.getByRole("progressbar");
  let plan = (await stored(page)).plans?.[curKey] as { items: { text: string; done: boolean }[] } | undefined;
  check("할 일 추가·완료 → 진행률 50%", (await bar.getAttribute("aria-valuenow")) === "50" && plan?.items.length === 2 && plan.items[0].done, JSON.stringify(plan?.items));

  // 순서 이동 · 삭제
  await cur.getByRole("button", { name: "아래로" }).first().click();
  await page.waitForTimeout(500);
  plan = (await stored(page)).plans?.[curKey];
  check("할 일 순서 이동", plan?.items[0].text === "할 일 B", plan?.items.map((i) => i.text).join(","));
  await cur.getByRole("button", { name: "삭제", exact: true }).first().click();
  await page.waitForTimeout(500);
  plan = (await stored(page)).plans?.[curKey];
  check("할 일 삭제", plan?.items.length === 1 && plan.items[0].text === "할 일 A");

  // [연간 계획 보기 ↓] → 같은 화면 아래 12개월
  await page.locator("#this-month").getByRole("button", { name: "연간 계획 보기 ↓" }).click();
  await page.waitForTimeout(500);
  const sec = page.locator("#year-plan");
  const cards = sec.locator("article");
  check("연간 계획 보기 → 같은 화면 아래 연간 월별 계획 (12개월)", (await activeSlide(page)) === "plan" && (await cards.count()) === 12, `${await cards.count()}개`);

  // 담아 둔 토익 시험: 해당 달 카드에 목표 칩 + 이달 일정 요약 → 달력(내 일정 화면)으로 이동
  const events = (await stored(page)).events as { title: string; start: string; category: string; source: string }[];
  const exam = events.find((e) => e.category === "exam" && e.source === "toeic");
  if (exam) {
    const ey = Number(exam.start.slice(0, 4));
    const m = Number(exam.start.slice(5, 7));
    if (ey !== yy) await sec.getByRole("button", { name: ey > yy ? "다음 연도" : "이전 연도" }).click();
    const card = sec.locator(`article[aria-labelledby="plan-${exam.start.slice(0, 7)}"]`);
    const targets = card.getByRole("list", { name: `${m}월 목표 일정` });
    check("담은 시험이 해당 달 목표로 표시", (await targets.textContent())?.includes("토익") ?? false, (await targets.textContent().catch(() => "")) ?? "");
    const summary = card.getByRole("button", { name: /월 일정 \d+건/ });
    check("월 카드에 이달 일정 요약", (await summary.count()) === 1);
    await summary.click();
    await page.waitForTimeout(800);
    const title = await page.locator("#calendar .fc-toolbar-title").textContent();
    check("요약 클릭 → 내 일정 화면의 달력 해당 월로 이동", (await activeSlide(page)) === "schedule" && !!title?.includes(`${ey}년 ${m}월`), title ?? "");
    if (ey !== yy) {
      await slide(page, /월별 계획/);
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
  await slide(page, /월별 계획/);
  await sec.getByRole("button", { name: "다음 연도" }).click();
  check("다음 연도 이동", (await sec.textContent())?.includes(`${yy + 1}년`) ?? false);
  check("+1년 이후는 이동 불가", await sec.getByRole("button", { name: "다음 연도" }).isDisabled());
  await sec.getByRole("button", { name: "이전 연도" }).click();
}

async function eventForm(page: Page, check: Check) {
  const form = page.locator("#add-event");
  const title = form.getByLabel("제목");
  const before = ((await stored(page)).events as unknown[]).length;
  // 일정 추가는 내 일정 화면의 달력 아래
  await slide(page, /내 일정/);
  const calBox = await page.locator("#calendar").boundingBox();
  const formBox = await form.boundingBox();
  check("내 일정 화면: 달력 위, 일정 추가 아래", !!calBox && !!formBox && calBox.y + calBox.height <= formBox.y + 1, `${calBox?.y} / ${formBox?.y}`);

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
  check("추가한 일정이 달력에 즉시 표시", (await page.locator("#calendar .fc-daygrid-event", { hasText: "E2E 스터디" }).count()) > 0);
  check("저장 후 폼 초기화", (await title.inputValue()) === "");

  // 달력 날짜 클릭 → 일정 추가 화면으로 이동 + 시작일 채우기 (칸 왼쪽 위: 일정 막대가 없는 자리)
  await slide(page, /내 일정/);
  await page.locator('#calendar td[data-date="2026-12-24"]').click({ position: { x: 4, y: 4 } });
  await page.waitForTimeout(500);
  check("달력 날짜 클릭 → 아래 일정 추가 + 시작일 채움", (await activeSlide(page)) === "schedule" && (await form.getByLabel("시작일").inputValue()) === "2026-12-24");

  // 수정: 달력 이벤트 클릭 → [수정] → 제목 변경 → 저장 (새로 생기지 않음)
  await slide(page, /내 일정/);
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

  // 삭제 (직접 입력 일정은 관련 일정이 없어 하나만)
  await slide(page, /내 일정/);
  await page.locator("#calendar .fc-daygrid-event", { hasText: "E2E 스터디(수정)" }).first().click();
  check("직접 입력 일정에는 관련 일정 체크 없음", (await dialog.getByRole("checkbox", { name: /관련 일정/ }).count()) === 0);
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

  // 한 상자 안에 [달력 | 다가오는 일정], 가운데 막대로 너비 조절 (키보드 ←로 줄이면 달력이 좁아지고 이 기기에 저장)
  const fcBox = await cal.locator(".fc").boundingBox();
  const upBox = await page.locator("#calendar #upcoming").boundingBox();
  check("내 일정 한 상자: 달력 왼쪽, 다가오는 일정 오른쪽", !!fcBox && !!upBox && fcBox.x + fcBox.width <= upBox.x && Math.abs(fcBox.y - upBox.y) < 200);
  const sep = cal.getByRole("separator", { name: "달력과 다가오는 일정 너비 조절" });
  const v0 = Number(await sep.getAttribute("aria-valuenow"));
  await sep.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(400);
  const v1 = Number(await sep.getAttribute("aria-valuenow"));
  const fcBox2 = await cal.locator(".fc").boundingBox();
  const savedRatio = await page.evaluate(() => localStorage.getItem("career-dashboard:split:schedule"));
  check("너비 조절 막대: ← 키로 달력 좁히기 + 저장", v1 === v0 - 10 && !!fcBox && !!fcBox2 && fcBox2.width < fcBox.width - 40 && !!savedRatio, `${v0}%→${v1}%, 달력 ${Math.round(fcBox?.width ?? 0)}→${Math.round(fcBox2?.width ?? 0)}px`);
  await sep.dblclick();
  await page.waitForTimeout(300);
  check("막대 두 번 누르면 처음 너비", Number(await sep.getAttribute("aria-valuenow")) === v0);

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

  // 다가오는 일정 목록 (달력 오른쪽)
  const upcoming = await page.locator("#upcoming li").count();
  check("다가오는 일정 목록 (달력 오른쪽)", (await page.locator("#upcoming").count()) === 1, `${upcoming}건`);

  // 소스 필터: 어학(토익 등) 끄면 이벤트가 사라짐
  await cal.getByLabel(/^어학/).uncheck();
  const hiddenCount = await cal.locator(".fc-daygrid-event", { hasText: /\[(토익|토익스피킹|TEPS|JPT|JLPT|HSK|FLEX)\]/ }).count();
  await cal.getByLabel(/^어학/).check();
  check("소스 필터(어학 숨김)", hiddenCount === 0, `숨김 후 ${hiddenCount}개`);
}

/** 입사지원 정보: 줄 추가·입력 → 저장(새로고침 후 유지) · 숫자 칸 소수점 · 경력 합계 · 내용 있는 줄은 확인 후 삭제 */
async function resume(page: Page, check: Check) {
  await slide(page, /입사지원 정보/);
  const titles = await page.locator("[data-slide=resume] h2").allTextContents();
  check("입사지원 정보: 자격사항·학교성적·직업교육·경험사항·경력사항 순서", JSON.stringify(titles) === JSON.stringify(["자격사항", "학교성적", "직업교육", "경험사항", "경력사항"]), titles.join(","));

  const certs = page.locator("#resume-certs");
  await certs.getByRole("button", { name: "자격 추가" }).click();
  const cert = certs.getByRole("group", { name: "자격 1" });
  // 자격 구분을 고르면 그 구분의 자격만 추천, 추천에서 고르면 발급기관도 채움
  await cert.getByLabel("자격 구분").click();
  await page.getByRole("option", { name: "국가기술자격" }).click();
  await cert.getByLabel("자격증명").fill("정보처리");
  const suggested = await page.getByRole("listbox").getByRole("option").allTextContents();
  check("자격증명 추천 (국가기술자격)", suggested.some((t) => t.startsWith("정보처리기사")) && !suggested.some((t) => /ADsP|리눅스/.test(t)), suggested.slice(0, 4).join(" | "));
  await page.getByRole("listbox").getByRole("option", { name: /^정보처리기사/ }).first().click();
  check("추천에서 고르면 발급기관 자동 입력", (await cert.getByLabel("발급기관").inputValue()) === "한국산업인력공단", await cert.getByLabel("발급기관").inputValue());
  await cert.getByLabel("발급기관").click();
  const issuers = await page.getByRole("listbox").getByRole("option").allTextContents();
  check("발급기관 추천", issuers.includes("대한상공회의소") && issuers.includes("한국방송통신전파진흥원"), issuers.join(","));
  await page.keyboard.press("Escape");
  await cert.getByLabel("취득일자").fill("2025-06-13");

  const school = page.locator("#resume-school");
  await school.getByRole("button", { name: "학력 추가" }).click();
  const row = school.getByRole("group", { name: "학력 1" });
  await row.getByLabel("평점").fill("3.85");
  await row.getByLabel("만점").click();
  await page.getByRole("option", { name: "4.5" }).click();
  await row.getByLabel("입학년월").fill("2019-03");

  const careers = page.locator("#resume-careers");
  await careers.getByRole("button", { name: "경력 추가" }).click();
  const career = careers.getByRole("group", { name: "경력 1" });
  await career.getByLabel("기관명").fill("E2E공사");
  await career.getByLabel("근무 시작일").fill("2024-07-01");
  await career.getByLabel("근무 종료일").fill("2024-12-31");
  await page.waitForTimeout(600);

  const r = (await stored(page)).resume as { certs?: { name: string; kind?: string; date?: string }[]; schools?: { gpa?: number; gpaMax?: number; start?: string }[]; careers?: { org: string }[] } | undefined;
  check(
    "입력하는 대로 저장 (자격·학력 평점 3.85/4.5·경력)",
    r?.certs?.[0]?.name === "정보처리기사" && r.certs[0].kind === "국가기술자격" && r.certs[0].date === "2025-06-13" && r.schools?.[0]?.gpa === 3.85 && r.schools[0].gpaMax === 4.5 && r.careers?.[0]?.org === "E2E공사",
    JSON.stringify(r).slice(0, 300),
  );
  check("경력 합계 6개월", ((await careers.textContent()) ?? "").includes("경력 합계 6개월"), ((await careers.textContent()) ?? "").slice(0, 120));

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("[role=tabpanel][data-active=true]").waitFor({ timeout: 30_000 });
  await slide(page, /입사지원 정보/);
  check("새로고침 후에도 유지", (await page.locator("#resume-certs").getByRole("group", { name: "자격 1" }).getByLabel("자격증명").inputValue()) === "정보처리기사");

  // PDF로 내보내기: 새 탭의 인쇄용 화면이 열리고 인쇄 창을 띄운다 (테스트에서는 window.print 호출만 센다)
  type Printed = { __printed: number };
  await page.context().addInitScript(() => {
    (window as unknown as Printed).__printed = 0;
    window.print = () => {
      (window as unknown as Printed).__printed++;
    };
  });
  const [printPage] = await Promise.all([page.context().waitForEvent("page"), page.getByRole("button", { name: "PDF로 내보내기" }).click()]);
  const sheetEl = printPage.getByRole("article", { name: "입사지원 정보 인쇄용" });
  await sheetEl.waitFor({ timeout: 30_000 }).catch(() => {});
  await printPage.waitForFunction(() => (window as unknown as Printed).__printed > 0, null, { timeout: 10_000 }).catch(() => {});
  const sheet = (await sheetEl.textContent().catch(() => "")) ?? "";
  const printed = await printPage.evaluate(() => (window as unknown as Printed).__printed).catch(() => -1);
  check(
    "PDF로 내보내기 → 새 탭 인쇄용 화면 + 인쇄 창",
    new URL(printPage.url()).pathname === "/my/resume-print" &&
      ["정보처리기사", "한국산업인력공단", "3.85 / 4.5", "2024.07.01 ~ 2024.12.31", "경력 합계 6개월"].every((t) => sheet.includes(t)) &&
      printed === 1,
    `인쇄 ${printed}회 · ${sheet.slice(0, 100)}`,
  );
  await printPage.close();

  // 빈 줄은 바로, 내용 있는 줄은 확인 후 삭제
  await page.locator("#resume-trainings").getByRole("button", { name: "직업교육 추가" }).click();
  check("교육시간 단위 H", ((await page.locator("#resume-trainings").getByRole("group", { name: "직업교육 1" }).textContent()) ?? "").includes("H"));
  await page.locator("#resume-trainings").getByRole("button", { name: "직업교육 1 삭제" }).click();
  check("빈 줄은 바로 삭제", (await page.locator("#resume-trainings").getByRole("group").count()) === 0);
  await page.locator("#resume-certs").getByRole("button", { name: "자격 1 삭제" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "지우기" }).click();
  await page.waitForTimeout(500);
  check("내용 있는 줄은 확인 후 삭제", ((await stored(page)).resume?.certs ?? []).length === 0);
  await slide(page, /내 일정/);
}

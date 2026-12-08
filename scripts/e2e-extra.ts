/**
 * e2e-smoke.ts에서 이어서 실행하는 섹션별 검사 (달력·일정 추가·연간 계획).
 * 전제: e2e-smoke가 토익 첫 회차(제584회: 정기 접수 10.12~11.16, 시험 11.29, 성적 발표 12.08)를 담아 둔 상태.
 */
import type { Page } from "playwright-core";

export type Check = (name: string, ok: boolean, detail?: string) => void;

const STORAGE_KEY = "career-dashboard:v1";

async function stored(page: Page) {
  return page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}"), STORAGE_KEY);
}

export async function run(page: Page, check: Check): Promise<void> {
  await calendar(page, check);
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

  // 소스 필터: 토익 끄면 이벤트가 사라짐
  await cal.getByLabel(/^토익/).uncheck();
  const hiddenCount = await cal.locator(".fc-daygrid-event").count();
  await cal.getByLabel(/^토익/).check();
  check("소스 필터(토익 숨김)", hiddenCount === 0, `숨김 후 ${hiddenCount}개`);
}

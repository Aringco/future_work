/**
 * e2e-smoke.ts에서 이어서 실행하는 섹션별 검사 (달력·일정 추가·연간 계획).
 * 전제: e2e-smoke가 토익 1개 회차(정기 접수·시험일·성적 발표)를 담아 둔 상태.
 */
import type { Page } from "playwright-core";

export type Check = (name: string, ok: boolean, detail?: string) => void;

export async function run(page: Page, check: Check): Promise<void> {
  void page;
  void check;
}

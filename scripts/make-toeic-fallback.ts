/**
 * TOEIC 폴백 데이터 생성. 크롤링이 실패할 때 쓸 data/toeic-fallback.json을 만든다.
 *
 * 실행: npm run toeic:fallback                       (공식 사이트에서 새로 받아 생성)
 *       npm run toeic:fallback -- tests/fixtures/toeic-schedule.html  (저장된 HTML로 생성)
 *
 * 오늘(KST)부터 6개월 이내 시험만 담는다. 생성 후 내용을 공식 사이트와 대조해 확인한다.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { addDays, todayKST } from "../src/lib/date";
import { isParseHealthy, parseToeicSchedule, TOEIC_SCHEDULE_URL } from "../src/lib/sources/toeic-parse";

async function main() {
  const file = process.argv[2];
  const html = file
    ? readFileSync(file, "utf8")
    : await (await fetch(TOEIC_SCHEDULE_URL, { headers: { "User-Agent": "career-dashboard/1.0" } })).text();
  const parsed = parseToeicSchedule(html);
  if (!isParseHealthy(parsed)) throw new Error(`파싱 실패: ${parsed.items.length}건 / 실패 ${parsed.failedRows}행`);

  const today = todayKST();
  const until = addDays(today, 183);
  const items = parsed.items.filter((s) => {
    const exam = s.dates.exam?.[0].start ?? "";
    return exam >= today && exam <= until;
  });
  const out = {
    updatedAt: today,
    source: TOEIC_SCHEDULE_URL,
    note: "크롤링 실패 시 표시되는 수동 데이터. npm run toeic:fallback 으로 갱신하고 공식 사이트와 대조할 것.",
    items,
  };
  writeFileSync("data/toeic-fallback.json", JSON.stringify(out, null, 2) + "\n", "utf8");
  console.log(`data/toeic-fallback.json: ${items.length}개 회차 (${today} ~ ${until})`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});

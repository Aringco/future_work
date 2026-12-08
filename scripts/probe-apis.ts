/**
 * Phase 0 API 스펙 검증 스파이크.
 *
 * 실행: npm run probe            (전체)
 *       npm run probe -- toeic   (이름에 'toeic'이 포함된 대상만)
 *
 * - .env.local의 DATA_GO_KR_SERVICE_KEY(Decoding 키)를 사용한다.
 * - 원본 응답을 tests/fixtures/에 저장한다. 저장 전에 키 문자열을 제거한다.
 * - 키가 없으면 data.go.kr 실데이터 호출은 건너뛴다 (키 없이 가능한 검사만 수행).
 */
import { config } from "dotenv";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

config({ path: ".env.local", quiet: true });

const FIXTURES = join(process.cwd(), "tests", "fixtures");
const UA = "career-dashboard/1.0";
const KEY = process.env.DATA_GO_KR_SERVICE_KEY?.trim() ?? "";
const JOBALIO_KEY = process.env.JOBALIO_SERVICE_KEY?.trim() || KEY;
const QNET_KEY = process.env.QNET_SERVICE_KEY?.trim() || KEY;
const YEAR = new Date().toLocaleString("en-CA", { timeZone: "Asia/Seoul" }).slice(0, 4);

const JOBALIO_LIST = "https://apis.data.go.kr/1051000/recruitment/list";
const JOBALIO_DETAIL = "https://apis.data.go.kr/1051000/recruitment/detail";
const QNET_SCHEDULE = "https://apis.data.go.kr/B490007/qualExamSchd/getQualExamSchdList";
const QNET_BASE = "http://openapi.q-net.or.kr/api/service/rest/InquiryTestInformationNTQSVC";
const TOEIC_ROBOTS = "https://exam.toeic.co.kr/robots.txt";
const TOEIC_SCHEDULE = "https://exam.toeic.co.kr/receipt/examSchList.php";

type Params = Record<string, string | number>;

function buildUrl(base: string, params: Params, key?: string): string {
  const sp = new URLSearchParams();
  if (key !== undefined) sp.set("serviceKey", key); // Decoding 키 → 여기서 정확히 1회 인코딩
  for (const [k, v] of Object.entries(params)) sp.set(k, String(v));
  return `${base}?${sp.toString()}`;
}

/** 키 원문과 URL 인코딩된 형태를 모두 가린다. */
function scrub(text: string): string {
  let out = text;
  for (const k of new Set([KEY, JOBALIO_KEY, QNET_KEY])) {
    if (!k) continue;
    for (const form of [k, encodeURIComponent(k)]) out = out.split(form).join("<REDACTED>");
  }
  return out;
}

async function get(url: string) {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20_000) });
  const body = await res.text();
  return { status: res.status, contentType: res.headers.get("content-type") ?? "", body };
}

function save(name: string, body: string) {
  mkdirSync(FIXTURES, { recursive: true });
  writeFileSync(join(FIXTURES, name), scrub(body), "utf8");
  console.log(`   → saved tests/fixtures/${name}`);
}

function preview(body: string, n = 500) {
  return scrub(body).slice(0, n).replace(/\s+/g, " ");
}

/** JSON이면 최상위 구조(키 목록과 첫 item의 키)를 요약 출력 */
function summarizeJson(body: string) {
  try {
    const json = JSON.parse(body);
    const walk = (v: unknown, path: string, depth: number) => {
      if (depth > 4 || v === null || typeof v !== "object") return;
      if (Array.isArray(v)) {
        console.log(`   ${path}: array(len=${v.length})`);
        if (v[0] && typeof v[0] === "object") console.log(`   ${path}[0] keys: ${Object.keys(v[0]).join(", ")}`);
        return;
      }
      console.log(`   ${path || "(root)"} keys: ${Object.keys(v).join(", ")}`);
      for (const [k, child] of Object.entries(v)) walk(child, path ? `${path}.${k}` : k, depth + 1);
    };
    walk(json, "", 0);
  } catch {
    console.log("   (JSON 아님)");
  }
}

interface Target {
  name: string;
  needsKey: boolean;
  run: () => Promise<void>;
}

const targets: Target[] = [
  {
    name: "jobalio-list",
    needsKey: true,
    run: async () => {
      const r = await get(buildUrl(JOBALIO_LIST, { numOfRows: 10, pageNo: 1, resultType: "json" }, JOBALIO_KEY));
      console.log(`   HTTP ${r.status} ${r.contentType}`);
      summarizeJson(r.body);
      save("jobalio-list.json", r.body);
    },
  },
  {
    name: "jobalio-list-filtered",
    needsKey: true,
    run: async () => {
      // 필터 파라미터가 실제로 동작하는지 확인 (진행중 + 정규직 후보 코드). 코드값은 활용가이드로 확정할 것.
      const r = await get(
        buildUrl(JOBALIO_LIST, { numOfRows: 10, pageNo: 1, resultType: "json", ongoingYn: "Y" }, JOBALIO_KEY),
      );
      console.log(`   HTTP ${r.status} ${r.contentType}`);
      console.log(`   ${preview(r.body, 300)}`);
      save("jobalio-list-filtered.json", r.body);
    },
  },
  {
    name: "jobalio-detail",
    needsKey: true,
    run: async () => {
      // 목록 응답에서 공고 일련번호 후보(키 이름이 ...Sn / sn 으로 끝나는 숫자형 값)를 찾아 상세를 호출한다.
      const list = await get(buildUrl(JOBALIO_LIST, { numOfRows: 1, pageNo: 1, resultType: "json" }, JOBALIO_KEY));
      let sn: string | undefined;
      let snKey: string | undefined;
      const find = (v: unknown) => {
        if (sn || v === null || typeof v !== "object") return;
        for (const [k, child] of Object.entries(v)) {
          if (/(^|[a-z])sn$/i.test(k) && /^\d+$/.test(String(child))) {
            sn = String(child);
            snKey = k;
            return;
          }
          find(child);
        }
      };
      try {
        find(JSON.parse(list.body));
      } catch {
        /* 목록이 JSON이 아니면 상세 확인 불가 */
      }
      if (!sn) {
        console.log("   목록에서 일련번호 필드를 찾지 못함 → 상세 확인 건너뜀");
        return;
      }
      console.log(`   일련번호 필드: ${snKey}=${sn}`);
      const r = await get(buildUrl(JOBALIO_DETAIL, { sn, resultType: "json" }, JOBALIO_KEY));
      console.log(`   HTTP ${r.status} ${r.contentType}`);
      summarizeJson(r.body);
      save("jobalio-detail.json", r.body);
    },
  },
  // Q-net 국가기술자격 시험일정 (openapi.q-net.or.kr, http 전용, `_type=json`).
  // 연도/페이징 파라미터 없음 → 올해 전체를 반환. 등급별 오퍼레이션 4개 + 종목별 1개.
  ...(
    [
      ["qnet-pe", "getPEList", {}], // 기술사
      ["qnet-mc", "getMCList", {}], // 기능장
      ["qnet-e", "getEList", {}], // 기사·산업기사
      ["qnet-c", "getCList", {}], // 기능사
      ["qnet-jm", "getJMList", { jmCd: "1320" }], // 종목별 (1320 = 정보처리기사)
    ] as const
  ).map(
    ([name, op, extra]): Target => ({
      name,
      needsKey: true,
      run: async () => {
        const r = await get(buildUrl(`${QNET_BASE}/${op}`, { _type: "json", ...extra }, QNET_KEY));
        console.log(`   HTTP ${r.status} ${r.contentType}`);
        summarizeJson(r.body);
        save(`${name}.json`, r.body);
      },
    }),
  ),
  {
    // data.go.kr 게이트웨이의 B490007/qualExamSchd 서비스는 이 키로 승인되어 있지 않음 (참고용으로만 유지)
    name: "qnet-datagokr-gateway",
    needsKey: true,
    run: async () => {
      const r = await get(
        buildUrl(QNET_SCHEDULE, { numOfRows: 5, pageNo: 1, dataFormat: "json", implYy: YEAR, qualgbCd: "T" }, QNET_KEY),
      );
      console.log(`   HTTP ${r.status} ${preview(r.body, 200)}`);
    },
  },
  {
    name: "datagokr-error",
    needsKey: false,
    run: async () => {
      // 형식 파라미터 없음 → XML 오류, 있음 → JSON 오류. 두 형식 모두 확보한다.
      const xml = await get(buildUrl(QNET_SCHEDULE, { implYy: YEAR }, "INVALID_KEY_FOR_PROBE"));
      console.log(`   [xml] HTTP ${xml.status} ${xml.contentType}`);
      save("datagokr-error.xml", xml.body);
      const json = await get(buildUrl(QNET_SCHEDULE, { implYy: YEAR, dataFormat: "json" }, "INVALID_KEY_FOR_PROBE"));
      console.log(`   [json] HTTP ${json.status} ${json.contentType}`);
      save("datagokr-error.json", json.body);
      const missing = await get(buildUrl("https://apis.data.go.kr/1051000/recruitment/nosuchop", { pageNo: 1 }));
      console.log(`   [no-service] HTTP ${missing.status}`);
      save("datagokr-no-service.xml", missing.body);
    },
  },
  {
    name: "toeic-robots",
    needsKey: false,
    run: async () => {
      const r = await get(TOEIC_ROBOTS);
      console.log(`   HTTP ${r.status}`);
      console.log(r.body.split("\n").map((l) => `   | ${l}`).join("\n"));
      const disallowed = r.body
        .split("\n")
        .filter((l) => /^disallow:/i.test(l.trim()))
        .map((l) => l.split(":")[1].trim())
        .filter(Boolean);
      const path = new URL(TOEIC_SCHEDULE).pathname;
      const blocked = disallowed.some((d) => path.startsWith(d));
      console.log(`   ${path} → ${blocked ? "❌ robots.txt에서 차단됨" : "✅ robots.txt상 허용"}`);
    },
  },
  {
    name: "toeic-schedule",
    needsKey: false,
    run: async () => {
      const r = await get(TOEIC_SCHEDULE);
      console.log(`   HTTP ${r.status} ${r.contentType} (${r.body.length} chars)`);
      const rows = (r.body.match(/제\d+회/g) ?? []).length;
      console.log(`   '제N회' 패턴 ${rows}개 발견 → ${rows > 0 ? "서버 렌더 HTML (cheerio 파싱 가능)" : "JS 렌더 의심"}`);
      save("toeic-schedule.html", r.body);
    },
  },
];

async function main() {
  const filter = process.argv[2];
  const selected = filter ? targets.filter((t) => t.name.includes(filter)) : targets;
  if (!KEY) console.log("⚠️  .env.local에 DATA_GO_KR_SERVICE_KEY가 없음 → 키가 필요한 대상은 건너뜀\n");

  let failed = 0;
  for (const t of selected) {
    console.log(`▶ ${t.name}`);
    if (t.needsKey && !(t.name.startsWith("jobalio") ? JOBALIO_KEY : QNET_KEY)) {
      // (키가 하나도 없으면 여기서 건너뜀)
      console.log("   (건너뜀: 키 없음)\n");
      continue;
    }
    try {
      await t.run();
    } catch (e) {
      failed++;
      console.log(`   ❌ ${e instanceof Error ? e.message : String(e)}`);
    }
    console.log();
  }
  if (failed) process.exitCode = 1;
}

main();

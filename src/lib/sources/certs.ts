import "server-only";
import { unstable_cache } from "next/cache";
import kcaJson from "../../../data/kca-schedule.json";
import { CERT_SOURCES, DATAQ_DATASET, HANGUKSA_DATASET, ICQA_NETWORK_URL, KAIT_LINUX_URL, ODCLOUD_BASE } from "@/config/certs";
import { CACHE_SECONDS } from "@/config/site";
import { buildDataGoKrUrl } from "@/lib/datagokr";
import { todayKST } from "@/lib/date";
import { getServiceKey } from "@/lib/env";
import { lastDate } from "@/lib/exam-kinds";
import { fetchText, UpstreamError } from "@/lib/http";
import type { CertProvider, ExamSchedule } from "@/types/exam";
import { parseDataqRows, parseHanguksaRows, parseIcqaNetwork, parseKaitLinux, type OdcloudRow } from "./cert-parse";
import { buildKcaSchedules } from "./kca-parse";

export const CERTS_CACHE_TAG = "certs";

/** 공공데이터포털에서 데이터셋 활용신청을 하지 않은 키 (odcloud code -4 "등록되지 않은 인증키") */
export class ActivationRequiredError extends Error {
  readonly code = "ACTIVATION_REQUIRED";
  constructor(
    readonly dataset: string,
    readonly page: string,
  ) {
    super(`공공데이터포털에서 「${dataset}」 데이터 활용신청이 필요합니다. 신청 후 승인되면 자동으로 표시됩니다.`);
  }
}

type Fetched = { items: ExamSchedule[]; fetchedAt: string };

async function crawl(url: string, label: string, parse: (html: string) => ExamSchedule[]): Promise<Fetched> {
  const res = await fetchText(url, { timeoutMs: 12_000, cache: "no-store" });
  if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `${label} 사이트 응답 오류 (HTTP ${res.status})`, res.status);
  const items = parse(res.body);
  if (!items.length) throw new UpstreamError("UPSTREAM_FORMAT", `${label} 시험일정 표를 읽지 못했습니다. 사이트 구조가 바뀌었을 수 있습니다.`);
  return { items, fetchedAt: new Date().toISOString() };
}

/** odcloud 데이터셋의 모든 행 (여러 버전 경로가 있으면 합친다) */
async function odcloudRows(dataset: { paths: string[]; page: string }, name: string): Promise<OdcloudRow[]> {
  const key = getServiceKey("odcloud");
  const all: OdcloudRow[] = [];
  for (const path of dataset.paths) {
    const url = buildDataGoKrUrl(`${ODCLOUD_BASE}${path}`, { page: 1, perPage: 1000, returnType: "JSON" }, key);
    const res = await fetchText(url, { timeoutMs: 12_000, cache: "no-store" });
    if (res.status === 401 || /"code"\s*:\s*-4/.test(res.body)) throw new ActivationRequiredError(name, dataset.page);
    if (res.status !== 200) throw new UpstreamError("UPSTREAM_HTTP", `공공데이터포털 응답 오류 (HTTP ${res.status})`, res.status);
    let body: { data?: OdcloudRow[] };
    try {
      body = JSON.parse(res.body);
    } catch {
      throw new UpstreamError("UPSTREAM_FORMAT", "공공데이터포털 응답 형식이 예상과 다릅니다.");
    }
    all.push(...(body.data ?? []));
  }
  return all;
}

const cacheOpts = { revalidate: CACHE_SECONDS.certs, tags: [CERTS_CACHE_TAG] };

const FETCHERS: Record<CertProvider, () => Promise<Fetched>> = {
  kait: unstable_cache(() => crawl(KAIT_LINUX_URL, "한국정보통신진흥협회", parseKaitLinux), ["cert-kait-v1"], cacheOpts),
  icqa: unstable_cache(() => crawl(ICQA_NETWORK_URL, "한국정보통신자격협회", parseIcqaNetwork), ["cert-icqa-v1"], cacheOpts),
  hanguksa: unstable_cache(
    async () => ({ items: parseHanguksaRows(await odcloudRows(HANGUKSA_DATASET, "교육부 국사편찬위원회_한국사능력검정시험 일정")), fetchedAt: new Date().toISOString() }),
    ["cert-hanguksa-v1"],
    cacheOpts,
  ),
  dataq: unstable_cache(
    async () => ({ items: parseDataqRows(await odcloudRows(DATAQ_DATASET, "한국데이터산업진흥원_데이터 자격검정 시험 정보")), fetchedAt: new Date().toISOString() }),
    ["cert-dataq-v2"],
    cacheOpts,
  ),
  // 공고를 옮겨 적은 파일이라 받을 것이 없다 (확인한 날짜를 기준 시각으로)
  kca: async () => ({ items: buildKcaSchedules(kcaJson), fetchedAt: new Date(`${kcaJson.updatedAt}T00:00:00+09:00`).toISOString() }),
};

export interface CertResult {
  items: ExamSchedule[];
  fetchedAt: string;
  /** 일부 출처 실패 안내 (나머지 출처 결과는 그대로 보여 준다) */
  notices: { title: string; message: string; href?: string }[];
}

/** 필요한 출처만 받아 합친다. 한 출처가 실패해도 다른 출처 결과는 돌려준다 */
export async function fetchCerts(providers: CertProvider[]): Promise<CertResult> {
  const results = await Promise.allSettled(providers.map((p) => FETCHERS[p]()));
  const yearStart = `${todayKST().slice(0, 4)}-01-01`;
  const items: ExamSchedule[] = [];
  const times: string[] = [];
  const notices: CertResult["notices"] = [];
  results.forEach((r, i) => {
    const p = providers[i];
    if (r.status === "fulfilled") {
      // 공공데이터는 2006년부터 전 회차가 오므로 올해(1월 1일) 이후 일정이 있는 회차만
      const current = r.value.items.filter((s) => (lastDate(s) ?? "") >= yearStart);
      items.push(...current);
      times.push(r.value.fetchedAt);
      // KCA는 옮겨 적은 연간 일정이라 해가 바뀌면 새 공고로 갱신해야 한다
      if (p === "kca" && !current.some((s) => (lastDate(s) ?? "") >= todayKST()))
        notices.push({
          title: "KCA 일정 갱신 필요",
          message: `${kcaJson.year}년 일정까지만 들어 있습니다. 새 연간시험일정은 공식 사이트에서 확인하세요.`,
          href: CERT_SOURCES.kca.href,
        });
      return;
    }
    const e = r.reason;
    if (e instanceof ActivationRequiredError) notices.push({ title: "활용신청 필요", message: e.message, href: e.page });
    else {
      console.warn(`[certs:${p}]`, e instanceof Error ? e.message : e);
      notices.push({ title: `${CERT_SOURCES[p].label.replace(/ 바로가기$/, "")} 일정을 불러오지 못했습니다`, message: e instanceof Error ? e.message : String(e), href: CERT_SOURCES[p].href });
    }
  });
  return { items, fetchedAt: times.sort()[0] ?? new Date().toISOString(), notices };
}

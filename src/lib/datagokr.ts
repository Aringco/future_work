/**
 * 공공데이터포털(data.go.kr) 공통: URL 빌더 + 게이트웨이 오류 감지.
 * 성공 응답 구조는 서비스마다 달라서(잡알리오 vs Q-net) 각 소스 모듈에서 파싱한다.
 * 근거: docs/api-notes.md 1절
 */

export function buildDataGoKrUrl(
  base: string,
  params: Record<string, string | number | boolean | undefined | null>,
  serviceKey: string,
): string {
  const sp = new URLSearchParams();
  sp.set("serviceKey", serviceKey); // Decoding 키 → 여기서 정확히 1회 인코딩
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  return `${base}?${sp.toString()}`;
}

const REASON_MESSAGES: Record<string, string> = {
  "12": "해당 오픈API 서비스가 없거나 폐기되었습니다 (엔드포인트 확인 필요).",
  "20": "서비스 접근이 거부되었습니다 (인증키 누락).",
  "22": "일일 요청 한도를 초과했습니다.",
  "30": "등록되지 않은 인증키입니다. Decoding 키를 넣었는지, 해당 API 활용신청이 승인되었는지 확인하세요 (승인 직후라면 1~2시간 뒤 재시도).",
  "31": "인증키 사용 기간이 만료되었습니다.",
  "32": "등록되지 않은 IP입니다.",
};

export class DataGoKrError extends Error {
  readonly code = "DATA_GO_KR_ERROR";
  constructor(
    readonly reasonCode: string,
    readonly errMsg: string,
    readonly authMsg: string,
  ) {
    super(REASON_MESSAGES[reasonCode] ?? `공공데이터포털 오류: ${errMsg || authMsg || reasonCode}`);
  }
  /** 인증키 관련 오류인지 (키 누락/미등록/만료) */
  get isKeyProblem(): boolean {
    return ["20", "30", "31", "32"].includes(this.reasonCode);
  }
}

function xmlTag(text: string, tag: string): string {
  return text.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1]?.trim() ?? "";
}

/**
 * 게이트웨이 오류 응답(`OpenAPI_ServiceResponse`)이면 DataGoKrError를 던진다.
 * 형식 파라미터가 있으면 JSON, 없으면 XML로 오므로 둘 다 처리한다.
 */
export function detectDataGoKrError(body: string): void {
  if (!body.includes("OpenAPI_ServiceResponse")) return;
  const trimmed = body.trimStart();
  if (trimmed.startsWith("{")) {
    try {
      const h = JSON.parse(trimmed)?.OpenAPI_ServiceResponse?.cmmMsgHeader ?? {};
      throw new DataGoKrError(String(h.returnReasonCode ?? ""), String(h.errMsg ?? ""), String(h.returnAuthMsg ?? ""));
    } catch (e) {
      if (e instanceof DataGoKrError) throw e;
    }
  }
  throw new DataGoKrError(xmlTag(body, "returnReasonCode"), xmlTag(body, "errMsg"), xmlTag(body, "returnAuthMsg"));
}

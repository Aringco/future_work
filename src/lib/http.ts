export const USER_AGENT = "career-dashboard/1.0";

export class UpstreamError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export interface FetchOptions {
  timeoutMs?: number;
  /** 네트워크 오류·5xx에서만 재시도하는 횟수 */
  retries?: number;
  /** Next.js 데이터 캐시 옵션 (예: { revalidate: 3600 }) */
  next?: { revalidate?: number | false; tags?: string[] };
  /** unstable_cache로 감싼 함수 안에서는 "no-store"로 이중 캐시를 피한다 */
  cache?: RequestCache;
  headers?: Record<string, string>;
}

/**
 * 타임아웃 + 제한적 재시도를 붙인 fetch. 본문 텍스트와 상태를 돌려준다.
 * 4xx는 재시도하지 않고 그대로 반환한다 (호출 측에서 본문으로 오류를 판단).
 */
export async function fetchText(
  url: string,
  { timeoutMs = 8000, retries = 1, next, cache, headers }: FetchOptions = {},
): Promise<{ status: number; contentType: string; body: string }> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, ...headers },
        signal: AbortSignal.timeout(timeoutMs),
        ...(next ? { next } : {}),
        ...(cache ? { cache } : {}),
      });
      const body = await res.text();
      if (res.status >= 500 && attempt < retries) {
        lastErr = new UpstreamError("UPSTREAM_5XX", `원본 서버 오류 (HTTP ${res.status})`, res.status);
        continue;
      }
      return { status: res.status, contentType: res.headers.get("content-type") ?? "", body };
    } catch (e) {
      lastErr = e;
      if (attempt >= retries) break;
    }
  }
  if (lastErr instanceof UpstreamError) throw lastErr;
  const reason = lastErr instanceof Error && lastErr.name === "TimeoutError" ? "응답 시간 초과" : "네트워크 오류";
  throw new UpstreamError("UPSTREAM_UNREACHABLE", `원본 서버에 연결하지 못했습니다 (${reason}).`);
}

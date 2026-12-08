"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ApiOk, ApiResult } from "@/types/api";

export interface ApiState<T> {
  data: T | null;
  meta: Omit<ApiOk<T>, "ok" | "data"> | null;
  error: string | null;
  loading: boolean;
  /** 다시 불러오기. refresh=true면 서버 캐시 무효화를 요청한다 */
  reload: (refresh?: boolean) => void;
}

/**
 * 섹션별 독립 데이터 로딩. 하나의 섹션이 실패해도 다른 섹션에 영향이 없도록 각자 상태를 가진다.
 * url이 null이면 요청하지 않는다. 이전 요청은 중단(abort)한다.
 */
export function useApi<T>(url: string | null): ApiState<T> {
  const [state, setState] = useState<Omit<ApiState<T>, "reload">>({ data: null, meta: null, error: null, loading: !!url });
  const [nonce, setNonce] = useState(0);
  const refreshRef = useRef(false);

  useEffect(() => {
    if (!url) return;
    const ctrl = new AbortController();
    const refresh = refreshRef.current;
    refreshRef.current = false;
    setState((s) => ({ ...s, loading: true, error: null }));

    const target = refresh ? `${url}${url.includes("?") ? "&" : "?"}refresh=1` : url;
    fetch(target, { signal: ctrl.signal })
      .then(async (res) => {
        let body: ApiResult<T>;
        try {
          body = (await res.json()) as ApiResult<T>;
        } catch {
          throw new Error(`서버 응답을 해석하지 못했습니다 (HTTP ${res.status}).`);
        }
        if (!body.ok) throw new Error(body.error.message);
        const { data, ok: _ok, ...meta } = body;
        void _ok;
        setState({ data, meta, error: null, loading: false });
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setState((s) => ({ ...s, loading: false, error: e instanceof Error ? e.message : "알 수 없는 오류" }));
      });
    return () => ctrl.abort();
  }, [url, nonce]);

  const reload = useCallback((refresh = false) => {
    refreshRef.current = refresh;
    setNonce((n) => n + 1);
  }, []);

  return { ...state, reload };
}

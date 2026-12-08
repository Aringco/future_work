"use client";

import type { User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";

export interface AuthUser {
  id: string;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
  /** 계정을 만든 시각 (ISO) */
  createdAt: string | null;
}

export interface AuthApi {
  /** Supabase 환경변수가 있어 로그인 기능을 쓸 수 있는지 */
  configured: boolean;
  /** 저장된 로그인 상태를 확인했는지 (확인 전에는 user가 null이어도 로그아웃 상태라는 뜻이 아님) */
  ready: boolean;
  user: AuthUser | null;
  /** 로그인 페이지로 이동했다가 지금 페이지(또는 next 경로)로 돌아온다 */
  signInWithGoogle: (next?: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** 로그인 과정에서 난 오류 (Google 취소 등) */
  error: string | null;
  clearError: () => void;
}

const AuthContext = createContext<AuthApi | null>(null);

function toAuthUser(u: User): AuthUser {
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
  return {
    id: u.id,
    email: u.email ?? null,
    name: str(meta.full_name) ?? str(meta.name),
    avatarUrl: str(meta.avatar_url) ?? str(meta.picture),
    createdAt: u.created_at ?? null,
  };
}

/** 로그인 후 돌아온 주소에 남은 OAuth 파라미터를 지운다 (새로고침·공유 시 다시 처리되지 않게) */
function cleanAuthParams(): string | null {
  const url = new URL(window.location.href);
  const err = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  const keys = ["code", "error", "error_code", "error_description", "state"];
  if (!keys.some((k) => url.searchParams.has(k))) return null;
  for (const k of keys) url.searchParams.delete(k);
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  return err;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!isSupabaseConfigured);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    let alive = true;
    // 같은 사용자의 토큰 갱신마다 객체가 바뀌어 동기화가 다시 돌지 않도록 id가 같으면 이전 값을 유지
    const update = (u: User | null) =>
      setUser((prev) => {
        if (!u) return null;
        const next = toAuthUser(u);
        return prev && prev.id === next.id && prev.email === next.email && prev.name === next.name && prev.avatarUrl === next.avatarUrl ? prev : next;
      });

    // getSession은 주소에 ?code=가 있으면 로그인 교환을 마친 뒤 돌아온다
    sb.auth
      .getSession()
      .then(({ data, error: e }) => {
        if (!alive) return;
        const urlErr = cleanAuthParams();
        if (e || urlErr) setError(`로그인하지 못했습니다${urlErr ? `: ${urlErr}` : e ? `: ${e.message}` : ""}`);
        update(data.session?.user ?? null);
      })
      .finally(() => alive && setReady(true));

    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => update(session?.user ?? null));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async (next?: string) => {
    const sb = getSupabase();
    if (!sb) return;
    // 같은 사이트 안의 경로만 허용 ("/my" 등)
    const path = next && next.startsWith("/") && !next.startsWith("//") ? next : window.location.pathname;
    const { error: e } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}${path}` },
    });
    if (e) setError(`로그인을 시작하지 못했습니다: ${e.message}`);
  }, []);

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    const { error: e } = await sb.auth.signOut();
    // 서버에 닿지 못해도 이 브라우저의 로그인 정보는 지운다
    if (e) await sb.auth.signOut({ scope: "local" });
    setUser(null);
  }, []);

  const api = useMemo<AuthApi>(
    () => ({ configured: isSupabaseConfigured, ready, user, signInWithGoogle, signOut, error, clearError: () => setError(null) }),
    [ready, user, signInWithGoogle, signOut, error],
  );
  return <AuthContext.Provider value={api}>{children}</AuthContext.Provider>;
}

/** AuthProvider 밖(테스트 등)에서는 로그인 기능이 없는 상태로 동작 */
const NO_AUTH: AuthApi = {
  configured: false,
  ready: true,
  user: null,
  signInWithGoogle: async () => {},
  signOut: async () => {},
  error: null,
  clearError: () => {},
};

export function useAuth(): AuthApi {
  return useContext(AuthContext) ?? NO_AUTH;
}

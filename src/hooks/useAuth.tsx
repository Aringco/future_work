"use client";

import { getSession, signIn, signOut as authSignOut } from "next-auth/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/** 빌드할 때 정한다 (Google 로그인 값이 있을 때 Dockerfile이 1로 넣는다). 없으면 로그인 없이 이 브라우저에만 저장한다 */
export const isAuthConfigured = process.env.NEXT_PUBLIC_AUTH_ENABLED === "1";

export interface AuthUser {
  /** "google:<Google 계정 고유 ID>" — 계정 데이터의 주인 */
  id: string;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
  /** 계정을 만든 시각 (ISO). Google 로그인만 쓰므로 알 수 없다 */
  createdAt: string | null;
}

export interface AuthApi {
  /** 로그인 기능을 쓸 수 있는지 */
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

interface SessionUser {
  id?: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

function toAuthUser(u: SessionUser | undefined): AuthUser | null {
  if (!u?.id) return null;
  return { id: u.id, email: u.email ?? null, name: u.name ?? null, avatarUrl: u.image ?? null, createdAt: null };
}

/** 로그인이 실패해 돌아온 주소의 ?error= 를 지운다 (새로고침·공유 시 다시 뜨지 않게) */
function cleanAuthParams(): string | null {
  const url = new URL(window.location.href);
  const err = url.searchParams.get("error");
  if (!err) return null;
  url.searchParams.delete("error");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  return err === "AccessDenied" || err === "OAuthCallback" ? "로그인이 취소되었거나 거부되었습니다" : err;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!isAuthConfigured);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthConfigured) return;
    let alive = true;
    const urlErr = cleanAuthParams();
    if (urlErr) setError(`로그인하지 못했습니다: ${urlErr}`);
    getSession()
      .then((s) => alive && setUser(toAuthUser(s?.user as SessionUser | undefined)))
      .catch(() => alive && setError("로그인 상태를 확인하지 못했습니다"))
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);

  const signInWithGoogle = useCallback(async (next?: string) => {
    if (!isAuthConfigured) return;
    // 같은 사이트 안의 경로만 허용 ("/my" 등)
    const path = next && next.startsWith("/") && !next.startsWith("//") ? next : window.location.pathname;
    try {
      await signIn("google", { callbackUrl: `${window.location.origin}${path}` });
    } catch {
      setError("로그인을 시작하지 못했습니다");
    }
  }, []);

  const signOut = useCallback(async () => {
    if (!isAuthConfigured) return;
    try {
      await authSignOut({ redirect: false });
    } finally {
      setUser(null);
    }
  }, []);

  const api = useMemo<AuthApi>(
    () => ({ configured: isAuthConfigured, ready, user, signInWithGoogle, signOut, error, clearError: () => setError(null) }),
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

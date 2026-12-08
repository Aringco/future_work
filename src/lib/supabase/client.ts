"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * 브라우저용 Supabase 클라이언트.
 * NEXT_PUBLIC_* 값은 빌드할 때 코드에 박히므로 반드시 이 형태(process.env.NEXT_PUBLIC_...)로 직접 읽는다.
 * 키는 공개용(publishable/anon) 키만 쓴다. 데이터 보호는 DB의 행 수준 보안(RLS)이 맡는다.
 */
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
const KEY = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();

/** 환경변수가 없으면 로그인 기능 없이 지금처럼 이 브라우저에만 저장한다 */
export const isSupabaseConfigured = URL !== "" && KEY !== "";

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured || typeof window === "undefined") return null;
  client ??= createClient(URL, KEY, {
    auth: {
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return client;
}

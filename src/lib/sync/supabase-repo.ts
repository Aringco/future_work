import type { SupabaseClient } from "@supabase/supabase-js";
import { migrate } from "@/lib/storage/schema";
import type { UserData } from "@/types/user-data";
import { RemoteDataError, type RemoteRepo } from "./cloud-sync";
import type { RemoteRow } from "./reconcile";

const TABLE = "user_data";

interface Row {
  data: unknown;
  rev: number | string;
  updated_at?: string;
}

function toRemote(row: Row): RemoteRow {
  let data: UserData;
  try {
    data = migrate(row.data);
  } catch {
    throw new RemoteDataError();
  }
  return { data, rev: Number(row.rev), ...(row.updated_at ? { updatedAt: row.updated_at } : {}) };
}

function fail(action: string, error: { message: string; code?: string }): never {
  throw new Error(`계정 데이터를 ${action}하지 못했습니다: ${error.message}`);
}

/** supabase/migrations의 user_data 테이블 (RLS로 본인 행만 접근) */
export function createSupabaseRepo(sb: SupabaseClient): RemoteRepo {
  return {
    async fetch(userId) {
      const { data, error } = await sb.from(TABLE).select("data, rev, updated_at").eq("user_id", userId).maybeSingle<Row>();
      if (error) fail("불러오", error);
      return data ? toRemote(data) : null;
    },

    async insert(userId, payload) {
      const { data, error } = await sb.from(TABLE).insert({ user_id: userId, data: payload, rev: 1 }).select("data, rev, updated_at").single<Row>();
      // 23505 = 기본키 중복: 다른 기기가 먼저 행을 만들었다
      if (error?.code === "23505") return "conflict";
      if (error) fail("저장", error);
      return toRemote(data);
    },

    async update(userId, payload, baseRev) {
      const { data, error } = await sb
        .from(TABLE)
        .update({ data: payload, rev: baseRev + 1 })
        .eq("user_id", userId)
        .eq("rev", baseRev)
        .select("data, rev, updated_at")
        .returns<Row[]>();
      if (error) fail("저장", error);
      // 바뀐 행이 없으면 그사이 다른 기기가 rev를 올린 것
      if (!data || data.length === 0) return "conflict";
      return toRemote(data[0]);
    },

    async remove(userId) {
      const { error } = await sb.from(TABLE).delete().eq("user_id", userId);
      if (error) fail("삭제", error);
    },
  };
}

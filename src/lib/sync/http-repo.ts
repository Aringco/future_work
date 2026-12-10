import { migrate } from "@/lib/storage/schema";
import type { UserData } from "@/types/user-data";
import { RemoteDataError, type RemoteRepo } from "./cloud-sync";
import type { RemoteRow } from "./reconcile";

/** 이 앱 서버의 /api/account/data (SQLite). 누구의 데이터인지는 서버가 로그인 쿠키로 정하므로 userId는 보내지 않는다 */
const URL = "/api/account/data";

interface Row {
  data: unknown;
  rev: number;
  updatedAt?: string;
}

function toRemote(row: Row): RemoteRow {
  let data: UserData;
  try {
    data = migrate(row.data);
  } catch {
    throw new RemoteDataError();
  }
  return { data, rev: Number(row.rev), ...(row.updatedAt ? { updatedAt: row.updatedAt } : {}) };
}

async function call(action: string, method: string, body?: unknown): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(URL, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error(`계정 데이터를 ${action}하지 못했습니다: 서버에 연결할 수 없습니다.`);
  }
  if (res.ok || res.status === 409) return res;
  let message = `HTTP ${res.status}`;
  try {
    message = ((await res.json()) as { error?: { message?: string } }).error?.message ?? message;
  } catch {
    /* 본문 없음 */
  }
  throw new Error(`계정 데이터를 ${action}하지 못했습니다: ${message}`);
}

export function createHttpRepo(): RemoteRepo {
  return {
    async fetch() {
      const row = (await (await call("불러오", "GET")).json()) as Row | null;
      return row ? toRemote(row) : null;
    },
    async insert(_userId, data) {
      const res = await call("저장", "POST", { data });
      return res.status === 409 ? "conflict" : toRemote((await res.json()) as Row);
    },
    async update(_userId, data, baseRev) {
      const res = await call("저장", "PUT", { data, baseRev });
      return res.status === 409 ? "conflict" : toRemote((await res.json()) as Row);
    },
    async remove() {
      await call("삭제", "DELETE");
    },
  };
}

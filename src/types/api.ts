export interface ApiOk<T> {
  ok: true;
  data: T;
  fetchedAt: string; // ISO
  source?: "live" | "fallback";
  /** fallback일 때 사유 등 사용자에게 보여줄 안내 */
  notice?: string;
}

export interface ApiErr {
  ok: false;
  error: { code: string; message: string };
}

export type ApiResult<T> = ApiOk<T> | ApiErr;

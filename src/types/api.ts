export interface ApiOk<T> {
  ok: true;
  data: T;
  fetchedAt: string; // ISO
  source?: "live" | "fallback";
  /** fallback일 때 사유 등 사용자에게 보여줄 안내 */
  notice?: string;
  /** 여러 출처를 합친 응답에서 일부 출처만 실패했을 때 (예: 활용신청 필요) */
  notices?: { title: string; message: string; href?: string }[];
}

export interface ApiErr {
  ok: false;
  error: { code: string; message: string };
}

export type ApiResult<T> = ApiOk<T> | ApiErr;

import type { UserData } from "@/types/user-data";

export interface LoadResult {
  data: UserData;
  /** 저장 데이터가 손상되어 백업 후 초기화했을 때의 안내 */
  warning?: string;
}

/** 사용자 데이터 저장소. 지금은 localStorage 구현뿐이며, 추후 DB 구현으로 교체할 수 있다 */
export interface UserDataStore {
  load(): LoadResult;
  save(data: UserData): void;
  /** 다른 탭에서 변경되었을 때 */
  subscribe(cb: (data: UserData) => void): () => void;
}

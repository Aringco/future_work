import type { UserData } from "@/types/user-data";
import { CORRUPT_PREFIX, emptyUserData, migrate, STORAGE_KEY } from "./schema";
import type { LoadResult, UserDataStore } from "./store";

/**
 * localStorage 구현. 브라우저 전용 (SSR에서는 호출하지 않는다).
 * @param storage 테스트에서 대체할 수 있도록 주입
 * @param target  storage 이벤트를 받을 대상 (기본 window)
 */
export function createLocalStore(storage: Storage, target: Pick<Window, "addEventListener" | "removeEventListener"> | null = typeof window !== "undefined" ? window : null): UserDataStore {
  return {
    load(): LoadResult {
      let raw: string | null = null;
      try {
        raw = storage.getItem(STORAGE_KEY);
      } catch {
        return { data: emptyUserData(), warning: "브라우저 저장소에 접근할 수 없습니다 (사생활 보호 모드 등). 변경 내용이 저장되지 않을 수 있습니다." };
      }
      if (raw === null) return { data: emptyUserData() };
      try {
        return { data: migrate(JSON.parse(raw)) };
      } catch {
        const backupKey = `${CORRUPT_PREFIX}${Date.now()}`;
        try {
          storage.setItem(backupKey, raw);
        } catch {
          /* 백업 실패는 무시 */
        }
        return {
          data: emptyUserData(),
          warning: `저장된 데이터를 읽지 못해 새로 시작합니다. 원본은 브라우저 저장소의 "${backupKey}" 키에 백업했습니다.`,
        };
      }
    },

    save(data: UserData) {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch (e) {
        console.error("[storage] 저장 실패", e);
      }
    },

    subscribe(cb) {
      if (!target) return () => {};
      const handler = (e: Event) => {
        const se = e as StorageEvent;
        if (se.key !== STORAGE_KEY || se.newValue === null) return;
        try {
          cb(migrate(JSON.parse(se.newValue)));
        } catch {
          /* 다른 탭이 쓴 값이 손상되었으면 무시 */
        }
      };
      target.addEventListener("storage", handler);
      return () => target.removeEventListener("storage", handler);
    },
  };
}

import "server-only";

export type KeyedService = "jobalio" | "qnet";

export class MissingKeyError extends Error {
  readonly code = "MISSING_KEY";
  constructor() {
    super("DATA_GO_KR_SERVICE_KEY가 설정되지 않았습니다. .env.local(또는 배포 환경변수)을 확인하세요.");
  }
}

function read(name: string): string {
  return process.env[name]?.trim() ?? "";
}

/** 서비스별 키 → 없으면 공통 키로 폴백. 둘 다 없으면 MissingKeyError */
export function getServiceKey(service: KeyedService): string {
  const specific = service === "jobalio" ? read("JOBALIO_SERVICE_KEY") : read("QNET_SERVICE_KEY");
  const key = specific || read("DATA_GO_KR_SERVICE_KEY");
  if (!key) throw new MissingKeyError();
  return key;
}

/** 키 존재 여부만 (값은 절대 노출하지 않는다) */
export function keyStatus(): Record<KeyedService, boolean> {
  const common = !!read("DATA_GO_KR_SERVICE_KEY");
  return {
    jobalio: common || !!read("JOBALIO_SERVICE_KEY"),
    qnet: common || !!read("QNET_SERVICE_KEY"),
  };
}

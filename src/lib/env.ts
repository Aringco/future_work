import "server-only";

/** odcloud = 공공데이터포털 파일데이터 자동변환 API (공통 키 사용, 데이터셋마다 활용신청 필요) */
/** klid = 한국지역정보개발원(클린아이) 채용정보·신입사원 평균임금 (공통 키) */
export type KeyedService = "jobalio" | "qnet" | "odcloud" | "klid";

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
  const specific = service === "jobalio" ? read("JOBALIO_SERVICE_KEY") : service === "qnet" ? read("QNET_SERVICE_KEY") : "";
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
    odcloud: common,
    klid: common,
  };
}

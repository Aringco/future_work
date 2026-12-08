import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildDataGoKrUrl, DataGoKrError, detectDataGoKrError } from "@/lib/datagokr";

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", name), "utf8");

describe("buildDataGoKrUrl", () => {
  it("Decoding 키의 특수문자를 정확히 1회 인코딩한다", () => {
    const url = buildDataGoKrUrl("https://x/y", { a: 1 }, "ab+c/d==");
    expect(url).toBe("https://x/y?serviceKey=ab%2Bc%2Fd%3D%3D&a=1");
  });
  it("빈 값은 생략한다", () => {
    const url = buildDataGoKrUrl("https://x/y", { a: "", b: undefined, c: null, d: 0, e: false }, "k");
    expect(url).toBe("https://x/y?serviceKey=k&d=0&e=false");
  });
});

describe("detectDataGoKrError", () => {
  it("JSON 형식 오류 → 코드 30", () => {
    const err = capture(() => detectDataGoKrError(fixture("datagokr-error.json")));
    expect(err).toBeInstanceOf(DataGoKrError);
    expect(err?.reasonCode).toBe("30");
    expect(err?.errMsg).toBe("SERVICE_KEY_IS_NOT_REGISTERED_ERROR");
    expect(err?.isKeyProblem).toBe(true);
  });
  it("XML 형식 오류 → 코드 30", () => {
    const err = capture(() => detectDataGoKrError(fixture("datagokr-error.xml")));
    expect(err?.reasonCode).toBe("30");
  });
  it("없는 서비스 → 코드 12", () => {
    const err = capture(() => detectDataGoKrError(fixture("datagokr-no-service.xml")));
    expect(err?.reasonCode).toBe("12");
    expect(err?.isKeyProblem).toBe(false);
    expect(err?.message).toContain("엔드포인트");
  });
  it("정상 응답은 통과", () => {
    expect(() => detectDataGoKrError(fixture("jobalio-list.json"))).not.toThrow();
    expect(() => detectDataGoKrError(fixture("qnet-e.json"))).not.toThrow();
  });
});

describe("failFrom (라우트 오류 응답)", () => {
  it("인증키 오류 → 502, 키 값은 메시지에 없음", async () => {
    const { failFrom } = await import("@/lib/api-response");
    const err = capture(() => detectDataGoKrError(fixture("datagokr-error.json")))!;
    const res = failFrom(err, "test");
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body).toMatchObject({ ok: false, error: { code: "DATA_GO_KR_ERROR_30" } });
    expect(body.error.message).toContain("Decoding 키");
  });
  it("키 미설정 → 500 MISSING_KEY", async () => {
    const { failFrom } = await import("@/lib/api-response");
    const { MissingKeyError } = await import("@/lib/env");
    const res = failFrom(new MissingKeyError(), "test");
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe("MISSING_KEY");
  });
});

function capture(fn: () => void): DataGoKrError | undefined {
  try {
    fn();
  } catch (e) {
    return e as DataGoKrError;
  }
  return undefined;
}

import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { ApiErr, ApiOk } from "@/types/api";
import { DataGoKrError } from "./datagokr";
import { MissingKeyError } from "./env";
import { UpstreamError } from "./http";

export function ok<T>(data: T, extra: Omit<ApiOk<T>, "ok" | "data" | "fetchedAt"> = {}, fetchedAt = new Date()) {
  const body: ApiOk<T> = { ok: true, data, fetchedAt: fetchedAt.toISOString(), ...extra };
  return NextResponse.json(body);
}

export function fail(code: string, message: string, status: number) {
  const body: ApiErr = { ok: false, error: { code, message } };
  return NextResponse.json(body, { status });
}

/** 라우트 핸들러 공통 오류 → 응답 변환. 내부 정보(키 등)는 메시지에 넣지 않는다. */
export function failFrom(e: unknown, context: string) {
  if (e instanceof ZodError) {
    return fail("BAD_REQUEST", `요청 값이 올바르지 않습니다: ${e.issues.map((i) => i.path.join(".") || i.message).join(", ")}`, 400);
  }
  if (e instanceof MissingKeyError) return fail(e.code, e.message, 500);
  if (e instanceof DataGoKrError) return fail(`${e.code}_${e.reasonCode || "UNKNOWN"}`, e.message, 502);
  if (e instanceof UpstreamError) return fail(e.code, e.message, 502);
  console.error(`[${context}]`, e);
  return fail("INTERNAL", "알 수 없는 오류가 발생했습니다.", 500);
}

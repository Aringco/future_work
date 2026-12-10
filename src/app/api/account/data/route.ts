import { getServerSession } from "next-auth";
import { NextResponse, type NextRequest } from "next/server";
import { fail, failFrom } from "@/lib/api-response";
import { authConfigured, authOptions, type SessionUser } from "@/lib/server/auth";
import { userDataDb } from "@/lib/server/user-data-db";
import { migrate } from "@/lib/storage/schema";

/**
 * 로그인한 사용자의 계정 데이터 (사용자당 1행). 누구의 행인지는 세션에서만 정한다 — 요청 값은 믿지 않는다.
 *   GET            → { data, rev, updatedAt } | null
 *   POST   {data}           → 새로 만들기 (이미 있으면 409)
 *   PUT    {data, baseRev}  → rev가 baseRev일 때만 고치기 (아니면 409)
 *   DELETE         → 지우기
 */
export const dynamic = "force-dynamic";

/** 한 사용자 데이터 상한 (보통 수십 KB) */
const MAX_BYTES = 1024 * 1024;

async function userKey(): Promise<string | null> {
  if (!authConfigured) return null;
  const session = await getServerSession(authOptions);
  return (session?.user as SessionUser | undefined)?.id ?? null;
}

const unauthorized = () => fail("UNAUTHORIZED", "로그인이 필요합니다. 다시 로그인해 주세요.", 401);
const conflict = () => fail("CONFLICT", "다른 기기에서 먼저 바뀌었습니다.", 409);

/** 바꾸는 요청은 이 사이트 화면에서 보낸 JSON만 받는다 (다른 사이트가 로그인 쿠키를 빌려 보내는 요청 차단) */
function rejectForeign(req: NextRequest) {
  const site = process.env.NEXTAUTH_URL ? new URL(process.env.NEXTAUTH_URL).origin : req.nextUrl.origin;
  if (req.headers.get("origin") !== site) return fail("FORBIDDEN", "허용되지 않은 요청입니다.", 403);
  if (!req.headers.get("content-type")?.startsWith("application/json") && req.method !== "DELETE") {
    return fail("BAD_REQUEST", "JSON으로 보내야 합니다.", 415);
  }
  return null;
}

async function readBody(req: NextRequest): Promise<{ data: unknown; baseRev?: unknown } | Response> {
  const text = await req.text();
  if (Buffer.byteLength(text) > MAX_BYTES) return fail("TOO_LARGE", "데이터가 1MB를 넘어 저장할 수 없습니다.", 413);
  try {
    return JSON.parse(text);
  } catch {
    return fail("BAD_REQUEST", "JSON 형식이 아닙니다.", 400);
  }
}

export async function GET() {
  const key = await userKey();
  if (!key) return unauthorized();
  try {
    return NextResponse.json(userDataDb().fetch(key));
  } catch (e) {
    return failFrom(e, "account/data GET");
  }
}

export async function POST(req: NextRequest) {
  const bad = rejectForeign(req);
  if (bad) return bad;
  const key = await userKey();
  if (!key) return unauthorized();
  const body = await readBody(req);
  if (body instanceof Response) return body;
  try {
    const row = userDataDb().insert(key, JSON.stringify(migrate(body.data)));
    return row === "conflict" ? conflict() : NextResponse.json(row, { status: 201 });
  } catch (e) {
    return failFrom(e, "account/data POST");
  }
}

export async function PUT(req: NextRequest) {
  const bad = rejectForeign(req);
  if (bad) return bad;
  const key = await userKey();
  if (!key) return unauthorized();
  const body = await readBody(req);
  if (body instanceof Response) return body;
  const baseRev = body.baseRev;
  if (typeof baseRev !== "number" || !Number.isInteger(baseRev) || baseRev < 1) {
    return fail("BAD_REQUEST", "baseRev가 올바르지 않습니다.", 400);
  }
  try {
    const row = userDataDb().update(key, JSON.stringify(migrate(body.data)), baseRev);
    return row === "conflict" ? conflict() : NextResponse.json(row);
  } catch (e) {
    return failFrom(e, "account/data PUT");
  }
}

export async function DELETE(req: NextRequest) {
  const bad = rejectForeign(req);
  if (bad) return bad;
  const key = await userKey();
  if (!key) return unauthorized();
  try {
    userDataDb().remove(key);
    return new Response(null, { status: 204 });
  } catch (e) {
    return failFrom(e, "account/data DELETE");
  }
}

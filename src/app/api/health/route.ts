import { ok } from "@/lib/api-response";
import { timeKST, todayKST } from "@/lib/date";
import { keyStatus } from "@/lib/env";

export const dynamic = "force-dynamic";

export function GET() {
  const keys = keyStatus();
  return ok({
    hasKey: keys.jobalio && keys.qnet,
    keys, // 서비스별 존재 여부(boolean)만. 키 값은 노출하지 않는다
    todayKST: todayKST(),
    timeKST: timeKST(),
  });
}

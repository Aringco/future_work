import { failFrom, ok } from "@/lib/api-response";
import { fetchQnetItems } from "@/lib/sources/qnet-items";

export const dynamic = "force-dynamic";

/** Q-net 종목 목록 (검색용, 약 600개). 클라이언트가 한 번 받아 이름으로 검색한다 */
export async function GET() {
  try {
    const { items, fetchedAt } = await fetchQnetItems();
    return ok(items, { source: "live" }, new Date(fetchedAt));
  } catch (e) {
    return failFrom(e, "api/qnet/items");
  }
}

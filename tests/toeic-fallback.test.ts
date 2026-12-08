import { afterEach, describe, expect, it, vi } from "vitest";

// unstable_cache는 Next 런타임 밖에서는 그대로 함수를 실행하도록 대체
vi.mock("next/cache", () => ({ unstable_cache: <T>(fn: T) => fn, revalidateTag: () => {} }));

describe("fetchToeic 폴백", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("네트워크 오류 → 폴백 데이터 + 안내", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const { fetchToeic } = await import("@/lib/sources/toeic");
    const r = await fetchToeic();
    expect(r.source).toBe("fallback");
    expect(r.items.length).toBeGreaterThan(0);
    expect(r.notice).toContain("수동 데이터");
  });

  it("마크업 변경(표 없음) → 폴백", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html><body>점검 중</body></html>", { status: 200 })));
    const { fetchToeic } = await import("@/lib/sources/toeic");
    const r = await fetchToeic();
    expect(r.source).toBe("fallback");
    expect(r.notice).toContain("구조");
  });
});

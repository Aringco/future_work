"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { useUserData } from "@/hooks/useUserData";
import { applySummary, CART_KEY, examItem, isSaved, jobItem, parseCart, readPending, toggleItem, writePending, CART_MAX, type CartItem, type PickState } from "@/lib/cart";
import type { ExamSchedule } from "@/types/exam";
import type { JobPosting } from "@/types/job";

/**
 * 담기 버튼이 할 일
 * - save: 바로 내 공간에 담을 수 있음 (로그인 + 계정 동기화 준비됨, 또는 로그인 기능 미설정 → 이 브라우저에 저장)
 * - wait: 로그인은 했지만 계정 데이터를 아직 받는 중
 * - login: 로그인해야 담을 수 있음
 */
export type CartMode = "save" | "wait" | "login";

export interface CartApi {
  items: CartItem[];
  loaded: boolean;
  mode: CartMode;
  stateOf: (key: string, type: CartItem["type"]) => PickState;
  /** 카드 담기/빼기. 알림으로 보여 줄 문구 (없으면 null) */
  toggleJob: (job: JobPosting) => string | null;
  toggleExam: (s: ExamSchedule) => string | null;
  remove: (key: string) => void;
  clear: () => void;
  /** [내 공간에 담기] / [저장]: 바로 담거나 로그인 창을 연다 */
  commit: () => void;
}

const CartContext = createContext<CartApi | null>(null);

const SAVED_MSG = "이미 내 공간에 담겨 있습니다. 빼려면 내 공간의 달력에서 일정을 지우세요.";

function loadCart(): CartItem[] {
  try {
    return parseCart(JSON.parse(window.localStorage.getItem(CART_KEY) ?? "[]"));
  } catch {
    return [];
  }
}

function saveCart(items: CartItem[]) {
  try {
    if (items.length) window.localStorage.setItem(CART_KEY, JSON.stringify(items));
    else window.localStorage.removeItem(CART_KEY);
  } catch {
    /* 저장소 접근 불가: 이 화면에서만 유지 */
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const ud = useUserData();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  // 하이드레이션 이후에 읽고, 다른 탭의 변경을 따라간다
  useEffect(() => {
    setItems(loadCart());
    setLoaded(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === CART_KEY) setItems(loadCart());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = useCallback((next: CartItem[]) => {
    itemsRef.current = next;
    setItems(next);
    saveCart(next);
  }, []);

  const mode: CartMode = !auth.configured ? "save" : !auth.ready || !auth.user ? (auth.ready ? "login" : "wait") : ud.syncReady ? "save" : "wait";

  /** 실제로 담기: 결과를 알리고 내 공간으로 이동 */
  const { applyCart, data } = ud;
  const doApply = useCallback(() => {
    const list = itemsRef.current;
    if (!list.length) return;
    const r = applyCart(list);
    update([]);
    writePending(window.localStorage, false);
    toast(applySummary(r));
    if (pathname !== "/my") router.push("/my");
  }, [applyCart, update, toast, pathname, router]);

  // 로그인하고 돌아오면, 계정 데이터를 받은 뒤 자동으로 담는다 (받기 전에 담으면 다른 계정 사본으로 판정되어 버려질 수 있음)
  useEffect(() => {
    if (!loaded || !auth.ready) return;
    if (!readPending(window.localStorage)) {
      writePending(window.localStorage, false); // 오래된 표시 정리
      return;
    }
    if (!items.length) {
      writePending(window.localStorage, false);
      return;
    }
    if (auth.user && ud.syncReady) doApply();
  }, [loaded, auth.ready, auth.user, ud.syncReady, items.length, doApply]);

  const commit = useCallback(() => {
    if (!itemsRef.current.length) return;
    if (mode === "login") setLoginOpen(true);
    else if (mode === "save") doApply();
    else toast("계정 데이터를 불러오는 중입니다. 잠시 후 다시 눌러 주세요.");
  }, [mode, doApply, toast]);

  const startLogin = () => {
    writePending(window.localStorage, true);
    setLoginOpen(false);
    void auth.signInWithGoogle("/my");
  };

  const api = useMemo<CartApi>(() => {
    const keys = new Set(items.map((i) => i.key));
    const stateOf = (key: string, type: CartItem["type"]): PickState => (isSaved(data, { key, type }) ? "saved" : keys.has(key) ? "selected" : "none");
    const toggle = (item: CartItem): string | null => {
      if (isSaved(data, item)) return SAVED_MSG;
      const r = toggleItem(itemsRef.current, item);
      if (r.items === itemsRef.current) return `한 번에 최대 ${CART_MAX}개까지 담을 수 있습니다. 먼저 내 공간에 담아 주세요.`;
      update(r.items);
      return null;
    };
    return {
      items,
      loaded,
      mode,
      stateOf,
      toggleJob: (job) => toggle(jobItem(job)),
      toggleExam: (s) => toggle(examItem(s)),
      remove: (key) => update(itemsRef.current.filter((i) => i.key !== key)),
      clear: () => update([]),
      commit,
    };
  }, [items, loaded, mode, data, update, commit]);

  return (
    <CartContext.Provider value={api}>
      {children}
      <Modal
        open={loginOpen}
        title="로그인하고 내 공간에 담기"
        onClose={() => setLoginOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setLoginOpen(false)}>
              취소
            </Button>
            <Button variant="primary" onClick={startLogin}>
              Google로 로그인
            </Button>
          </>
        }
      >
        <Typography variant="body2">
          선택한 <strong>{items.length}개</strong> 항목을 내 공간(달력·연간 계획)에 저장하려면 Google 계정으로 로그인하세요.
        </Typography>
        <Box component="ul" sx={{ m: 0, mt: 1.5, pl: 2.5, fontSize: 14, color: "text.secondary", "& li + li": { mt: 0.5 } }}>
          <li>로그인하면 선택한 항목이 자동으로 내 공간에 담깁니다.</li>
          <li>내 공간은 계정에 저장되어 다른 PC·휴대폰에서도 볼 수 있습니다.</li>
          <li>이메일·이름·프로필 사진만 받으며, 다른 Google 데이터에는 접근하지 않습니다.</li>
        </Box>
      </Modal>
    </CartContext.Provider>
  );
}

export function useCart(): CartApi {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart는 CartProvider 안에서만 쓸 수 있습니다.");
  return ctx;
}

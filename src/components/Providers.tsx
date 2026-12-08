"use client";

import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/Toast";
import { AuthProvider } from "@/hooks/useAuth";
import { CartProvider } from "@/hooks/useCart";
import { UserDataProvider } from "@/hooks/useUserData";

/** 모든 페이지가 공유하는 상태: 알림 · 로그인 · 사용자 데이터 · 담을 항목 (페이지를 옮겨도 다시 불러오지 않음) */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <UserDataProvider>
          <CartProvider>{children}</CartProvider>
        </UserDataProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

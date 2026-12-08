"use client";

import Alert from "@mui/material/Alert";
import Stack from "@mui/material/Stack";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type Tone = "info" | "error";
interface ToastItem {
  id: number;
  message: string;
  tone: Tone;
}

const ToastContext = createContext<(message: string, tone?: Tone) => void>(() => {});

/** 화면 상단 알림 (상단 내비게이션 바로 아래, 최신 것이 맨 위. 최대 3개, 3.5초 후 사라짐) */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const show = useCallback((message: string, tone: Tone = "info") => {
    const id = ++seq.current;
    setItems((list) => [...list.slice(-2), { id, message, tone }]);
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 3500);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <Stack
        aria-live="polite"
        role="status"
        spacing={1}
        sx={{
          pointerEvents: "none",
          position: "fixed",
          insetInline: 0,
          // 상단 고정 내비게이션(56px) 바로 아래
          top: 68,
          zIndex: (t) => t.zIndex.snackbar,
          alignItems: "center",
          px: 2,
          "@keyframes toast-in": { from: { opacity: 0, transform: "translateY(-8px)" }, to: { opacity: 1, transform: "none" } },
        }}
      >
        {[...items].reverse().map((t) => (
          <Alert
            key={t.id}
            icon={false}
            variant="filled"
            severity={t.tone === "error" ? "error" : "info"}
            sx={{
              pointerEvents: "auto",
              maxWidth: 448,
              py: 0.25,
              fontWeight: 500,
              boxShadow: 6,
              animation: "toast-in .18s ease-out",
              "@media (prefers-reduced-motion: reduce)": { animation: "none" },
              ...(t.tone === "info" && { bgcolor: "var(--app-toast-info)" }),
            }}
          >
            {t.message}
          </Alert>
        ))}
      </Stack>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

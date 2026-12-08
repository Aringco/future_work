import { AppRouterCacheProvider } from "@mui/material-nextjs/v15-appRouter";
import type { Metadata, Viewport } from "next";
import { ThemeRegistry } from "@/components/ThemeRegistry";
import "./globals.css";

export const metadata: Metadata = {
  title: "커리어 대시보드",
  description: "공공기관 채용공고 · 국가기술자격 · 토익 일정과 개인 학습 계획을 한 곳에서",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>
        <AppRouterCacheProvider>
          <ThemeRegistry>{children}</ThemeRegistry>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}

import InitColorSchemeScript from "@mui/material/InitColorSchemeScript";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v15-appRouter";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Providers } from "@/components/Providers";
import { ThemeRegistry } from "@/components/ThemeRegistry";
import "./globals.css";

/** 한글 기본 폰트: public/fonts/NanumSquareNeo의 웹폰트(woff2)를 빌드 때 번들한다 */
const nanumSquareNeo = localFont({
  src: [
    { path: "../../public/fonts/NanumSquareNeo/웹폰트/woff2/NanumSquareNeoTTF-aLt.woff2", weight: "300", style: "normal" },
    { path: "../../public/fonts/NanumSquareNeo/웹폰트/woff2/NanumSquareNeoTTF-bRg.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/NanumSquareNeo/웹폰트/woff2/NanumSquareNeoTTF-cBd.woff2", weight: "700", style: "normal" },
    { path: "../../public/fonts/NanumSquareNeo/웹폰트/woff2/NanumSquareNeoTTF-dEb.woff2", weight: "800", style: "normal" },
    { path: "../../public/fonts/NanumSquareNeo/웹폰트/woff2/NanumSquareNeoTTF-eHv.woff2", weight: "900", style: "normal" },
  ],
  variable: "--font-nanum-square-neo",
  display: "swap",
  // 굵기 5개를 모두 미리 받으면 약 1.9MB → 쓰는 굵기만 필요할 때 받는다
  preload: false,
  adjustFontFallback: false,
});

/**
 * 영문·숫자 폰트: Noto Sans KR의 라틴 글리프만 든 가변 폰트(Fontsource, OFL-1.1).
 * 한글 글리프가 없으므로 한글은 다음 순서인 나눔스퀘어 네오로 넘어간다.
 * (Google Fonts의 Noto Sans KR은 한글 조각까지 함께 선언돼 한글도 Noto로 그려지므로 쓰지 않는다)
 */
const notoSansKr = localFont({
  src: [{ path: "../../node_modules/@fontsource-variable/noto-sans-kr/files/noto-sans-kr-latin-wght-normal.woff2", weight: "100 900", style: "normal" }],
  variable: "--font-noto-sans-kr",
  display: "swap",
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "커리어 대시보드",
  description: "공공기관 채용공고 · 자격시험 · 어학시험 일정과 개인 학습 계획을 한 곳에서",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1220" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // 색 구성 클래스(light/dark)는 InitColorSchemeScript가 하이드레이션 전에 붙이므로 경고를 끈다
    <html lang="ko" className={`${notoSansKr.variable} ${nanumSquareNeo.variable}`} suppressHydrationWarning>
      <body>
        <InitColorSchemeScript attribute="class" defaultMode="system" />
        <AppRouterCacheProvider>
          <ThemeRegistry>
            <Providers>{children}</Providers>
          </ThemeRegistry>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}

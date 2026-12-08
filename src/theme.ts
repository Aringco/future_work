"use client";

import { createTheme } from "@mui/material/styles";

/** 앱 공통 색상 (달력·배지 등 MUI 밖에서도 쓰는 값) */
export const BRAND = { 50: "#eef2ff", 100: "#e0e7ff", 400: "#818cf8", 500: "#6366f1", 600: "#4f46e5", 700: "#4338ca" } as const;

/**
 * 본문 폰트: 영문·숫자는 Noto Sans KR(라틴 subset만 받으므로 한글 글리프 없음),
 * 한글은 다음 순서인 나눔스퀘어 네오로 넘어간다. 두 변수는 app/layout.tsx의 next/font가 정의한다.
 */
export const FONT_FAMILY = [
  "var(--font-noto-sans-kr)",
  "var(--font-nanum-square-neo)",
  '"Apple SD Gothic Neo"',
  '"Malgun Gothic"',
  '"맑은 고딕"',
  "system-ui",
  "sans-serif",
].join(", ");

/**
 * 라이트·다크 두 가지 색 구성. 처음에는 운영체제(Windows) 설정을 따르고,
 * 상단 오른쪽 스위치로 바꾸면 브라우저에 저장된다.
 * MUI 밖 색(globals.css의 --app-* 변수)은 html.dark 클래스에 맞춰 바뀐다.
 */
export const theme = createTheme({
  cssVariables: { colorSchemeSelector: "class" },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: BRAND[600], dark: BRAND[700], light: BRAND[500], contrastText: "#fff" },
        error: { main: "#dc2626" },
        success: { main: "#059669" },
        warning: { main: "#d97706" },
        info: { main: "#0284c7" },
        background: { default: "#f8fafc", paper: "#ffffff" },
        text: { primary: "#0f172a", secondary: "#64748b" },
        divider: "#e2e8f0",
      },
    },
    dark: {
      palette: {
        primary: { main: BRAND[400], dark: BRAND[500], light: "#a5b4fc", contrastText: "#0f172a" },
        error: { main: "#f87171" },
        success: { main: "#34d399" },
        warning: { main: "#fbbf24" },
        info: { main: "#38bdf8" },
        background: { default: "#0b1220", paper: "#111a2e" },
        text: { primary: "#e2e8f0", secondary: "#94a3b8" },
        divider: "#2a3650",
      },
    },
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: FONT_FAMILY,
    button: { textTransform: "none", fontWeight: 700 },
  },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiTextField: { defaultProps: { size: "small" } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: "none" }, outlined: { borderColor: "var(--app-border)" } } },
    // 드롭다운·메뉴는 카드 위에 떠 있는 것이 보이도록 테두리와 한 단계 밝은 배경 (다크 모드에서 카드와 섞여 잘려 보이던 문제)
    MuiAutocomplete: { styleOverrides: { paper: { marginTop: 4, border: "1px solid var(--app-border-strong)", backgroundColor: "var(--app-popup-bg)", boxShadow: "var(--app-popup-shadow)" } } },
    MuiMenu: { styleOverrides: { paper: { border: "1px solid var(--app-border-strong)", backgroundColor: "var(--app-popup-bg)", boxShadow: "var(--app-popup-shadow)" } } },
    MuiTableCell: {
      styleOverrides: { root: { borderColor: "var(--app-border-soft)" }, head: { fontWeight: 600, color: "var(--app-text-muted)", backgroundColor: "var(--app-subtle)" } },
    },
  },
});

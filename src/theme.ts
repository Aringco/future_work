"use client";

import { createTheme } from "@mui/material/styles";

/** 앱 공통 색상 (달력·배지 등 MUI 밖에서도 쓰는 값) */
export const BRAND = { 50: "#eef2ff", 100: "#e0e7ff", 500: "#6366f1", 600: "#4f46e5", 700: "#4338ca" } as const;

export const theme = createTheme({
  cssVariables: true,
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
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "맑은 고딕", system-ui, -apple-system, "Segoe UI", sans-serif',
    button: { textTransform: "none", fontWeight: 600 },
  },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiTextField: { defaultProps: { size: "small" } },
    MuiPaper: { styleOverrides: { outlined: { borderColor: "#e2e8f0" } } },
    MuiTableCell: { styleOverrides: { root: { borderColor: "#f1f5f9" }, head: { fontWeight: 600, color: "#475569", backgroundColor: "#f8fafc" } } },
  },
});

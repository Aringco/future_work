"use client";

import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { Button } from "./Button";

export function Spinner({ label = "불러오는 중" }: { label?: string }) {
  return (
    <Stack role="status" direction="row" spacing={1} sx={{ alignItems: "center", color: "text.secondary", fontSize: 14 }}>
      <CircularProgress size={16} aria-hidden="true" />
      <span>{label}</span>
    </Stack>
  );
}

/** 목록 로딩 스켈레톤 */
export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <Stack spacing={1.5} role="status" aria-label="불러오는 중">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} variant="rounded" height={56} />
      ))}
    </Stack>
  );
}

export function ErrorBox({ title = "데이터를 불러오지 못했습니다", message, onRetry }: { title?: string; message: string; onRetry?: () => void }) {
  return (
    <Alert
      severity="error"
      variant="outlined"
      sx={{ bgcolor: "var(--app-danger-soft)", "& .MuiAlert-message": { minWidth: 0, wordBreak: "keep-all" } }}
      action={
        onRetry && (
          <Button size="sm" variant="danger" onClick={onRetry}>
            다시 시도
          </Button>
        )
      }
    >
      <AlertTitle sx={{ fontWeight: 600, mb: 0.25 }}>{title}</AlertTitle>
      {message}
    </Alert>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ border: "1px dashed var(--app-border-strong)", borderRadius: 2, px: 2, py: 4, textAlign: "center" }}>
      <Typography variant="body2" color="text.secondary">
        {children}
      </Typography>
    </Box>
  );
}

export function Notice({ tone = "amber", children }: { tone?: "amber" | "sky"; children: ReactNode }) {
  return (
    <Alert role="note" severity={tone === "amber" ? "warning" : "info"} variant="outlined" sx={{ py: 0, fontSize: 14, "& .MuiAlert-message": { flex: 1, minWidth: 0 } }}>
      {children}
    </Alert>
  );
}

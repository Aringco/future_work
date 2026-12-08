"use client";

import RefreshIcon from "@mui/icons-material/Refresh";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { timeKST, todayKST } from "@/lib/date";
import { Button } from "./Button";

/** 섹션 헤더용: "마지막 갱신 HH:mm" + 새로고침 버튼 (둘 사이 간격은 여기서 정한다) */
export function LastUpdated({ fetchedAt, loading, onRefresh }: { fetchedAt?: string | null; loading?: boolean; onRefresh: () => void }) {
  let label = "";
  if (fetchedAt) {
    const d = new Date(fetchedAt);
    const sameDay = todayKST(d) === todayKST();
    label = sameDay ? timeKST(d) : `${todayKST(d).slice(5).replace("-", ".")} ${timeKST(d)}`;
  }
  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1.5 }}>
      {label && (
        <Typography variant="caption" color="text.secondary" title="원본 서버에서 받아온 시각 (서버 캐시 기준)">
          마지막 갱신 {label}
        </Typography>
      )}
      <Button
        size="sm"
        onClick={onRefresh}
        disabled={loading}
        aria-label="새로고침"
        startIcon={
          <RefreshIcon
            aria-hidden="true"
            sx={loading ? { animation: "spin 1s linear infinite", "@keyframes spin": { to: { transform: "rotate(360deg)" } } } : undefined}
          />
        }
      >
        새로고침
      </Button>
    </Box>
  );
}

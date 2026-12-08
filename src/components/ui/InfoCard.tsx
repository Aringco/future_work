"use client";

import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { Button } from "./Button";

export interface InfoLine {
  label: string;
  value: ReactNode;
  /** 오늘이 포함된 기간 등 강조 */
  highlight?: boolean;
}

interface InfoCardProps {
  title: string;
  subtitle?: string;
  badges?: ReactNode;
  lines: InfoLine[];
  /** 달력 담기 상태. undefined면 버튼을 숨김 (저장소 준비 전) */
  added?: boolean;
  onToggle?: () => void;
  onDetail: () => void;
  dimmed?: boolean;
}

/** 카드 한 장: 제목 / 구분선 / 요약 줄 / [달력에 담기] [상세보기] */
export function InfoCard({ title, subtitle, badges, lines, added, onToggle, onDetail, dimmed }: InfoCardProps) {
  return (
    <Paper
      component="article"
      variant="outlined"
      aria-label={title}
      sx={{ width: "100%", display: "flex", flexDirection: "column", p: 2, borderRadius: 1, borderColor: "var(--app-border)", opacity: dimmed ? 0.65 : 1, transition: "box-shadow .15s", "&:hover": { boxShadow: "0 4px 12px var(--app-shadow-hover)" } }}
    >
      {badges && (
        <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 0.5, mb: 1 }}>
          {badges}
        </Stack>
      )}
      <Typography component="h3" title={title} sx={{ fontSize: 16, fontWeight: 700, lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", minHeight: "2.8em", wordBreak: "keep-all" }}>
        {title}
      </Typography>
      {subtitle && (
        <Typography variant="body2" color="text.secondary" noWrap title={subtitle} sx={{ mt: 0.25 }}>
          {subtitle}
        </Typography>
      )}
      <Divider sx={{ my: 1.5 }} />
      <Box component="dl" sx={{ m: 0, flex: 1, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 1, rowGap: 0.5, fontSize: 13, alignContent: "start" }}>
        {lines.map((l) => (
          <Box key={l.label} sx={{ display: "contents" }}>
            <Box component="dt" sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>
              {l.label}
            </Box>
            <Box component="dd" sx={{ m: 0, minWidth: 0, fontVariantNumeric: "tabular-nums", color: l.highlight ? "var(--app-success-text)" : "var(--app-text)", fontWeight: l.highlight ? 600 : 400, overflowWrap: "anywhere" }}>
              {l.value}
            </Box>
          </Box>
        ))}
      </Box>
      <Stack spacing={1} sx={{ mt: 2, alignItems: "center" }}>
        {added !== undefined && onToggle && (
          <Tooltip title={added ? "다시 누르면 달력과 연간 계획에서 뺍니다" : "달력에 담고 연간 계획 목표로 추가합니다"}>
            <Button
              variant={added ? "primary" : "secondary"}
              onClick={onToggle}
              aria-label={`${title} ${added ? "달력에서 빼기" : "달력에 담기"}`}
              aria-pressed={added}
              sx={added ? { minWidth: 136 } : { minWidth: 136, borderColor: "primary.main", color: "primary.main", "&:hover": { bgcolor: "var(--app-brand-soft)", borderColor: "primary.main" } }}
            >
              {added ? "담김 ✓" : "달력에 담기"}
            </Button>
          </Tooltip>
        )}
        <Link component="button" type="button" underline="hover" variant="body2" onClick={onDetail} aria-label={`${title} 상세보기`} sx={{ color: "text.secondary" }}>
          상세보기
        </Link>
      </Stack>
    </Paper>
  );
}

"use client";

import ArticleIcon from "@mui/icons-material/ArticleOutlined";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { MouseEvent, ReactNode } from "react";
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

/**
 * 카드 한 장: 제목 / 구분선 / 요약 줄 / [달력에 담기] [상세보기]
 * 카드 아무 곳이나 눌러도 담기·빼기가 된다 (마우스 편의. 키보드·화면낭독기는 같은 기능의 버튼을 쓴다).
 */
export function InfoCard({ title, subtitle, badges, lines, added, onToggle, onDetail, dimmed }: InfoCardProps) {
  const toggleable = added !== undefined && !!onToggle;
  const onCardClick = (e: MouseEvent<HTMLElement>) => {
    if (!toggleable) return;
    // 버튼·링크를 누른 경우와 글자를 드래그해 선택한 경우는 제외
    if ((e.target as HTMLElement).closest("button, a, [role=button]")) return;
    if (window.getSelection()?.toString()) return;
    onToggle();
  };
  return (
    <Paper
      component="article"
      variant="outlined"
      aria-label={title}
      onClick={onCardClick}
      sx={{
        position: "relative",
        width: "100%",
        display: "flex",
        flexDirection: "column",
        p: 2,
        borderRadius: 1,
        borderColor: added ? "primary.main" : "var(--app-border)",
        bgcolor: added ? "var(--app-current-month)" : undefined,
        opacity: dimmed ? 0.65 : 1,
        cursor: toggleable ? "pointer" : undefined,
        transition: "box-shadow .15s, border-color .15s",
        "&:hover": { boxShadow: "0 4px 12px var(--app-shadow-hover)", ...(toggleable && !added ? { borderColor: "primary.light" } : {}) },
      }}
    >
      {added && <CheckCircleIcon aria-hidden="true" sx={{ position: "absolute", top: 10, right: 10, fontSize: 20, color: "primary.main" }} />}
      {badges && (
        <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 0.5, mb: 1 }}>
          {badges}
        </Stack>
      )}
      <Typography
        component="h3"
        title={title}
        sx={{
          fontSize: 16,
          fontWeight: 700,
          lineHeight: 1.4,
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
          minHeight: "2.8em",
          wordBreak: "keep-all",
        }}
      >
        {title}
      </Typography>
      {subtitle && (
        <Typography variant="body2" color="text.secondary" noWrap title={subtitle} sx={{ mt: 0.25 }}>
          {subtitle}
        </Typography>
      )}
      <Divider sx={{ my: 1.5 }} />
      <Box
        component="dl"
        sx={{ m: 0, flex: 1, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 1, rowGap: 0.5, fontSize: 13, alignContent: "start" }}
      >
        {lines.map((l) => (
          <Box key={l.label} sx={{ display: "contents" }}>
            <Box component="dt" sx={{ color: "text.secondary", whiteSpace: "nowrap" }}>
              {l.label}
            </Box>
            <Box
              component="dd"
              sx={{
                m: 0,
                minWidth: 0,
                fontVariantNumeric: "tabular-nums",
                color: l.highlight ? "var(--app-success-text)" : "var(--app-text)",
                fontWeight: l.highlight ? 600 : 400,
                overflowWrap: "anywhere",
              }}
            >
              {l.value}
            </Box>
          </Box>
        ))}
      </Box>
      <Stack spacing={1} sx={{ mt: 2 }}>
        {toggleable && (
          <Tooltip title={added ? "다시 누르면 달력과 연간 계획에서 뺍니다" : "달력에 담고 연간 계획 목표로 추가합니다 (카드를 눌러도 됩니다)"}>
            <Button
              variant={added ? "primary" : "secondary"}
              onClick={onToggle}
              aria-label={`${title} ${added ? "달력에서 빼기" : "달력에 담기"}`}
              aria-pressed={added}
              sx={
                added
                  ? { width: "100%" }
                  : {
                      width: "100%",
                      borderColor: "primary.main",
                      color: "primary.main",
                      "&:hover": { bgcolor: "var(--app-brand-soft)", borderColor: "primary.main" },
                    }
              }
            >
              {added ? "담김 ✓" : "달력에 담기"}
            </Button>
          </Tooltip>
        )}
        <Button
          variant="secondary"
          size="sm"
          onClick={onDetail}
          aria-label={`${title} 상세보기`}
          startIcon={<ArticleIcon aria-hidden="true" />}
          sx={{ width: "100%" }}
        >
          상세보기
        </Button>
      </Stack>
    </Paper>
  );
}

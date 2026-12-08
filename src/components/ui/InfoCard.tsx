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
import type { PickState } from "@/lib/cart";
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
  /** 담기 상태: none(안 고름) · selected(담을 항목에 있음) · saved(이미 내 공간에 있음). undefined면 버튼을 숨김 (준비 전) */
  pick?: PickState;
  onToggle?: () => void;
  onDetail: () => void;
  dimmed?: boolean;
}

const PICK_LABEL: Record<PickState, { text: string; action: string; tip: string }> = {
  none: { text: "담기", action: "담기", tip: "담을 항목에 넣습니다. 아래 [내 공간에 담기]로 달력·연간 계획에 한 번에 담습니다 (카드를 눌러도 됩니다)" },
  selected: { text: "선택됨 ✓", action: "선택 해제", tip: "다시 누르면 담을 항목에서 뺍니다" },
  saved: { text: "내 공간에 담김", action: "내 공간에 담김", tip: "이미 내 공간의 달력·연간 계획에 있습니다" },
};

/**
 * 카드 한 장: 제목 / 구분선 / 요약 줄 / [담기] [상세보기]
 * 카드 아무 곳이나 눌러도 담기·빼기가 된다 (마우스 편의. 키보드·화면낭독기는 같은 기능의 버튼을 쓴다).
 */
export function InfoCard({ title, subtitle, badges, lines, pick, onToggle, onDetail, dimmed }: InfoCardProps) {
  const toggleable = pick !== undefined && !!onToggle;
  const selected = pick === "selected";
  const saved = pick === "saved";
  const marked = selected || saved;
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
        borderColor: selected ? "primary.main" : saved ? "success.main" : "var(--app-border)",
        bgcolor: marked ? "var(--app-current-month)" : undefined,
        opacity: dimmed ? 0.65 : 1,
        cursor: toggleable && !saved ? "pointer" : undefined,
        transition: "box-shadow .15s, border-color .15s",
        "&:hover": { boxShadow: "0 4px 12px var(--app-shadow-hover)", ...(toggleable && !marked ? { borderColor: "primary.light" } : {}) },
      }}
    >
      {marked && <CheckCircleIcon aria-hidden="true" sx={{ position: "absolute", top: 10, right: 10, fontSize: 20, color: saved ? "success.main" : "primary.main" }} />}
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
          <Tooltip title={PICK_LABEL[pick].tip}>
            <Button
              variant={selected ? "primary" : "secondary"}
              onClick={onToggle}
              aria-label={`${title} ${PICK_LABEL[pick].action}`}
              aria-pressed={saved ? undefined : selected}
              sx={
                selected
                  ? { width: "100%" }
                  : saved
                    ? { width: "100%", borderColor: "success.main", color: "var(--app-success-text)", "&:hover": { borderColor: "success.main" } }
                    : {
                        width: "100%",
                        borderColor: "primary.main",
                        color: "primary.main",
                        "&:hover": { bgcolor: "var(--app-brand-soft)", borderColor: "primary.main" },
                      }
              }
            >
              {PICK_LABEL[pick].text}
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

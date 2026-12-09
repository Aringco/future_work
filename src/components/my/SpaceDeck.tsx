"use client";

import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import HomeIcon from "@mui/icons-material/Home";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Checkbox from "@mui/material/Checkbox";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export interface Slide {
  id: string;
  title: string;
  content: ReactNode;
  /** 이름 옆 빨간 원 배지 (0이면 없음) */
  badge?: number;
  /** 배지의 뜻 (화면 낭독기용). 예) "기록할 일정 3건" */
  badgeLabel?: string;
}

export interface SpaceDeckProps {
  /** 전체 슬라이드 (설정에서 숨긴 것도 포함, 순서대로) */
  slides: Slide[];
  /** 보이는 슬라이드 id (순서는 slides 기준) */
  visible: string[];
  /** 설정에서 고른 슬라이드 (톱니바퀴 메뉴의 체크). 필요한 동작 때문에 잠깐 열린 화면은 visible에만 있다. 없으면 visible */
  chosen?: string[];
  active: string;
  onActive: (id: string) => void;
  home: string;
  onHome: (id: string) => void;
  onVisibleChange: (visible: string[]) => void;
}

/**
 * 내 공간 슬라이드. 한 번에 한 장씩 보이고, 위쪽 막대에서 이전/다음·슬라이드 이름으로 이동한다.
 * 오른쪽 위 집 아이콘: 지금 슬라이드를 첫 화면으로 · 톱니바퀴: 보이는 화면 고르기.
 * 모든 슬라이드를 계속 그려 두고(입력 중인 내용·달력 상태 유지) 안 보이는 장은 inert로 숨긴다.
 */
export function SpaceDeck({ slides, visible, chosen = visible, active, onActive, home, onHome, onVisibleChange }: SpaceDeckProps) {
  const uid = useId();
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const shown = slides.filter((s) => visible.includes(s.id));
  const index = Math.max(0, shown.findIndex((s) => s.id === active));
  const current = shown[index];
  const isHome = current?.id === home;

  const go = (i: number, focus = false) => {
    const s = shown[(i + shown.length) % shown.length];
    if (!s) return;
    onActive(s.id);
    if (focus) tabRefs.current[s.id]?.focus();
  };

  const onTabKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") go(index + 1, true);
    else if (e.key === "ArrowLeft") go(index - 1, true);
    else if (e.key === "Home") go(0, true);
    else if (e.key === "End") go(shown.length - 1, true);
    else return;
    e.preventDefault();
  };

  const toggleVisible = (id: string) => {
    const on = chosen.includes(id);
    if (on && chosen.length <= 1) return; // 마지막 한 장은 끌 수 없다
    onVisibleChange(on ? chosen.filter((v) => v !== id) : slides.map((s) => s.id).filter((s) => s === id || chosen.includes(s)));
  };

  return (
    <Box component="section" aria-roledescription="carousel" aria-label="내 공간 화면" id="space-deck">
      <Paper variant="outlined" sx={{ display: "flex", alignItems: "center", gap: 0.5, px: 1, py: 0.75, mb: 2, borderRadius: 3, flexWrap: "wrap" }}>
        <IconButton size="small" aria-label="이전 화면" onClick={() => go(index - 1)} disabled={shown.length < 2}>
          <ChevronLeftIcon />
        </IconButton>
        <Stack direction="row" role="tablist" aria-label="화면 고르기" onKeyDown={onTabKey} sx={{ flex: 1, minWidth: 0, gap: 0.5, overflowX: "auto", scrollbarWidth: "none" }}>
          {shown.map((s) => {
            const selected = s.id === current?.id;
            return (
              <ButtonBase
                key={s.id}
                ref={(el: HTMLButtonElement | null) => {
                  tabRefs.current[s.id] = el;
                }}
                role="tab"
                id={`${uid}-tab-${s.id}`}
                aria-selected={selected}
                aria-controls={`${uid}-panel-${s.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => onActive(s.id)}
                aria-label={s.badge ? `${s.title}${s.id === home ? " 첫 화면" : ""} (${s.badgeLabel ?? `${s.badge}건`})` : undefined}
                sx={{
                  flexShrink: 0,
                  px: 1.5,
                  py: 0.75,
                  borderRadius: 2,
                  fontSize: 14,
                  fontWeight: selected ? 700 : 500,
                  whiteSpace: "nowrap",
                  color: selected ? "var(--app-brand-text)" : "text.secondary",
                  bgcolor: selected ? "var(--app-brand-soft)" : "transparent",
                  "&:hover": { bgcolor: selected ? "var(--app-brand-soft-hover)" : "action.hover" },
                }}
              >
                {s.title}
                {s.id === home && <HomeIcon aria-label="첫 화면" sx={{ fontSize: 15, ml: 0.5 }} />}
                {!!s.badge && <CountBubble count={s.badge} />}
              </ButtonBase>
            );
          })}
        </Stack>
        <IconButton size="small" aria-label="다음 화면" onClick={() => go(index + 1)} disabled={shown.length < 2}>
          <ChevronRightIcon />
        </IconButton>
        <Box sx={{ width: "1px", alignSelf: "stretch", bgcolor: "divider", mx: 0.5 }} />
        <IconButton
          size="small"
          aria-label="이 화면을 내 공간 첫 화면으로"
          title={isHome ? "내 공간에 들어오면 이 화면이 먼저 보입니다" : "이 화면을 내 공간 첫 화면으로"}
          aria-pressed={isHome}
          onClick={() => current && onHome(current.id)}
          color={isHome ? "primary" : "default"}
        >
          {isHome ? <HomeIcon /> : <HomeOutlinedIcon />}
        </IconButton>
        <IconButton size="small" aria-label="보이는 화면 설정" title="보이는 화면 설정" aria-haspopup="menu" aria-expanded={!!menuAnchor} onClick={(e) => setMenuAnchor(e.currentTarget)}>
          <SettingsIcon />
        </IconButton>
        <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
          <Typography variant="caption" color="text.secondary" component="li" role="presentation" sx={{ display: "block", px: 2, pt: 0.5, pb: 1 }}>
            보이는 화면 (최소 1개)
          </Typography>
          {slides.map((s) => {
            const on = chosen.includes(s.id);
            return (
              <MenuItem key={s.id} role="menuitemcheckbox" aria-checked={on} onClick={() => toggleVisible(s.id)} disabled={on && chosen.length <= 1} dense>
                <ListItemIcon>
                  <Checkbox edge="start" size="small" checked={on} tabIndex={-1} disableRipple sx={{ p: 0 }} />
                </ListItemIcon>
                <ListItemText>{s.title}</ListItemText>
                {s.id === home && <HomeIcon aria-label="첫 화면" sx={{ fontSize: 16, ml: 1, color: "primary.main" }} />}
              </MenuItem>
            );
          })}
        </Menu>
      </Paper>

      <Box sx={{ position: "relative" }}>
        {slides.map((s) => {
          const on = s.id === current?.id;
          if (!visible.includes(s.id)) return null;
          return (
            <Box
              key={s.id}
              role="tabpanel"
              id={`${uid}-panel-${s.id}`}
              aria-labelledby={`${uid}-tab-${s.id}`}
              aria-roledescription="slide"
              data-slide={s.id}
              data-active={on ? "true" : "false"}
              inert={!on}
              sx={
                on
                  ? { position: "relative", animation: "space-slide-in .2s ease-out", "@keyframes space-slide-in": { from: { opacity: 0, transform: "translateX(12px)" }, to: { opacity: 1, transform: "none" } }, "@media (prefers-reduced-motion: reduce)": { animation: "none" } }
                  : { position: "absolute", inset: "0 0 auto 0", visibility: "hidden", pointerEvents: "none", height: 0, overflow: "hidden" }
              }
            >
              {s.content}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

/** 슬라이드 이름 옆 빨간 원 (건수) */
function CountBubble({ count }: { count: number }) {
  return (
    <Box
      component="span"
      aria-hidden="true"
      sx={{ ml: 0.75, minWidth: 18, height: 18, px: 0.5, borderRadius: 9, bgcolor: "error.main", color: "error.contrastText", fontSize: 11, fontWeight: 700, lineHeight: "18px", textAlign: "center" }}
    >
      {count > 99 ? "99+" : count}
    </Box>
  );
}

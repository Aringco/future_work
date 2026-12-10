"use client";

import CloseIcon from "@mui/icons-material/Close";
import MenuIcon from "@mui/icons-material/Menu";
import AppBar from "@mui/material/AppBar";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import Stack from "@mui/material/Stack";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AccountButton } from "@/components/AccountButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { usePendingFootprints } from "@/hooks/usePendingFootprints";

/** ①~④는 메인 화면의 섹션 ("/#id"라 내 공간에서도 메인의 해당 섹션으로 간다), 내 공간은 별도 페이지 */
const NAV = [
  { href: "/#jobs", label: "채용공고" },
  { href: "/#local-jobs", label: "지방 채용" },
  { href: "/#qnet", label: "자격사항" },
  { href: "/#toeic", label: "어학자격" },
  { href: "/my", label: "내 공간", page: true },
];

const pendingLabel = (n: number) => `기록할 일정 ${n}건`;

/**
 * 상단 바 (모든 페이지 공통).
 * 데스크톱: 가로 메뉴. 모바일(sm 미만): 왼쪽 ☰ 버튼 → 옆에서 나오는 메뉴(사이드바).
 * 내 발자취(내 공간의 슬라이드)에 기록할 일정이 있으면 내 공간 메뉴에 빨간 원 배지(건수).
 */
export function AppHeader() {
  const pathname = usePathname();
  const pending = usePendingFootprints();
  const [open, setOpen] = useState(false);

  const badgeFor = (href: string) => (href === "/my" && pending > 0 ? pending : 0);

  return (
    <AppBar position="sticky" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: "divider", bgcolor: "var(--app-appbar)", backdropFilter: "blur(8px)" }}>
      <Container maxWidth="lg">
        <Toolbar disableGutters variant="dense" sx={{ gap: { xs: 1, sm: 2 }, minHeight: 56 }}>
          <IconButton edge="start" aria-label="메뉴 열기" aria-controls="nav-drawer" aria-expanded={open} onClick={() => setOpen(true)} sx={{ display: { xs: "inline-flex", sm: "none" } }}>
            <Badge color="error" variant="dot" invisible={pending === 0} overlap="circular">
              <MenuIcon />
            </Badge>
          </IconButton>
          <Link component={NextLink} href="/" underline="none" color="text.primary" sx={{ flexShrink: 0, fontWeight: 800, letterSpacing: "-0.02em" }}>
            커리어 대시보드
          </Link>
          <Stack component="nav" aria-label="섹션 바로가기" direction="row" spacing={0.5} sx={{ minWidth: 0, overflowX: "auto", display: { xs: "none", sm: "flex" }, py: 0.75 }}>
            {NAV.map((n) => {
              const current = n.page && pathname === n.href;
              const count = badgeFor(n.href);
              return (
                <Link
                  key={n.href}
                  {...(n.page ? { component: NextLink } : {})}
                  href={n.href}
                  underline="none"
                  color={current ? "text.primary" : "text.secondary"}
                  aria-current={current ? "page" : undefined}
                  aria-label={count ? `${n.label} (${pendingLabel(count)})` : undefined}
                  sx={{
                    position: "relative",
                    whiteSpace: "nowrap",
                    borderRadius: 1,
                    px: 1,
                    py: 0.5,
                    fontSize: 14,
                    ...(n.page ? { fontWeight: 700, color: current ? "primary.main" : "text.primary" } : {}),
                    "&:hover": { bgcolor: "action.hover", color: "text.primary" },
                  }}
                >
                  {n.label}
                  {count > 0 && <CountDot count={count} />}
                </Link>
              );
            })}
          </Stack>
          <Box sx={{ flex: 1, display: { xs: "block", sm: "none" } }} />
          <ThemeToggle />
          <AccountButton />
        </Toolbar>
      </Container>

      <Drawer id="nav-drawer" anchor="left" open={open} onClose={() => setOpen(false)} slotProps={{ paper: { sx: { width: 260, bgcolor: "background.paper" } } }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, py: 1.25, borderBottom: 1, borderColor: "divider" }}>
          <Typography sx={{ fontWeight: 800, letterSpacing: "-0.02em" }}>커리어 대시보드</Typography>
          <IconButton size="small" aria-label="메뉴 닫기" onClick={() => setOpen(false)}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
        <List component="nav" aria-label="메뉴" dense subheader={<ListSubheader sx={{ bgcolor: "transparent" }}>메인</ListSubheader>}>
          {NAV.filter((n) => !n.page).map((n) => (
            <ListItemButton key={n.href} component="a" href={n.href} onClick={() => setOpen(false)}>
              <ListItemText primary={n.label} />
            </ListItemButton>
          ))}
          <ListSubheader sx={{ bgcolor: "transparent" }}>나의 기록</ListSubheader>
          {NAV.filter((n) => n.page).map((n) => {
            const current = pathname === n.href;
            const count = badgeFor(n.href);
            return (
              <ListItemButton
                key={n.href}
                component={NextLink}
                href={n.href}
                selected={current}
                aria-current={current ? "page" : undefined}
                aria-label={count ? `${n.label} (${pendingLabel(count)})` : undefined}
                onClick={() => setOpen(false)}
              >
                <ListItemText primary={n.label} slotProps={{ primary: { sx: { fontWeight: 700 } } }} />
                {count > 0 && <Badge color="error" badgeContent={count} max={99} sx={{ mr: 1.5 }} />}
              </ListItemButton>
            );
          })}
        </List>
      </Drawer>
    </AppBar>
  );
}

/** 메뉴 글자 오른쪽 위 빨간 원 (건수) */
function CountDot({ count }: { count: number }) {
  return (
    <Box
      component="span"
      aria-hidden="true"
      sx={{
        position: "absolute",
        top: -6,
        right: -6,
        minWidth: 18,
        height: 18,
        px: 0.5,
        borderRadius: 9,
        bgcolor: "error.main",
        color: "error.contrastText",
        fontSize: 11,
        fontWeight: 700,
        lineHeight: "18px",
        textAlign: "center",
        boxShadow: "0 0 0 2px var(--mui-palette-background-default)",
      }}
    >
      {count > 99 ? "99+" : count}
    </Box>
  );
}

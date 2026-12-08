"use client";

import AppBar from "@mui/material/AppBar";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Toolbar from "@mui/material/Toolbar";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { AccountButton } from "@/components/AccountButton";
import { ThemeToggle } from "@/components/ThemeToggle";

/** ①②③은 메인 화면의 섹션 ("/#id"라 내 공간에서도 메인의 해당 섹션으로 간다), 내 공간은 별도 페이지 */
const NAV = [
  { href: "/#jobs", label: "채용공고" },
  { href: "/#qnet", label: "자격사항" },
  { href: "/#toeic", label: "어학자격" },
  { href: "/my", label: "내 공간", page: true },
  { href: "/footprints", label: "내 발자취", page: true },
];

/** 상단 바 (모든 페이지 공통) */
export function AppHeader() {
  const pathname = usePathname();
  return (
    <AppBar position="sticky" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: "divider", bgcolor: "var(--app-appbar)", backdropFilter: "blur(8px)" }}>
      <Container maxWidth="lg">
        <Toolbar disableGutters variant="dense" sx={{ gap: 2, minHeight: 56 }}>
          <Link component={NextLink} href="/" underline="none" color="text.primary" sx={{ flexShrink: 0, fontWeight: 800, letterSpacing: "-0.02em" }}>
            커리어 대시보드
          </Link>
          <Stack component="nav" aria-label="섹션 바로가기" direction="row" spacing={0.5} sx={{ minWidth: 0, overflowX: "auto" }}>
            {NAV.map((n) => {
              const current = n.page && pathname === n.href;
              return (
                <Link
                  key={n.href}
                  {...(n.page ? { component: NextLink } : {})}
                  href={n.href}
                  underline="none"
                  color={current ? "text.primary" : "text.secondary"}
                  aria-current={current ? "page" : undefined}
                  sx={{
                    whiteSpace: "nowrap",
                    borderRadius: 1,
                    px: 1,
                    py: 0.5,
                    fontSize: 14,
                    // 좁은 화면에서는 섹션 바로가기를 숨기고 내 공간만 보인다
                    ...(n.page ? { fontWeight: 700, color: current ? "primary.main" : "text.primary" } : { display: { xs: "none", sm: "inline" } }),
                    "&:hover": { bgcolor: "action.hover", color: "text.primary" },
                  }}
                >
                  {n.label}
                </Link>
              );
            })}
          </Stack>
          <ThemeToggle />
          <AccountButton />
        </Toolbar>
      </Container>
    </AppBar>
  );
}

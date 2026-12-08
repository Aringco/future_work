"use client";

import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import NextLink from "next/link";

const LINKS = [
  { href: "/terms", label: "이용약관" },
  { href: "/privacy", label: "개인정보처리방침", strong: true },
];

/** 바닥글: 이용약관·개인정보처리방침 링크 (로그인 없이 볼 수 있는 모든 페이지에 둔다) */
export function LegalLinks() {
  return (
    <Stack component="nav" aria-label="약관 및 정책" direction="row" spacing={2} sx={{ mt: 1.5 }}>
      {LINKS.map((l) => (
        <Link key={l.href} component={NextLink} href={l.href} variant="caption" color="text.secondary" underline="hover" sx={l.strong ? { fontWeight: 700 } : undefined}>
          {l.label}
        </Link>
      ))}
    </Stack>
  );
}

import Chip from "@mui/material/Chip";
import type { SxProps, Theme } from "@mui/material/styles";
import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "brand" | "green" | "amber" | "red" | "sky" | "violet";

const TONES: Record<BadgeTone, { bg: string; fg: string }> = {
  neutral: { bg: "var(--badge-neutral-bg)", fg: "var(--badge-neutral-fg)" },
  brand: { bg: "var(--badge-brand-bg)", fg: "var(--badge-brand-fg)" },
  green: { bg: "var(--badge-green-bg)", fg: "var(--badge-green-fg)" },
  amber: { bg: "var(--badge-amber-bg)", fg: "var(--badge-amber-fg)" },
  red: { bg: "var(--badge-red-bg)", fg: "var(--badge-red-fg)" },
  sky: { bg: "var(--badge-sky-bg)", fg: "var(--badge-sky-fg)" },
  violet: { bg: "var(--badge-violet-bg)", fg: "var(--badge-violet-fg)" },
};

/** 작은 상태 표시 (MUI Chip) */
export function Badge({ tone = "neutral", children, sx }: { tone?: BadgeTone; children: ReactNode; sx?: SxProps<Theme> }) {
  const c = TONES[tone];
  return (
    <Chip
      component="span"
      size="small"
      label={children}
      sx={[
        { height: 22, borderRadius: 1.5, bgcolor: c.bg, color: c.fg, fontWeight: 600, fontSize: 12, "& .MuiChip-label": { px: 0.75 } },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  );
}

import Chip from "@mui/material/Chip";
import type { SxProps, Theme } from "@mui/material/styles";
import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "brand" | "green" | "amber" | "red" | "sky" | "violet";

const TONES: Record<BadgeTone, { bg: string; fg: string }> = {
  neutral: { bg: "#f1f5f9", fg: "#334155" },
  brand: { bg: "#eef2ff", fg: "#4338ca" },
  green: { bg: "#ecfdf5", fg: "#047857" },
  amber: { bg: "#fffbeb", fg: "#92400e" },
  red: { bg: "#fef2f2", fg: "#b91c1c" },
  sky: { bg: "#f0f9ff", fg: "#0369a1" },
  violet: { bg: "#f5f3ff", fg: "#6d28d9" },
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

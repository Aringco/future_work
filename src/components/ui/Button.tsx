"use client";

import MuiButton, { type ButtonProps as MuiButtonProps } from "@mui/material/Button";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

const MAP: Record<Variant, Pick<MuiButtonProps, "variant" | "color">> = {
  primary: { variant: "contained", color: "primary" },
  secondary: { variant: "outlined", color: "inherit" },
  ghost: { variant: "text", color: "inherit" },
  danger: { variant: "outlined", color: "error" },
};

export interface ButtonProps extends Omit<MuiButtonProps, "variant" | "size" | "color"> {
  variant?: Variant;
  size?: Size;
}

/** 앱 공통 버튼 (MUI Button 래퍼). secondary/ghost는 회색 계열 */
export function Button({ variant = "secondary", size = "md", sx, ...rest }: ButtonProps) {
  const m = MAP[variant];
  return (
    <MuiButton
      {...m}
      size={size === "sm" ? "small" : "medium"}
      sx={[
        { flexShrink: 0, whiteSpace: "nowrap" },
        variant === "secondary" && { borderColor: "var(--app-border-strong)", color: "var(--app-text)", bgcolor: "background.paper" },
        variant === "ghost" && { color: "var(--app-text-muted)" },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...rest}
    />
  );
}

"use client";

import Typography from "@mui/material/Typography";
import { useAuth } from "@/hooks/useAuth";

/** 바닥글: 개인 데이터가 어디에 저장되는지 (로그인 여부에 따라) */
export function StorageNote({ prefix }: { prefix?: string }) {
  const { user, configured } = useAuth();
  const where = user
    ? "개인 일정·계획은 이 브라우저와 로그인한 계정에 저장됩니다."
    : `개인 일정·계획은 이 브라우저에만 저장됩니다${configured ? " (로그인하면 계정에 저장되어 다른 기기에서도 볼 수 있습니다)" : ""}.`;
  return (
    <Typography variant="caption" color="text.secondary">
      {prefix ? `${prefix} ` : ""}
      {where}
    </Typography>
  );
}

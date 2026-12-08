import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";

interface SectionProps {
  id: string;
  /** 제목 앞 번호 (①②…). 없으면 번호 없이 */
  index?: number;
  title: string;
  description?: string;
  /** 제목 오른쪽 영역 (마지막 갱신 시각, 새로고침 버튼 등) */
  actions?: ReactNode;
  children: ReactNode;
}

const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"];

export function Section({ id, index, title, description, actions, children }: SectionProps) {
  const headingId = `${id}-title`;
  return (
    // position: relative — 내부 visuallyHidden 요소가 섹션 밖으로 넘치지 않도록 (모바일 가로 스크롤 방지)
    <Paper component="section" id={id} aria-labelledby={headingId} variant="outlined" sx={{ position: "relative", borderRadius: 4, boxShadow: "0 1px 2px var(--app-shadow)" }}>
      <Box component="header" sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 1.5, borderBottom: 1, borderColor: "var(--app-border-soft)", px: { xs: 2.5, sm: 3 }, py: 2 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" id={headingId} sx={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.01em" }}>
            {index !== undefined && (
              <Box component="span" aria-hidden="true" sx={{ mr: 0.75, color: "primary.main" }}>
                {CIRCLED[index - 1] ?? index}
              </Box>
            )}
            {title}
          </Typography>
          {description && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
              {description}
            </Typography>
          )}
        </Box>
        {actions && <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>{actions}</Box>}
      </Box>
      <Box sx={{ px: { xs: 2.5, sm: 3 }, py: 2.5 }}>{children}</Box>
    </Paper>
  );
}

"use client";

import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Box from "@mui/material/Box";
import { useEffect, useState, type ReactNode } from "react";

const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"];

interface AccordionSectionProps {
  id: string;
  index: number;
  title: string;
  description?: string;
  /** 접힌 상태에서도 보이는 요약 (건수 배지 등). 버튼 안에 들어가므로 상호작용 요소는 넣지 않는다 */
  summary?: ReactNode;
  /** 펼친 영역 맨 위 오른쪽 (새로고침 등) */
  actions?: ReactNode;
  defaultExpanded?: boolean;
  /** 처음 펼친 뒤에만 렌더 (데이터를 펼칠 때 불러오기 위해) */
  children: ReactNode;
}

/**
 * 누르면 아래로 펼쳐지는 섹션. 바깥 `section[id]`는 내비게이션 앵커와 섹션 순서를 위해 유지한다.
 * 주소의 #id가 이 섹션을 가리키면 자동으로 펼친다.
 */
export function AccordionSection({ id, index, title, description, summary, actions, defaultExpanded = false, children }: AccordionSectionProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [opened, setOpened] = useState(defaultExpanded);
  const titleId = `${id}-title`;

  useEffect(() => {
    const sync = () => {
      if (window.location.hash === `#${id}`) {
        setExpanded(true);
        setOpened(true);
      }
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [id]);

  return (
    <Box component="section" id={id} aria-labelledby={titleId} sx={{ position: "relative", minWidth: 0 }}>
      <Accordion
        expanded={expanded}
        onChange={(_, open) => {
          setExpanded(open);
          if (open) setOpened(true);
        }}
        disableGutters
        variant="outlined"
        slots={{ heading: "h2" }}
        slotProps={{ heading: { style: { margin: 0 } } }}
        sx={{ borderRadius: "16px !important", overflow: "hidden", boxShadow: "0 1px 2px var(--app-shadow)", "&::before": { display: "none" } }}
      >
        <AccordionSummary
          expandIcon={<ExpandMoreIcon />}
          aria-controls={`${id}-content`}
          id={`${id}-header`}
          sx={{ px: { xs: 2.5, sm: 3 }, py: 1, "& .MuiAccordionSummary-content": { my: 1.25, alignItems: "center", gap: 1.5, minWidth: 0 } }}
        >
          <Box component="span" sx={{ display: "block", minWidth: 0, flex: 1 }}>
            <Box component="span" id={titleId} sx={{ display: "block", fontSize: 18, fontWeight: 700, letterSpacing: "-0.01em", color: "text.primary" }}>
              <Box component="span" aria-hidden="true" sx={{ mr: 0.75, color: "primary.main" }}>
                {CIRCLED[index - 1] ?? index}
              </Box>
              {title}
            </Box>
            {description && (
              <Box component="span" sx={{ display: "block", mt: 0.25, fontSize: 14, fontWeight: 400, color: "text.secondary" }}>
                {description}
              </Box>
            )}
          </Box>
          {summary && (
            <Box component="span" sx={{ display: "flex", flexShrink: 0, gap: 0.75, alignItems: "center" }}>
              {summary}
            </Box>
          )}
        </AccordionSummary>
        <AccordionDetails id={`${id}-content`} sx={{ px: { xs: 2.5, sm: 3 }, pt: 0, pb: 3, minWidth: 0 }}>
          {opened && (
            <>
              {actions && <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "center", gap: 1, mb: 1.5 }}>{actions}</Box>}
              {children}
            </>
          )}
        </AccordionDetails>
      </Accordion>
    </Box>
  );
}

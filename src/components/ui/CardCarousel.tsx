"use client";

import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

const GAP = 16; // px (theme spacing 2)
const MAX_DOTS = 12;

interface CardCarouselProps<T> {
  items: T[];
  getKey: (item: T) => string;
  renderCard: (item: T) => ReactNode;
  /** 스크린리더용 목록 이름 */
  label: string;
}

/**
 * 가로로 넘기는 카드 목록. 데스크톱 5개, 태블릿 3개, 작은 태블릿 2개, 휴대폰 1개씩 보인다.
 * 화살표는 한 화면씩 이동, 아래 점은 페이지 위치. 터치·트랙패드로 밀어서 넘길 수도 있다.
 */
export function CardCarousel<T>({ items, getKey, renderCard, label }: CardCarouselProps<T>) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState({ page: 0, pages: 1, atStart: true, atEnd: true });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const card = el.firstElementChild as HTMLElement | null;
    const step = card ? card.offsetWidth + GAP : el.clientWidth;
    const perView = Math.max(1, Math.round((el.clientWidth + GAP) / step));
    const pages = Math.max(1, Math.ceil(items.length / perView));
    const page = Math.min(pages - 1, Math.round(el.scrollLeft / (perView * step)));
    setState({ page, pages, atStart: el.scrollLeft <= 1, atEnd: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 });
  }, [items.length]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [measure]);

  const scrollPage = (dir: -1 | 1) => ref.current?.scrollBy({ left: dir * (ref.current.clientWidth + GAP), behavior: "smooth" });
  const goto = (page: number) => ref.current?.scrollTo({ left: page * (ref.current.clientWidth + GAP), behavior: "smooth" });

  const arrowSx = { position: "absolute", top: "calc(50% - 28px)", display: { xs: "none", sm: "inline-flex" }, color: "primary.main", "&.Mui-disabled": { color: "var(--app-border-strong)" } } as const;

  return (
    <Box sx={{ position: "relative", minWidth: 0, px: { xs: 0, sm: 5 } }}>
      <IconButton aria-label={`${label} 이전`} onClick={() => scrollPage(-1)} disabled={state.atStart} sx={{ ...arrowSx, left: 0 }}>
        <ChevronLeftIcon sx={{ fontSize: 36 }} />
      </IconButton>
      <Box
        ref={ref}
        role="list"
        aria-label={label}
        sx={{
          display: "flex",
          gap: `${GAP}px`,
          overflowX: "auto",
          scrollSnapType: "x mandatory",
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
          py: 0.5,
        }}
      >
        {items.map((item) => (
          <Box
            role="listitem"
            key={getKey(item)}
            sx={{
              flex: "0 0 auto",
              display: "flex",
              scrollSnapAlign: "start",
              width: { xs: "86%", sm: `calc((100% - ${GAP}px) / 2)`, md: `calc((100% - ${2 * GAP}px) / 3)`, lg: `calc((100% - ${4 * GAP}px) / 5)` },
            }}
          >
            {renderCard(item)}
          </Box>
        ))}
      </Box>
      <IconButton aria-label={`${label} 다음`} onClick={() => scrollPage(1)} disabled={state.atEnd} sx={{ ...arrowSx, right: 0 }}>
        <ChevronRightIcon sx={{ fontSize: 36 }} />
      </IconButton>

      {state.pages > 1 &&
        (state.pages <= MAX_DOTS ? (
          <Box sx={{ mt: 1.5, display: "flex", justifyContent: "center", gap: 1 }}>
            {Array.from({ length: state.pages }, (_, i) => (
              <ButtonBase
                key={i}
                aria-label={`${i + 1}페이지`}
                aria-current={i === state.page ? "true" : undefined}
                onClick={() => goto(i)}
                sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: i === state.page ? "primary.main" : "var(--app-border-strong)" }}
              />
            ))}
          </Box>
        ) : (
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>
            {state.page + 1} / {state.pages}
          </Typography>
        ))}
    </Box>
  );
}

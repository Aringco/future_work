"use client";

import Box from "@mui/material/Box";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

export interface SplitPaneProps {
  left: ReactNode;
  right: ReactNode;
  /** 너비 비율을 이 기기에 기억할 localStorage 키 */
  storageKey: string;
  /** 왼쪽 비율 기본값 (0~1) */
  defaultRatio?: number;
  min?: number;
  max?: number;
  /** 가운데 막대 이름 (화면낭독기) */
  label: string;
}

const STEP = 0.02;

/**
 * 좌우 두 칸 + 가운데 끌어서 너비를 바꾸는 막대 (데스크톱). 좁은 화면에서는 위아래로 쌓인다.
 * 막대: 끌기 · ←/→ 키(2%씩) · Home/End · 두 번 눌러 기본값. 비율은 이 기기에만 저장한다.
 */
export function SplitPane({ left, right, storageKey, defaultRatio = 0.62, min = 0.4, max = 0.8, label }: SplitPaneProps) {
  const [ratio, setRatio] = useState(defaultRatio);
  const [dragging, setDragging] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const clamp = useCallback((r: number) => Math.min(max, Math.max(min, r)), [min, max]);

  // 저장된 비율은 마운트 후에 읽는다 (서버 렌더와 첫 화면이 같도록)
  useEffect(() => {
    const saved = Number(window.localStorage.getItem(storageKey));
    if (saved > 0 && saved < 1) setRatio(clamp(saved));
  }, [storageKey, clamp]);

  const save = (r: number) => {
    const next = clamp(r);
    setRatio(next);
    try {
      window.localStorage.setItem(storageKey, next.toFixed(3));
    } catch {
      /* 저장 공간이 없어도 화면 조절은 된다 */
    }
  };

  const fromPointer = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    save((clientX - rect.left) / rect.width);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging) fromPointer(e.clientX);
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") save(ratio - STEP);
    else if (e.key === "ArrowRight") save(ratio + STEP);
    else if (e.key === "Home") save(min);
    else if (e.key === "End") save(max);
    else return;
    e.preventDefault();
  };

  const pct = Math.round(ratio * 100);
  return (
    <Box
      ref={box}
      sx={{
        display: "grid",
        alignItems: "start",
        gap: { xs: 3, md: 0 },
        gridTemplateColumns: { xs: "minmax(0, 1fr)", md: `minmax(0, ${ratio}fr) 20px minmax(0, ${1 - ratio}fr)` },
        // 끄는 동안 글자 선택·달력 클릭이 섞이지 않게
        ...(dragging ? { userSelect: "none", cursor: "col-resize" } : {}),
      }}
    >
      <Box sx={{ minWidth: 0, pr: { md: 1.5 } }}>{left}</Box>
      <Box
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-valuemin={Math.round(min * 100)}
        aria-valuemax={Math.round(max * 100)}
        aria-valuenow={pct}
        aria-valuetext={`왼쪽 ${pct}%`}
        tabIndex={0}
        title="끌어서 너비 조절 · 두 번 누르면 처음 너비"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        onDoubleClick={() => save(defaultRatio)}
        sx={{
          display: { xs: "none", md: "flex" },
          alignSelf: "stretch",
          justifyContent: "center",
          cursor: "col-resize",
          touchAction: "none",
          borderRadius: 1,
          "&::before": {
            content: '""',
            width: "2px",
            height: "100%",
            borderRadius: 1,
            bgcolor: dragging ? "primary.main" : "var(--app-border)",
            transition: "background-color .15s",
          },
          "&:hover::before, &:focus-visible::before": { bgcolor: "primary.main" },
        }}
      />
      <Box sx={{ minWidth: 0, pl: { md: 1.5 } }}>{right}</Box>
    </Box>
  );
}

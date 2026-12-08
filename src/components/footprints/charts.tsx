"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useState } from "react";

export interface PieDatum {
  id: string;
  label: string;
  value: number;
  /** CSS 색 (var(--chart-n)) */
  color: string;
}

const R = 80;
const C = 90; // 중심 (viewBox 180)

function arcPath(start: number, end: number): string {
  const p = (a: number) => `${(C + R * Math.cos(a)).toFixed(2)} ${(C + R * Math.sin(a)).toFixed(2)}`;
  const large = end - start > Math.PI ? 1 : 0;
  return `M ${C} ${C} L ${p(start)} A ${R} ${R} 0 ${large} 1 ${p(end)} Z`;
}

const pct = (v: number, total: number) => (total ? Math.round((v / total) * 100) : 0);

/**
 * 파이 차트 + 범례(이름·건수·비율). 색만으로 구분하지 않도록 범례에 수치를 함께 적고,
 * 조각 사이에 2px 바탕색 틈을 둔다. 마우스를 올리면 그 조각과 범례 줄이 강조된다.
 */
export function SharePie({ data, label }: { data: PieDatum[]; label: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const total = data.reduce((s, d) => s + d.value, 0);
  const parts = data.filter((d) => d.value > 0);
  let angle = -Math.PI / 2;
  const slices = parts.map((d) => {
    const start = angle;
    angle += (d.value / total) * Math.PI * 2;
    return { ...d, start, end: angle };
  });
  const focused = hover ? data.find((d) => d.id === hover) : null;

  if (!total) {
    return (
      <Typography variant="body2" color="text.secondary">
        아직 담은 일정이 없습니다.
      </Typography>
    );
  }

  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 3 }}>
      <Box sx={{ position: "relative", width: 180, flexShrink: 0 }}>
        <svg viewBox="0 0 180 180" width="180" height="180" role="img" aria-label={`${label}: ${parts.map((d) => `${d.label} ${d.value}건 ${pct(d.value, total)}%`).join(", ")}`}>
          {slices.length === 1 ? (
            <circle cx={C} cy={C} r={R} fill={slices[0].color} onMouseEnter={() => setHover(slices[0].id)} onMouseLeave={() => setHover(null)}>
              <title>{`${slices[0].label} ${slices[0].value}건 (100%)`}</title>
            </circle>
          ) : (
            slices.map((s) => (
              <path
                key={s.id}
                d={arcPath(s.start, s.end)}
                fill={s.color}
                stroke="var(--mui-palette-background-paper)"
                strokeWidth={2}
                strokeLinejoin="round"
                opacity={hover && hover !== s.id ? 0.45 : 1}
                onMouseEnter={() => setHover(s.id)}
                onMouseLeave={() => setHover(null)}
                style={{ transition: "opacity .15s" }}
              >
                <title>{`${s.label} ${s.value}건 (${pct(s.value, total)}%)`}</title>
              </path>
            ))
          )}
        </svg>
        <Typography aria-hidden="true" variant="caption" sx={{ display: "block", textAlign: "center", minHeight: 20, color: "var(--app-text)", fontWeight: 600 }}>
          {focused ? `${focused.label} · ${focused.value}건 · ${pct(focused.value, total)}%` : `전체 ${total}건`}
        </Typography>
      </Box>
      <Box component="ul" aria-label={`${label} 범례`} sx={{ listStyle: "none", m: 0, p: 0, flex: "1 1 160px", display: "grid", gap: 0.5 }}>
        {data.map((d) => (
          <Box
            component="li"
            key={d.id}
            onMouseEnter={() => setHover(d.id)}
            onMouseLeave={() => setHover(null)}
            sx={{ display: "flex", alignItems: "center", gap: 1, px: 1, py: 0.5, borderRadius: 1.5, fontSize: 14, bgcolor: hover === d.id ? "var(--app-subtle)" : "transparent" }}
          >
            <Box component="span" aria-hidden="true" sx={{ width: 12, height: 12, borderRadius: "3px", bgcolor: d.color, flexShrink: 0 }} />
            <Box component="span" sx={{ flex: 1, color: "var(--app-text)" }}>
              {d.label}
            </Box>
            <Box component="span" sx={{ fontVariantNumeric: "tabular-nums", color: "var(--app-text-strong)", fontWeight: 600 }}>
              {d.value}건
            </Box>
            <Box component="span" sx={{ width: 40, textAlign: "right", fontVariantNumeric: "tabular-nums", color: "text.secondary", fontSize: 13 }}>
              {pct(d.value, total)}%
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export interface MeterRow {
  label: string;
  value: number;
  /** 막대의 100% 기준 */
  max: number;
  /** 오른쪽 수치 (기본 "n건") */
  figure?: string;
  /** 마우스를 올렸을 때 */
  detail?: string;
}

/**
 * 막대 목록 (이름 · 막대 · 수치). 한 가지 색, 같은 기준선, 끝만 둥글게.
 * 단계별 진척(접수→응시→합격)과 어학 점수(만점 대비)에 쓴다.
 */
export function MeterList({ rows, label }: { rows: MeterRow[]; label: string }) {
  return (
    <Box component="ul" aria-label={label} sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1 }}>
      {rows.map((r) => {
        const w = r.max > 0 ? Math.min(100, (r.value / r.max) * 100) : 0;
        return (
          <Box
            component="li"
            key={r.label}
            title={r.detail ?? `${r.label}: ${r.figure ?? `${r.value}건`}`}
            sx={{ display: "grid", gridTemplateColumns: { xs: "6.5rem 1fr auto", sm: "7.5rem 1fr auto" }, alignItems: "center", gap: 1.25, fontSize: 14, "&:hover .meter-fill": { filter: "brightness(1.1)" } }}
          >
            <Box component="span" sx={{ color: "var(--app-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {r.label}
            </Box>
            <Box aria-hidden="true" sx={{ height: 10, borderRadius: "0 4px 4px 0", bgcolor: "var(--chart-track)", overflow: "hidden" }}>
              <Box className="meter-fill" sx={{ height: "100%", width: `${w}%`, bgcolor: "var(--chart-1)", borderRadius: "0 4px 4px 0", transition: "width .3s" }} />
            </Box>
            <Box component="span" sx={{ minWidth: 48, textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 600, color: "var(--app-text-strong)" }}>
              {r.figure ?? `${r.value}건`}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

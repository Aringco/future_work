"use client";

import LeaderboardOutlinedIcon from "@mui/icons-material/LeaderboardOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import SearchIcon from "@mui/icons-material/Search";
import Box from "@mui/material/Box";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorBox, SkeletonRows } from "@/components/ui/Feedback";
import { LastUpdated } from "@/components/ui/LastUpdated";
import { Modal } from "@/components/ui/Modal";
import { useApi } from "@/hooks/useApi";
import { formatManwon, LOCAL_PAY_CAP, type LocalPayData, type LocalPayRow, type NationalPayData, type NationalPayRow } from "@/lib/salary";

type SalaryTab = "national" | "local";

const ALIO_STATS = "https://www.alio.go.kr/statistics/employeeAvg.do";
const CLEANEYE_HOME = "https://www.cleaneye.go.kr/";

/** 섹션 위쪽의 [신입 초봉 순위] 버튼 + 창 */
export function SalaryButton({ initialTab }: { initialTab: SalaryTab }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="secondary" startIcon={<LeaderboardOutlinedIcon fontSize="small" />} onClick={() => setOpen(true)}>
        신입 초봉 순위
      </Button>
      {open && <SalaryModal initialTab={initialTab} onClose={() => setOpen(false)} />}
    </>
  );
}

function SalaryModal({ initialTab, onClose }: { initialTab: SalaryTab; onClose: () => void }) {
  const [tab, setTab] = useState<SalaryTab>(initialTab);
  return (
    <Modal open title="공공기관 신입사원 초봉 순위" onClose={onClose} maxWidth="md" footer={<Button variant="primary" onClick={onClose}>닫기</Button>}>
      <Tabs value={tab} onChange={(_, v: SalaryTab) => setTab(v)} aria-label="초봉 순위 구분" sx={{ mb: 2, borderBottom: 1, borderColor: "divider" }}>
        <Tab value="national" label="국가 공공기관" id="salary-tab-national" aria-controls="salary-panel-national" />
        <Tab value="local" label="지방공기업" id="salary-tab-local" aria-controls="salary-panel-local" />
      </Tabs>
      <Box role="tabpanel" id={`salary-panel-${tab}`} aria-labelledby={`salary-tab-${tab}`}>
        {tab === "national" ? <NationalPanel /> : <LocalPanel />}
      </Box>
    </Modal>
  );
}

const tableSx = {
  width: "100%",
  borderCollapse: "collapse",
  fontSize: 14,
  fontVariantNumeric: "tabular-nums",
  "& th, & td": { px: 1, py: 0.75, borderBottom: "1px solid var(--app-border)", textAlign: "right", whiteSpace: "nowrap" },
  "& th": { color: "text.secondary", fontWeight: 600, position: "sticky", top: 0, bgcolor: "background.paper", zIndex: 1 },
  "& .name": { textAlign: "left", whiteSpace: "normal", wordBreak: "keep-all" },
} as const;

function Source({ children }: { children: React.ReactNode }) {
  return (
    <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1.5, lineHeight: 1.6 }}>
      {children}
    </Typography>
  );
}

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} target="_blank" rel="noopener noreferrer" underline="hover" sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}>
      {children}
      <OpenInNewIcon sx={{ fontSize: 12 }} />
    </Link>
  );
}

function NationalPanel() {
  const { data, meta, error, loading, reload } = useApi<NationalPayData>("/api/salaries/national");
  const latest = data ? data.years.length - 1 : -1;
  // 최근 연도 높은 순. 전체는 맨 위, 세부 유형(시장형 등)은 자기 유형(공기업 등) 아래에서 높은 순
  const ranked = useMemo(() => {
    if (!data) return [];
    const latestOf = (r: NationalPayRow) => r.values[latest] ?? -1;
    const byLatest = (a: NationalPayRow, b: NationalPayRow) => latestOf(b) - latestOf(a);
    const top = data.rows.filter((r) => r.level === 0);
    const groups: { head: NationalPayRow; subs: NationalPayRow[] }[] = [];
    for (const r of data.rows) {
      if (r.level === 1) groups.push({ head: r, subs: [] });
      else if (r.level === 2) groups[groups.length - 1]?.subs.push(r);
    }
    return [...top, ...groups.sort((a, b) => byLatest(a.head, b.head)).flatMap((g) => [g.head, ...g.subs.sort(byLatest)])];
  }, [data, latest]);
  return (
    <>
      <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 1 }}>
        <LastUpdated fetchedAt={meta?.fetchedAt} loading={loading} onRefresh={() => reload(true)} />
      </Box>
      {error ? (
        <ErrorBox message={error} onRetry={() => reload()} />
      ) : !data ? (
        <SkeletonRows rows={4} />
      ) : (
        <Box sx={{ overflowX: "auto" }}>
          <Box component="table" sx={tableSx} aria-label="기관 유형별 신입사원 평균초임">
            <thead>
              <tr>
                <th className="name">기관 유형</th>
                {data.years.map((y) => (
                  <th key={y}>{y}년</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ranked.map((r) => (
                <Box component="tr" key={r.type} sx={r.level === 0 ? { fontWeight: 700, bgcolor: "var(--app-subtle)" } : undefined}>
                  <Box component="td" className="name" sx={{ pl: r.level === 2 ? 3 : 1, color: r.level === 2 ? "text.secondary" : undefined }}>
                    {r.level === 2 ? `└ ${r.type}` : r.type}
                  </Box>
                  {r.values.map((v, i) => (
                    <Box component="td" key={data.years[i]} sx={i === latest ? { fontWeight: 700 } : undefined}>
                      {v === null ? "–" : formatManwon(v)}
                    </Box>
                  ))}
                </Box>
              ))}
            </tbody>
          </Box>
        </Box>
      )}
      <Source>
        출처: <ExternalLink href={ALIO_STATS}>ALIO 공공기관 경영정보 공개시스템 「신입사원 평균초임」</ExternalLink>. 일반정규직 신입사원 평균초임(무기계약직 제외), 공시
        기준. 유형은 최근 연도 높은 순이며, 세부 유형(└)은 바로 위 유형에 속합니다. 기관별 초임은 공공데이터포털 API로 제공되지 않아 ALIO 통계 화면에서 확인할 수 있습니다.
      </Source>
    </>
  );
}

function LocalPanel() {
  const { data, meta, error, loading, reload } = useApi<LocalPayData>("/api/salaries/local");
  const [query, setQuery] = useState("");
  // 순위는 검색과 상관없이 전체 기준으로 매긴다
  const ranked = useMemo(() => (data ? data.rows.map((r, i) => ({ ...r, rank: i + 1 })) : []), [data]);
  const q = query.replace(/\s+/g, "");
  const shown = q ? ranked.filter((r) => r.name.replace(/\s+/g, "").includes(q)) : ranked;
  return (
    <>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap", mb: 1 }}>
        <TextField
          id="salary-local-search"
          type="search"
          size="small"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="기관명 검색 (예: 도시공사)"
          sx={{ flex: "1 1 220px", maxWidth: 320 }}
          slotProps={{
            htmlInput: { maxLength: 30, "aria-label": "지방공기업 기관명 검색" },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
        <LastUpdated fetchedAt={meta?.fetchedAt} loading={loading} onRefresh={() => reload(true)} />
      </Box>
      {error ? (
        <ErrorBox message={error} onRetry={() => reload()} />
      ) : !data ? (
        <SkeletonRows rows={5} />
      ) : (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            {data.year}년 공시 · {data.rows.length}곳{q && ` 중 ${shown.length}곳`} · 합계 높은 순
          </Typography>
          {shown.length === 0 ? (
            <EmptyState>“{query}”에 해당하는 기관이 없습니다.</EmptyState>
          ) : (
            <Box sx={{ overflow: "auto", maxHeight: { xs: "60vh", sm: 460 } }}>
              <PayTable rows={shown} label={`${data.year}년 지방공기업 신입사원 평균임금 순위`} />
            </Box>
          )}
          {data.excluded.length > 0 && (
            <Source>
              순위에서 뺀 기관: {data.excluded.map((r) => `${r.name}(${formatManwon(r.total)})`).join(", ")} — 공시 합계가 {formatManwon(LOCAL_PAY_CAP)}을 넘어 인원
              합계로 입력된 것으로 보입니다.
            </Source>
          )}
        </>
      )}
      <Source>
        출처: 행정안전부 한국지역정보개발원 「신입사원 평균임금」(<ExternalLink href={CLEANEYE_HOME}>지방공공기관 경영정보 클린아이</ExternalLink>, 공공데이터포털). 지방공기업(공사·공단)
        경영공시 값이며 지방출자·출연기관은 들어 있지 않습니다. 합계 = 기본급 + 수당 + 복리후생 + 시간외수당, 1인당 연간 금액.
      </Source>
    </>
  );
}

function PayTable({ rows, label }: { rows: (LocalPayRow & { rank: number })[]; label: string }) {
  return (
    <Box component="table" sx={tableSx} aria-label={label}>
      <thead>
        <tr>
          <th>순위</th>
          <th className="name">기관</th>
          <th>합계</th>
          <th>기본급</th>
          <th>수당</th>
          <th>복리후생</th>
          <th>시간외</th>
          <th>직원수</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name}>
            <td>{r.rank}</td>
            <td className="name">{r.name}</td>
            <Box component="td" sx={{ fontWeight: 700 }}>
              {formatManwon(r.total)}
            </Box>
            <td>{formatManwon(r.basic)}</td>
            <td>{formatManwon(r.extra)}</td>
            <td>{formatManwon(r.benefit)}</td>
            <td>{formatManwon(r.overtime)}</td>
            <td>{r.staff === null ? "–" : `${Number.isInteger(r.staff) ? r.staff : r.staff.toFixed(2)}명`}</td>
          </tr>
        ))}
      </tbody>
    </Box>
  );
}

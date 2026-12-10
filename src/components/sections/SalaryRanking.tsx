"use client";

import LeaderboardOutlinedIcon from "@mui/icons-material/LeaderboardOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import SearchIcon from "@mui/icons-material/Search";
import Box from "@mui/material/Box";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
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
import {
  formatManwon,
  institutionGroup,
  LOCAL_PAY_CAP,
  rankInstitutionPay,
  type InstitutionPayData,
  type LocalPayData,
  type LocalPayRow,
  type NationalPayData,
  type NationalPayRow,
} from "@/lib/salary";

/** national: 국가 공공기관 기관별, national-type: 기관 유형별 표, local: 지방공기업 */
type SalaryTab = "national" | "national-type" | "local";

const ALIO_STATS = "https://www.alio.go.kr/statistics/employeeAvg.do";
const ALIO_SINGLE_STATS = "https://www.alio.go.kr/statisticsSearch/singleStatisticsSearch.do";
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
      <Tabs
        value={tab}
        onChange={(_, v: SalaryTab) => setTab(v)}
        aria-label="초봉 순위 구분"
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
        sx={{ mb: 2, borderBottom: 1, borderColor: "divider" }}
      >
        <Tab value="national" label="국가 공공기관" id="salary-tab-national" aria-controls="salary-panel-national" />
        <Tab value="national-type" label="국가 공공기관 유형별 순위" id="salary-tab-national-type" aria-controls="salary-panel-national-type" />
        <Tab value="local" label="지방공기업" id="salary-tab-local" aria-controls="salary-panel-local" />
      </Tabs>
      <Box role="tabpanel" id={`salary-panel-${tab}`} aria-labelledby={`salary-tab-${tab}`}>
        {tab === "national" ? <InstitutionPanel /> : tab === "national-type" ? <NationalPanel /> : <LocalPanel />}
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
        기준. 유형은 최근 연도 높은 순이며, 세부 유형(└)은 바로 위 유형에 속합니다. 기관별 순위는 「국가 공공기관」 탭에서 볼 수 있습니다.
      </Source>
    </>
  );
}

function SearchField({ id, value, onChange, placeholder, label }: { id: string; value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <TextField
      id={id}
      type="search"
      size="small"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      sx={{ flex: "1 1 200px", maxWidth: 320 }}
      slotProps={{
        htmlInput: { maxLength: 30, "aria-label": label },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

const INSTITUTION_GROUPS = ["공기업", "준정부기관", "기타공공기관"] as const;
const compact = (s: string) => s.replace(/\s+/g, "");

/** 국가 공공기관 기관별 신입사원 초임 순위 (ALIO 단일항목 통계) */
function InstitutionPanel() {
  const { data, meta, error, loading, reload } = useApi<InstitutionPayData>("/api/salaries/institutions");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const latest = data?.years[data.years.length - 1] ?? null;
  const year = pickedYear !== null && data?.years.includes(pickedYear) ? pickedYear : latest;
  // 순위는 검색·유형과 상관없이 그해 전체 기준으로 매긴다
  const { ranked, missing } = useMemo(() => (data && year !== null ? rankInstitutionPay(data, year) : { ranked: [], missing: [] }), [data, year]);
  const q = compact(query);
  const shown = ranked.filter((r) => (!group || institutionGroup(r.type) === group) && (!q || compact(r.name).includes(q) || compact(r.ministry).includes(q)));
  return (
    <>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 1 }}>
        <SearchField id="salary-inst-search" value={query} onChange={setQuery} placeholder="기관명·주무부처 검색 (예: 공사)" label="국가 공공기관 기관명 검색" />
        <TextField
          select
          size="small"
          id="salary-inst-group"
          label="유형"
          value={group}
          onChange={(e) => setGroup(e.target.value)}
          sx={{ minWidth: 130 }}
        >
          <MenuItem value="">전체</MenuItem>
          {INSTITUTION_GROUPS.map((g) => (
            <MenuItem key={g} value={g}>
              {g}
            </MenuItem>
          ))}
        </TextField>
        {data && year !== null && (
          <TextField
            select
            size="small"
            id="salary-inst-year"
            label="연도"
            value={year}
            onChange={(e) => setPickedYear(Number(e.target.value))}
            sx={{ minWidth: 104 }}
          >
            {[...data.years].reverse().map((y) => (
              <MenuItem key={y} value={y}>
                {y === latest ? `${y}년 (당해)` : `${y}년`}
              </MenuItem>
            ))}
          </TextField>
        )}
        <Box sx={{ ml: "auto" }}>
          <LastUpdated fetchedAt={meta?.fetchedAt} loading={loading} onRefresh={() => reload(true)} />
        </Box>
      </Box>
      {error ? (
        <>
          <ErrorBox message={error} onRetry={() => reload()} />
          <Source>기관 유형별 평균은 「국가 공공기관 유형별 순위」 탭에서 볼 수 있습니다.</Source>
        </>
      ) : !data || year === null ? (
        <SkeletonRows rows={5} />
      ) : (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            {year}년 · {ranked.length}곳{(q || group) && ` 중 ${shown.length}곳`} · 합계 높은 순
            {year === latest && " · 공시 당해 연도 값(예산 기준일 수 있음)"}
          </Typography>
          {shown.length === 0 ? (
            <EmptyState>조건에 맞는 기관이 없습니다.</EmptyState>
          ) : (
            <Box sx={{ overflow: "auto", maxHeight: { xs: "60vh", sm: 460 } }}>
              <Box component="table" sx={tableSx} aria-label={`${year}년 국가 공공기관 신입사원 초임 순위`}>
                <thead>
                  <tr>
                    <th>순위</th>
                    <th className="name">기관</th>
                    <th>합계</th>
                    <th>기본급</th>
                    <th>고정수당</th>
                    <th>실적수당</th>
                    <th>복리후생</th>
                    <th>성과상여금</th>
                    <th>기타</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.id}>
                      <td>{r.rank}</td>
                      <td className="name">
                        {r.name}
                        <Typography component="span" variant="caption" color="text.secondary" sx={{ display: "block" }}>
                          {[r.type, r.ministry].filter(Boolean).join(" · ")}
                        </Typography>
                      </td>
                      <Box component="td" sx={{ fontWeight: 700 }}>
                        {formatManwon(r.cur.total)}
                      </Box>
                      <td>{formatManwon(r.cur.basic)}</td>
                      <td>{formatManwon(r.cur.fixed)}</td>
                      <td>{formatManwon(r.cur.performance)}</td>
                      <td>{formatManwon(r.cur.benefit)}</td>
                      <td>{formatManwon(r.cur.bonus)}</td>
                      <td>{formatManwon(r.cur.other)}</td>
                    </tr>
                  ))}
                </tbody>
              </Box>
            </Box>
          )}
          {missing.length > 0 && (
            <Source>
              {year}년 공시가 없거나 0으로 입력돼 순위에서 뺀 기관: {missing.join(", ")}
            </Source>
          )}
        </>
      )}
      <Source>
        출처: <ExternalLink href={ALIO_SINGLE_STATS}>ALIO 공공기관 경영정보 공개시스템 「단일항목 통계 › 신입사원 초임」</ExternalLink>. 일반정규직 신입사원 1인당 연간 초임,
        공시 기준. 합계 = 기본급 + 고정수당 + 실적수당 + 복리후생 + 성과상여금(경영평가 성과급 포함) + 기타.
      </Source>
    </>
  );
}

function LocalPanel() {
  const { data, meta, error, loading, reload } = useApi<LocalPayData>("/api/salaries/local");
  const [query, setQuery] = useState("");
  // 순위는 검색과 상관없이 전체 기준으로 매긴다
  const ranked = useMemo(() => (data ? data.rows.map((r, i) => ({ ...r, rank: i + 1 })) : []), [data]);
  const q = compact(query);
  const shown = q ? ranked.filter((r) => compact(r.name).includes(q)) : ranked;
  return (
    <>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap", mb: 1 }}>
        <SearchField id="salary-local-search" value={query} onChange={setQuery} placeholder="기관명 검색 (예: 도시공사)" label="지방공기업 기관명 검색" />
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

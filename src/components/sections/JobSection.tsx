"use client";

import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import SearchIcon from "@mui/icons-material/Search";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Pagination from "@mui/material/Pagination";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorBox, SkeletonRows } from "@/components/ui/Feedback";
import { LastUpdated } from "@/components/ui/LastUpdated";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { Section } from "@/components/ui/Section";
import { EDUCATION, HIRE_TYPES, NCS, RECRUIT_TYPES, REGIONS, USER_DEFAULT_FILTERS } from "@/config/job-filters";
import { useApi } from "@/hooks/useApi";
import { daysUntil, dDayLabel, formatYmdKo, todayKST } from "@/lib/date";
import { filtersFromLocation, filtersToQuery } from "@/lib/job-query";
import type { JobFilters, JobListResult, JobPosting } from "@/types/job";

const URL_KEYS = ["q", "rgn", "hire", "se", "edu", "ncs", "ongoing", "page", "sort"];

function syncUrl(f: JobFilters) {
  const url = new URL(window.location.href);
  URL_KEYS.forEach((k) => url.searchParams.delete(k));
  const isDefault = JSON.stringify(f) === JSON.stringify(USER_DEFAULT_FILTERS);
  if (!isDefault) {
    filtersToQuery(f).forEach((v, k) => {
      if (k !== "size") url.searchParams.set(k, v);
    });
  }
  window.history.replaceState(null, "", url);
}

export interface JobSectionProps {
  /** 이미 본 공고 id (NEW 배지 판정). 사용자 저장소가 준비되기 전에는 undefined */
  seenIds?: ReadonlySet<string>;
  onSeen?: (ids: string[]) => void;
  /** 마감일을 달력에 담기 */
  onAddDeadline?: (job: JobPosting) => void;
  isDeadlineAdded?: (jobId: string) => boolean;
}

export function JobSection({ seenIds, onSeen, onAddDeadline, isDeadlineAdded }: JobSectionProps) {
  const [filters, setFilters] = useState<JobFilters>(USER_DEFAULT_FILTERS);
  const [ready, setReady] = useState(false);
  const [keywordDraft, setKeywordDraft] = useState("");

  // 첫 렌더 이후 주소창에서 필터 복원 (SSR과 하이드레이션 불일치 방지)
  useEffect(() => {
    const f = filtersFromLocation(window.location.search);
    setFilters(f);
    setKeywordDraft(f.keyword);
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) syncUrl(filters);
  }, [filters, ready]);

  const apiUrl = ready ? `/api/jobs?${filtersToQuery(filters)}` : null;
  const { data, meta, error, loading, reload } = useApi<JobListResult>(apiUrl);

  // 렌더된 공고는 "본 것"으로 기록 → 다음 방문부터 NEW 배지 제외
  useEffect(() => {
    if (data?.items.length && onSeen) onSeen(data.items.map((j) => j.id));
  }, [data, onSeen]);

  const update = (patch: Partial<JobFilters>) => setFilters((f) => ({ ...f, ...patch, page: "page" in patch ? patch.page! : 1 }));
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const today = todayKST();

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    update({ keyword: keywordDraft.trim() });
  };

  const activeFilterCount = useMemo(
    () => [filters.keyword, filters.recruitType].filter(Boolean).length + filters.regions.length + filters.hireTypes.length + filters.education.length + filters.ncs.length,
    [filters],
  );

  return (
    <Section id="jobs" index={1} title="공공기관 채용공고" description="잡알리오 · 서버에서 1시간마다 갱신" actions={<LastUpdated fetchedAt={meta?.fetchedAt} loading={loading} onRefresh={() => reload(true)} />}>
      {/* 필터 바 */}
      <Stack spacing={2}>
        <Stack component="form" direction="row" spacing={1} role="search" onSubmit={onSearch}>
          <TextField
            id="job-keyword"
            type="search"
            value={keywordDraft}
            onChange={(e) => setKeywordDraft(e.target.value)}
            placeholder="공고 제목 검색 (예: 전산, 사무)"
            fullWidth
            slotProps={{
              htmlInput: { maxLength: 50, "aria-label": "공고 제목 검색" },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
          <Button type="submit" variant="primary">
            검색
          </Button>
        </Stack>
        <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", alignItems: "center", gap: 1.5 }}>
          <MultiSelect label="지역" options={REGIONS} value={filters.regions} onChange={(regions) => update({ regions })} />
          <MultiSelect label="고용형태" options={HIRE_TYPES} value={filters.hireTypes} onChange={(hireTypes) => update({ hireTypes })} />
          <TextField
            id="job-recruit-type"
            select
            label="채용구분"
            value={filters.recruitType}
            onChange={(e) => update({ recruitType: e.target.value })}
            sx={{ minWidth: 120, "& .MuiInputBase-root": { bgcolor: filters.recruitType ? "#eef2ff" : "#fff" } }}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          >
            <MenuItem value="">전체</MenuItem>
            {RECRUIT_TYPES.map((o) => (
              <MenuItem key={o.code} value={o.code}>
                {o.label}
              </MenuItem>
            ))}
          </TextField>
          <MultiSelect label="학력" options={EDUCATION} value={filters.education} onChange={(education) => update({ education })} />
          <MultiSelect label="NCS" options={NCS} value={filters.ncs} onChange={(ncs) => update({ ncs })} />
          <FormControlLabel
            control={<Checkbox size="small" checked={filters.ongoingOnly} onChange={(e) => update({ ongoingOnly: e.target.checked })} />}
            label="진행 중만"
            slotProps={{ typography: { sx: { fontSize: 14 } } }}
            sx={{ mr: 0 }}
          />
          {activeFilterCount > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setKeywordDraft("");
                setFilters({ ...USER_DEFAULT_FILTERS, ongoingOnly: filters.ongoingOnly });
              }}
            >
              필터 초기화
            </Button>
          )}
        </Stack>
      </Stack>

      {/* 결과 요약 */}
      <Stack direction="row" useFlexGap sx={{ mt: 2.5, pt: 2, borderTop: 1, borderColor: "#f1f5f9", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        <Typography variant="body2" color="text.secondary" aria-live="polite">
          {data ? (
            <>
              총{" "}
              <Box component="strong" sx={{ color: "text.primary" }}>
                {data.total.toLocaleString()}
              </Box>
              건{filters.keyword && <> · “{filters.keyword}”</>}
            </>
          ) : (
            " "
          )}
        </Typography>
        <TextField select label="정렬 (현재 페이지 안에서)" value={filters.sort} onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value as JobFilters["sort"] }))} sx={{ minWidth: 180 }}>
          <MenuItem value="deadline">마감 임박순</MenuItem>
          <MenuItem value="recent">최신 공고순</MenuItem>
        </TextField>
      </Stack>

      {/* 목록 */}
      <Box sx={{ mt: 1.5 }}>
        {error ? (
          <ErrorBox message={error} onRetry={() => reload()} />
        ) : !data ? (
          <SkeletonRows rows={5} />
        ) : data.items.length === 0 ? (
          <EmptyState>조건에 맞는 공고가 없습니다. 필터를 줄여 보세요.</EmptyState>
        ) : (
          <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, transition: "opacity .2s", opacity: loading ? 0.5 : 1, "& > li + li": { borderTop: 1, borderColor: "#f1f5f9" } }}>
            {data.items.map((job) => (
              <JobItem key={job.id} job={job} today={today} isNew={!!seenIds && !seenIds.has(job.id)} onAddDeadline={onAddDeadline} added={isDeadlineAdded?.(job.id) ?? false} />
            ))}
          </Box>
        )}
      </Box>

      {/* 페이지네이션 */}
      {data && data.total > data.pageSize && (
        <Pagination
          aria-label="채용공고 페이지"
          count={totalPages}
          page={Math.min(filters.page, totalPages)}
          onChange={(_, page) => update({ page })}
          disabled={loading}
          color="primary"
          shape="rounded"
          size="small"
          siblingCount={1}
          sx={{ mt: 2.5, display: "flex", justifyContent: "center" }}
        />
      )}
    </Section>
  );
}

function JobItem({ job, today, isNew, onAddDeadline, added }: { job: JobPosting; today: string; isNew: boolean; onAddDeadline?: (j: JobPosting) => void; added: boolean }) {
  const left = job.deadline ? daysUntil(job.deadline, today) : null;
  const urgent = left !== null && left >= 0 && left <= 3;
  const hasDetail = job.qualification || job.preference || job.procedure;

  return (
    <Box component="li" sx={{ py: 1.5, opacity: job.ongoing ? 1 : 0.6 }}>
      <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", alignItems: "center", gap: 0.75 }}>
        {job.deadline && <Badge tone={left !== null && left < 0 ? "neutral" : urgent ? "red" : "brand"}>{dDayLabel(job.deadline, today)}</Badge>}
        {isNew && <Badge tone="green">NEW</Badge>}
        {job.hireTypes.map((h) => (
          <Badge key={h} tone={h === "정규직" ? "sky" : "neutral"}>
            {h}
          </Badge>
        ))}
        {job.recruitType && <Badge tone="violet">{job.recruitType}</Badge>}
      </Stack>
      <Link href={job.alioUrl} target="_blank" rel="noopener noreferrer" underline="hover" color="text.primary" sx={{ mt: 0.5, display: "block", fontWeight: 600, lineHeight: 1.4, "&:hover": { color: "primary.dark" } }}>
        {job.title}
      </Link>
      <Typography variant="body2" color="text.secondary" component="p" sx={{ mt: 0.25, display: "flex", flexWrap: "wrap", columnGap: 1 }}>
        <Box component="span" sx={{ fontWeight: 500, color: "#334155" }}>
          {job.institution}
        </Box>
        {job.regions.length > 0 && <span>{job.regions.join(", ")}</span>}
        {job.headcount !== null && job.headcount > 0 && <span>{job.headcount}명</span>}
        {job.education.length > 0 && <span>{job.education.join(", ")}</span>}
        {job.deadline && <span>마감 {formatYmdKo(job.deadline)}</span>}
      </Typography>
      <Stack direction="row" useFlexGap sx={{ mt: 0.75, flexWrap: "wrap", alignItems: "center", columnGap: 2, rowGap: 0.5, fontSize: 12 }}>
        {job.sourceUrl && (
          <Link href={job.sourceUrl} target="_blank" rel="noopener noreferrer" underline="hover" sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}>
            기관 원문 <OpenInNewIcon sx={{ fontSize: 12 }} />
          </Link>
        )}
        {onAddDeadline && job.deadline && job.ongoing && (
          <Link
            component="button"
            type="button"
            underline="hover"
            disabled={added}
            onClick={() => onAddDeadline(job)}
            sx={{ fontSize: 12, "&:disabled": { color: "text.disabled", textDecoration: "none", cursor: "default" } }}
          >
            {added ? "마감일 담김 ✓" : "마감일 달력에 담기"}
          </Link>
        )}
        {hasDetail && (
          <Box component="details" sx={{ width: "100%", "& > summary": { cursor: "pointer", color: "text.secondary", "&:hover": { color: "text.primary" } } }}>
            <summary>지원자격 · 전형 보기</summary>
            <Box component="dl" sx={{ mt: 1, mb: 0, p: 1.5, borderRadius: 2, bgcolor: "#f8fafc", fontSize: 14, color: "#334155", "& > div + div": { mt: 1 } }}>
              {job.qualification && <DetailText label="지원자격" text={job.qualification} />}
              {job.preference && <DetailText label="우대사항" text={job.preference} />}
              {job.procedure && <DetailText label="전형절차" text={job.procedure} />}
            </Box>
          </Box>
        )}
      </Stack>
    </Box>
  );
}

function DetailText({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <Box component="dt" sx={{ fontSize: 12, fontWeight: 600, color: "text.secondary" }}>
        {label}
      </Box>
      <Box component="dd" sx={{ m: 0, whiteSpace: "pre-line", wordBreak: "keep-all" }}>
        {text}
      </Box>
    </div>
  );
}

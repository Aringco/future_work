"use client";

import SearchIcon from "@mui/icons-material/Search";
import Box from "@mui/material/Box";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState, type FormEvent } from "react";
import { AccordionSection } from "@/components/ui/AccordionSection";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CardCarousel } from "@/components/ui/CardCarousel";
import { EmptyState, ErrorBox, Notice, SkeletonRows } from "@/components/ui/Feedback";
import { InfoCard } from "@/components/ui/InfoCard";
import { LastUpdated } from "@/components/ui/LastUpdated";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { DEFAULT_LOCAL_FILTERS, ENT_GBS, LOCAL_FIELDS, LOCAL_JOB_TYPES, LOCAL_RECRUIT_TYPES, SIDOS } from "@/config/local-jobs";
import { useApi } from "@/hooks/useApi";
import type { PickState } from "@/lib/cart";
import { daysUntil, dDayLabel, formatYmdKo, todayKST } from "@/lib/date";
import {
  LOCAL_LOCATION_KEYS,
  localFiltersFromLocation,
  localFiltersToLocation,
  localFiltersToQuery,
  sanitizeLocalFilters,
  toSavedLocalFilters,
} from "@/lib/local-job-query";
import type { JobPosting, LocalJobFilters } from "@/types/job";
import { JobDetailModal } from "./JobDetailModal";
import type { JobSectionProps } from "./JobSection";
import { SalaryButton } from "./SalaryRanking";

interface LocalJobsData {
  items: JobPosting[];
  total: number;
  /** 받지 못한 시도 이름 */
  failed: string[];
}

export interface LocalJobSectionProps extends Omit<JobSectionProps, "savedFilters" | "onSaveFilters"> {
  /** undefined = 사용자 저장소를 읽는 중, null = 저장한 필터 없음 */
  savedFilters?: Partial<LocalJobFilters> | null;
  onSaveFilters?: (f: LocalJobFilters | null) => void;
}

function syncUrl(f: LocalJobFilters) {
  const url = new URL(window.location.href);
  LOCAL_LOCATION_KEYS.forEach((k) => url.searchParams.delete(k));
  localFiltersToLocation(f).forEach(([k, v]) => url.searchParams.set(k, v));
  window.history.replaceState(null, "", url);
}

export function LocalJobSection(props: LocalJobSectionProps) {
  return (
    <AccordionSection id="local-jobs" index={2} title="지방공공기관 채용공고" description="클린아이 지방공공기관 통합채용 · 모집 중·예정 공고를 마감 임박순으로 · 1시간마다 갱신">
      <LocalJobBody {...props} />
    </AccordionSection>
  );
}

function LocalJobBody({ seenIds, onSeen, onPick, pickState, onToast, savedFilters, onSaveFilters }: LocalJobSectionProps) {
  const pickOf = (job: JobPosting | null): PickState | undefined => (job && onPick && pickState && job.deadline ? pickState(job.id) : undefined);
  const toggle = (job: JobPosting) => {
    const msg = onPick?.(job);
    if (msg) onToast?.(msg);
  };
  const [filters, setFilters] = useState<LocalJobFilters>(DEFAULT_LOCAL_FILTERS);
  const [ready, setReady] = useState(false);
  const [keywordDraft, setKeywordDraft] = useState("");
  const [detail, setDetail] = useState<JobPosting | null>(null);

  // 필터 복원: 주소창 > 저장한 필터 > 기본 (저장소를 읽은 뒤 한 번)
  const savedLoaded = savedFilters !== undefined;
  useEffect(() => {
    if (ready || !savedLoaded) return;
    const f = localFiltersFromLocation(window.location.search) ?? sanitizeLocalFilters(savedFilters ?? undefined);
    setFilters(f);
    setKeywordDraft(f.keyword);
    setReady(true);
  }, [ready, savedLoaded, savedFilters]);

  useEffect(() => {
    if (ready) syncUrl(filters);
  }, [filters, ready]);

  const { data, meta, error, loading, reload } = useApi<LocalJobsData>(ready ? `/api/local-jobs?${localFiltersToQuery(filters)}` : null);

  useEffect(() => {
    if (data?.items.length && onSeen) onSeen(data.items.map((j) => j.id));
  }, [data, onSeen]);

  const change = (next: LocalJobFilters) => {
    setFilters(next);
    onSaveFilters?.(toSavedLocalFilters(next));
  };
  const update = (patch: Partial<LocalJobFilters>) => change({ ...filters, ...patch });
  const today = todayKST();
  const activeFilterCount =
    [filters.keyword, filters.recruitType].filter(Boolean).length + filters.sido.length + filters.entGb.length + filters.jobTypes.length + filters.fields.length;

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    update({ keyword: keywordDraft.trim() });
  };

  return (
    <>
      <Box sx={{ display: "flex", justifyContent: "flex-end", alignItems: "center", flexWrap: "wrap", gap: 1, mb: 1.5 }}>
        <SalaryButton initialTab="local" />
        <LastUpdated fetchedAt={meta?.fetchedAt} loading={loading} onRefresh={() => reload(true)} />
      </Box>

      <Stack spacing={2}>
        <Stack component="form" direction="row" spacing={1} role="search" onSubmit={onSearch}>
          <TextField
            id="local-job-keyword"
            type="search"
            value={keywordDraft}
            onChange={(e) => setKeywordDraft(e.target.value)}
            placeholder="공고 제목·기관명 검색 (예: 도시공사, 행정)"
            fullWidth
            slotProps={{
              htmlInput: { maxLength: 50, "aria-label": "지방공공기관 공고 검색" },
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
        <Stack
          direction="row"
          useFlexGap
          sx={{
            flexWrap: "wrap",
            alignItems: "center",
            gap: 1.5,
            "& > .MuiFormControl-root": { flexBasis: { xs: "100%", sm: "auto" }, maxWidth: { xs: "none", sm: 224 } },
          }}
        >
          <MultiSelect label="시도" options={SIDOS} value={filters.sido} onChange={(sido) => update({ sido })} />
          <MultiSelect label="기관형태" options={ENT_GBS} value={filters.entGb} onChange={(entGb) => update({ entGb })} />
          <MultiSelect label="고용형태" options={LOCAL_JOB_TYPES} value={filters.jobTypes} onChange={(jobTypes) => update({ jobTypes })} />
          <TextField
            id="local-job-recruit-type"
            select
            label="채용구분"
            value={filters.recruitType}
            onChange={(e) => update({ recruitType: e.target.value })}
            sx={{ minWidth: 120, "& .MuiInputBase-root": { bgcolor: filters.recruitType ? "var(--app-brand-soft)" : "background.paper" } }}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          >
            <MenuItem value="">전체</MenuItem>
            {LOCAL_RECRUIT_TYPES.map((o) => (
              <MenuItem key={o.code} value={o.code}>
                {o.label}
              </MenuItem>
            ))}
          </TextField>
          <MultiSelect label="모집분야" options={LOCAL_FIELDS} value={filters.fields} onChange={(fields) => update({ fields })} />
          {activeFilterCount > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setKeywordDraft("");
                change(DEFAULT_LOCAL_FILTERS);
              }}
            >
              필터 초기화
            </Button>
          )}
        </Stack>
      </Stack>

      {data && data.failed.length > 0 && (
        <Box sx={{ mt: 2 }}>
          <Notice>{data.failed.join(", ")} 공고를 받지 못해 빠져 있습니다. 잠시 뒤 새로고침해 보세요.</Notice>
        </Box>
      )}

      <Typography variant="body2" color="text.secondary" aria-live="polite" sx={{ mt: 2.5, mb: 1.5 }}>
        {data ? (
          <>
            모집 중·예정{" "}
            <Box component="strong" sx={{ color: "text.primary" }}>
              {data.total.toLocaleString()}
            </Box>
            건 중 마감 임박 {data.items.length}건{filters.keyword && <> · “{filters.keyword}”</>}
          </>
        ) : (
          " "
        )}
      </Typography>

      {error ? (
        <ErrorBox message={error} onRetry={() => reload()} />
      ) : !data ? (
        <SkeletonRows rows={3} />
      ) : data.items.length === 0 ? (
        <EmptyState>조건에 맞는 공고가 없습니다. 필터를 줄여 보세요.</EmptyState>
      ) : (
        <Box sx={{ opacity: loading ? 0.5 : 1, transition: "opacity .2s" }}>
          <CardCarousel
            label="지방공공기관 채용공고"
            items={data.items}
            getKey={(j) => j.id}
            renderCard={(job) => {
              const left = job.deadline ? daysUntil(job.deadline, today) : null;
              const upcoming = !!job.postedAt && job.postedAt > today;
              return (
                <InfoCard
                  title={job.title}
                  subtitle={job.institution}
                  badges={
                    <>
                      {upcoming ? (
                        <Badge tone="neutral">모집예정</Badge>
                      ) : (
                        job.deadline && <Badge tone={left !== null && left <= 3 ? "red" : "brand"}>{dDayLabel(job.deadline, today)}</Badge>
                      )}
                      {seenIds && !seenIds.has(job.id) && <Badge tone="green">NEW</Badge>}
                      {job.hireTypes[0] && <Badge tone={job.hireTypes[0] === "일반정규직" ? "sky" : "neutral"}>{job.hireTypes[0]}</Badge>}
                      {job.recruitType && <Badge tone="violet">{job.recruitType}</Badge>}
                    </>
                  }
                  lines={[
                    upcoming && job.postedAt
                      ? { label: "접수", value: `${formatYmdKo(job.postedAt)}부터` }
                      : { label: "마감", value: job.deadline ? formatYmdKo(job.deadline) : "–", highlight: left !== null && left <= 3 },
                    { label: "지역", value: job.regions.join(", ") || "–" },
                    { label: "인원", value: job.headcount ? `${job.headcount}명` : "–" },
                    { label: "연봉", value: job.income || "–" },
                  ]}
                  pick={pickOf(job)}
                  onToggle={pickOf(job) !== undefined ? () => toggle(job) : undefined}
                  onDetail={() => setDetail(job)}
                />
              );
            }}
          />
        </Box>
      )}

      <JobDetailModal
        job={detail}
        today={today}
        onClose={() => setDetail(null)}
        pick={pickOf(detail)}
        onToggle={detail && pickOf(detail) !== undefined ? () => toggle(detail) : undefined}
      />
    </>
  );
}

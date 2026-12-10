"use client";

import SearchIcon from "@mui/icons-material/Search";
import Box from "@mui/material/Box";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AccordionSection } from "@/components/ui/AccordionSection";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CardCarousel } from "@/components/ui/CardCarousel";
import { EmptyState, ErrorBox, SkeletonRows } from "@/components/ui/Feedback";
import { InfoCard } from "@/components/ui/InfoCard";
import { LastUpdated } from "@/components/ui/LastUpdated";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { EDUCATION, HIRE_TYPES, NCS, RECRUIT_TYPES, REGIONS, USER_DEFAULT_FILTERS } from "@/config/job-filters";
import { useApi } from "@/hooks/useApi";
import type { PickState } from "@/lib/cart";
import { daysUntil, dDayLabel, formatYmdKo, todayKST } from "@/lib/date";
import { filtersFromLocation, filtersToQuery, hasFilterQuery, sanitizeJobFilters, toSavedJobFilters } from "@/lib/job-query";
import type { JobFilters, JobListResult, JobPosting, SavedJobFilters } from "@/types/job";
import { JobDetailModal } from "./JobDetailModal";
import { SalaryButton } from "./SalaryRanking";

const URL_KEYS = ["q", "rgn", "hire", "se", "edu", "ncs", "ongoing", "page", "sort"];

function syncUrl(f: JobFilters) {
  const url = new URL(window.location.href);
  URL_KEYS.forEach((k) => url.searchParams.delete(k));
  const isDefault = JSON.stringify(f) === JSON.stringify(USER_DEFAULT_FILTERS);
  if (!isDefault) {
    filtersToQuery(f).forEach((v, k) => {
      if (!["size", "page", "sort", "ongoing"].includes(k)) url.searchParams.set(k, v);
    });
  }
  window.history.replaceState(null, "", url);
}

export interface JobSectionProps {
  /** 이미 본 공고 id (NEW 배지 판정). 사용자 저장소가 준비되기 전에는 undefined */
  seenIds?: ReadonlySet<string>;
  onSeen?: (ids: string[]) => void;
  /** 공고 담기/빼기 (담을 항목). 알림 문구를 돌려준다. 준비 전에는 undefined */
  onPick?: (job: JobPosting) => string | null;
  /** 공고의 담기 상태 */
  pickState?: (jobId: string) => PickState;
  onToast?: (msg: string) => void;
  /**
   * 저장해 둔 필터. undefined = 사용자 저장소를 아직 읽는 중(목록 요청을 미룬다), null = 저장한 필터 없음.
   * 주소창에 필터가 있으면 주소창이 우선한다.
   */
  savedFilters?: Partial<SavedJobFilters> | null;
  /** 필터를 바꿀 때마다 저장 (null = 지움). 없으면 저장하지 않는다 */
  onSaveFilters?: (f: SavedJobFilters | null) => void;
}

export function JobSection(props: JobSectionProps) {
  return (
    <AccordionSection id="jobs" index={1} title="공공기관 채용공고" description="잡알리오 · 진행 중 공고를 마감 임박순으로 · 1시간마다 갱신">
      <JobBody {...props} />
    </AccordionSection>
  );
}

/** 카드 목록은 항상 진행 중 공고, 전체 기준 마감 임박순 (서버에서 정렬) */
const FIXED = { ongoingOnly: true, page: 1, sort: "deadline" } as const;

function JobBody({ seenIds, onSeen, onPick, pickState, onToast, savedFilters, onSaveFilters }: JobSectionProps) {
  const pickOf = (job: JobPosting | null): PickState | undefined => (job && onPick && pickState && job.deadline ? pickState(job.id) : undefined);
  const toggle = (job: JobPosting) => {
    const msg = onPick?.(job);
    if (msg) onToast?.(msg);
  };
  const [filters, setFilters] = useState<JobFilters>(USER_DEFAULT_FILTERS);
  const [ready, setReady] = useState(false);
  const [keywordDraft, setKeywordDraft] = useState("");
  const [detail, setDetail] = useState<JobPosting | null>(null);

  // 필터 복원: 주소창 > 저장한 필터 > 기본 필터 (SSR과 하이드레이션 불일치 방지를 위해 마운트 후, 저장소를 읽은 뒤 한 번)
  const savedLoaded = savedFilters !== undefined;
  useEffect(() => {
    if (ready || !savedLoaded) return;
    const search = window.location.search;
    const base = hasFilterQuery(search) ? filtersFromLocation(search) : sanitizeJobFilters(savedFilters);
    const f = { ...base, ...FIXED, pageSize: USER_DEFAULT_FILTERS.pageSize };
    setFilters(f);
    setKeywordDraft(f.keyword);
    setReady(true);
  }, [ready, savedLoaded, savedFilters]);

  useEffect(() => {
    if (ready) syncUrl(filters);
  }, [filters, ready]);

  const { data, meta, error, loading, reload } = useApi<JobListResult>(ready ? `/api/jobs?${filtersToQuery(filters)}` : null);

  // 화면에 나온 공고는 "본 것"으로 기록 → 다음 방문부터 NEW 배지 제외
  useEffect(() => {
    if (data?.items.length && onSeen) onSeen(data.items.map((j) => j.id));
  }, [data, onSeen]);

  // 사용자가 바꾼 필터만 저장한다 (주소창으로 연 필터는 저장한 필터를 덮어쓰지 않는다)
  const change = (next: JobFilters) => {
    setFilters(next);
    onSaveFilters?.(toSavedJobFilters(next));
  };
  const update = (patch: Partial<JobFilters>) => change({ ...filters, ...patch, ...FIXED });
  const today = todayKST();
  const activeFilterCount = useMemo(
    () =>
      [filters.keyword, filters.recruitType].filter(Boolean).length +
      filters.regions.length +
      filters.hireTypes.length +
      filters.education.length +
      filters.ncs.length,
    [filters],
  );

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    update({ keyword: keywordDraft.trim() });
  };

  return (
    <>
      <Box sx={{ display: "flex", justifyContent: "flex-end", alignItems: "center", flexWrap: "wrap", gap: 1, mb: 1.5 }}>
        <SalaryButton initialTab="national" />
        <LastUpdated fetchedAt={meta?.fetchedAt} loading={loading} onRefresh={() => reload(true)} />
      </Box>

      {/* 필터 */}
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
        <Stack
          direction="row"
          useFlexGap
          sx={{
            flexWrap: "wrap",
            alignItems: "center",
            gap: 1.5,
            // 모바일: 드롭다운을 한 줄에 하나씩 (가로 꽉 차게)
            "& > .MuiFormControl-root": { flexBasis: { xs: "100%", sm: "auto" }, maxWidth: { xs: "none", sm: 224 } },
          }}
        >
          <MultiSelect label="지역" options={REGIONS} value={filters.regions} onChange={(regions) => update({ regions })} />
          <MultiSelect label="고용형태" options={HIRE_TYPES} value={filters.hireTypes} onChange={(hireTypes) => update({ hireTypes })} />
          <TextField
            id="job-recruit-type"
            select
            label="채용구분"
            value={filters.recruitType}
            onChange={(e) => update({ recruitType: e.target.value })}
            sx={{ minWidth: 120, "& .MuiInputBase-root": { bgcolor: filters.recruitType ? "var(--app-brand-soft)" : "background.paper" } }}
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
          {activeFilterCount > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setKeywordDraft("");
                change({ ...USER_DEFAULT_FILTERS, ...FIXED });
              }}
            >
              필터 초기화
            </Button>
          )}
        </Stack>
      </Stack>

      <Typography variant="body2" color="text.secondary" aria-live="polite" sx={{ mt: 2.5, mb: 1.5 }}>
        {data ? (
          <>
            진행 중{" "}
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
            label="채용공고"
            items={data.items}
            getKey={(j) => j.id}
            renderCard={(job) => {
              const left = job.deadline ? daysUntil(job.deadline, today) : null;
              return (
                <InfoCard
                  title={job.title}
                  subtitle={job.institution}
                  badges={
                    <>
                      {job.deadline && <Badge tone={left !== null && left <= 3 ? "red" : "brand"}>{dDayLabel(job.deadline, today)}</Badge>}
                      {seenIds && !seenIds.has(job.id) && <Badge tone="green">NEW</Badge>}
                      {job.hireTypes[0] && <Badge tone={job.hireTypes[0] === "정규직" ? "sky" : "neutral"}>{job.hireTypes[0]}</Badge>}
                      {job.recruitType && <Badge tone="violet">{job.recruitType}</Badge>}
                    </>
                  }
                  lines={[
                    { label: "마감", value: job.deadline ? formatYmdKo(job.deadline) : "–", highlight: left !== null && left <= 3 },
                    { label: "지역", value: job.regions.join(", ") || "–" },
                    { label: "인원", value: job.headcount ? `${job.headcount}명` : "–" },
                    { label: "학력", value: job.education.join(", ") || "–" },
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

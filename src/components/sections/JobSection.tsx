"use client";

import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import SearchIcon from "@mui/icons-material/Search";
import Box from "@mui/material/Box";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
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
import { Modal } from "@/components/ui/Modal";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { EDUCATION, HIRE_TYPES, NCS, RECRUIT_TYPES, REGIONS, USER_DEFAULT_FILTERS } from "@/config/job-filters";
import { useApi } from "@/hooks/useApi";
import type { PickState } from "@/lib/cart";
import { daysUntil, dDayLabel, formatYmdKo, todayKST } from "@/lib/date";
import { filtersFromLocation, filtersToQuery } from "@/lib/job-query";
import { jobScheduleItems } from "@/lib/job-schedule";
import type { JobAttachment, JobFilters, JobListResult, JobPosting } from "@/types/job";
import { AttachmentViewer, JobFiles } from "./JobAttachments";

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

function JobBody({ seenIds, onSeen, onPick, pickState, onToast }: JobSectionProps) {
  const pickOf = (job: JobPosting | null): PickState | undefined => (job && onPick && pickState && job.deadline ? pickState(job.id) : undefined);
  const toggle = (job: JobPosting) => {
    const msg = onPick?.(job);
    if (msg) onToast?.(msg);
  };
  const [filters, setFilters] = useState<JobFilters>(USER_DEFAULT_FILTERS);
  const [ready, setReady] = useState(false);
  const [keywordDraft, setKeywordDraft] = useState("");
  const [detail, setDetail] = useState<JobPosting | null>(null);

  // 주소창에서 필터 복원 (SSR과 하이드레이션 불일치 방지를 위해 마운트 후)
  useEffect(() => {
    const f = { ...filtersFromLocation(window.location.search), ...FIXED, pageSize: USER_DEFAULT_FILTERS.pageSize };
    setFilters(f);
    setKeywordDraft(f.keyword);
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) syncUrl(filters);
  }, [filters, ready]);

  const { data, meta, error, loading, reload } = useApi<JobListResult>(ready ? `/api/jobs?${filtersToQuery(filters)}` : null);

  // 화면에 나온 공고는 "본 것"으로 기록 → 다음 방문부터 NEW 배지 제외
  useEffect(() => {
    if (data?.items.length && onSeen) onSeen(data.items.map((j) => j.id));
  }, [data, onSeen]);

  const update = (patch: Partial<JobFilters>) => setFilters((f) => ({ ...f, ...patch, ...FIXED }));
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
      <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 1.5 }}>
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
                setFilters({ ...USER_DEFAULT_FILTERS, ...FIXED });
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

const JOB_MODAL_WIDTH = 780;

function JobDetailModal({
  job,
  today,
  onClose,
  pick,
  onToggle,
}: {
  job: JobPosting | null;
  today: string;
  onClose: () => void;
  pick?: PickState;
  onToggle?: () => void;
}) {
  const schedule = useMemo(() => (job ? jobScheduleItems(job) : []), [job]);
  // 첨부문서를 누르면 모달이 넓어지고 오른쪽(모바일은 아래)에 미리보기가 열린다
  const [preview, setPreview] = useState<JobAttachment | null>(null);
  const [shownJob, setShownJob] = useState(job);
  if (job !== shownJob) {
    setShownJob(job);
    setPreview(null);
  }
  return (
    <Modal
      open={!!job}
      title="채용공고 상세"
      onClose={onClose}
      maxWidth={preview ? "xl" : "md"}
      // 기본 상세 창은 sm(600px)의 1.3배
      paperMaxWidth={preview ? undefined : JOB_MODAL_WIDTH}
      footer={
        <>
          {pick !== undefined && onToggle && (
            <Button variant={pick === "none" ? "primary" : "secondary"} onClick={onToggle} aria-pressed={pick === "saved" ? undefined : pick === "selected"} disabled={pick === "saved"}>
              {pick === "saved" ? "내 공간에 담김" : pick === "selected" ? "선택 해제" : `담기 (일정 ${schedule.length}개)`}
            </Button>
          )}
          <Button variant={pick === undefined ? "primary" : "secondary"} onClick={onClose}>
            닫기
          </Button>
        </>
      }
    >
      {job && (
        <Box
          sx={
            preview
              ? {
                  display: "grid",
                  gap: 2,
                  gridTemplateColumns: { xs: "1fr", md: "minmax(300px, 380px) minmax(0, 1fr)" },
                  height: { md: "calc(100vh - 220px)" },
                  minHeight: { md: 420 },
                }
              : undefined
          }
        >
          <Stack spacing={1.5} sx={{ fontSize: 14, minWidth: 0, ...(preview ? { overflowY: { md: "auto" }, pr: { md: 1 } } : {}) }}>
            <Box>
              <Typography sx={{ fontWeight: 700 }}>{job.title}</Typography>
              <Typography variant="body2" color="text.secondary">
                {job.institution}
                {job.deadline && ` · 마감 ${formatYmdKo(job.deadline)} (${dDayLabel(job.deadline, today)})`}
              </Typography>
            </Box>
            <Box
              component="dl"
              sx={{ m: 0, display: "grid", gridTemplateColumns: "5rem 1fr", rowGap: 0.75, "& dt": { color: "text.secondary" }, "& dd": { m: 0 } }}
            >
              <dt>고용형태</dt>
              <dd>{job.hireTypes.join(", ") || "–"}</dd>
              <dt>채용구분</dt>
              <dd>{job.recruitType || "–"}</dd>
              <dt>지역</dt>
              <dd>{job.regions.join(", ") || "–"}</dd>
              <dt>학력</dt>
              <dd>{job.education.join(", ") || "–"}</dd>
              <dt>NCS</dt>
              <dd>{job.ncs.join(", ") || "–"}</dd>
              <dt>인원</dt>
              <dd>{job.headcount ? `${job.headcount}명` : "–"}</dd>
            </Box>
            {schedule.length > 0 && (
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  채용 일정 {pick === "saved" ? <Badge tone="green">내 공간에 담김</Badge> : pick === "selected" ? <Badge tone="brand">선택됨</Badge> : null}
                </Typography>
                <Box
                  component="ul"
                  aria-label="채용 일정"
                  sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 1.5, rowGap: 0.25 }}
                >
                  {schedule.map((it) => (
                    <Box component="li" key={`${it.kind}-${it.start}`} sx={{ display: "contents" }}>
                      <Box component="span" sx={{ fontVariantNumeric: "tabular-nums", color: "var(--app-text)" }}>
                        {formatYmdKo(it.start)}
                        {it.end && ` ~ ${formatYmdKo(it.end)}`}
                      </Box>
                      <Box component="span" sx={{ color: "text.secondary" }}>
                        {it.label}
                      </Box>
                    </Box>
                  ))}
                </Box>
                {schedule.length === 1 ? (
                  <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
                    전형절차에 날짜가 없어 접수 기간만 담습니다. 서류·면접 일정은 첨부된 공고문을 확인하세요.
                  </Typography>
                ) : (
                  <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
                    서류·면접 등은 전형절차 문구에서 찾은 날짜입니다. 정확한 일정은 공고문으로 확인하세요.
                  </Typography>
                )}
              </Box>
            )}
            {[
              ["지원자격", job.qualification],
              ["우대사항", job.preference],
              ["전형절차", job.procedure],
            ].map(([label, text]) =>
              text ? (
                <Box key={label}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                    {label}
                  </Typography>
                  <Box
                    sx={{
                      whiteSpace: "pre-line",
                      wordBreak: "keep-all",
                      maxHeight: 200,
                      overflowY: "auto",
                      bgcolor: "var(--app-subtle)",
                      borderRadius: 1,
                      p: 1,
                    }}
                  >
                    {text}
                  </Box>
                </Box>
              ) : null,
            )}
            <JobFiles jobId={job.id} selected={preview} onPreview={(f) => setPreview((cur) => (cur?.url === f.url ? null : f))} />
            <Stack direction="row" spacing={2}>
              <Link
                href={job.alioUrl}
                target="_blank"
                rel="noopener noreferrer"
                underline="hover"
                sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}
              >
                잡알리오 공고 <OpenInNewIcon sx={{ fontSize: 14 }} />
              </Link>
              {job.sourceUrl && (
                <Link
                  href={job.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  underline="hover"
                  sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}
                >
                  기관 원문 <OpenInNewIcon sx={{ fontSize: 14 }} />
                </Link>
              )}
            </Stack>
          </Stack>
          {preview && <AttachmentViewer jobId={job.id} file={preview} onClose={() => setPreview(null)} />}
        </Box>
      )}
    </Modal>
  );
}

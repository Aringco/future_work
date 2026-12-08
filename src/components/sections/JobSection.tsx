"use client";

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
      <div className="space-y-3">
        <form onSubmit={onSearch} className="flex gap-2" role="search">
          <label htmlFor="job-keyword" className="sr-only">
            공고 제목 검색
          </label>
          <input
            id="job-keyword"
            type="search"
            value={keywordDraft}
            onChange={(e) => setKeywordDraft(e.target.value)}
            placeholder="공고 제목 검색 (예: 전산, 사무)"
            maxLength={50}
            className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
          />
          <Button type="submit" variant="primary" size="sm" className="h-9">
            검색
          </Button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <MultiSelect label="지역" options={REGIONS} value={filters.regions} onChange={(regions) => update({ regions })} />
          <MultiSelect label="고용형태" options={HIRE_TYPES} value={filters.hireTypes} onChange={(hireTypes) => update({ hireTypes })} />
          <label className="sr-only" htmlFor="job-recruit-type">
            채용구분
          </label>
          <select
            id="job-recruit-type"
            value={filters.recruitType}
            onChange={(e) => update({ recruitType: e.target.value })}
            className={`h-9 rounded-lg border px-2 text-sm ${filters.recruitType ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-300 bg-white text-slate-700"}`}
          >
            <option value="">채용구분 전체</option>
            {RECRUIT_TYPES.map((o) => (
              <option key={o.code} value={o.code}>
                {o.label}
              </option>
            ))}
          </select>
          <MultiSelect label="학력" options={EDUCATION} value={filters.education} onChange={(education) => update({ education })} />
          <MultiSelect label="NCS" options={NCS} value={filters.ncs} onChange={(ncs) => update({ ncs })} />
          <label className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm text-slate-700">
            <input type="checkbox" className="size-4 accent-brand-600" checked={filters.ongoingOnly} onChange={(e) => update({ ongoingOnly: e.target.checked })} />
            진행 중만
          </label>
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
        </div>
      </div>

      {/* 결과 요약 */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-sm">
        <p className="text-slate-600" aria-live="polite">
          {data ? (
            <>
              총 <strong className="text-slate-900">{data.total.toLocaleString()}</strong>건
              {filters.keyword && <> · “{filters.keyword}”</>}
            </>
          ) : (
            " "
          )}
        </p>
        <label className="flex items-center gap-1.5 text-slate-600">
          <span className="text-xs">정렬 (현재 페이지 안에서)</span>
          <select value={filters.sort} onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value as JobFilters["sort"] }))} className="h-8 rounded-md border border-slate-300 bg-white px-2 text-sm">
            <option value="deadline">마감 임박순</option>
            <option value="recent">최신 공고순</option>
          </select>
        </label>
      </div>

      {/* 목록 */}
      <div className="mt-3">
        {error ? (
          <ErrorBox message={error} onRetry={() => reload()} />
        ) : !data ? (
          <SkeletonRows rows={5} />
        ) : data.items.length === 0 ? (
          <EmptyState>조건에 맞는 공고가 없습니다. 필터를 줄여 보세요.</EmptyState>
        ) : (
          <ul className={`divide-y divide-slate-100 transition-opacity ${loading ? "opacity-50" : ""}`}>
            {data.items.map((job) => (
              <JobItem key={job.id} job={job} today={today} isNew={!!seenIds && !seenIds.has(job.id)} onAddDeadline={onAddDeadline} added={isDeadlineAdded?.(job.id) ?? false} />
            ))}
          </ul>
        )}
      </div>

      {/* 페이지네이션 */}
      {data && data.total > data.pageSize && (
        <nav aria-label="채용공고 페이지" className="mt-4 flex items-center justify-center gap-3 text-sm">
          <Button size="sm" disabled={filters.page <= 1 || loading} onClick={() => update({ page: filters.page - 1 })}>
            ← 이전
          </Button>
          <span className="tabular-nums text-slate-600">
            {filters.page} / {totalPages.toLocaleString()}
          </span>
          <Button size="sm" disabled={filters.page >= totalPages || loading} onClick={() => update({ page: filters.page + 1 })}>
            다음 →
          </Button>
        </nav>
      )}
    </Section>
  );
}

function JobItem({ job, today, isNew, onAddDeadline, added }: { job: JobPosting; today: string; isNew: boolean; onAddDeadline?: (j: JobPosting) => void; added: boolean }) {
  const left = job.deadline ? daysUntil(job.deadline, today) : null;
  const urgent = left !== null && left >= 0 && left <= 3;
  const hasDetail = job.qualification || job.preference || job.procedure;

  return (
    <li className={`py-3 ${job.ongoing ? "" : "opacity-60"}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        {job.deadline && <Badge tone={left !== null && left < 0 ? "neutral" : urgent ? "red" : "brand"}>{dDayLabel(job.deadline, today)}</Badge>}
        {isNew && <Badge tone="green">NEW</Badge>}
        {job.hireTypes.map((h) => (
          <Badge key={h} tone={h === "정규직" ? "sky" : "neutral"}>
            {h}
          </Badge>
        ))}
        {job.recruitType && <Badge tone="violet">{job.recruitType}</Badge>}
      </div>
      <a href={job.alioUrl} target="_blank" rel="noopener noreferrer" className="mt-1 block font-semibold leading-snug text-slate-900 hover:text-brand-700 hover:underline">
        {job.title}
      </a>
      <p className="mt-0.5 flex flex-wrap gap-x-2 text-sm text-slate-500">
        <span className="font-medium text-slate-700">{job.institution}</span>
        {job.regions.length > 0 && <span>{job.regions.join(", ")}</span>}
        {job.headcount !== null && job.headcount > 0 && <span>{job.headcount}명</span>}
        {job.education.length > 0 && <span>{job.education.join(", ")}</span>}
        {job.deadline && <span>마감 {formatYmdKo(job.deadline)}</span>}
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        {job.sourceUrl && (
          <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">
            기관 원문 ↗
          </a>
        )}
        {onAddDeadline && job.deadline && job.ongoing && (
          <button type="button" className="text-brand-600 hover:underline disabled:text-slate-400 disabled:no-underline" disabled={added} onClick={() => onAddDeadline(job)}>
            {added ? "마감일 담김 ✓" : "마감일 달력에 담기"}
          </button>
        )}
        {hasDetail && (
          <details className="w-full">
            <summary className="cursor-pointer text-slate-500 hover:text-slate-700">지원자격 · 전형 보기</summary>
            <dl className="mt-2 space-y-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
              {job.qualification && <DetailText label="지원자격" text={job.qualification} />}
              {job.preference && <DetailText label="우대사항" text={job.preference} />}
              {job.procedure && <DetailText label="전형절차" text={job.procedure} />}
            </dl>
          </details>
        )}
      </div>
    </li>
  );
}

function DetailText({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-slate-500">{label}</dt>
      <dd className="whitespace-pre-line break-keep">{text}</dd>
    </div>
  );
}

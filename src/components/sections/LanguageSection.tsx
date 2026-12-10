"use client";

import CheckIcon from "@mui/icons-material/Check";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useMemo, useState } from "react";
import { AccordionSection } from "@/components/ui/AccordionSection";
import { Badge } from "@/components/ui/Badge";
import { CardCarousel } from "@/components/ui/CardCarousel";
import { EmptyState, ErrorBox, Notice, SkeletonRows } from "@/components/ui/Feedback";
import { InfoCard } from "@/components/ui/InfoCard";
import { LastUpdated } from "@/components/ui/LastUpdated";
import { DEFAULT_LANG_TESTS, LANG_TESTS, LANG_UNAVAILABLE, langTestById } from "@/config/lang";
import { TOEIC_SCHEDULE_URL } from "@/config/toeic";
import { useApi } from "@/hooks/useApi";
import { daysUntil, dDayLabel, formatYmdKo, todayKST } from "@/lib/date";
import { kindLabel } from "@/lib/exam-kinds";
import type { ExamSchedule, LangTestId } from "@/types/exam";
import { ExamDetailModal, rangeLine, StatusBadge, type ExamPickBridge } from "./exam-shared";

export interface LanguageSectionProps {
  bridge?: ExamPickBridge;
  onToast?: (msg: string) => void;
  /** 켜 둔 시험 (저장값). undefined면 기본값 */
  selected?: string[];
  onSelectedChange?: (ids: string[]) => void;
}

/** 섹션 DOM id는 예전 "toeic"을 유지한다 (주소 #toeic, 상단 메뉴) */
export function LanguageSection(props: LanguageSectionProps) {
  return (
    <AccordionSection id="toeic" index={4} title="어학자격" description="공공기관 채용에서 인정하는 어학시험 · 시험을 골라 다가오는 회차를 확인하세요 · 하루 1회 수집">
      <LanguageBody {...props} />
    </AccordionSection>
  );
}

/** 회차 키 → 시험 id ("toeic:2026-12-13" → toeic, "lang:teps:414" → teps) */
function testIdOf(key: string): LangTestId | null {
  if (key.startsWith("toeic:")) return "toeic";
  const m = /^lang:([a-z-]+):/.exec(key);
  return m && langTestById(m[1]) ? (m[1] as LangTestId) : null;
}

const examDateOf = (s: ExamSchedule) => s.dates.exam?.[0].start ?? "";

function LanguageBody({ bridge, onToast, selected: saved, onSelectedChange }: LanguageSectionProps) {
  const [detail, setDetail] = useState<ExamSchedule | null>(null);
  const today = todayKST();
  const selected = useMemo(() => new Set((saved ?? DEFAULT_LANG_TESTS).filter((id) => !!langTestById(id))), [saved]);
  const added = bridge?.keepKeys;

  // 불러올 시험 = 켜 둔 시험 + 내 공간에 담았거나 담을 항목에 있는 회차의 시험 (꺼도 그 카드는 남긴다)
  const fetchIds = useMemo(() => {
    const ids = new Set<string>(selected);
    for (const k of added ?? []) {
      const id = testIdOf(k);
      if (id) ids.add(id);
    }
    return [...ids].sort().join(",");
  }, [selected, added]);
  const { data, meta, error, loading, reload } = useApi<ExamSchedule[]>(fetchIds ? `/api/lang/schedules?ids=${fetchIds}` : null);

  // 켜 둔 시험의 다가오는 회차 + 담은 회차, 시험일 순
  const shown = useMemo(
    () =>
      (data ?? [])
        .filter((s) => added?.has(s.key) || (selected.has(testIdOf(s.key) ?? "") && examDateOf(s) >= today))
        .sort((a, b) => examDateOf(a).localeCompare(examDateOf(b)) || a.key.localeCompare(b.key)),
    [data, added, selected, today],
  );
  // 켰지만 다가오는 회차가 없는 시험 (JLPT·FLEX는 다음 회차가 늦게 공개됨)
  const noUpcoming = useMemo(() => {
    if (!data) return [];
    const failed = new Set((meta?.notices ?? []).map((n) => n.href));
    return [...selected]
      .map((id) => langTestById(id)!)
      .filter((t) => !failed.has(t.href) && !data.some((s) => testIdOf(s.key) === t.id && examDateOf(s) >= today));
  }, [data, meta, selected, today]);
  const credits = useMemo(() => [...new Set(shown.map((s) => s.credit ?? (s.source === "toeic" ? langTestById("toeic")!.credit : "")).filter(Boolean))], [shown]);

  const toggle = (id: LangTestId) => {
    if (!onSelectedChange) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectedChange(LANG_TESTS.map((t) => t.id).filter((x) => next.has(x)));
  };

  return (
    <>
      <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 1.5 }}>
        <LastUpdated fetchedAt={meta?.fetchedAt} loading={loading} onRefresh={() => reload(true)} />
      </Box>

      <Stack direction="row" useFlexGap aria-label="어학시험 선택" sx={{ flexWrap: "wrap", gap: 1, alignItems: "center" }}>
        <Typography variant="body2" color="text.secondary">
          시험
        </Typography>
        {LANG_TESTS.map((t) => {
          const on = selected.has(t.id);
          return (
            <Chip
              key={t.id}
              label={t.name}
              size="small"
              color={on ? "primary" : "default"}
              variant={on ? "filled" : "outlined"}
              icon={on ? <CheckIcon /> : undefined}
              onClick={onSelectedChange ? () => toggle(t.id) : undefined}
              aria-pressed={on}
              title={`${t.agency}${on ? " · 누르면 숨김" : " · 누르면 표시"}`}
            />
          );
        })}
      </Stack>

      {(meta?.notices ?? []).length > 0 && (
        <Stack spacing={1} sx={{ mt: 1.5 }}>
          {meta!.notices!.map((n) => (
            <Alert key={n.title} severity="warning" variant="outlined" role="note">
              <strong>{n.title}</strong> · {n.message}{" "}
              {n.href && (
                <Link href={n.href} target="_blank" rel="noopener noreferrer" sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}>
                  공식 일정 <OpenInNewIcon sx={{ fontSize: 12 }} />
                </Link>
              )}
            </Alert>
          ))}
        </Stack>
      )}

      <Box sx={{ mt: 2 }}>
        {!fetchIds ? (
          <EmptyState>위에서 볼 시험을 고르세요.</EmptyState>
        ) : error ? (
          <ErrorBox message={error} onRetry={() => reload()} />
        ) : !data ? (
          <SkeletonRows rows={3} />
        ) : shown.length === 0 ? (
          <EmptyState>고른 시험의 다가오는 일정이 없습니다.</EmptyState>
        ) : (
          <CardCarousel
            label="어학시험 일정"
            items={shown}
            getKey={(s) => s.key}
            renderCard={(s) => {
              const exam = examDateOf(s);
              const left = daysUntil(exam, today);
              return (
                <InfoCard
                  title={s.name}
                  subtitle={s.category}
                  dimmed={exam < today}
                  badges={
                    <>
                      <Badge tone={left < 0 ? "neutral" : left <= 7 ? "red" : "brand"}>{dDayLabel(exam, today)}</Badge>
                      <StatusBadge schedule={s} today={today} />
                    </>
                  }
                  lines={[
                    { label: "시험일", value: `${formatYmdKo(exam)}${s.examTime ? ` ${s.examTime}` : ""}` },
                    rangeLine(kindLabel(s, "registration"), s.dates.registration, today),
                    // 카드 폭이 좁아 TOEIC은 짧게 "특별추가"
                    rangeLine(s.source === "toeic" ? "특별추가" : kindLabel(s, "additionalRegistration"), s.dates.additionalRegistration, today),
                    rangeLine("성적 발표", s.dates.scoreRelease, today),
                  ]}
                  pick={bridge ? bridge.stateOf(s.key) : undefined}
                  onToggle={
                    bridge
                      ? () => {
                          const msg = bridge.toggle(s);
                          if (msg) onToast?.(msg);
                        }
                      : undefined
                  }
                  onDetail={() => setDetail(s)}
                />
              );
            }}
          />
        )}
      </Box>

      {noUpcoming.length > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          다음 일정 미공개:{" "}
          {noUpcoming.map((t, i) => (
            <Box component="span" key={t.id}>
              {i > 0 && " · "}
              <Link href={t.href} target="_blank" rel="noopener noreferrer" sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}>
                {t.name} 공식 사이트 <OpenInNewIcon sx={{ fontSize: 12 }} />
              </Link>
            </Box>
          ))}
        </Typography>
      )}

      <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
        <Box component="span" sx={{ fontWeight: 600 }}>
          자동으로 가져오지 않는 시험
        </Box>{" "}
        — 내 공간의 일정 추가에서 직접 입력할 수 있습니다.
        <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
          {LANG_UNAVAILABLE.map((u) => (
            <li key={u.name}>
              <strong>{u.name}</strong>({u.agency}): {u.reason}.{" "}
              <Link href={u.url} target="_blank" rel="noopener noreferrer" sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}>
                공식 사이트 <OpenInNewIcon sx={{ fontSize: 12 }} />
              </Link>
            </li>
          ))}
        </Box>
      </Alert>

      {credits.length > 0 && (
        <Box sx={{ mt: 1.5 }}>
          <Notice tone="sky">
            {credits.map((c) => (
              <Box key={c} component="span" sx={{ display: "block", fontSize: 12 }}>
                {c}
              </Box>
            ))}
          </Notice>
        </Box>
      )}

      <ExamDetailModal schedule={detail} today={today} link={{ href: TOEIC_SCHEDULE_URL, label: "YBM 토익 접수 일정" }} onClose={() => setDetail(null)} />
    </>
  );
}

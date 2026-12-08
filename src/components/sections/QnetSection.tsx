"use client";

import CancelIcon from "@mui/icons-material/Cancel";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import SearchIcon from "@mui/icons-material/Search";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useMemo, useState } from "react";
import { AccordionSection } from "@/components/ui/AccordionSection";
import { CardCarousel } from "@/components/ui/CardCarousel";
import { EmptyState, ErrorBox, Notice, SkeletonRows } from "@/components/ui/Feedback";
import { InfoCard } from "@/components/ui/InfoCard";
import { LastUpdated } from "@/components/ui/LastUpdated";
import { MAX_JM_PER_REQUEST, NON_QNET_EXAMS } from "@/config/qnet";
import { useApi } from "@/hooks/useApi";
import { todayKST } from "@/lib/date";
import { searchQnetItems } from "@/lib/sources/qnet-items-parse";
import type { ExamSchedule, QnetItem } from "@/types/exam";
import type { QnetFavorite } from "@/types/user-data";
import { ExamDetailModal, nextRelevantDate, orderSchedules, rangeLine, StatusBadge, toggleExam, type ExamCalendarBridge } from "./exam-shared";

const QNET_HOME = "https://www.q-net.or.kr";

export interface QnetSectionProps {
  bridge?: ExamCalendarBridge;
  onToast?: (msg: string) => void;
  /** 관심 종목 (검색해서 추가한 목록) */
  favorites: QnetFavorite[];
  onFavoritesChange?: (list: QnetFavorite[]) => void;
}

export function QnetSection(props: QnetSectionProps) {
  return (
    <AccordionSection id="qnet" index={2} title="국가자격 시험 일정" description="한국산업인력공단 Q-net · 종목을 검색해 관심 종목으로 추가하세요">
      <QnetBody {...props} />
    </AccordionSection>
  );
}

/** 입력어와 관련된 Q-net 밖 시험 안내 */
function nonQnetHints(input: string) {
  const q = input.replace(/\s+/g, "");
  if (q.length < 2) return [];
  return NON_QNET_EXAMS.filter((e) => q.includes(e.keyword) || e.name.replace(/\s+/g, "").includes(q));
}

function QnetBody({ bridge, onToast, favorites, onFavoritesChange }: QnetSectionProps) {
  const [input, setInput] = useState("");
  const [detail, setDetail] = useState<ExamSchedule | null>(null);
  const itemsApi = useApi<QnetItem[]>("/api/qnet/items");
  const query = favorites.length ? `/api/qnet/schedules?jmCd=${favorites.map((f) => f.jmCd).join(",")}` : null;
  const { data, meta, error, loading, reload } = useApi<ExamSchedule[]>(query);
  const today = todayKST();

  const ordered = useMemo(() => orderSchedules(data ?? [], today, (s) => nextRelevantDate(s, today)), [data, today]);
  const hints = nonQnetHints(input);
  const full = favorites.length >= MAX_JM_PER_REQUEST;
  const [popupOpen, setPopupOpen] = useState(false);
  // Q-net에 없는 시험을 찾는 중이면 빈 드롭다운("해당 종목 없음")이 아래 안내를 가리지 않게 닫는다
  const noMatchWithHint = hints.length > 0 && !!itemsApi.data && searchQnetItems(itemsApi.data, input, 1).length === 0;

  const addFavorite = (it: QnetItem) => {
    if (!onFavoritesChange) return;
    if (favorites.some((f) => f.jmCd === it.jmCd)) {
      onToast?.(`${it.name}은(는) 이미 관심 종목입니다.`);
      return;
    }
    onFavoritesChange([...favorites, { jmCd: it.jmCd, label: it.name }]);
    onToast?.(`${it.name}을(를) 관심 종목에 추가했습니다.`);
  };

  return (
    <>
      <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 1.5 }}>
        <LastUpdated fetchedAt={meta?.fetchedAt} loading={loading} onRefresh={() => reload(true)} />
      </Box>

      <Autocomplete<QnetItem>
        options={itemsApi.data ?? []}
        loading={!itemsApi.data && !itemsApi.error}
        value={null}
        open={popupOpen && !noMatchWithHint}
        onOpen={() => setPopupOpen(true)}
        onClose={() => setPopupOpen(false)}
        inputValue={input}
        onInputChange={(_, v, reason) => reason !== "reset" && setInput(v)}
        onChange={(_, it) => {
          if (it) addFavorite(it);
          setInput("");
        }}
        filterOptions={(opts, { inputValue }) => searchQnetItems(opts, inputValue, 30)}
        getOptionLabel={(o) => o.name}
        isOptionEqualToValue={(a, b) => a.jmCd === b.jmCd}
        disabled={full || !onFavoritesChange}
        noOptionsText={input.trim() ? "Q-net에 해당 종목이 없습니다" : "종목명을 입력하세요"}
        loadingText="종목 목록을 불러오는 중…"
        renderOption={(p, o) => {
          const { key, ...rest } = p as typeof p & { key: string };
          return (
            <Box component="li" key={key} {...rest} sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
              <span>{o.name}</span>
              <Typography component="span" variant="caption" color="text.secondary">
                {[o.series, o.professional ? "국가전문" : "국가기술"].filter(Boolean).join(" · ")}
              </Typography>
            </Box>
          );
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            label={full ? `관심 종목은 ${MAX_JM_PER_REQUEST}개까지` : "자격 종목 검색"}
            placeholder="예: 정보처리기사, 전기기사, 공인중개사"
            slotProps={{
              ...params.slotProps,
              input: {
                ...params.slotProps.input,
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
        )}
      />
      {itemsApi.error && (
        <Typography variant="caption" color="error" component="p" sx={{ mt: 0.5 }}>
          종목 목록을 불러오지 못했습니다: {itemsApi.error}
        </Typography>
      )}

      {hints.length > 0 && (
        <Alert severity="info" variant="outlined" sx={{ mt: 1.5 }}>
          {hints.map((h) => (
            <Box key={h.name}>
              <strong>{h.name}</strong>은(는) {h.agency} 시행 시험이라 Q-net에서 조회할 수 없습니다.{" "}
              <Link href={h.url} target="_blank" rel="noopener noreferrer" sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}>
                공식 사이트 <OpenInNewIcon sx={{ fontSize: 12 }} />
              </Link>
            </Box>
          ))}
          <Box sx={{ mt: 0.5, color: "text.secondary" }}>일정은 아래 ⑤ 일정 추가에서 직접 입력할 수 있습니다.</Box>
        </Alert>
      )}

      <Stack direction="row" useFlexGap aria-label="관심 종목" sx={{ mt: 1.5, flexWrap: "wrap", gap: 1, alignItems: "center" }}>
        <Typography variant="body2" color="text.secondary">
          관심 종목
        </Typography>
        {favorites.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            없음 — 위에서 검색해 추가하세요
          </Typography>
        )}
        {favorites.map((f) => (
          <Chip
            key={f.jmCd}
            label={f.label}
            color="primary"
            variant="outlined"
            size="small"
            onDelete={onFavoritesChange ? () => onFavoritesChange(favorites.filter((x) => x.jmCd !== f.jmCd)) : undefined}
            deleteIcon={<CancelIcon aria-label={`${f.label} 관심 종목에서 삭제`} />}
          />
        ))}
      </Stack>

      <Box sx={{ mt: 2 }}>
        {!query ? null : error ? (
          <ErrorBox message={error} onRetry={() => reload()} />
        ) : !data ? (
          <SkeletonRows rows={3} />
        ) : ordered.length === 0 ? (
          <EmptyState>관심 종목의 올해 시험 일정이 없습니다.</EmptyState>
        ) : (
          <CardCarousel
            label="자격 시험 회차"
            items={ordered}
            getKey={(x) => x.s.key}
            renderCard={({ s, past }) => {
              const plan = s.name.includes(" · ") ? s.name.split(" · ").slice(1).join(" · ") : undefined;
              return (
                <InfoCard
                  title={s.category ?? s.name}
                  subtitle={plan}
                  dimmed={past}
                  badges={<StatusBadge schedule={s} today={today} />}
                  lines={[
                    rangeLine("필기 접수", s.dates.writtenRegistration, today),
                    rangeLine("필기 시험", s.dates.writtenExam, today),
                    rangeLine("실기 접수", s.dates.practicalRegistration, today),
                    rangeLine("실기 시험", s.dates.practicalExam, today),
                    rangeLine("최종 발표", s.dates.finalResult, today),
                  ]}
                  added={bridge ? bridge.addedKinds(s.key).size > 0 : undefined}
                  onToggle={bridge ? () => onToast?.(toggleExam(bridge, s)) : undefined}
                  onDetail={() => setDetail(s)}
                />
              );
            }}
          />
        )}
      </Box>

      <Box sx={{ mt: 1.5 }}>
        <Notice tone="sky">Q-net은 올해 시행 일정만 제공합니다. 끝난 회차는 흐리게 뒤쪽에 표시되고, 다음 해 일정은 공단이 공고하면 자동으로 반영됩니다.</Notice>
      </Box>

      <ExamDetailModal schedule={detail} today={today} link={{ href: QNET_HOME, label: "Q-net 바로가기" }} onClose={() => setDetail(null)} />
    </>
  );
}

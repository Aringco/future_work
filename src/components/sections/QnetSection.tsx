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
import { CERT_FAVORITE_PREFIX, CERT_ITEMS } from "@/config/certs";
import { kindLabel } from "@/lib/exam-kinds";
import type { ExamDateKind, ExamSchedule, QnetItem } from "@/types/exam";
import type { QnetFavorite } from "@/types/user-data";
import { ExamDetailModal, nextRelevantDate, orderSchedules, rangeLine, StatusBadge, type ExamPickBridge } from "./exam-shared";

const QNET_HOME = "https://www.q-net.or.kr";

export interface QnetSectionProps {
  bridge?: ExamPickBridge;
  onToast?: (msg: string) => void;
  /** 관심 종목 (검색해서 추가한 목록) */
  favorites: QnetFavorite[];
  onFavoritesChange?: (list: QnetFavorite[]) => void;
}

export function QnetSection(props: QnetSectionProps) {
  return (
    <AccordionSection
      id="qnet"
      index={3}
      title="자격사항"
      description="Q-net 국가자격과 한국사·데이터자격·리눅스마스터·네트워크관리사·KCA(정보통신기사 등) · 종목을 검색해 관심 종목으로 추가하세요"
    >
      <QnetBody {...props} />
    </AccordionSection>
  );
}

/** 카드 요약 줄: 한 번 보는 시험은 접수·시험·발표, 나머지는 필기·실기 */
function scheduleLines(s: ExamSchedule, today: string) {
  const kinds: ExamDateKind[] = s.singleStage
    ? ["writtenRegistration", ...(s.dates.writtenAdditionalRegistration?.length ? (["writtenAdditionalRegistration"] as ExamDateKind[]) : []), "writtenExam", "finalResult"]
    : ["writtenRegistration", "writtenExam", "practicalRegistration", "practicalExam", "finalResult"];
  return kinds.map((k) => rangeLine(kindLabel(s, k), s.dates[k], today));
}

/** Q-net 밖 자격을 검색 후보 형식으로 */
const CERT_OPTIONS: QnetItem[] = CERT_ITEMS.map((c) => ({
  jmCd: `${CERT_FAVORITE_PREFIX}${c.id}`,
  name: c.name,
  series: c.agency,
  professional: false,
  aliases: c.aliases,
  external: true,
}));

/** 회차 키 → 관심 종목 코드 ("qnet:jm1320:…" → "1320", "cert:linux-1:2601" → "cert:linux-1") */
function scheduleCode(key: string): string {
  const q = /^qnet:jm(\d{3,5}):/.exec(key);
  if (q) return q[1];
  const c = /^cert:([a-z0-9-]+):/.exec(key);
  return c ? `${CERT_FAVORITE_PREFIX}${c[1]}` : "";
}

/** 일정을 자동으로 받을 수 없는 시험 안내 */
function nonQnetHints(input: string) {
  const q = input.replace(/\s+/g, "");
  if (q.length < 2) return [];
  const hits = NON_QNET_EXAMS.filter((e) => q.includes(e.keyword) || e.name.replace(/\s+/g, "").includes(q));
  return hits.filter((e, i) => hits.findIndex((x) => x.name === e.name) === i);
}

function QnetBody({ bridge, onToast, favorites, onFavoritesChange }: QnetSectionProps) {
  const [input, setInput] = useState("");
  const [detail, setDetail] = useState<ExamSchedule | null>(null);
  const itemsApi = useApi<QnetItem[]>("/api/qnet/items");
  const options = useMemo(() => [...CERT_OPTIONS, ...(itemsApi.data ?? [])], [itemsApi.data]);
  // 불러올 종목 = 관심 종목 + 내 공간에 담았거나 담을 항목에 있는 회차의 종목 (관심 종목에서 빼도 그 카드는 남긴다)
  const added = bridge?.keepKeys;
  const favCodes = useMemo(() => new Set(favorites.map((f) => f.jmCd)), [favorites]);
  const { qnetCodes, certIds } = useMemo(() => {
    const codes = new Set(favCodes);
    for (const k of added ?? []) {
      const c = scheduleCode(k);
      if (c) codes.add(c);
    }
    const all = [...codes].sort();
    return {
      qnetCodes: all.filter((c) => !c.startsWith(CERT_FAVORITE_PREFIX)).join(","),
      certIds: all.filter((c) => c.startsWith(CERT_FAVORITE_PREFIX)).map((c) => c.slice(CERT_FAVORITE_PREFIX.length)).join(","),
    };
  }, [favCodes, added]);
  // Q-net 종목과 Q-net 밖 자격은 다른 API에서 받아 합친다
  const qnetApi = useApi<ExamSchedule[]>(qnetCodes ? `/api/qnet/schedules?jmCd=${qnetCodes}` : null);
  const certApi = useApi<ExamSchedule[]>(certIds ? `/api/certs/schedules?ids=${certIds}` : null);
  const parts = [qnetCodes ? qnetApi : null, certIds ? certApi : null].filter((x): x is typeof qnetApi => !!x);
  const merged = parts.length && parts.every((p) => p.data || p.error) && parts.some((p) => p.data) ? parts.flatMap((p) => p.data ?? []) : null;
  // 관심 종목의 회차 전부 + 관심 종목이 아니어도 담은 회차
  const data = useMemo(() => merged?.filter((s) => favCodes.has(scheduleCode(s.key)) || added?.has(s.key)) ?? null, [merged, favCodes, added]);
  const error = parts.length && parts.every((p) => p.error) ? parts.map((p) => p.error).join(" / ") : parts.find((p) => p.error && !p.data)?.error ?? null;
  const loading = parts.some((p) => p.loading);
  const fetchedAt = parts.map((p) => p.meta?.fetchedAt).filter((x): x is string => !!x).sort()[0];
  const reload = (force?: boolean) => parts.forEach((p) => p.reload(force));
  const notices = certApi.meta?.notices ?? [];
  const today = todayKST();

  const ordered = useMemo(() => orderSchedules(data ?? [], today, (s) => nextRelevantDate(s, today)), [data, today]);
  const credits = useMemo(() => [...new Set((data ?? []).map((s) => s.credit).filter((c): c is string => !!c))], [data]);
  const hints = nonQnetHints(input);
  const full = favorites.length >= MAX_JM_PER_REQUEST;
  const [popupOpen, setPopupOpen] = useState(false);
  // 자동으로 못 받는 시험을 찾는 중이면 빈 드롭다운("해당 종목 없음")이 아래 안내를 가리지 않게 닫는다
  const noMatchWithHint = hints.length > 0 && !!itemsApi.data && searchQnetItems(options, input, 1).length === 0;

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
        <LastUpdated fetchedAt={fetchedAt} loading={loading} onRefresh={() => reload(true)} />
      </Box>

      <Autocomplete<QnetItem>
        options={options}
        loading={!itemsApi.data && !itemsApi.error}
        value={null}
        open={popupOpen && !noMatchWithHint}
        onOpen={() => setPopupOpen(true)}
        onClose={() => setPopupOpen(false)}
        inputValue={input}
        // 입력창을 벗어나도 검색어를 지우지 않는다 (지우면 아래 안내의 "공식 사이트" 링크가 클릭 전에 사라짐)
        clearOnBlur={false}
        onInputChange={(_, v, reason) => (reason === "input" || reason === "clear") && setInput(v)}
        onChange={(_, it) => {
          if (it) addFavorite(it);
          setInput("");
        }}
        filterOptions={(opts, { inputValue }) => searchQnetItems(opts, inputValue, 30)}
        getOptionLabel={(o) => o.name}
        isOptionEqualToValue={(a, b) => a.jmCd === b.jmCd}
        disabled={full || !onFavoritesChange}
        noOptionsText={input.trim() ? "해당 종목이 없습니다" : "종목명을 입력하세요"}
        loadingText="종목 목록을 불러오는 중…"
        renderOption={(p, o) => {
          const { key, ...rest } = p as typeof p & { key: string };
          return (
            <Box component="li" key={key} {...rest} sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
              <span>{o.name}</span>
              <Typography component="span" variant="caption" color="text.secondary">
                {o.external ? o.series : [o.series, o.professional ? "국가전문" : "국가기술"].filter(Boolean).join(" · ")}
              </Typography>
            </Box>
          );
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            label={full ? `관심 종목은 ${MAX_JM_PER_REQUEST}개까지` : "자격 종목 검색"}
            placeholder="예: 정보처리기사, 한국사, ADsP, 리눅스마스터"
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
              <strong>{h.name}</strong>({h.agency}): {h.reason}.{" "}
              <Link href={h.url} target="_blank" rel="noopener noreferrer" sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}>
                공식 사이트 <OpenInNewIcon sx={{ fontSize: 12 }} />
              </Link>
            </Box>
          ))}
          <Box sx={{ mt: 0.5, color: "text.secondary" }}>일정은 아래 내 공간의 일정 추가에서 직접 입력할 수 있습니다.</Box>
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

      {notices.length > 0 && (
        <Stack spacing={1} sx={{ mt: 2 }}>
          {notices.map((n) => (
            <Alert key={n.message} severity="warning" variant="outlined" role="note">
              <strong>{n.title}</strong> · {n.message}{" "}
              {n.href && (
                <Link href={n.href} target="_blank" rel="noopener noreferrer" sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}>
                  {/data\.go\.kr/.test(n.href) ? "활용신청 페이지" : "공식 사이트"} <OpenInNewIcon sx={{ fontSize: 12 }} />
                </Link>
              )}
            </Alert>
          ))}
        </Stack>
      )}

      <Box sx={{ mt: 2 }}>
        {!parts.length ? null : error ? (
          <ErrorBox message={error} onRetry={() => reload()} />
        ) : !data ? (
          <SkeletonRows rows={3} />
        ) : ordered.length === 0 ? (
          notices.length && !qnetCodes ? null : <EmptyState>관심 종목의 올해 시험 일정이 없습니다.</EmptyState>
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
                  lines={scheduleLines(s, today)}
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

      <Box sx={{ mt: 1.5 }}>
        <Notice tone="sky">
          Q-net·각 기관은 올해 시행 일정만 제공합니다. 끝난 회차는 흐리게 뒤쪽에 표시되고, 다음 해 일정은 기관이 공고하면 자동으로 반영됩니다.
          {credits.map((c) => (
            <Box key={c} component="span" sx={{ display: "block", mt: 0.5, fontSize: 12 }}>
              {c}
            </Box>
          ))}
        </Notice>
      </Box>

      <ExamDetailModal schedule={detail} today={today} link={{ href: QNET_HOME, label: "Q-net 바로가기" }} onClose={() => setDetail(null)} />
    </>
  );
}

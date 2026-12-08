"use client";

import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { useMemo, useState } from "react";
import { LoginGate } from "@/components/my/MySpace";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { Section } from "@/components/ui/Section";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { useUserData } from "@/hooks/useUserData";
import { formatYmdKo, todayKST } from "@/lib/date";
import {
  KIND_LABEL,
  LANG_MAX_SCORE,
  LANG_TEST_LABEL,
  SHARE_LABEL,
  SHARE_ORDER,
  certFunnel,
  deriveGroups,
  eventsAfterStop,
  jobFunnel,
  langBest,
  manualDone,
  newRecord,
  pendingGroups,
  recordSummary,
  shareCounts,
  stagesFor,
  type FootprintGroup,
  type FunnelStep,
} from "@/lib/footprints";
import { NOTE_MAX, REASON_MAX } from "@/lib/storage/schema";
import type { FootprintKind, FootprintRecord, StageRecord } from "@/types/user-data";
import { MeterList, SharePie } from "./charts";

const KIND_TONE: Record<FootprintKind, BadgeTone> = { cert: "violet", lang: "sky", job: "amber", manual: "neutral" };
const SHARE_COLOR = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

/**
 * 내 발자취: 마감된 일정을 모아 응시·결과·점수·소감을 기록하고(보관함), 기록으로 도전 현황을 그래프로 본다.
 * 내 공간과 같은 데이터(계정 동기화)를 쓴다.
 */
export function Footprints() {
  const auth = useAuth();
  const gated = auth.configured && auth.ready && !auth.user;
  return (
    <Stack spacing={3}>
      <Box>
        <Typography component="h1" sx={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em" }}>
          내 발자취
        </Typography>
        <Typography variant="body2" color="text.secondary">
          지난 일정에 응시 여부·결과·소감을 남기면 보관함에 쌓이고, 내가 얼마나 도전했는지 그래프로 보여 줍니다.{" "}
          <Link component={NextLink} href="/my">
            내 공간으로
          </Link>
        </Typography>
      </Box>
      {auth.configured && !auth.ready ? <Skeleton variant="rounded" height={160} /> : gated ? <LoginGate next="/footprints" /> : <FootprintsBody />}
    </Stack>
  );
}

interface Editing {
  key: string;
  group: FootprintGroup | null;
  record: FootprintRecord;
  isNew: boolean;
}

function FootprintsBody() {
  const ud = useUserData();
  const toast = useToast();
  const today = todayKST();
  const groups = useMemo(() => deriveGroups(ud.data.events, today), [ud.data.events, today]);
  const records = useMemo(() => ud.data.records ?? {}, [ud.data.records]);
  const pending = useMemo(() => pendingGroups(groups, records), [groups, records]);
  const [editing, setEditing] = useState<Editing | null>(null);

  const openGroup = (g: FootprintGroup) => setEditing({ key: g.key, group: g, record: records[g.key] ?? newRecord(g), isNew: !records[g.key] });
  const openRecord = (key: string) => setEditing({ key, group: groups.find((g) => g.key === key) ?? null, record: records[key], isNew: false });

  if (!ud.loaded) return <Skeleton variant="rounded" height={420} />;

  return (
    <>
      <StatsSection groups={groups} records={records} />
      <Section id="footprint-pending" title={`기록할 일정 (${pending.length})`} description="시험일·접수 마감일이 지난 일정입니다. 기록하면 보관함으로 옮겨집니다">
        {pending.length === 0 ? (
          <EmptyState>기록할 일정이 없습니다. 내 공간에 담은 시험·채용 일정의 날짜가 지나면 여기에 나타납니다.</EmptyState>
        ) : (
          <Box component="ul" aria-label="기록할 일정" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1 }}>
            {pending.map((g) => (
              <Paper component="li" variant="outlined" key={g.key} sx={{ display: "flex", alignItems: "center", gap: 1.5, p: 1.5, borderRadius: 2, flexWrap: "wrap" }}>
                <Badge tone={KIND_TONE[g.kind]}>{KIND_LABEL[g.kind]}</Badge>
                <Box sx={{ flex: "1 1 200px", minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 600, fontSize: 15 }} noWrap title={g.title}>
                    {g.title}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {formatYmdKo(g.date)} · 일정 {g.events.length}개
                  </Typography>
                </Box>
                <Button size="sm" variant="primary" onClick={() => openGroup(g)} aria-label={`${g.title} 기록하기`}>
                  기록하기
                </Button>
              </Paper>
            ))}
          </Box>
        )}
      </Section>
      <ArchiveSection records={records} onOpen={openRecord} />
      <RecordModal
        editing={editing}
        today={today}
        onClose={() => setEditing(null)}
        onSave={(rec, removeIds) => {
          if (!editing) return;
          ud.setRecord(editing.key, rec, removeIds);
          setEditing(null);
          toast(removeIds.length ? `기록을 보관함에 저장하고, 이후 일정 ${removeIds.length}개를 달력에서 지웠습니다.` : "기록을 보관함에 저장했습니다.");
        }}
        onDelete={() => {
          if (!editing) return;
          ud.setRecord(editing.key, null);
          setEditing(null);
          toast("기록을 지웠습니다.");
        }}
      />
    </>
  );
}

// ── 통계 ──
function StatsSection({ groups, records }: { groups: FootprintGroup[]; records: Record<string, FootprintRecord> }) {
  const counts = shareCounts(groups, records);
  const rs = Object.values(records);
  const cert = certFunnel(rs);
  const job = jobFunnel(rs);
  const lang = langBest(rs);
  const manual = manualDone(rs);
  return (
    <Section id="footprint-stats" title="한눈에 보기" description="일정 비율은 지금 달력의 일정과 보관함의 기록을, 단계별 그래프는 보관함의 기록을 셉니다">
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" } }}>
        <StatCard title="내 일정 비율">
          <SharePie label="내 일정 비율" data={SHARE_ORDER.map((id, i) => ({ id, label: SHARE_LABEL[id], value: counts[id], color: SHARE_COLOR[i] }))} />
        </StatCard>
        <StatCard title="자격증 진척">
          <Funnel steps={cert} empty="자격증 기록이 아직 없습니다." label="자격증 단계별 건수" />
        </StatCard>
        <StatCard title="채용 진척">
          <Funnel steps={job} empty="채용 기록이 아직 없습니다." label="채용 단계별 건수" />
        </StatCard>
        <StatCard title="어학 점수 (시험별 최고, 만점 대비)">
          {lang.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              점수를 기록한 어학시험이 아직 없습니다.
            </Typography>
          ) : (
            <MeterList
              label="어학 시험별 최고 점수"
              rows={lang.map((l) => ({ label: l.label, value: l.score, max: l.maxScore, figure: `${l.score} / ${l.maxScore}`, detail: `${l.label} 최고 ${l.score}점 / 만점 ${l.maxScore} · ${l.attempts}회 기록` }))}
            />
          )}
          {manual.total > 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              직접 입력한 일정: {manual.total}개 중 <b>{manual.done}개</b> 해냄
            </Typography>
          )}
        </StatCard>
      </Box>
    </Section>
  );
}

function StatCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 3, minWidth: 0 }}>
      <Typography component="h3" sx={{ fontSize: 15, fontWeight: 700, mb: 1.5 }}>
        {title}
      </Typography>
      {children}
    </Paper>
  );
}

function Funnel({ steps, empty, label }: { steps: FunnelStep[]; empty: string; label: string }) {
  if (steps[0].count === 0 && steps.every((s) => s.count === 0)) {
    return (
      <Typography variant="body2" color="text.secondary">
        {empty}
      </Typography>
    );
  }
  const max = Math.max(...steps.map((s) => s.count), 1);
  return <MeterList label={label} rows={steps.map((s) => ({ label: s.label, value: s.count, max }))} />;
}

// ── 보관함 ──
const FILTERS: (FootprintKind | "all")[] = ["all", "cert", "lang", "job", "manual"];

function ArchiveSection({ records, onOpen }: { records: Record<string, FootprintRecord>; onOpen: (key: string) => void }) {
  const [filter, setFilter] = useState<FootprintKind | "all">("all");
  const all = Object.entries(records).sort(([, a], [, b]) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  const list = filter === "all" ? all : all.filter(([, r]) => r.kind === filter);
  const count = (k: FootprintKind | "all") => (k === "all" ? all.length : all.filter(([, r]) => r.kind === k).length);
  return (
    <Section
      id="footprint-archive"
      title={`보관함 (${all.length})`}
      description="기록한 일정 · 눌러서 고칠 수 있습니다"
      actions={
        <ToggleButtonGroup size="small" exclusive value={filter} onChange={(_, v) => v && setFilter(v)} aria-label="보관함 종류">
          {FILTERS.map((k) => (
            <ToggleButton key={k} value={k} sx={{ px: 1.25, py: 0.25, fontSize: 13 }}>
              {k === "all" ? "전체" : KIND_LABEL[k]} {count(k)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      }
    >
      {list.length === 0 ? (
        <EmptyState>아직 기록이 없습니다. 위의 기록할 일정에서 [기록하기]를 눌러 보세요.</EmptyState>
      ) : (
        <Box component="ul" aria-label="보관함" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.5, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" } }}>
          {list.map(([key, r]) => (
            <Paper component="li" variant="outlined" key={key} sx={{ p: 1.5, borderRadius: 2, display: "flex", flexDirection: "column", gap: 0.75, minWidth: 0 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
                <Badge tone={KIND_TONE[r.kind]}>{KIND_LABEL[r.kind]}</Badge>
                <Typography sx={{ fontWeight: 600, fontSize: 15, flex: 1, minWidth: 0 }} noWrap title={r.title}>
                  {r.title}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
                  {r.date.replaceAll("-", ".")}
                </Typography>
              </Stack>
              <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 0.5 }}>
                {recordSummary(r).map((t) => (
                  <Badge key={t} tone={/불합격|미응시|안 함|못 함/.test(t) ? "red" : /합격|해냄/.test(t) ? "green" : "neutral"}>
                    {t}
                  </Badge>
                ))}
              </Stack>
              {r.note && (
                <Typography variant="body2" sx={{ color: "var(--app-text)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", whiteSpace: "pre-line" }}>
                  {r.note}
                </Typography>
              )}
              <Box>
                <Button size="sm" variant="ghost" onClick={() => onOpen(key)} aria-label={`${r.title} 기록 고치기`}>
                  고치기
                </Button>
              </Box>
            </Paper>
          ))}
        </Box>
      )}
    </Section>
  );
}

// ── 기록 창 ──
interface RecordModalProps {
  editing: Editing | null;
  today: string;
  onClose: () => void;
  onSave: (rec: FootprintRecord, removeIds: string[]) => void;
  onDelete: () => void;
}

function RecordModal({ editing, today, onClose, onSave, onDelete }: RecordModalProps) {
  const [draft, setDraft] = useState<FootprintRecord | null>(null);
  const [shownKey, setShownKey] = useState<string | null>(null);
  const [removeAfter, setRemoveAfter] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if ((editing?.key ?? null) !== shownKey) {
    setShownKey(editing?.key ?? null);
    setDraft(editing?.record ?? null);
    setRemoveAfter(true);
    setConfirmDelete(false);
  }
  const rec = draft;
  const after = useMemo(() => (editing?.group && rec ? eventsAfterStop(editing.group, rec, today) : []), [editing, rec, today]);

  const patch = (p: Partial<FootprintRecord>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const setStage = (id: string, p: Partial<StageRecord>) =>
    setDraft((d) => {
      if (!d) return d;
      const cur = { ...d.stages?.[id], ...p };
      // 응시하지 않았으면 결과는 없음, 응시했으면 사유는 필요 없음
      if (cur.attended === false) delete cur.result;
      if (cur.attended !== false) delete cur.reason;
      (Object.keys(cur) as (keyof StageRecord)[]).forEach((k) => cur[k] === undefined && delete cur[k]);
      const stages = { ...d.stages, [id]: cur };
      if (!Object.keys(cur).length) delete stages[id];
      return { ...d, stages };
    });

  const save = () => {
    if (!rec) return;
    const clean: FootprintRecord = { ...rec, note: rec.note?.trim() ? rec.note.slice(0, NOTE_MAX) : undefined, updatedAt: new Date().toISOString() };
    if (clean.note === undefined) delete clean.note;
    onSave(clean, removeAfter ? after.map((e) => e.id) : []);
  };

  const isLang = rec?.kind === "lang";
  const attendedLang = isLang && rec?.stages?.exam?.attended === true;

  return (
    <Modal
      open={!!editing && !!rec}
      title={editing?.isNew ? "발자취 기록하기" : "발자취 기록 고치기"}
      onClose={onClose}
      maxWidth="md"
      paperMaxWidth={640}
      footer={
        confirmDelete ? (
          <>
            <Typography variant="body2" sx={{ mr: "auto", color: "var(--app-danger-text)" }}>
              이 기록을 지울까요? (달력 일정은 그대로)
            </Typography>
            <Button onClick={() => setConfirmDelete(false)}>취소</Button>
            <Button variant="danger" onClick={onDelete}>
              기록 지우기
            </Button>
          </>
        ) : (
          <>
            {!editing?.isNew && (
              <Button variant="danger" sx={{ mr: "auto" }} onClick={() => setConfirmDelete(true)}>
                기록 지우기
              </Button>
            )}
            <Button onClick={onClose}>취소</Button>
            <Button variant="primary" onClick={save}>
              보관함에 저장
            </Button>
          </>
        )
      }
    >
      {rec && (
        <Stack spacing={2} sx={{ fontSize: 14 }}>
          <Box>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <Badge tone={KIND_TONE[rec.kind]}>{KIND_LABEL[rec.kind]}</Badge>
              <Typography sx={{ fontWeight: 700, fontSize: 16 }}>{rec.title}</Typography>
            </Stack>
            <Typography variant="caption" color="text.secondary">
              {formatYmdKo(rec.date)}
              {editing?.group ? ` · 달력 일정 ${editing.group.events.length}개` : " · 달력 일정은 지워졌고 기록만 남아 있습니다"}
            </Typography>
          </Box>

          {rec.kind === "manual" ? (
            <Field label="해냈나요?">
              <Choice value={rec.done === undefined ? null : rec.done ? "yes" : "no"} options={[["yes", "해냄"], ["no", "못 함"]]} onChange={(v) => patch({ done: v === null ? undefined : v === "yes" })} label="해냈는지" />
            </Field>
          ) : (
            <FormControlLabel
              sx={{ m: 0 }}
              control={<Checkbox size="small" checked={rec.applied !== false} onChange={(e) => patch({ applied: e.target.checked })} />}
              label={rec.kind === "job" ? "지원했습니다" : "접수했습니다"}
            />
          )}

          {rec.applied !== false &&
            stagesFor(rec).map((s) => {
              const st = rec.stages?.[s.id] ?? {};
              return (
                <Field key={s.id} label={s.label}>
                  <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1, alignItems: "center" }}>
                    {s.attend && (
                      <Choice
                        value={st.attended === undefined ? null : st.attended ? "yes" : "no"}
                        options={[["yes", "응시"], ["no", "미응시"]]}
                        onChange={(v) => setStage(s.id, { attended: v === null ? undefined : v === "yes" })}
                        label={`${s.label} 응시 여부`}
                      />
                    )}
                    {s.result && st.attended !== false && (
                      <Choice value={st.result ?? null} options={[["pass", "합격"], ["fail", "불합격"]]} onChange={(v) => setStage(s.id, { result: (v as StageRecord["result"]) ?? undefined })} label={`${s.label} 결과`} />
                    )}
                  </Stack>
                  {st.attended === false && (
                    <TextField
                      size="small"
                      fullWidth
                      label="미응시 사유"
                      value={st.reason ?? ""}
                      onChange={(e) => setStage(s.id, { reason: e.target.value.slice(0, REASON_MAX) || undefined })}
                      placeholder="예: 준비 부족, 일정 겹침"
                      slotProps={{ htmlInput: { maxLength: REASON_MAX } }}
                      sx={{ mt: 1 }}
                    />
                  )}
                </Field>
              );
            })}

          {attendedLang && (
            <Field label="점수">
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <TextField
                  size="small"
                  type="number"
                  label="내 점수"
                  value={rec.score ?? ""}
                  onChange={(e) => patch({ score: e.target.value === "" ? undefined : Math.max(0, Number(e.target.value)) })}
                  slotProps={{ htmlInput: { min: 0, max: rec.maxScore ?? 100000, inputMode: "numeric" } }}
                  sx={{ width: 120 }}
                />
                <Typography color="text.secondary">/</Typography>
                <TextField
                  size="small"
                  type="number"
                  label="만점"
                  value={rec.maxScore ?? ""}
                  onChange={(e) => patch({ maxScore: e.target.value === "" ? undefined : Math.max(1, Number(e.target.value)) })}
                  helperText={rec.test === "hsk" ? "HSK 1~2급은 200점" : rec.test ? `${LANG_TEST_LABEL[rec.test] ?? rec.test} 기본 ${LANG_MAX_SCORE[rec.test] ?? "-"}` : undefined}
                  slotProps={{ htmlInput: { min: 1, max: 100000, inputMode: "numeric" } }}
                  sx={{ width: 140 }}
                />
              </Stack>
            </Field>
          )}

          {after.length > 0 && (
            <Box sx={{ p: 1.25, borderRadius: 2, bgcolor: "var(--app-subtle)" }}>
              <FormControlLabel
                sx={{ m: 0 }}
                control={<Checkbox size="small" sx={{ p: 0.5 }} checked={removeAfter} onChange={(e) => setRemoveAfter(e.target.checked)} />}
                label={<Box component="span" sx={{ fontWeight: 600 }}>{`이후 일정 ${after.length}개를 달력(내 일정)에서 지우기`}</Box>}
              />
              <Box component="ul" aria-label="지울 이후 일정" sx={{ m: 0, mt: 0.5, pl: 4, fontSize: 13, color: "text.secondary" }}>
                {after.map((e) => (
                  <li key={e.id}>
                    {e.title} · {e.start.slice(5).replace("-", ".")}
                  </li>
                ))}
              </Box>
            </Box>
          )}

          <TextField
            label="소감"
            multiline
            minRows={3}
            fullWidth
            value={rec.note ?? ""}
            onChange={(e) => patch({ note: e.target.value })}
            placeholder="잘한 점, 아쉬운 점, 다음에 바꿀 점"
            helperText={`${(rec.note ?? "").length}/${NOTE_MAX}`}
            slotProps={{ htmlInput: { maxLength: NOTE_MAX }, formHelperText: { sx: { textAlign: "right" } } }}
          />
        </Stack>
      )}
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
      <Typography component="legend" sx={{ fontWeight: 700, fontSize: 14, mb: 0.5 }}>
        {label}
      </Typography>
      {children}
    </Box>
  );
}

/** 하나만 고르는 버튼 묶음. 고른 것을 다시 누르면 선택 해제 */
function Choice({ value, options, onChange, label }: { value: string | null; options: [string, string][]; onChange: (v: string | null) => void; label: string }) {
  return (
    <ToggleButtonGroup size="small" exclusive value={value} onChange={(_, v: string | null) => onChange(v)} aria-label={label}>
      {options.map(([v, text]) => (
        <ToggleButton
          key={v}
          value={v}
          sx={{
            px: 1.5,
            py: 0.25,
            fontSize: 13,
            "&.Mui-selected, &.Mui-selected:hover": {
              fontWeight: 700,
              color: "#fff",
              bgcolor: v === "fail" || v === "no" ? "error.main" : v === "pass" ? "success.main" : "primary.main",
            },
          }}
        >
          {text}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

"use client";

import AddIcon from "@mui/icons-material/Add";
import PdfIcon from "@mui/icons-material/PictureAsPdfOutlined";
import Autocomplete from "@mui/material/Autocomplete";
import DeleteIcon from "@mui/icons-material/DeleteOutlineOutlined";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField, { type TextFieldProps } from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { Section } from "@/components/ui/Section";
import { useApi } from "@/hooks/useApi";
import { todayKST } from "@/lib/date";
import {
  CAREER_TYPES,
  CERT_KINDS,
  COURSE_GRADES,
  GPA_MAX,
  RESUME_LIMITS,
  RESUME_PRINT_PATH,
  RESUME_LONG_MAX,
  RESUME_SHORT_MAX,
  SCHOOL_LEVELS,
  SCHOOL_STATUS,
  careerMonths,
  daysInclusive,
  gpaMaxLabel,
  hasResumeContent,
  isBlankRow,
  monthSpan,
  mergeCertPresets,
  monthsLabel,
  newResumeId,
  qnetPresets,
  suggestCertIssuers,
  suggestCertNames,
  type ResumeListKey,
} from "@/lib/resume";
import type { QnetItem } from "@/types/exam";
import type { Resume, ResumeCareer, ResumeCert, ResumeCourse, ResumeExperience, ResumeSchool, ResumeTraining } from "@/types/user-data";

type Row = { id: string };
type RowOf<K extends ResumeListKey> = NonNullable<Resume[K]>[number];

export interface ResumeSlideProps {
  resume: Resume;
  setResume: (r: Resume) => void;
}

/**
 * 입사지원 정보 슬라이드: 공공기관(NCS 기반) 입사지원서 칸 순서대로 적어 두고 지원서에 옮겨 적는다.
 * 자격사항 · 학교성적(학력 + 학교교육 교과목) · 직업교육 · 경험사항 · 경력사항. 입력하는 대로 저장된다.
 */
export function ResumeSlide({ resume, setResume }: ResumeSlideProps) {
  const [pendingDelete, setPendingDelete] = useState<{ key: ResumeListKey; id: string; label: string } | null>(null);

  const rows = <K extends ResumeListKey>(key: K) => (resume[key] ?? []) as RowOf<K>[];
  const setRows = <K extends ResumeListKey>(key: K, next: RowOf<K>[]) => setResume({ ...resume, [key]: next });
  const api = <K extends ResumeListKey>(key: K, label: string, blank: () => Omit<RowOf<K>, "id">) => ({
    rows: rows(key),
    full: rows(key).length >= RESUME_LIMITS[key],
    add: () => setRows(key, [...rows(key), { ...blank(), id: newResumeId() } as RowOf<K>]),
    update: (id: string, patch: Partial<RowOf<K>>) => setRows(key, rows(key).map((r) => (r.id === id ? { ...r, ...patch } : r)) as RowOf<K>[]),
    remove: (row: RowOf<K>) => {
      // 빈 줄은 바로, 내용이 있으면 한 번 묻고 지운다
      if (isBlankRow(row)) setRows(key, rows(key).filter((r) => r.id !== row.id) as RowOf<K>[]);
      else setPendingDelete({ key, id: row.id, label });
    },
  });

  const certs = api("certs", "자격사항", () => ({ name: "" }));
  const schools = api("schools", "학력", () => ({}));
  const courses = api("courses", "교과목", () => ({ name: "" }));
  const trainings = api("trainings", "직업교육", () => ({ name: "" }));
  const experiences = api("experiences", "경험사항", () => ({ org: "" }));
  const careers = api("careers", "경력사항", () => ({ org: "" }));

  const canExport = hasResumeContent(resume);
  return (
    <Stack spacing={3}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", justifyContent: "flex-end", flexWrap: "wrap" }}>
        <Typography variant="caption" color="text.secondary">
          {canExport ? "표로 정리한 화면이 새 탭에 열립니다. 인쇄 창의 대상에서 'PDF로 저장'을 고르세요" : "내용을 적으면 PDF로 내보낼 수 있습니다"}
        </Typography>
        <Button
          variant="secondary"
          startIcon={<PdfIcon />}
          // 새 탭의 인쇄용 화면 (같은 브라우저 저장소를 읽는다)
          onClick={() => window.open(RESUME_PRINT_PATH, "_blank", "noopener")}
          disabled={!canExport}
        >
          PDF로 내보내기
        </Button>
      </Stack>
      <CertSection {...certs} />
      <SchoolSection schools={schools} courses={courses} />
      <TrainingSection {...trainings} />
      <ExperienceSection {...experiences} />
      <CareerSection {...careers} />
      <Typography variant="caption" color="text.secondary" component="p">
        블라인드 채용 지원서에는 학교명·성명·출신지 등을 적지 않으므로 여기서도 받지 않습니다. 기관명·교육기관처럼 소속이 드러나는 칸은 지원하는 기관의 작성
        안내에 따라 지원서에서 빼거나 바꿔 적으세요.
      </Typography>
      <Modal
        open={!!pendingDelete}
        title={`${pendingDelete?.label ?? ""} 한 줄을 지울까요?`}
        onClose={() => setPendingDelete(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>
              취소
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (pendingDelete) setRows(pendingDelete.key, (rows(pendingDelete.key) as Row[]).filter((r) => r.id !== pendingDelete.id) as never);
                setPendingDelete(null);
              }}
            >
              지우기
            </Button>
          </>
        }
      >
        <Typography variant="body2">입력한 내용이 사라지며 되돌릴 수 없습니다.</Typography>
      </Modal>
    </Stack>
  );
}

interface ListApi<T extends Row> {
  rows: T[];
  full: boolean;
  add: () => void;
  update: (id: string, patch: Partial<T>) => void;
  remove: (row: T) => void;
}

/** 빈 칸은 저장하지 않는다 */
const opt = (v: string) => (v === "" ? undefined : v);

// ── 자격사항 ──
function CertSection({ rows, full, add, update, remove }: ListApi<ResumeCert>) {
  // Q-net 종목 목록은 자격증명 칸을 처음 누를 때 받는다 (못 받으면 기본 추천만)
  const [wantItems, setWantItems] = useState(false);
  const items = useApi<QnetItem[]>(wantItems ? "/api/qnet/items" : null);
  const presets = useMemo(() => mergeCertPresets(qnetPresets(items.data ?? [])), [items.data]);
  const issuerOf = useMemo(() => new Map(presets.map((p) => [p.name, p.issuer])), [presets]);
  // 추천에서 고르면 비어 있는 자격 구분·발급기관도 채운다
  const pick = (r: ResumeCert, name: string) => {
    const p = presets.find((x) => x.name === name);
    update(r.id, { name, ...(!r.kind && p?.kind ? { kind: p.kind } : {}), ...(!r.issuer && p?.issuer ? { issuer: p.issuer } : {}) });
  };
  return (
    <Section
      id="resume-certs"
      title="자격사항"
      description="자격 구분 · 자격증명 · 발급기관 · 취득일자 (자격번호는 진위 확인을 위해 받는 기관이 있습니다)"
      actions={<AddButton label="자격 추가" full={full} onClick={add} />}
    >
      <RowList empty="취득한 자격증을 추가하세요." count={rows.length}>
        {rows.map((r, i) => (
          <RowCard key={r.id} label={`자격 ${i + 1}`} onRemove={() => remove(r)} columns="150px minmax(0,2fr) minmax(0,1.4fr) 160px minmax(0,1.2fr)">
            <SelectField label="자격 구분" value={r.kind} options={CERT_KINDS} onChange={(v) => update(r.id, { kind: v })} />
            <SuggestField
              label="자격증명"
              value={r.name}
              options={suggestCertNames(presets, r.kind, r.name).map((p) => p.name)}
              caption={(name) => issuerOf.get(name)}
              onFocus={() => setWantItems(true)}
              onChange={(v) => update(r.id, { name: v })}
              onPick={(v) => pick(r, v)}
            />
            <SuggestField
              label="발급기관"
              value={r.issuer}
              options={filterByInput(suggestCertIssuers(presets, r.kind, r.name), r.issuer)}
              onChange={(v) => update(r.id, { issuer: opt(v) })}
            />
            <DateField label="취득일자" value={r.date} onChange={(v) => update(r.id, { date: v })} />
            <Text label="자격번호" value={r.number} onChange={(v) => update(r.id, { number: opt(v) })} />
          </RowCard>
        ))}
      </RowList>
    </Section>
  );
}

// ── 학교성적: 학력 + 학교교육(교과목) ──

function SchoolSection({ schools, courses }: { schools: ListApi<ResumeSchool>; courses: ListApi<ResumeCourse> }) {
  const credits = courses.rows.reduce((n, c) => n + (c.credits ?? 0), 0);
  return (
    <Section id="resume-school" title="학교성적" description="학력별 평점과, 지원 직무와 관련해 들은 교과목(NCS 지원서의 학교교육)을 적습니다">
      <Stack spacing={3}>
        <SubList title="학력" action={<AddButton label="학력 추가" full={schools.full} onClick={schools.add} />}>
          <RowList empty="고등학교·대학교 등 학력을 추가하세요." count={schools.rows.length}>
            {schools.rows.map((r, i) => (
              <RowCard key={r.id} label={`학력 ${i + 1}`} onRemove={() => schools.remove(r)} columns="repeat(4, minmax(0,1fr))">
                <SelectField label="학력 구분" value={r.level} options={SCHOOL_LEVELS} onChange={(v) => schools.update(r.id, { level: v })} />
                <SelectField label="졸업 구분" value={r.status} options={SCHOOL_STATUS} onChange={(v) => schools.update(r.id, { status: v })} />
                <MonthField label="입학년월" value={r.start} onChange={(v) => schools.update(r.id, { start: v })} />
                <MonthField label="졸업(예정)년월" value={r.end} onChange={(v) => schools.update(r.id, { end: v })} />
                <Text label="전공" value={r.major} onChange={(v) => schools.update(r.id, { major: opt(v) })} />
                <Text label="부·복수전공" value={r.minor} onChange={(v) => schools.update(r.id, { minor: opt(v) })} />
                <NumberField label="평점" value={r.gpa} max={r.gpaMax ?? 100} step={0.01} onChange={(v) => schools.update(r.id, { gpa: v })} />
                <SelectField
                  label="만점"
                  value={r.gpaMax === undefined ? undefined : gpaMaxLabel(r.gpaMax)}
                  options={GPA_MAX.map(gpaMaxLabel)}
                  onChange={(v) => schools.update(r.id, { gpaMax: v === undefined ? undefined : Number(v) })}
                />
              </RowCard>
            ))}
          </RowList>
        </SubList>
        <SubList
          title="학교교육 (교과목)"
          note={courses.rows.length ? `${courses.rows.length}과목 · ${credits}학점` : undefined}
          action={<AddButton label="교과목 추가" full={courses.full} onClick={courses.add} />}
        >
          <RowList empty="지원 직무와 관련된 교과목을 성적증명서의 이름 그대로 추가하세요." count={courses.rows.length}>
            {courses.rows.map((r, i) => (
              <RowCard key={r.id} label={`교과목 ${i + 1}`} onRemove={() => courses.remove(r)} columns="minmax(0,2fr) 110px 120px">
                <Text label="교과목명" value={r.name} onChange={(v) => courses.update(r.id, { name: v })} />
                <NumberField label="이수학점" value={r.credits} max={30} step={0.5} onChange={(v) => courses.update(r.id, { credits: v })} />
                <SelectField label="성적" value={r.grade} options={COURSE_GRADES} onChange={(v) => courses.update(r.id, { grade: v })} />
                <LongText label="주요 내용" value={r.content} onChange={(v) => courses.update(r.id, { content: opt(v) })} />
              </RowCard>
            ))}
          </RowList>
        </SubList>
      </Stack>
    </Section>
  );
}

// ── 직업교육 ──
function TrainingSection({ rows, full, add, update, remove }: ListApi<ResumeTraining>) {
  const hours = rows.reduce((n, r) => n + (r.hours ?? 0), 0);
  return (
    <Section
      id="resume-trainings"
      title="직업교육"
      description="학교 밖에서 받은 직무 관련 교육 · 수료증·이수증으로 증빙할 수 있는 과정 위주로 적습니다"
      actions={
        <>
          {hours > 0 && <Badge tone="neutral">총 {hours}H</Badge>}
          <AddButton label="직업교육 추가" full={full} onClick={add} />
        </>
      }
    >
      <RowList empty="받은 교육 과정을 추가하세요." count={rows.length}>
        {rows.map((r, i) => (
          <RowCard key={r.id} label={`직업교육 ${i + 1}`} onRemove={() => remove(r)} columns="minmax(0,2fr) minmax(0,1.4fr) 160px 160px 110px">
            <Text label="교육과정명" value={r.name} onChange={(v) => update(r.id, { name: v })} />
            <Text label="교육기관" value={r.org} onChange={(v) => update(r.id, { org: opt(v) })} />
            <DateField label="교육 시작일" value={r.start} onChange={(v) => update(r.id, { start: v })} />
            <DateField label="교육 종료일" value={r.end} min={r.start} onChange={(v) => update(r.id, { end: v })} />
            <NumberField label="교육시간" value={r.hours} max={10000} step={1} suffix="H" onChange={(v) => update(r.id, { hours: v })} />
            <LongText label="주요 내용" value={r.content} onChange={(v) => update(r.id, { content: opt(v) })} />
          </RowCard>
        ))}
      </RowList>
    </Section>
  );
}

// ── 경험사항 ──
function ExperienceSection({ rows, full, add, update, remove }: ListApi<ResumeExperience>) {
  return (
    <Section
      id="resume-experiences"
      title="경험사항"
      description="보수 없이 한 활동 (동아리·봉사·프로젝트·연구 보조 등) · 소속조직 · 역할 · 활동기간 · 활동내용"
      actions={<AddButton label="경험 추가" full={full} onClick={add} />}
    >
      <RowList empty="직무와 관련된 경험을 추가하세요." count={rows.length}>
        {rows.map((r, i) => (
          <RowCard
            key={r.id}
            label={`경험 ${i + 1}`}
            onRemove={() => remove(r)}
            columns="minmax(0,1.6fr) minmax(0,1.2fr) 150px 150px"
            footer={r.start && r.end && r.end >= r.start ? `활동 ${monthsLabel(monthSpan(r.start, r.end))}` : undefined}
          >
            <Text label="소속조직" value={r.org} onChange={(v) => update(r.id, { org: v })} />
            <Text label="역할" value={r.role} onChange={(v) => update(r.id, { role: opt(v) })} />
            <MonthField label="활동 시작년월" value={r.start} onChange={(v) => update(r.id, { start: v })} />
            <MonthField label="활동 종료년월" value={r.end} onChange={(v) => update(r.id, { end: v })} />
            <LongText label="활동내용" value={r.content} onChange={(v) => update(r.id, { content: opt(v) })} />
          </RowCard>
        ))}
      </RowList>
    </Section>
  );
}

// ── 경력사항 ──

function CareerSection({ rows, full, add, update, remove }: ListApi<ResumeCareer>) {
  const today = todayKST();
  const total = rows.reduce((n, r) => n + (careerMonths(r, today) ?? 0), 0);
  return (
    <Section
      id="resume-careers"
      title="경력사항"
      description="보수를 받고 일한 이력 · 근무기간은 경력증명서의 날짜 그대로 적습니다"
      actions={
        <>
          {total > 0 && <Badge tone="neutral">경력 합계 {monthsLabel(total)}</Badge>}
          <AddButton label="경력 추가" full={full} onClick={add} />
        </>
      }
    >
      <RowList empty="근무한 경력을 추가하세요." count={rows.length}>
        {rows.map((r, i) => {
          const end = r.current ? today : r.end;
          const months = careerMonths(r, today);
          return (
            <RowCard
              key={r.id}
              label={`경력 ${i + 1}`}
              onRemove={() => remove(r)}
              columns="minmax(0,1.6fr) minmax(0,1.2fr) minmax(0,1fr) 140px"
              footer={
                months !== null && r.start && end
                  ? `근무 ${monthsLabel(months)} (${daysInclusive(r.start, end).toLocaleString()}일)${r.current ? " · 오늘까지" : ""}`
                  : undefined
              }
            >
              <Text label="기관명" value={r.org} onChange={(v) => update(r.id, { org: v })} />
              <Text label="부서명" value={r.dept} onChange={(v) => update(r.id, { dept: opt(v) })} />
              <Text label="직위·직급" value={r.position} onChange={(v) => update(r.id, { position: opt(v) })} />
              <SelectField label="고용형태" value={r.type} options={CAREER_TYPES} onChange={(v) => update(r.id, { type: v })} />
              <DateField label="근무 시작일" value={r.start} onChange={(v) => update(r.id, { start: v })} />
              <DateField
                label="근무 종료일"
                value={r.current ? undefined : r.end}
                min={r.start}
                disabled={r.current}
                onChange={(v) => update(r.id, { end: v })}
              />
              <FormControlLabel
                sx={{ m: 0, alignSelf: "center" }}
                control={
                  <Checkbox
                    size="small"
                    checked={!!r.current}
                    onChange={(e) => update(r.id, e.target.checked ? { current: true, end: undefined } : { current: undefined })}
                  />
                }
                label="재직 중"
              />
              <Box />
              <LongText label="담당업무" value={r.duty} onChange={(v) => update(r.id, { duty: opt(v) })} />
            </RowCard>
          );
        })}
      </RowList>
    </Section>
  );
}

// ── 공통 ──
function AddButton({ label, full, onClick }: { label: string; full: boolean; onClick: () => void }) {
  return (
    <Button size="sm" startIcon={<AddIcon />} onClick={onClick} disabled={full} title={full ? "더 추가할 수 없습니다" : undefined}>
      {label}
    </Button>
  );
}

function SubList({ title, note, action, children }: { title: string; note?: string; action: ReactNode; children: ReactNode }) {
  return (
    <Box component="section" aria-label={title}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mb: 1.25, flexWrap: "wrap" }}>
        <Typography component="h3" sx={{ fontSize: 15, fontWeight: 700 }}>
          {title}
          {note && (
            <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1, fontWeight: 400 }}>
              {note}
            </Typography>
          )}
        </Typography>
        {action}
      </Stack>
      {children}
    </Box>
  );
}

function RowList({ empty, count, children }: { empty: string; count: number; children: ReactNode }) {
  if (!count) return <EmptyState>{empty}</EmptyState>;
  return (
    <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.25 }}>
      {children}
    </Box>
  );
}

/** 한 줄 = 지원서 표의 한 행. 넓은 화면은 columns대로, 좁은 화면은 1~2열로 접힌다. 긴 글 칸(LongText)은 한 줄 전체 */
function RowCard({
  label,
  columns,
  onRemove,
  footer,
  children,
}: {
  label: string;
  columns: string;
  onRemove: () => void;
  footer?: string;
  children: ReactNode;
}) {
  return (
    <Paper
      component="li"
      variant="outlined"
      role="group"
      aria-label={label}
      sx={{ p: 1.5, borderRadius: 2, display: "flex", gap: 1, alignItems: "flex-start" }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "minmax(0,1fr)", sm: "repeat(2, minmax(0,1fr))", md: columns } }}>{children}</Box>
        {footer && (
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.75 }}>
            {footer}
          </Typography>
        )}
      </Box>
      <IconButton size="small" aria-label={`${label} 삭제`} title="이 줄 삭제" onClick={onRemove} sx={{ mt: 0.5 }}>
        <DeleteIcon fontSize="small" />
      </IconButton>
    </Paper>
  );
}

const FIELD: Partial<TextFieldProps> = { size: "small", fullWidth: true };

function Text({ label, value, onChange }: { label: string; value: string | undefined; onChange: (v: string) => void }) {
  return (
    <TextField
      {...FIELD}
      label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{ htmlInput: { maxLength: RESUME_SHORT_MAX } }}
    />
  );
}

/** 입력한 글자가 들어 있는 추천만 (입력이 추천과 똑같으면 전부 보여 다른 것으로 바꾸기 쉽게) */
function filterByInput(options: string[], input: string | undefined): string[] {
  const q = (input ?? "").replace(/\s+/g, "").toLowerCase();
  if (!q || options.includes(input ?? "")) return options;
  return options.filter((o) => o.replace(/\s+/g, "").toLowerCase().includes(q));
}

/** 직접 입력 + 추천 목록 (추천에 없는 이름도 그대로 저장) */
function SuggestField({
  label,
  value,
  options,
  caption,
  onFocus,
  onChange,
  onPick,
}: {
  label: string;
  value: string | undefined;
  options: string[];
  caption?: (option: string) => string | undefined;
  onFocus?: () => void;
  onChange: (v: string) => void;
  onPick?: (v: string) => void;
}) {
  return (
    <Autocomplete<string, false, false, true>
      freeSolo
      size="small"
      fullWidth
      options={options}
      value={null}
      inputValue={value ?? ""}
      clearOnBlur={false}
      // 추천 목록은 부모에서 이미 걸렀다
      filterOptions={(o) => o}
      onInputChange={(_, v, reason) => (reason === "input" || reason === "clear") && onChange(v)}
      onChange={(_, v) => typeof v === "string" && (onPick ?? onChange)(v)}
      renderOption={(p, o) => {
        const { key, ...rest } = p as typeof p & { key: string };
        const sub = caption?.(o);
        return (
          <Box component="li" key={key} {...rest} sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
            <span>{o}</span>
            {sub && (
              <Typography component="span" variant="caption" color="text.secondary">
                {sub}
              </Typography>
            )}
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          onFocus={onFocus}
          slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, maxLength: RESUME_SHORT_MAX } }}
        />
      )}
    />
  );
}

function LongText({ label, value, onChange }: { label: string; value: string | undefined; onChange: (v: string) => void }) {
  const n = value?.length ?? 0;
  return (
    <TextField
      {...FIELD}
      label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      multiline
      minRows={2}
      helperText={`${n}/${RESUME_LONG_MAX}자`}
      slotProps={{ htmlInput: { maxLength: RESUME_LONG_MAX }, formHelperText: { sx: { textAlign: "right", mr: 0 } } }}
      sx={{ gridColumn: "1 / -1" }}
    />
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | undefined;
  options: readonly string[];
  onChange: (v: string | undefined) => void;
}) {
  // 예전 목록에 없던 값(가져온 백업 등)도 지우지 않고 보여 준다
  const all = value && !options.includes(value) ? [...options, value] : options;
  return (
    <TextField {...FIELD} select label={label} value={value ?? ""} onChange={(e) => onChange(opt(e.target.value))}>
      <MenuItem value="">
        <em>선택 안 함</em>
      </MenuItem>
      {all.map((o) => (
        <MenuItem key={o} value={o}>
          {o}
        </MenuItem>
      ))}
    </TextField>
  );
}

function DateField({
  label,
  value,
  min,
  disabled,
  onChange,
}: {
  label: string;
  value: string | undefined;
  min?: string;
  disabled?: boolean;
  onChange: (v: string | undefined) => void;
}) {
  return (
    <TextField
      {...FIELD}
      type="date"
      label={label}
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onChange(/^\d{4}-\d{2}-\d{2}$/.test(e.target.value) ? e.target.value : undefined)}
      slotProps={{ inputLabel: { shrink: true }, htmlInput: { min, max: "2099-12-31" } }}
    />
  );
}

/** 년월 (YYYY-MM). type=month를 지원하지 않는 브라우저는 글자로 "2024-03"처럼 입력 */
function MonthField({ label, value, onChange }: { label: string; value: string | undefined; onChange: (v: string | undefined) => void }) {
  const [draft, setDraft] = useState(value ?? "");
  useEffect(() => setDraft(value ?? ""), [value]);
  const valid = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
  return (
    <TextField
      {...FIELD}
      type="month"
      label={label}
      value={draft}
      placeholder="YYYY-MM"
      error={draft !== "" && !valid(draft)}
      onChange={(e) => {
        const v = e.target.value.trim();
        setDraft(v);
        if (v === "") onChange(undefined);
        else if (valid(v)) onChange(v);
      }}
      slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: "2099-12" } }}
    />
  );
}

/** 숫자 칸: 입력 중인 글자("3.")를 따로 들고 있다가 숫자가 되면 저장 */
function NumberField({
  label,
  value,
  max,
  step,
  suffix,
  onChange,
}: {
  label: string;
  value: number | undefined;
  max: number;
  step: number;
  suffix?: string;
  onChange: (v: number | undefined) => void;
}) {
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  useEffect(() => {
    setDraft((d) => (Number(d) === value && d !== "" ? d : value === undefined ? "" : String(value)));
  }, [value]);
  const parsed = draft === "" ? undefined : Number(draft);
  const bad = parsed !== undefined && (!Number.isFinite(parsed) || parsed < 0 || parsed > max);
  return (
    <TextField
      {...FIELD}
      label={label}
      value={draft}
      error={bad}
      onChange={(e) => {
        const v = e.target.value.replace(/[^\d.]/g, "");
        setDraft(v);
        if (v === "") onChange(undefined);
        else {
          const n = Number(v);
          if (Number.isFinite(n) && n >= 0 && n <= max) onChange(n);
        }
      }}
      slotProps={{
        htmlInput: { inputMode: "decimal", step },
        input: suffix
          ? {
              endAdornment: (
                <Typography variant="caption" color="text.secondary">
                  {suffix}
                </Typography>
              ),
            }
          : undefined,
      }}
    />
  );
}

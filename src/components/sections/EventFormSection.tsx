"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { CATEGORY_META, CATEGORY_ORDER, COLOR_PALETTE, SOURCE_LABEL } from "@/lib/calendar/to-events";
import { todayKST } from "@/lib/date";
import { emptyForm, eventFromForm, formFromEvent, isImported, MEMO_MAX, TITLE_MAX, validateEventForm, type EventFormErrors, type EventFormValues } from "@/lib/event-form";
import type { EventCategory, UserEvent } from "@/types/user-data";

const FULL = { gridColumn: { sm: "1 / -1" } } as const;

export interface EventFormSectionProps {
  /** 수정 중인 이벤트 (없으면 추가 모드) */
  editing: UserEvent | null;
  /** 달력에서 날짜를 눌렀을 때 시작일 채우기 */
  prefill: { date: string; nonce: number } | null;
  onSave: (e: UserEvent, mode: "add" | "edit") => void;
  onCancelEdit: () => void;
}

/** 오류는 role=alert로 읽히게, 아니면 안내 문구 */
function helper(error?: string, hint?: ReactNode): ReactNode {
  if (error) return <span role="alert">{error}</span>;
  return hint;
}

export function EventFormSection({ editing, prefill, onSave, onCancelEdit }: EventFormSectionProps) {
  const [values, setValues] = useState<EventFormValues>(() => emptyForm());
  const [errors, setErrors] = useState<EventFormErrors>({});
  const titleRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const locked = isImported(editing);

  // 수정 모드 진입
  useEffect(() => {
    if (!editing) return;
    setValues(formFromEvent(editing));
    setErrors({});
    titleRef.current?.focus({ preventScroll: true });
  }, [editing]);

  // 달력 날짜 클릭 → 시작일 채우기
  useEffect(() => {
    if (!prefill) return;
    setValues((v) => ({ ...v, start: prefill.date, end: v.end && v.end < prefill.date ? "" : v.end }));
    setErrors((e) => ({ ...e, start: undefined, end: undefined }));
    titleRef.current?.focus({ preventScroll: true });
  }, [prefill]);

  const set = <K extends keyof EventFormValues>(k: K, val: EventFormValues[K]) => {
    setValues((v) => ({ ...v, [k]: val }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const reset = () => {
    setValues(emptyForm());
    setErrors({});
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs = validateEventForm(values);
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      const first = Object.keys(errs)[0];
      document.getElementById(`${uid}-${first}`)?.focus();
      return;
    }
    onSave(eventFromForm(values, editing), editing ? "edit" : "add");
    reset();
  };

  const cancel = () => {
    reset();
    onCancelEdit();
  };

  const dateLabel = { inputLabel: { shrink: true } } as const;

  return (
    <Section id="add-event" index={5} title={editing ? "일정 수정" : "일정 추가"} description={editing ? undefined : "시험 준비, 스터디, 개인 일정 등을 달력에 추가합니다"}>
      <Box component="form" onSubmit={submit} noValidate sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
        {editing && (
          <Alert severity="info" icon={false} role="note" sx={{ ...FULL, bgcolor: "var(--app-brand-soft)", color: "var(--app-brand-text)", py: 0 }}>
            <strong>“{editing.title}”</strong> 수정 중 · 출처: {SOURCE_LABEL[editing.source]}
            {locked && " · 담아 온 일정은 날짜와 분류를 바꿀 수 없습니다."}
          </Alert>
        )}

        <TextField
          sx={FULL}
          id={`${uid}-title`}
          inputRef={titleRef}
          label="제목"
          required
          value={values.title}
          onChange={(e) => set("title", e.target.value)}
          placeholder="예: 정보처리기사 필기 모의고사"
          error={!!errors.title}
          helperText={helper(errors.title)}
          slotProps={{ htmlInput: { maxLength: TITLE_MAX }, inputLabel: { shrink: true } }}
        />

        <TextField id={`${uid}-category`} select label="분류" value={values.category} disabled={locked} onChange={(e) => set("category", e.target.value as EventCategory)}>
          {CATEGORY_ORDER.map((c) => (
            <MenuItem key={c} value={c}>
              {CATEGORY_META[c].label}
            </MenuItem>
          ))}
        </TextField>

        <Box component="fieldset" sx={{ minWidth: 0, border: 0, m: 0, p: 0 }}>
          <Typography component="legend" variant="body2" sx={{ mb: 0.5, fontWeight: 500, color: "var(--app-text)" }}>
            색상
          </Typography>
          <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", alignItems: "center", gap: 0.75 }}>
            <ColorSwatch label="분류 기본색" color={CATEGORY_META[values.category].color} selected={!values.color} onSelect={() => set("color", "")} isDefault />
            {COLOR_PALETTE.map((c) => (
              <ColorSwatch key={c} label={c} color={c} selected={values.color === c} onSelect={() => set("color", c)} />
            ))}
          </Stack>
        </Box>

        <TextField
          id={`${uid}-start`}
          type="date"
          label="시작일"
          required
          value={values.start}
          disabled={locked}
          onChange={(e) => set("start", e.target.value)}
          error={!!errors.start}
          helperText={helper(errors.start)}
          slotProps={dateLabel}
        />

        <TextField
          id={`${uid}-end`}
          type="date"
          label="종료일"
          value={values.end}
          disabled={locked}
          onChange={(e) => set("end", e.target.value)}
          error={!!errors.end}
          helperText={helper(errors.end, "하루 일정이면 비워 두세요")}
          slotProps={{ ...dateLabel, htmlInput: { min: values.start || undefined } }}
        />

        <TextField
          sx={FULL}
          id={`${uid}-memo`}
          label="메모"
          multiline
          minRows={3}
          value={values.memo}
          onChange={(e) => set("memo", e.target.value)}
          error={!!errors.memo}
          helperText={helper(errors.memo, `${values.memo.length}/${MEMO_MAX}`)}
          slotProps={{ htmlInput: { maxLength: MEMO_MAX }, formHelperText: { sx: { textAlign: errors.memo ? "left" : "right" } } }}
        />

        <Stack direction="row" useFlexGap sx={{ ...FULL, flexWrap: "wrap", alignItems: "center", gap: 1 }}>
          <Button type="submit" variant="primary">
            {editing ? "수정 저장" : "달력에 추가"}
          </Button>
          {editing ? (
            <Button onClick={cancel}>수정 취소</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={reset}>
                초기화
              </Button>
              {!values.start && (
                <Button variant="ghost" onClick={() => set("start", todayKST())}>
                  오늘로 시작
                </Button>
              )}
            </>
          )}
        </Stack>
      </Box>
    </Section>
  );
}

function ColorSwatch({ label, color, selected, onSelect, isDefault }: { label: string; color: string; selected: boolean; onSelect: () => void; isDefault?: boolean }) {
  return (
    <ButtonBase
      aria-label={label}
      aria-pressed={selected}
      title={label}
      onClick={onSelect}
      sx={{ width: 28, height: 28, borderRadius: "50%", border: 2, borderColor: selected ? "text.primary" : "transparent", bgcolor: color, color: "#FFFFFF", fontSize: 10, fontWeight: 700 }}
    >
      {isDefault ? "기본" : selected ? "✓" : ""}
    </ButtonBase>
  );
}

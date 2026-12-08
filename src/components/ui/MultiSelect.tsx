"use client";

import Checkbox from "@mui/material/Checkbox";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import MenuItem from "@mui/material/MenuItem";
import Select, { type SelectChangeEvent } from "@mui/material/Select";
import { useId } from "react";
import type { CodeOption } from "@/config/job-filters";

interface MultiSelectProps {
  label: string;
  options: CodeOption[];
  value: string[];
  onChange: (next: string[]) => void;
}

const CLEAR = "__clear__";

/** 체크박스 다중 선택 (MUI Select multiple). 선택 없음 = 전체 */
export function MultiSelect({ label, options, value, onChange }: MultiSelectProps) {
  const id = useId();
  const labelId = `${id}-label`;

  const summary = (sel: string[]) => {
    const labels = options.filter((o) => sel.includes(o.code)).map((o) => o.label);
    return labels.length === 0 ? "전체" : labels.length <= 2 ? labels.join(", ") : `${labels[0]} 외 ${labels.length - 1}`;
  };

  const handle = (e: SelectChangeEvent<string[]>) => {
    const v = typeof e.target.value === "string" ? e.target.value.split(",") : e.target.value;
    onChange(v.includes(CLEAR) ? [] : v);
  };

  return (
    <FormControl size="small" sx={{ minWidth: 120, maxWidth: 224 }}>
      <InputLabel id={labelId} shrink>
        {label}
      </InputLabel>
      <Select<string[]>
        labelId={labelId}
        label={label}
        multiple
        displayEmpty
        notched
        value={value}
        onChange={handle}
        renderValue={summary}
        sx={value.length ? { bgcolor: "var(--app-brand-soft)", "& .MuiOutlinedInput-notchedOutline": { borderColor: "primary.light" } } : { bgcolor: "background.paper" }}
        MenuProps={{ slotProps: { paper: { sx: { maxHeight: 320 } } } }}
      >
        <ListSubheader sx={{ lineHeight: "32px", fontSize: 12 }}>복수 선택 시 하나라도 해당</ListSubheader>
        {value.length > 0 && (
          <MenuItem value={CLEAR} dense sx={{ color: "primary.main", fontSize: 13 }}>
            선택 해제
          </MenuItem>
        )}
        {options.map((o) => (
          <MenuItem key={o.code} value={o.code} dense>
            <Checkbox size="small" checked={value.includes(o.code)} sx={{ p: 0.5, mr: 1 }} />
            <ListItemText primary={o.label} slotProps={{ primary: { sx: { fontSize: 14 } } }} />
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}

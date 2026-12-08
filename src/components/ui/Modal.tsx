"use client";

import CloseIcon from "@mui/icons-material/Close";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { useId, type ReactNode } from "react";

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** 데스크톱 최대 너비 (기본 sm). 첨부문서 미리보기처럼 내용이 넓어질 때 키운다 */
  maxWidth?: "sm" | "md" | "lg" | "xl";
  /** 데스크톱 최대 너비(px)를 직접 지정 (maxWidth 단계 사이 크기가 필요할 때) */
  paperMaxWidth?: number;
}

/** MUI Dialog: role=dialog, ESC 닫기, 포커스 트랩, 닫으면 이전 포커스로 복귀 (모바일은 아래에서 올라오는 시트) */
export function Modal({ open, title, onClose, children, footer, maxWidth = "sm", paperMaxWidth }: ModalProps) {
  const titleId = useId();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down("sm"), { noSsr: true });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      aria-labelledby={titleId}
      fullWidth
      maxWidth={maxWidth}
      transitionDuration={{ enter: 150, exit: 0 }}
      sx={mobile ? { "& .MuiDialog-container": { alignItems: "flex-end" } } : undefined}
      slotProps={{ paper: { sx: mobile ? { m: 0, width: "100%", maxWidth: "100%", borderRadius: "16px 16px 0 0" } : { borderRadius: 3, ...(paperMaxWidth ? { maxWidth: paperMaxWidth } : {}) } } }}
    >
      <DialogTitle id={titleId} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 1.5, fontSize: 16, fontWeight: 700, borderBottom: 1, borderColor: "divider" }}>
        {title}
        <IconButton size="small" onClick={onClose} aria-label="닫기" edge="end">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ pt: "16px !important" }}>{children}</DialogContent>
      {footer && <DialogActions sx={{ px: 3, py: 1.5, borderTop: 1, borderColor: "divider", gap: 1, flexWrap: "wrap", "& > :not(style) ~ :not(style)": { ml: 0 } }}>{footer}</DialogActions>}
    </Dialog>
  );
}

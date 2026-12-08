import type { SxProps, Theme } from "@mui/material/styles";

/** 화면에는 보이지 않고 스크린리더만 읽는 텍스트 (부모에 position: relative 필요) */
export const srOnly: SxProps<Theme> = {
  position: "absolute",
  width: 1,
  height: 1,
  p: 0,
  m: -1,
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
};

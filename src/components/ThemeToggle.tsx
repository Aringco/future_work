"use client";

import DarkModeIcon from "@mui/icons-material/DarkModeOutlined";
import LightModeIcon from "@mui/icons-material/LightModeOutlined";
import Box from "@mui/material/Box";
import Switch from "@mui/material/Switch";
import Tooltip from "@mui/material/Tooltip";
import { useColorScheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";

/**
 * 상단 오른쪽 라이트/다크 스위치.
 * 처음에는 운영체제 설정(mode "system")을 따른다. 스위치로 운영체제와 다른 쪽을 고르면 그 값을 저장하고,
 * 다시 운영체제와 같은 쪽으로 돌리면 "system"으로 되돌려 이후 Windows 설정 변경을 다시 따른다.
 */
export function ThemeToggle() {
  const { mode, setMode } = useColorScheme();
  // MUI의 systemMode는 mode가 "system"일 때만 채워지므로 운영체제 설정은 직접 본다
  const osDark = useMediaQuery("(prefers-color-scheme: dark)", { noSsr: true });
  const systemMode = osDark ? "dark" : "light";
  // mode는 마운트 전(SSR)에는 undefined → 자리만 잡아 레이아웃 흔들림을 막는다
  const resolved = mode === "system" ? systemMode : mode;
  const ready = resolved !== undefined;
  const dark = resolved === "dark";
  const followsSystem = mode === "system";

  return (
    <Tooltip title={followsSystem ? "Windows 설정을 따르는 중" : "직접 선택함 (Windows 설정과 같은 쪽으로 돌리면 다시 자동)"}>
      <Box component="span" sx={{ display: "inline-flex", alignItems: "center", flexShrink: 0, ml: "auto", color: "text.secondary" }}>
        <LightModeIcon fontSize="small" aria-hidden="true" sx={{ opacity: dark ? 0.5 : 1 }} />
        <Switch
          size="small"
          checked={dark}
          disabled={!ready}
          onChange={(e) => {
            const next = e.target.checked ? "dark" : "light";
            setMode(next === systemMode ? "system" : next);
          }}
          slotProps={{ input: { "aria-label": "다크 모드", role: "switch" } }}
        />
        <DarkModeIcon fontSize="small" aria-hidden="true" sx={{ opacity: dark ? 1 : 0.5 }} />
      </Box>
    </Tooltip>
  );
}

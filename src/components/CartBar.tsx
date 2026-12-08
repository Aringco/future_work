"use client";

import CancelIcon from "@mui/icons-material/Cancel";
import SaveIcon from "@mui/icons-material/SaveOutlined";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useCart } from "@/hooks/useCart";
import type { CartItem } from "@/lib/cart";

function typeLabel(it: CartItem): string {
  if (it.type === "job") return "채용";
  return it.schedule.source === "toeic" || it.schedule.source === "lang" ? "어학" : "자격";
}

/**
 * 화면 아래에 붙어 따라오는 "담을 항목" 막대.
 * 로그인했거나(또는 로그인 기능 미설정) → [내 공간에 담기 →], 로그인하지 않았으면 오른쪽 아래 [저장] → 로그인 창
 */
export function CartBar() {
  const cart = useCart();
  const n = cart.items.length;
  const login = cart.mode === "login";

  return (
    <Paper
      component="section"
      id="cart"
      aria-labelledby="cart-title"
      variant="outlined"
      sx={{
        position: "sticky",
        bottom: { xs: 8, sm: 16 },
        zIndex: 10,
        p: { xs: 1.5, sm: 2 },
        borderRadius: 3,
        borderColor: n ? "primary.main" : "var(--app-border)",
        bgcolor: "background.paper",
        boxShadow: "0 8px 24px var(--app-shadow-hover)",
      }}
    >
      <Stack direction={{ xs: "column", sm: "row" }} sx={{ alignItems: { sm: "center" }, gap: 1.5 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
            <Typography component="h2" id="cart-title" sx={{ fontSize: 15, fontWeight: 700 }}>
              담을 항목
            </Typography>
            <Badge tone={n ? "brand" : "neutral"}>{n}개</Badge>
          </Stack>
          {n === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
              위 카드에서 <b>담기</b>를 누르면 여기에 모입니다.
            </Typography>
          ) : (
            <Box component="ul" aria-label="담을 항목 목록" sx={{ listStyle: "none", m: 0, mt: 0.75, p: 0, display: "flex", gap: 0.75, overflowX: "auto", pb: 0.25 }}>
              {cart.items.map((it) => (
                <Box component="li" key={it.key} sx={{ flexShrink: 0 }}>
                  <Chip
                    size="small"
                    label={`[${typeLabel(it)}] ${it.title}`}
                    title={it.title}
                    onDelete={() => cart.remove(it.key)}
                    deleteIcon={<CancelIcon titleAccess={`${it.title} 빼기`} />}
                    sx={{ maxWidth: 260 }}
                  />
                </Box>
              ))}
            </Box>
          )}
          {login && n > 0 && (
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
              로그인하지 않았습니다. <b>저장</b>을 누르면 Google 로그인 후 내 공간에 담깁니다.
            </Typography>
          )}
        </Box>
        <Stack direction="row" sx={{ gap: 1, flexShrink: 0, justifyContent: "flex-end" }}>
          {n > 0 && (
            <Button variant="ghost" size="sm" onClick={cart.clear}>
              비우기
            </Button>
          )}
          {login ? (
            <Button variant="primary" startIcon={<SaveIcon aria-hidden="true" />} onClick={cart.commit} disabled={n === 0}>
              저장
            </Button>
          ) : (
            <Button variant="primary" onClick={cart.commit} disabled={n === 0 || cart.mode === "wait"}>
              {cart.mode === "wait" ? "계정 확인 중…" : "내 공간에 담기 →"}
            </Button>
          )}
        </Stack>
      </Stack>
    </Paper>
  );
}

"use client";

import LoginIcon from "@mui/icons-material/Login";
import LogoutIcon from "@mui/icons-material/Logout";
import PersonOutlineIcon from "@mui/icons-material/PersonOutlined";
import SpaceDashboardIcon from "@mui/icons-material/SpaceDashboardOutlined";
import TimelineIcon from "@mui/icons-material/Timeline";
import SyncIcon from "@mui/icons-material/Sync";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useAuth, type AuthUser } from "@/hooks/useAuth";
import { useUserData, type SyncState } from "@/hooks/useUserData";

export const SYNC_LABEL: Record<SyncState["status"], string> = {
  off: "이 브라우저에만 저장",
  syncing: "동기화 중…",
  synced: "계정과 동기화됨",
  pending: "곧 계정에 저장",
  error: "동기화 실패 (다시 시도 예정)",
};

export function UserAvatar({ user, size = 28 }: { user: AuthUser; size?: number }) {
  const initial = (user.name ?? user.email ?? "?").trim().charAt(0).toUpperCase();
  return (
    <Avatar src={user.avatarUrl ?? undefined} alt="" slotProps={{ img: { referrerPolicy: "no-referrer" } }} sx={{ width: size, height: size, fontSize: size * 0.45, bgcolor: "primary.main" }}>
      {initial}
    </Avatar>
  );
}

/**
 * 로그아웃 흐름: 올리지 못한 변경이 있으면 바로 로그아웃하지 않고 확인창을 띄운다.
 * request()로 시작하고, dialog를 화면 어딘가에 렌더한다.
 */
export function useSignOutFlow() {
  const ud = useUserData();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (force: boolean) => {
    setBusy(true);
    try {
      const ok = await ud.signOut({ force });
      if (ok) {
        setConfirm(false);
        toast("로그아웃했습니다. 이 브라우저의 사본은 지웠고, 데이터는 계정에 남아 있습니다.");
      } else setConfirm(true);
    } catch (e) {
      toast(`로그아웃하지 못했습니다: ${e instanceof Error ? e.message : "알 수 없는 오류"}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const dialog = (
    <Modal
      open={confirm}
      title="계정에 저장하지 못한 변경이 있습니다"
      onClose={() => setConfirm(false)}
      footer={
        <>
          <Button variant="ghost" onClick={() => setConfirm(false)} disabled={busy}>
            취소
          </Button>
          <Button variant="danger" onClick={() => void run(true)} disabled={busy}>
            변경을 버리고 로그아웃
          </Button>
        </>
      }
    >
      <Typography variant="body2">
        인터넷 연결이나 서버 문제로 최근 변경을 계정에 올리지 못했습니다. 지금 로그아웃하면 이 브라우저의 사본과 함께 그 변경이 사라집니다. 연결을 확인한 뒤 다시 시도하는 것을 권장합니다.
      </Typography>
    </Modal>
  );

  return { request: () => void run(false), busy, dialog };
}

/** 상단 바 오른쪽: 로그인 상태 아이콘 + 메뉴 (내 공간 · 동기화 · 로그인/로그아웃) */
export function AccountButton() {
  const auth = useAuth();
  const ud = useUserData();
  const toast = useToast();
  const signOutFlow = useSignOutFlow();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const menuId = useId();

  // 로그인 과정의 오류(Google에서 취소 등)는 알림으로
  const { error, clearError } = auth;
  useEffect(() => {
    if (!error) return;
    toast(error, "error");
    clearError();
  }, [error, clearError, toast]);

  if (!auth.ready) return <Box sx={{ width: 34, height: 34, flexShrink: 0 }} aria-hidden="true" />;

  const user = auth.user;
  const status = ud.sync.status;
  const close = () => setAnchor(null);
  const label = user ? `내 계정: ${user.name ?? user.email ?? ""} (${SYNC_LABEL[status]})` : "계정 메뉴 (로그인하지 않음)";

  return (
    <>
      <Tooltip title={user ? SYNC_LABEL[status] : "로그인 · 내 공간"}>
        <IconButton
          size="small"
          onClick={(e) => setAnchor(e.currentTarget)}
          aria-label={label}
          aria-haspopup="menu"
          aria-controls={anchor ? menuId : undefined}
          aria-expanded={anchor ? "true" : undefined}
          sx={{ flexShrink: 0, position: "relative" }}
        >
          {user ? <UserAvatar user={user} /> : <PersonOutlineIcon />}
          {user && (status === "error" || status === "pending") && (
            <Box
              component="span"
              aria-hidden="true"
              sx={{ position: "absolute", right: 2, bottom: 2, width: 9, height: 9, borderRadius: "50%", border: 2, borderColor: "background.paper", bgcolor: status === "error" ? "error.main" : "warning.main" }}
            />
          )}
        </IconButton>
      </Tooltip>
      <Menu id={menuId} anchorEl={anchor} open={!!anchor} onClose={close} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        <Box sx={{ px: 2, py: 1, maxWidth: 280 }}>
          {user ? (
            <>
              <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                {user.name ?? "Google 계정"}
              </Typography>
              <Typography variant="caption" color="text.secondary" component="p" noWrap>
                {user.email}
              </Typography>
              <Typography variant="caption" color={status === "error" ? "error" : "text.secondary"} component="p">
                {SYNC_LABEL[status]}
              </Typography>
            </>
          ) : (
            <Typography variant="caption" color="text.secondary" component="p">
              로그인하지 않음 · 일정과 계획은 이 브라우저에만 저장됩니다
            </Typography>
          )}
        </Box>
        <Divider />
        <MenuItem component={NextLink} href="/my" onClick={close}>
          <ListItemIcon>
            <SpaceDashboardIcon fontSize="small" />
          </ListItemIcon>
          내 공간
        </MenuItem>
        <MenuItem component={NextLink} href="/my?slide=footprints" onClick={close}>
          <ListItemIcon>
            <TimelineIcon fontSize="small" />
          </ListItemIcon>
          내 발자취
        </MenuItem>
        {user && (
          <MenuItem
            onClick={() => {
              close();
              void ud.syncNow();
            }}
            disabled={status === "syncing"}
          >
            <ListItemIcon>
              <SyncIcon fontSize="small" />
            </ListItemIcon>
            지금 동기화
          </MenuItem>
        )}
        {user ? (
          <MenuItem
            onClick={() => {
              close();
              signOutFlow.request();
            }}
            disabled={signOutFlow.busy}
          >
            <ListItemIcon>
              <LogoutIcon fontSize="small" />
            </ListItemIcon>
            로그아웃
          </MenuItem>
        ) : (
          auth.configured && (
            <MenuItem
              onClick={() => {
                close();
                void auth.signInWithGoogle();
              }}
            >
              <ListItemIcon>
                <LoginIcon fontSize="small" />
              </ListItemIcon>
              Google로 로그인
            </MenuItem>
          )
        )}
      </Menu>
      {signOutFlow.dialog}
    </>
  );
}

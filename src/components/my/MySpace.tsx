"use client";

import CloudDoneIcon from "@mui/icons-material/CloudDoneOutlined";
import CloudOffIcon from "@mui/icons-material/CloudOffOutlined";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SYNC_LABEL, UserAvatar, useSignOutFlow } from "@/components/AccountButton";
import { CalendarSection } from "@/components/sections/CalendarSection";
import { EventFormSection } from "@/components/sections/EventFormSection";
import { BackupControls, ThisMonthPlan, YearPlanSection } from "@/components/sections/YearPlanSection";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { Section } from "@/components/ui/Section";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { useCart } from "@/hooks/useCart";
import { useUserData, type SyncState } from "@/hooks/useUserData";
import { formatYmdKo, timeKST, todayKST } from "@/lib/date";

const SYNC_TONE: Record<SyncState["status"], BadgeTone> = { off: "neutral", syncing: "sky", synced: "green", pending: "amber", error: "red" };

function formatSyncedAt(iso: string | null): string {
  if (!iso) return "아직 없음";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "아직 없음";
  return `${formatYmdKo(todayKST(d), false)} ${timeKST(d)}`;
}

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

/**
 * 내 공간: 계정 · [달력 | 이번 달 계획] · (전체 보기) 연간 계획 · 일정 추가 · 데이터 관리.
 * 로그인 기능이 설정되어 있으면 로그인해야 쓸 수 있고, 설정되지 않았으면 이 브라우저 데이터로 동작한다.
 */
export function MySpace() {
  const auth = useAuth();
  const gated = auth.configured && auth.ready && !auth.user;

  return (
    <Stack spacing={3}>
      <Box>
        <Typography component="h1" sx={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em" }}>
          내 공간
        </Typography>
        <Typography variant="body2" color="text.secondary">
          담은 시험·채용 일정을 달력과 월별 계획으로 관리합니다.{" "}
          <Link component={NextLink} href="/">
            일정 더 담으러 가기
          </Link>
        </Typography>
      </Box>
      {auth.configured && !auth.ready ? (
        <Skeleton variant="rounded" height={160} />
      ) : gated ? (
        <LoginGate />
      ) : (
        <>
          <AccountBar />
          <Workspace />
          <DataSection />
        </>
      )}
    </Stack>
  );
}

function LoginGate() {
  const auth = useAuth();
  const cart = useCart();
  return (
    <Section id="account" title="로그인이 필요합니다">
      <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
        <Typography variant="body2">
          내 공간(시험 일정 달력·연간 월별 계획)은 Google 계정에 저장됩니다. 로그인하면 다른 PC나 휴대폰에서도 같은 내용을 볼 수 있습니다.
        </Typography>
        {cart.items.length > 0 && (
          <Typography variant="body2">
            담을 항목 <b>{cart.items.length}개</b>가 기다리고 있습니다. 로그인하면 자동으로 내 공간에 담깁니다.
          </Typography>
        )}
        <Button
          variant="primary"
          onClick={() => {
            if (cart.items.length) cart.commit();
            else void auth.signInWithGoogle("/my");
          }}
        >
          Google로 로그인
        </Button>
        <Typography variant="caption" color="text.secondary">
          처음 로그인하면 이 브라우저에 있던 일정과 계획도 계정으로 옮겨집니다. 이메일·이름·프로필 사진만 받으며, 다른 Google 데이터에는 접근하지 않습니다.
        </Typography>
      </Stack>
    </Section>
  );
}

/** 위쪽 계정 줄: 프로필 · 동기화 상태 · 지금 동기화 · 로그아웃 (로그인 기능 미설정이면 안내) */
function AccountBar() {
  const auth = useAuth();
  const ud = useUserData();
  const signOutFlow = useSignOutFlow();
  const user = auth.user;
  const sync = ud.sync;

  if (!auth.configured) {
    return (
      <Notice tone="sky">
        로그인 기능이 아직 설정되지 않아 내 공간이 이 브라우저에만 저장됩니다. 다른 기기로 옮기려면 아래 데이터 관리의 JSON 백업을 쓰세요. (관리자: <code>docs/supabase-setup.md</code>)
      </Notice>
    );
  }
  if (!user) return null;

  return (
    <Paper component="section" id="account" aria-label="내 계정" variant="outlined" sx={{ p: 2, borderRadius: 4, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", minWidth: 0, flex: "1 1 260px" }}>
        <UserAvatar user={user} size={44} />
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 700 }} noWrap>
            {user.name ?? "Google 계정"}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {user.email}
          </Typography>
        </Box>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flex: "1 1 260px", minWidth: 0 }}>
        {sync.status === "error" ? <CloudOffIcon color="error" aria-hidden="true" /> : <CloudDoneIcon color={sync.status === "synced" ? "success" : "action"} aria-hidden="true" />}
        <Box sx={{ minWidth: 0 }}>
          <Badge tone={SYNC_TONE[sync.status]}>{SYNC_LABEL[sync.status]}</Badge>
          <Typography variant="caption" color="text.secondary" component="p">
            마지막 동기화: {formatSyncedAt(sync.lastSyncedAt)}
          </Typography>
          {sync.error && (
            <Typography variant="caption" color="error" component="p" role="alert">
              {sync.error}
            </Typography>
          )}
        </Box>
      </Stack>
      <Stack direction="row" spacing={1}>
        <Button size="sm" onClick={() => void ud.syncNow()} disabled={sync.status === "syncing"}>
          지금 동기화
        </Button>
        <Button size="sm" variant="ghost" onClick={signOutFlow.request} disabled={signOutFlow.busy}>
          로그아웃
        </Button>
      </Stack>
      {signOutFlow.dialog}
    </Paper>
  );
}

/** 달력(왼쪽) | 이번 달 계획(오른쪽) → (전체 보기) 연간 계획 → 일정 추가 */
function Workspace() {
  const ud = useUserData();
  const toast = useToast();
  const thisMonth = todayKST().slice(0, 7);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<{ date: string; nonce: number } | null>(null);
  const [calendarFocus, setCalendarFocus] = useState<{ date: string; nonce: number } | null>(null);
  const [showYear, setShowYear] = useState(false);

  const startEdit = useCallback((id: string) => {
    setEditingId(id);
    requestAnimationFrame(() => scrollTo("add-event"));
  }, []);
  const pickDate = useCallback((date: string) => {
    setEditingId(null);
    setPrefill({ date, nonce: Date.now() });
    requestAnimationFrame(() => scrollTo("add-event"));
  }, []);
  const focusCalendar = useCallback((date: string) => {
    setCalendarFocus({ date, nonce: Date.now() });
    requestAnimationFrame(() => scrollTo("calendar"));
  }, []);
  const toggleYear = () => {
    const next = !showYear;
    setShowYear(next);
    if (next) requestAnimationFrame(() => scrollTo("year-plan"));
  };

  // 수정 중인 이벤트가 다른 곳(다른 탭·달력)에서 삭제되면 수정 모드를 해제
  const editingEvent = editingId ? (ud.data.events.find((e) => e.id === editingId) ?? null) : null;
  useEffect(() => {
    if (editingId && ud.loaded && !editingEvent) setEditingId(null);
  }, [editingId, editingEvent, ud.loaded]);

  return (
    <>
      {ud.warning && (
        <Notice>
          <Stack direction="row" sx={{ alignItems: "flex-start", justifyContent: "space-between", gap: 1.5 }}>
            <span>{ud.warning}</span>
            <Button size="sm" variant="ghost" onClick={ud.dismissWarning}>
              닫기
            </Button>
          </Stack>
        </Notice>
      )}
      <Box sx={{ display: "grid", gap: 3, alignItems: "start", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 7fr) minmax(0, 5fr)" } }}>
        <CalendarSection
          events={ud.data.events}
          loaded={ud.loaded}
          onEdit={startEdit}
          onDelete={(id) => {
            ud.removeEvent(id);
            toast("일정을 삭제했습니다.");
          }}
          onPickDate={pickDate}
          focus={calendarFocus}
        />
        <ThisMonthPlan data={ud.data} loaded={ud.loaded} setPlan={ud.setPlan} onFocusMonth={focusCalendar} expanded={showYear} onToggleExpanded={toggleYear} />
      </Box>
      {showYear && <YearPlanSection data={ud.data} loaded={ud.loaded} setPlan={ud.setPlan} onFocusMonth={focusCalendar} hideMonth={thisMonth} />}
      <EventFormSection
        editing={editingEvent}
        prefill={prefill}
        onSave={(e, mode) => {
          ud.upsertEvent(e);
          setEditingId(null);
          setCalendarFocus({ date: e.start, nonce: Date.now() }); // 달력을 해당 월로 (스크롤은 하지 않음)
          toast(mode === "edit" ? "일정을 수정했습니다." : "달력에 일정을 추가했습니다.");
        }}
        onCancelEdit={() => setEditingId(null)}
      />
    </>
  );
}

function DataSection() {
  const auth = useAuth();
  const ud = useUserData();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const loggedIn = !!auth.user;

  const reset = async () => {
    setBusy(true);
    try {
      await ud.resetAll();
      setConfirm(false);
      toast(loggedIn ? "계정과 이 브라우저의 내 공간 데이터를 모두 지웠습니다." : "이 브라우저의 내 공간 데이터를 모두 지웠습니다.");
    } catch (e) {
      toast(`지우지 못했습니다: ${e instanceof Error ? e.message : "알 수 없는 오류"}`, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section id="data" title="데이터 관리" description="JSON 파일로 백업·복원합니다 (가져오기는 합치기 또는 덮어쓰기)">
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} useFlexGap sx={{ alignItems: { sm: "center" }, flexWrap: "wrap" }}>
        <BackupControls data={ud.data} loaded={ud.loaded} importData={ud.importData} onToast={toast} />
        <Button variant="danger" onClick={() => setConfirm(true)} disabled={!ud.loaded} sx={{ ml: { sm: "auto" } }}>
          {loggedIn ? "계정 데이터 초기화" : "이 브라우저 데이터 초기화"}
        </Button>
      </Stack>
      <Modal
        open={confirm}
        title="내 공간 데이터를 모두 지울까요?"
        onClose={() => setConfirm(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)} disabled={busy}>
              취소
            </Button>
            <Button variant="danger" onClick={() => void reset()} disabled={busy}>
              모두 지우기
            </Button>
          </>
        }
      >
        <Typography variant="body2">
          담은 일정 {ud.data.events.length}개와 연간 계획, 관심 종목 설정을 지웁니다.
          {loggedIn ? " 계정에 저장된 데이터도 지워져 다른 기기에서도 사라집니다." : ""} 되돌릴 수 없으니 필요하면 먼저 JSON 내보내기로 백업하세요.
        </Typography>
      </Modal>
    </Section>
  );
}

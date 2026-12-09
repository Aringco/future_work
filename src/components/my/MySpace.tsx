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
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SYNC_LABEL, UserAvatar, useSignOutFlow } from "@/components/AccountButton";
import { FootprintsBody } from "@/components/footprints/Footprints";
import { ResumeSlide } from "@/components/my/ResumeSlide";
import { SpaceDeck, type Slide } from "@/components/my/SpaceDeck";
import { EventDetailModal, ScheduleSection } from "@/components/sections/CalendarSection";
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
import { usePendingFootprints } from "@/hooks/usePendingFootprints";
import { useUserData, type SyncState } from "@/hooks/useUserData";
import { formatYmdKo, timeKST, todayKST } from "@/lib/date";
import { resumeRowCount } from "@/lib/resume";
import { relatedEvents } from "@/lib/storage/operations";
import type { EventSource } from "@/types/user-data";

const SYNC_TONE: Record<SyncState["status"], BadgeTone> = { off: "neutral", syncing: "sky", synced: "green", pending: "amber", error: "red" };

function formatSyncedAt(iso: string | null): string {
  if (!iso) return "아직 없음";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "아직 없음";
  return `${formatYmdKo(todayKST(d), false)} ${timeKST(d)}`;
}

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

/**
 * 내 공간: 계정 · 슬라이드(내 일정: 달력·다가오는 일정·일정 추가 / 월별 계획: 이번 달·연간 / 내 발자취 / 입사지원 정보) · 데이터 관리(항상 아래).
 * 주소의 ?slide=footprints 처럼 슬라이드를 골라 열 수 있다 (예전 /footprints 주소가 이리로 온다).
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
          담은 시험·채용 일정을 달력과 월별 계획으로 관리하고, 지난 일정은 내 발자취에 기록하며, 입사지원서에 쓸 자격·학력·교육·경험·경력을 정리합니다.{" "}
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

/** 로그인 안내. next: 로그인 후 돌아올 주소 */
export function LoginGate({ next = "/my" }: { next?: string }) {
  const auth = useAuth();
  const cart = useCart();
  return (
    <Section id="account" title="로그인이 필요합니다">
      <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
        <Typography variant="body2">
          내 공간(내 일정 달력·월별 계획·내 발자취·입사지원 정보)은 Google 계정에 저장됩니다. 로그인하면 다른 PC나 휴대폰에서도 같은 내용을 볼 수 있습니다.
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
            else void auth.signInWithGoogle(next);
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

/**
 * 슬라이드 id. 예전 세 장(schedule·plan·year) 중 "year"는 "plan"에 합쳐졌다.
 * 저장된 설정의 "year"는 아래 LEGACY로 "plan"으로 읽는다. 새로 생긴 장은 숨긴 목록에 없으므로 처음엔 보인다.
 */
const SLIDE_IDS = ["schedule", "plan", "footprints", "resume"] as const;
const SLIDE_TITLE: Record<(typeof SLIDE_IDS)[number], string> = { schedule: "내 일정", plan: "월별 계획", footprints: "내 발자취", resume: "입사지원 정보" };
const LEGACY: Record<string, (typeof SLIDE_IDS)[number]> = { year: "plan" };

/**
 * 슬라이드: ① 내 일정 [달력 | 다가오는 일정] + 아래 일정 추가 ② 월별 계획: 이번 달 계획 + 아래 연간 월별 계획
 * ③ 내 발자취: 기록할 일정·보관함·그래프 (기록할 일정이 있으면 이름 옆 빨간 배지) ④ 입사지원 정보: 자격·학교성적·직업교육·경험·경력.
 * 기능을 더하면 SLIDE_IDS와 slides에 한 장씩 추가한다 (설정·첫 화면은 id로 저장).
 */
function Workspace() {
  const ud = useUserData();
  const toast = useToast();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<{ date: string; nonce: number } | null>(null);
  const [calendarFocus, setCalendarFocus] = useState<{ date: string; nonce: number } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hiddenSources, setHiddenSources] = useState<Set<EventSource>>(new Set());

  // ── 슬라이드 설정 (계정에 저장) ──
  const prefs = ud.data.space ?? {};
  const canon = (id: string | undefined) => (id ? (LEGACY[id] ?? id) : id);
  const known = (id: string | undefined): id is string => !!id && (SLIDE_IDS as readonly string[]).includes(id);
  // 예전 설정의 "year"를 숨겼다면 그것만으로 "plan"까지 숨기지는 않는다 (이번 달 계획이 함께 있으므로)
  const hiddenKey = (prefs.hidden ?? []).filter((id) => !LEGACY[id]).join(",");
  const visibleBase = useMemo(() => {
    const saved = SLIDE_IDS.filter((id) => !hiddenKey.split(",").includes(id));
    return saved.length ? saved : [...SLIDE_IDS];
  }, [hiddenKey]);
  const savedHome = canon(prefs.home);
  const home = known(savedHome) && visibleBase.includes(savedHome as (typeof SLIDE_IDS)[number]) ? savedHome : visibleBase[0];
  // 숨긴 화면으로 가야 하는 동작(예: 날짜 눌러 일정 추가)이면 이번 방문 동안만 잠깐 보인다
  const [forced, setForced] = useState<string[]>([]);
  const visible = SLIDE_IDS.filter((id) => visibleBase.includes(id) || forced.includes(id));
  const [active, setActive] = useState<string | null>(null);
  const navigated = useRef(false);

  // 처음 열 때 첫 화면 (로그인했으면 계정 데이터를 받은 뒤 한 번 더 — 그 사이 직접 옮겼으면 그대로)
  useEffect(() => {
    if (ud.loaded && active === null) setActive(home);
  }, [ud.loaded, active, home]);
  useEffect(() => {
    if (ud.syncReady && !navigated.current) setActive(home);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 계정 데이터를 받은 시점에만
  }, [ud.syncReady]);
  const current = active && visible.includes(active as (typeof SLIDE_IDS)[number]) ? active : home;

  const choose = useCallback((id: string) => {
    navigated.current = true;
    setActive(id);
  }, []);
  /** 다른 슬라이드의 섹션으로 이동 (슬라이드를 먼저 바꾸고, 그려진 뒤 스크롤) */
  const goTo = useCallback(
    (id: string, sectionId?: string) => {
      if (!visibleBase.includes(id as (typeof SLIDE_IDS)[number])) setForced((f) => (f.includes(id) ? f : [...f, id]));
      choose(id);
      if (sectionId) requestAnimationFrame(() => requestAnimationFrame(() => scrollTo(sectionId)));
    },
    [visibleBase, choose],
  );
  const setPrefs = (next: { home?: string; hidden?: string[] }) => ud.setSpace({ ...prefs, ...next });

  // 주소로 고른 슬라이드 (?slide=footprints): 이번 방문에만 열고 첫 화면 설정은 그대로. 연 뒤 주소에서 뺀다
  const slideParam = useSearchParams().get("slide");
  useEffect(() => {
    if (!ud.loaded || !slideParam) return;
    if (known(slideParam)) goTo(slideParam);
    window.history.replaceState(null, "", window.location.pathname + window.location.hash);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 주소가 바뀔 때만
  }, [ud.loaded, slideParam]);
  const pending = usePendingFootprints();

  const startEdit = useCallback(
    (id: string) => {
      setEditingId(id);
      goTo("schedule", "add-event");
    },
    [goTo],
  );
  const pickDate = useCallback(
    (date: string) => {
      setEditingId(null);
      setPrefill({ date, nonce: Date.now() });
      goTo("schedule", "add-event");
    },
    [goTo],
  );
  const focusCalendar = useCallback(
    (date: string) => {
      setCalendarFocus({ date, nonce: Date.now() });
      goTo("schedule", "calendar");
    },
    [goTo],
  );
  const toggleSource = useCallback(
    (src: EventSource) =>
      setHiddenSources((prev) => {
        const next = new Set(prev);
        if (next.has(src)) next.delete(src);
        else next.add(src);
        return next;
      }),
    [],
  );

  // 수정 중인 이벤트가 다른 곳(다른 탭·달력)에서 삭제되면 수정 모드를 해제
  const editingEvent = editingId ? (ud.data.events.find((e) => e.id === editingId) ?? null) : null;
  useEffect(() => {
    if (editingId && ud.loaded && !editingEvent) setEditingId(null);
  }, [editingId, editingEvent, ud.loaded]);
  const selected = selectedId ? (ud.data.events.find((e) => e.id === selectedId) ?? null) : null;
  const related = useMemo(() => (selectedId ? relatedEvents(ud.data, selectedId) : []), [ud.data, selectedId]);

  const slides: Slide[] = [
    {
      id: "schedule",
      title: SLIDE_TITLE.schedule,
      content: (
        <Stack spacing={3}>
          <ScheduleSection events={ud.data.events} loaded={ud.loaded} hidden={hiddenSources} onToggleSource={toggleSource} onSelect={setSelectedId} onPickDate={pickDate} focus={calendarFocus} />
          <EventFormSection
            editing={editingEvent}
            prefill={prefill}
            onSave={(e, mode) => {
              ud.upsertEvent(e);
              setEditingId(null);
              setCalendarFocus({ date: e.start, nonce: Date.now() }); // 달력을 해당 월로 (이동은 하지 않음)
              toast(mode === "edit" ? "일정을 수정했습니다." : "달력에 일정을 추가했습니다.");
            }}
            onCancelEdit={() => setEditingId(null)}
          />
        </Stack>
      ),
    },
    {
      id: "plan",
      title: SLIDE_TITLE.plan,
      content: (
        <Stack spacing={3}>
          <ThisMonthPlan data={ud.data} loaded={ud.loaded} setPlan={ud.setPlan} onFocusMonth={focusCalendar} onShowYear={() => scrollTo("year-plan")} />
          <YearPlanSection data={ud.data} loaded={ud.loaded} setPlan={ud.setPlan} onFocusMonth={focusCalendar} />
        </Stack>
      ),
    },
    {
      id: "footprints",
      title: SLIDE_TITLE.footprints,
      badge: pending,
      badgeLabel: `기록할 일정 ${pending}건`,
      content: (
        <Stack spacing={3}>
          <FootprintsBody />
        </Stack>
      ),
    },
    {
      id: "resume",
      title: SLIDE_TITLE.resume,
      content: <ResumeSlide resume={ud.data.resume ?? {}} setResume={ud.setResume} />,
    },
  ];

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
      {!ud.loaded ? (
        <Skeleton variant="rounded" height={480} />
      ) : (
        <SpaceDeck
          slides={slides}
          visible={visible}
          chosen={visibleBase}
          active={current}
          onActive={choose}
          home={home}
          onHome={(id) => {
            setPrefs({ home: id });
            toast(`내 공간에 들어오면 "${SLIDE_TITLE[id as (typeof SLIDE_IDS)[number]]}" 화면이 먼저 보입니다.`);
          }}
          onVisibleChange={(next) => {
            setForced((f) => f.filter((id) => next.includes(id)));
            setPrefs({ hidden: SLIDE_IDS.filter((id) => !next.includes(id)) });
          }}
        />
      )}
      <EventDetailModal
        event={selected}
        related={related}
        onClose={() => setSelectedId(null)}
        onEdit={startEdit}
        onDelete={(ids) => {
          ud.removeEvents(ids);
          toast(ids.length > 1 ? `관련 일정 ${ids.length}개를 삭제했습니다. 연결된 월 목표도 함께 지웠습니다.` : "일정을 삭제했습니다.");
        }}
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
          담은 일정 {ud.data.events.length}개와 연간 계획, 내 발자취 기록 {Object.keys(ud.data.records ?? {}).length}개, 입사지원 정보 {resumeRowCount(ud.data.resume)}줄, 관심 종목 설정을 지웁니다.
          {loggedIn ? " 계정에 저장된 데이터도 지워져 다른 기기에서도 사라집니다." : ""} 되돌릴 수 없으니 필요하면 먼저 JSON 내보내기로 백업하세요.
        </Typography>
      </Modal>
    </Section>
  );
}

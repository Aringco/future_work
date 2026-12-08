"use client";

import AttachFileIcon from "@mui/icons-material/AttachFile";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CloseIcon from "@mui/icons-material/Close";
import DownloadIcon from "@mui/icons-material/FileDownloadOutlined";
import FirstPageIcon from "@mui/icons-material/FirstPage";
import LastPageIcon from "@mui/icons-material/LastPage";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import VisibilityIcon from "@mui/icons-material/VisibilityOutlined";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Feedback";
import { useApi } from "@/hooks/useApi";
import { attachmentKind, attachmentProxyPath, canPreview, type AttachmentKind } from "@/lib/job-files";
import type { JobAttachment } from "@/types/job";

const KIND_LABEL: Record<AttachmentKind, string> = {
  hwp: "HWP",
  hwpx: "HWPX",
  pdf: "PDF",
  image: "이미지",
  other: "파일",
};

/** 프록시에서 파일을 받아 Blob으로. 실패하면 서버가 준 한국어 메시지로 오류 */
async function fetchAttachmentBlob(jobId: string, file: JobAttachment): Promise<Blob> {
  if (!file.fileNo) throw new Error("이 파일은 원문 사이트에서만 받을 수 있습니다.");
  const res = await fetch(attachmentProxyPath(jobId, file.fileNo));
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new Error(body?.error?.message ?? `파일을 받지 못했습니다 (HTTP ${res.status})`);
  }
  return res.blob();
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** 첨부문서 목록. 파일명을 누르면 미리보기(onPreview), 오른쪽 아이콘은 내려받기 */
export function JobFiles({ jobId, selected, onPreview }: { jobId: string; selected: JobAttachment | null; onPreview: (f: JobAttachment) => void }) {
  const { data, error, loading } = useApi<JobAttachment[]>(`/api/jobs/${encodeURIComponent(jobId)}/files`);
  const [downloadError, setDownloadError] = useState<{
    file: JobAttachment;
    message: string;
  } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const files = data ? [...data].sort((a, b) => Number(b.jobDescription) - Number(a.jobDescription)) : [];

  const download = async (f: JobAttachment) => {
    setBusy(f.url);
    setDownloadError(null);
    try {
      saveBlob(await fetchAttachmentBlob(jobId, f), f.name);
    } catch (e) {
      setDownloadError({
        file: f,
        message: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
        첨부문서
      </Typography>
      {loading && !data ? (
        <Spinner label="첨부문서를 불러오는 중" />
      ) : error ? (
        <Typography variant="body2" color="error">
          첨부문서를 불러오지 못했습니다: {error}
        </Typography>
      ) : files.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          첨부문서가 없습니다.
        </Typography>
      ) : (
        <Box component="ul" aria-label="첨부문서" sx={{ listStyle: "none", m: 0, p: 0, "& li + li": { mt: 0.25 } }}>
          {files.map((f) => {
            const kind = attachmentKind(f.name);
            const previewable = !!f.fileNo && canPreview(kind);
            const isSelected = selected?.url === f.url;
            return (
              <Box
                component="li"
                key={f.url}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 0.5,
                  minWidth: 0,
                }}
              >
                {previewable ? (
                  <ButtonBase
                    onClick={() => onPreview(f)}
                    aria-pressed={isSelected}
                    aria-label={`${f.name} 미리보기`}
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      justifyContent: "flex-start",
                      gap: 0.75,
                      px: 0.75,
                      py: 0.5,
                      borderRadius: 1,
                      textAlign: "left",
                      fontSize: 14,
                      color: "primary.main",
                      bgcolor: isSelected ? "var(--app-brand-soft)" : "transparent",
                      "&:hover": { bgcolor: "var(--app-brand-soft)" },
                    }}
                  >
                    <VisibilityIcon sx={{ fontSize: 16, flexShrink: 0 }} />
                    <Box
                      component="span"
                      sx={{
                        minWidth: 0,
                        overflowWrap: "anywhere",
                        fontWeight: isSelected ? 700 : 400,
                      }}
                    >
                      {f.name}
                    </Box>
                  </ButtonBase>
                ) : (
                  <Box
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      display: "flex",
                      alignItems: "center",
                      gap: 0.75,
                      px: 0.75,
                      py: 0.5,
                      fontSize: 14,
                    }}
                  >
                    <AttachFileIcon
                      sx={{
                        fontSize: 16,
                        color: "text.secondary",
                        flexShrink: 0,
                      }}
                    />
                    <Box component="span" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                      {f.name}
                    </Box>
                  </Box>
                )}
                {f.jobDescription && <Badge tone="violet">직무기술서</Badge>}
                {f.fileNo ? (
                  <Tooltip title="내려받기">
                    <span>
                      <IconButton size="small" aria-label={`${f.name} 내려받기`} disabled={busy === f.url} onClick={() => download(f)}>
                        <DownloadIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                ) : (
                  <Tooltip title="원문 사이트에서 받기">
                    <IconButton size="small" component="a" href={f.url} target="_blank" rel="noopener noreferrer" aria-label={`${f.name} 원문 사이트에서 받기`}>
                      <OpenInNewIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
              </Box>
            );
          })}
        </Box>
      )}
      {downloadError && (
        <Typography variant="body2" role="alert" sx={{ mt: 0.5, color: "var(--app-danger-text)" }}>
          {downloadError.message}{" "}
          <Link href={downloadError.file.url} target="_blank" rel="noopener noreferrer">
            원문 사이트에서 받기
          </Link>
        </Typography>
      )}
    </Box>
  );
}

type RhwpModule = typeof import("@rhwp/core");
let rhwpReady: Promise<RhwpModule> | null = null;

/** HWP 렌더러(WASM, 약 11MB 압축 전송)를 처음 필요할 때 한 번만 불러온다 */
function loadRhwp(): Promise<RhwpModule> {
  rhwpReady ??= (async () => {
    // 렌더러가 글자 폭을 잴 때 부르는 함수 (README 안내대로 init 전에 등록)
    const g = globalThis as unknown as {
      measureTextWidth?: (font: string, text: string) => number;
    };
    if (!g.measureTextWidth) {
      let ctx: CanvasRenderingContext2D | null = null;
      let last = "";
      g.measureTextWidth = (font, text) => {
        ctx ??= document.createElement("canvas").getContext("2d");
        if (!ctx) return text.length * 10;
        if (font !== last) {
          ctx.font = font;
          last = font;
        }
        return ctx.measureText(text).width;
      };
    }
    const mod = await import("@rhwp/core");
    await mod.default();
    return mod;
  })().catch((e) => {
    rhwpReady = null;
    throw e;
  });
  return rhwpReady;
}

type ViewState =
  { phase: "loading"; message: string } | { phase: "error"; message: string } | { phase: "pdf" | "image"; url: string } | { phase: "pages"; total: number };

/** HWP/HWPX 문서와 쪽별 이미지 캐시 (쪽은 볼 때 한 번만 그린다) */
interface HwpHandle {
  doc: InstanceType<RhwpModule["HwpDocument"]>;
  pages: Map<number, string>;
}

/**
 * 오른쪽 미리보기 창.
 * - HWP/HWPX: 한 번에 한 쪽. [처음][이전] n / N [다음][마지막] 버튼과 ←/→·PageUp/PageDown 키로 넘긴다
 * - PDF: 브라우저 내장 뷰어 (쪽 넘기기는 뷰어가 제공)
 * - 이미지: 그대로
 */
export function AttachmentViewer({ jobId, file, onClose }: { jobId: string; file: JobAttachment; onClose: () => void }) {
  const kind = attachmentKind(file.name);
  const [state, setState] = useState<ViewState>({ phase: "loading", message: "파일을 받는 중…" });
  const [page, setPage] = useState(0);
  const [pageUrl, setPageUrl] = useState<string | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const hwpRef = useRef<HwpHandle | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // 파일 받기 → 종류별 준비
  useEffect(() => {
    let cancelled = false;
    const objectUrls: string[] = [];
    blobRef.current = null;
    setState({ phase: "loading", message: "파일을 받는 중…" });
    setPage(0);
    setPageUrl(null);
    headingRef.current?.scrollIntoView({ block: "nearest" });

    (async () => {
      try {
        const blob = await fetchAttachmentBlob(jobId, file);
        if (cancelled) return;
        blobRef.current = blob;
        if (kind === "pdf" || kind === "image") {
          const url = URL.createObjectURL(blob);
          objectUrls.push(url);
          setState({ phase: kind, url });
          return;
        }
        setState({ phase: "loading", message: "한글 문서 뷰어를 준비하는 중… (처음 한 번 약 11MB)" });
        const rhwp = await loadRhwp();
        if (cancelled) return;
        const doc = new rhwp.HwpDocument(new Uint8Array(await blob.arrayBuffer()));
        if (cancelled) {
          doc.free();
          return;
        }
        const total = doc.pageCount();
        if (total === 0) {
          doc.free();
          setState({ phase: "error", message: "문서에 표시할 쪽이 없습니다." });
          return;
        }
        hwpRef.current = { doc, pages: new Map() };
        setState({ phase: "pages", total });
      } catch (e) {
        if (!cancelled) setState({ phase: "error", message: e instanceof Error ? e.message : "미리보기를 만들지 못했습니다." });
      }
    })();

    return () => {
      cancelled = true;
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
      const h = hwpRef.current;
      hwpRef.current = null;
      if (h) {
        h.pages.forEach((u) => URL.revokeObjectURL(u));
        h.doc.free();
      }
    };
  }, [jobId, file, kind]);

  // 현재 쪽 그리기 (이미 그린 쪽은 캐시)
  const total = state.phase === "pages" ? state.total : 0;
  useEffect(() => {
    const h = hwpRef.current;
    if (!total || !h) return;
    let url = h.pages.get(page);
    if (!url) {
      try {
        // 문서 안의 SVG는 <img>로만 보여 줘서 스크립트·외부 요청이 실행되지 않게 한다
        url = URL.createObjectURL(new Blob([h.doc.renderPageSvg(page)], { type: "image/svg+xml" }));
        h.pages.set(page, url);
      } catch (e) {
        setState({ phase: "error", message: e instanceof Error ? e.message : `${page + 1}쪽을 그리지 못했습니다.` });
        return;
      }
    }
    setPageUrl(url);
    scrollRef.current?.scrollTo({ top: 0 });
  }, [page, total]);

  const go = (p: number) => setPage((cur) => (total ? Math.min(total - 1, Math.max(0, p)) : cur));

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!total) return;
    if (e.key === "ArrowRight" || e.key === "PageDown") go(page + 1);
    else if (e.key === "ArrowLeft" || e.key === "PageUp") go(page - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(total - 1);
    else return;
    e.preventDefault();
  };

  const download = async () => {
    try {
      saveBlob(blobRef.current ?? (await fetchAttachmentBlob(jobId, file)), file.name);
    } catch (e) {
      setState({ phase: "error", message: e instanceof Error ? e.message : String(e) });
    }
  };

  const navBtn = (label: string, icon: ReactNode, target: number, disabled: boolean) => (
    <Tooltip title={label}>
      <span>
        <IconButton size="small" aria-label={label} disabled={disabled} onClick={() => go(target)}>
          {icon}
        </IconButton>
      </span>
    </Tooltip>
  );

  return (
    <Box
      component="section"
      aria-label={`${file.name} 미리보기`}
      sx={{
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        minHeight: 0,
        height: { xs: "70vh", md: "100%" },
        border: 1,
        borderColor: "var(--app-border)",
        borderRadius: 2,
        overflow: "hidden",
      }}
    >
      <Box
        sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 1, borderBottom: 1, borderColor: "var(--app-border)", bgcolor: "var(--app-subtle)" }}
      >
        <Badge tone="sky">{KIND_LABEL[kind]}</Badge>
        <Typography
          ref={headingRef}
          component="h3"
          sx={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
          title={file.name}
        >
          {file.name}
        </Typography>
        <Tooltip title="내려받기">
          <IconButton size="small" aria-label="미리보는 파일 내려받기" onClick={download}>
            <DownloadIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="미리보기 닫기">
          <IconButton size="small" aria-label="미리보기 닫기" onClick={onClose}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>

      {total > 0 && (
        <Box
          role="toolbar"
          aria-label="쪽 이동"
          sx={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 0.5, px: 1, py: 0.5, borderBottom: 1, borderColor: "var(--app-border)" }}
        >
          {navBtn("첫 쪽", <FirstPageIcon fontSize="small" />, 0, page === 0)}
          {navBtn("이전 쪽", <ChevronLeftIcon fontSize="small" />, page - 1, page === 0)}
          <Typography component="span" aria-live="polite" sx={{ minWidth: 72, textAlign: "center", fontSize: 14, fontVariantNumeric: "tabular-nums" }}>
            <Box component="span" sx={{ fontWeight: 700 }}>
              {page + 1}
            </Box>{" "}
            / {total}쪽
          </Typography>
          {navBtn("다음 쪽", <ChevronRightIcon fontSize="small" />, page + 1, page >= total - 1)}
          {navBtn("마지막 쪽", <LastPageIcon fontSize="small" />, total - 1, page >= total - 1)}
        </Box>
      )}

      <Box
        ref={scrollRef}
        tabIndex={total ? 0 : undefined}
        onKeyDown={onKeyDown}
        aria-label={total ? "문서 쪽 (←/→ 키로 넘기기)" : undefined}
        sx={{ flex: 1, minHeight: 0, overflow: "auto", bgcolor: "var(--app-viewer-bg)", outlineOffset: -2 }}
      >
        {state.phase === "loading" && (
          <Box sx={{ p: 3 }} role="status">
            <LinearProgress sx={{ mb: 1.5 }} />
            <Typography variant="body2" color="text.secondary">
              {state.message}
            </Typography>
          </Box>
        )}
        {state.phase === "error" && (
          <Box sx={{ p: 3 }} role="alert">
            <Typography variant="body2" sx={{ color: "var(--app-danger-text)", mb: 1 }}>
              {state.message}
            </Typography>
            <Link href={file.url} target="_blank" rel="noopener noreferrer" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, fontSize: 14 }}>
              원문 사이트에서 받기 <OpenInNewIcon sx={{ fontSize: 14 }} />
            </Link>
          </Box>
        )}
        {state.phase === "pdf" && (
          <Box component="iframe" src={state.url} title={`${file.name} PDF 미리보기`} sx={{ display: "block", width: "100%", height: "100%", border: 0 }} />
        )}
        {state.phase === "image" && <Box component="img" src={state.url} alt={file.name} sx={{ display: "block", maxWidth: "100%", mx: "auto" }} />}
        {state.phase === "pages" && (
          <Box sx={{ p: { xs: 1, sm: 2 }, display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
            {pageUrl && (
              <Box
                key={pageUrl}
                component="img"
                src={pageUrl}
                alt={`${file.name} ${page + 1}쪽`}
                sx={{ display: "block", width: "100%", maxWidth: 820, height: "auto", bgcolor: "#FFFFFF", boxShadow: "0 1px 4px rgba(0,0,0,0.25)" }}
              />
            )}
            <Typography variant="caption" color="text.secondary">
              글꼴·표 배치는 원본과 조금 다를 수 있습니다.
            </Typography>
          </Box>
        )}
      </Box>
    </Box>
  );
}

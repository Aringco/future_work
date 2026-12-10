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
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import ZoomOutIcon from "@mui/icons-material/ZoomOut";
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

type PdfjsModule = typeof import("pdfjs-dist");
let pdfjsReady: Promise<PdfjsModule> | null = null;

/** pdf.js 경로 (scripts/copy-pdfjs.mjs가 public/pdfjs로 복사) */
const PDFJS_BASE = "/pdfjs/";

/** PDF 렌더러(pdf.js)를 처음 필요할 때 한 번만 불러온다. 번들러를 거치지 않고 같은 사이트의 파일을 그대로 쓴다 */
function loadPdfjs(): Promise<PdfjsModule> {
  pdfjsReady ??= (async () => {
    const url = `${PDFJS_BASE}pdf.min.mjs`;
    const mod = (await import(/* webpackIgnore: true */ url)) as PdfjsModule;
    mod.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}pdf.worker.min.mjs`;
    return mod;
  })().catch((e) => {
    pdfjsReady = null;
    throw e;
  });
  return pdfjsReady;
}

/**
 * 브라우저 내장 PDF 뷰어를 iframe으로 쓸 수 있는지.
 * 휴대폰·태블릿(터치)은 iframe 안의 PDF를 "열기" 버튼으로만 보여 주거나(안드로이드 Chrome) 첫 쪽만 보여 줘서(iOS Safari)
 * pdf.js로 쪽마다 그림을 그려 보여 준다.
 */
function inlinePdfViewer(): boolean {
  if (typeof window === "undefined") return true;
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  return navigator.pdfViewerEnabled !== false && !coarse;
}

/** 쪽 그림 하나의 최대 화소 수 (모바일 Safari 캔버스 한도 약 1,670만 화소보다 작게) */
const MAX_PIXELS = 12_000_000;
/** 그려 둔 쪽 그림을 몇 장까지 기억할지 (메모리) */
const PAGE_CACHE = 8;

type ViewState =
  | { phase: "loading"; message: string }
  | { phase: "error"; message: string }
  | { phase: "pdf" | "image"; url: string }
  | { phase: "pages"; total: number; note?: string };

/** 쪽 단위로 그려 보여 주는 문서 (HWP/HWPX, 모바일의 PDF) */
interface PageSource {
  /** n쪽(0부터) → 그림 주소 */
  render: (page: number, width: number) => Promise<string>;
  free: () => void;
  pages: Map<number, string>;
}

function hwpSource(doc: InstanceType<RhwpModule["HwpDocument"]>): PageSource {
  return {
    pages: new Map(),
    // 문서 안의 SVG는 <img>로만 보여 줘서 스크립트·외부 요청이 실행되지 않게 한다
    render: async (page) => URL.createObjectURL(new Blob([doc.renderPageSvg(page)], { type: "image/svg+xml" })),
    free: () => doc.free(),
  };
}

function pdfSource(doc: import("pdfjs-dist").PDFDocumentProxy): PageSource {
  return {
    pages: new Map(),
    render: async (page, width) => {
      const p = await doc.getPage(page + 1);
      try {
        const base = p.getViewport({ scale: 1 });
        // 화면 너비 × 화소 밀도 × 2 (확대해도 선명하게), 화소 수 한도 안에서
        const dpr = Math.min(3, window.devicePixelRatio || 1);
        let scale = (width * dpr * 2) / base.width;
        const px = base.width * base.height * scale * scale;
        if (px > MAX_PIXELS) scale *= Math.sqrt(MAX_PIXELS / px);
        const vp = p.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("이 브라우저에서 PDF를 그릴 수 없습니다.");
        await p.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
        canvas.width = canvas.height = 0; // 캔버스 메모리 바로 돌려주기 (iOS)
        if (!blob) throw new Error(`${page + 1}쪽을 그리지 못했습니다.`);
        return URL.createObjectURL(blob);
      } finally {
        p.cleanup();
      }
    },
    // 문서와 워커 정리 (loadingTask.destroy)
    free: () => void doc.loadingTask.destroy(),
  };
}

const ZOOMS = [1, 1.5, 2, 3];

/**
 * 오른쪽 미리보기 창.
 * - HWP/HWPX: 한 번에 한 쪽. [처음][이전] n / N [다음][마지막] 버튼과 ←/→·PageUp/PageDown 키로 넘긴다
 * - PDF: 데스크톱은 브라우저 내장 뷰어, 휴대폰·태블릿은 pdf.js로 HWP와 같은 쪽 넘기기 화면
 * - 쪽 화면은 확대(+/−)할 수 있다 (작은 화면에서 글자 읽기)
 * - 이미지: 그대로
 */
export function AttachmentViewer({ jobId, file, onClose }: { jobId: string; file: JobAttachment; onClose: () => void }) {
  const kind = attachmentKind(file.name);
  const [state, setState] = useState<ViewState>({ phase: "loading", message: "파일을 받는 중…" });
  const [page, setPage] = useState(0);
  const [pageUrl, setPageUrl] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [zoom, setZoom] = useState(1);
  const blobRef = useRef<Blob | null>(null);
  const srcRef = useRef<PageSource | null>(null);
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
    setZoom(1);
    headingRef.current?.scrollIntoView({ block: "nearest" });

    const adopt = (src: PageSource, total: number, note?: string) => {
      if (cancelled) {
        src.free();
        return;
      }
      if (total === 0) {
        src.free();
        setState({ phase: "error", message: "문서에 표시할 쪽이 없습니다." });
        return;
      }
      srcRef.current = src;
      setState({ phase: "pages", total, note });
    };

    (async () => {
      try {
        const blob = await fetchAttachmentBlob(jobId, file);
        if (cancelled) return;
        blobRef.current = blob;
        if (kind === "image" || (kind === "pdf" && inlinePdfViewer())) {
          const url = URL.createObjectURL(blob);
          objectUrls.push(url);
          setState({ phase: kind, url });
          return;
        }
        if (kind === "pdf") {
          setState({ phase: "loading", message: "PDF 뷰어를 준비하는 중…" });
          const pdfjs = await loadPdfjs();
          if (cancelled) return;
          const doc = await pdfjs.getDocument({
            data: new Uint8Array(await blob.arrayBuffer()),
            cMapUrl: `${PDFJS_BASE}cmaps/`,
            cMapPacked: true,
            standardFontDataUrl: `${PDFJS_BASE}standard_fonts/`,
            wasmUrl: `${PDFJS_BASE}wasm/`,
            iccUrl: `${PDFJS_BASE}iccs/`,
            enableXfa: false,
          }).promise;
          adopt(pdfSource(doc), doc.numPages);
          return;
        }
        setState({ phase: "loading", message: "한글 문서 뷰어를 준비하는 중… (처음 한 번 약 11MB)" });
        const rhwp = await loadRhwp();
        if (cancelled) return;
        const doc = new rhwp.HwpDocument(new Uint8Array(await blob.arrayBuffer()));
        adopt(hwpSource(doc), doc.pageCount(), "글꼴·표 배치는 원본과 조금 다를 수 있습니다.");
      } catch (e) {
        if (cancelled) return;
        const name = e instanceof Error ? e.name : "";
        const message = name === "PasswordException" ? "암호가 걸린 PDF라 미리 볼 수 없습니다. 내려받아 여세요." : e instanceof Error ? e.message : "미리보기를 만들지 못했습니다.";
        setState({ phase: "error", message });
      }
    })();

    return () => {
      cancelled = true;
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
      const src = srcRef.current;
      srcRef.current = null;
      if (src) {
        src.pages.forEach((u) => URL.revokeObjectURL(u));
        src.free();
      }
    };
  }, [jobId, file, kind]);

  // 현재 쪽 그리기 (그린 쪽은 최근 PAGE_CACHE장까지 기억)
  const total = state.phase === "pages" ? state.total : 0;
  useEffect(() => {
    const src = srcRef.current;
    if (!total || !src) return;
    let cancelled = false;
    const cached = src.pages.get(page);
    if (cached) {
      setPageUrl(cached);
      scrollRef.current?.scrollTo({ top: 0, left: 0 });
      return;
    }
    setDrawing(true);
    const width = Math.min(820, Math.max(280, (scrollRef.current?.clientWidth ?? 820) - 16));
    src
      .render(page, width)
      .then((url) => {
        if (cancelled || srcRef.current !== src) {
          URL.revokeObjectURL(url);
          return;
        }
        src.pages.set(page, url);
        // 오래된 쪽 그림 정리 (지금 쪽은 남긴다)
        for (const [p, u] of src.pages) {
          if (src.pages.size <= PAGE_CACHE) break;
          if (p !== page) {
            URL.revokeObjectURL(u);
            src.pages.delete(p);
          }
        }
        setPageUrl(url);
        scrollRef.current?.scrollTo({ top: 0, left: 0 });
      })
      .catch((e) => {
        if (!cancelled) setState({ phase: "error", message: e instanceof Error ? e.message : `${page + 1}쪽을 그리지 못했습니다.` });
      })
      .finally(() => {
        if (!cancelled) setDrawing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, total]);

  const go = (p: number) => setPage((cur) => (total ? Math.min(total - 1, Math.max(0, p)) : cur));
  const zoomIdx = ZOOMS.indexOf(zoom);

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

  const iconBtn = (label: string, icon: ReactNode, onClick: () => void, disabled: boolean) => (
    <Tooltip title={label}>
      <span>
        <IconButton size="small" aria-label={label} disabled={disabled} onClick={onClick}>
          {icon}
        </IconButton>
      </span>
    </Tooltip>
  );
  const navBtn = (label: string, icon: ReactNode, target: number, disabled: boolean) => iconBtn(label, icon, () => go(target), disabled);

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
          sx={{ display: "flex", alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 0.5, px: 1, py: 0.5, borderBottom: 1, borderColor: "var(--app-border)" }}
        >
          {/* 휴대폰에서는 한 줄에 들어가도록 처음·마지막 쪽 버튼을 뺀다 */}
          <Box sx={{ display: { xs: "none", sm: "inline-flex" } }}>{navBtn("첫 쪽", <FirstPageIcon fontSize="small" />, 0, page === 0)}</Box>
          {navBtn("이전 쪽", <ChevronLeftIcon fontSize="small" />, page - 1, page === 0)}
          <Typography component="span" aria-live="polite" sx={{ minWidth: 64, textAlign: "center", fontSize: 14, fontVariantNumeric: "tabular-nums" }}>
            <Box component="span" sx={{ fontWeight: 700 }}>
              {page + 1}
            </Box>{" "}
            / {total}쪽
          </Typography>
          {navBtn("다음 쪽", <ChevronRightIcon fontSize="small" />, page + 1, page >= total - 1)}
          <Box sx={{ display: { xs: "none", sm: "inline-flex" } }}>{navBtn("마지막 쪽", <LastPageIcon fontSize="small" />, total - 1, page >= total - 1)}</Box>
          <Box sx={{ width: "1px", height: 20, bgcolor: "var(--app-border)", mx: 0.5 }} />
          {iconBtn("축소", <ZoomOutIcon fontSize="small" />, () => setZoom(ZOOMS[Math.max(0, zoomIdx - 1)]), zoomIdx <= 0)}
          <Typography component="span" aria-live="polite" aria-label={`확대 ${Math.round(zoom * 100)}%`} sx={{ minWidth: 44, textAlign: "center", fontSize: 13, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
            {Math.round(zoom * 100)}%
          </Typography>
          {iconBtn("확대", <ZoomInIcon fontSize="small" />, () => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, zoomIdx + 1)]), zoomIdx >= ZOOMS.length - 1)}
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
          <Box sx={{ p: { xs: 1, sm: 2 }, display: "flex", flexDirection: "column", alignItems: zoom > 1 ? "flex-start" : "center", gap: 1, width: zoom > 1 ? `${zoom * 100}%` : "100%", minWidth: "100%" }}>
            {drawing && !pageUrl && <LinearProgress aria-label={`${page + 1}쪽 그리는 중`} sx={{ width: "100%", maxWidth: 820 }} />}
            {pageUrl && (
              <Box
                key={pageUrl}
                component="img"
                src={pageUrl}
                alt={`${file.name} ${page + 1}쪽`}
                sx={{ display: "block", width: "100%", maxWidth: zoom > 1 ? "none" : 820, height: "auto", bgcolor: "#FFFFFF", boxShadow: "0 1px 4px rgba(0,0,0,0.25)", opacity: drawing ? 0.5 : 1 }}
              />
            )}
            {state.note && (
              <Typography variant="caption" color="text.secondary">
                {state.note}
              </Typography>
            )}
          </Box>
        )}
      </Box>
    </Box>
  );
}

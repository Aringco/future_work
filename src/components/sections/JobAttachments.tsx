"use client";

import AttachFileIcon from "@mui/icons-material/AttachFile";
import CloseIcon from "@mui/icons-material/Close";
import DownloadIcon from "@mui/icons-material/FileDownloadOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import VisibilityIcon from "@mui/icons-material/VisibilityOutlined";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Feedback";
import { useApi } from "@/hooks/useApi";
import { attachmentKind, attachmentProxyPath, canPreview, type AttachmentKind } from "@/lib/job-files";
import type { JobAttachment } from "@/types/job";

/** 한 번에 그리는 HWP 최대 쪽수 (공고문은 대개 20쪽 안쪽) */
const MAX_HWP_PAGES = 40;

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
  | { phase: "loading"; message: string }
  | { phase: "error"; message: string }
  | { phase: "pdf" | "image"; url: string }
  | { phase: "pages"; urls: string[]; total: number; done: boolean };

/** 오른쪽 미리보기 창: PDF는 브라우저 내장 뷰어, 이미지는 그대로, HWP/HWPX는 쪽마다 SVG 이미지로 */
export function AttachmentViewer({ jobId, file, onClose }: { jobId: string; file: JobAttachment; onClose: () => void }) {
  const kind = attachmentKind(file.name);
  const [state, setState] = useState<ViewState>({
    phase: "loading",
    message: "파일을 받는 중…",
  });
  const blobRef = useRef<Blob | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    const track = (u: string) => (urls.push(u), u);
    blobRef.current = null;
    setState({ phase: "loading", message: "파일을 받는 중…" });
    headingRef.current?.scrollIntoView({ block: "nearest" });

    (async () => {
      try {
        const blob = await fetchAttachmentBlob(jobId, file);
        if (cancelled) return;
        blobRef.current = blob;
        if (kind === "pdf" || kind === "image") {
          setState({ phase: kind, url: track(URL.createObjectURL(blob)) });
          return;
        }
        setState({
          phase: "loading",
          message: "한글 문서 뷰어를 준비하는 중… (처음 한 번 약 11MB)",
        });
        const rhwp = await loadRhwp();
        if (cancelled) return;
        const doc = new rhwp.HwpDocument(new Uint8Array(await blob.arrayBuffer()));
        try {
          const total = doc.pageCount();
          const count = Math.min(total, MAX_HWP_PAGES);
          const pages: string[] = [];
          for (let i = 0; i < count; i++) {
            if (cancelled) return;
            // 문서 안의 SVG는 <img>로만 보여 줘서 스크립트·외부 요청이 실행되지 않게 한다
            pages.push(track(URL.createObjectURL(new Blob([doc.renderPageSvg(i)], { type: "image/svg+xml" }))));
            setState({
              phase: "pages",
              urls: [...pages],
              total,
              done: i === count - 1,
            });
            await new Promise((r) => setTimeout(r, 0));
          }
          if (count === 0)
            setState({
              phase: "error",
              message: "문서에 표시할 쪽이 없습니다.",
            });
        } finally {
          doc.free();
        }
      } catch (e) {
        if (!cancelled)
          setState({
            phase: "error",
            message: e instanceof Error ? e.message : "미리보기를 만들지 못했습니다.",
          });
      }
    })();

    return () => {
      cancelled = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [jobId, file, kind]);

  const download = async () => {
    try {
      saveBlob(blobRef.current ?? (await fetchAttachmentBlob(jobId, file)), file.name);
    } catch (e) {
      setState({
        phase: "error",
        message: e instanceof Error ? e.message : String(e),
      });
    }
  };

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
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          px: 1.5,
          py: 1,
          borderBottom: 1,
          borderColor: "var(--app-border)",
          bgcolor: "var(--app-subtle)",
        }}
      >
        <Badge tone="sky">{KIND_LABEL[kind]}</Badge>
        <Typography
          ref={headingRef}
          component="h3"
          sx={{
            flex: 1,
            minWidth: 0,
            fontSize: 14,
            fontWeight: 700,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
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

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflow: "auto",
          bgcolor: "var(--app-viewer-bg)",
        }}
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
            <Link
              href={file.url}
              target="_blank"
              rel="noopener noreferrer"
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 0.5,
                fontSize: 14,
              }}
            >
              원문 사이트에서 받기 <OpenInNewIcon sx={{ fontSize: 14 }} />
            </Link>
          </Box>
        )}
        {state.phase === "pdf" && (
          <Box component="iframe" src={state.url} title={`${file.name} PDF 미리보기`} sx={{ display: "block", width: "100%", height: "100%", border: 0 }} />
        )}
        {state.phase === "image" && <Box component="img" src={state.url} alt={file.name} sx={{ display: "block", maxWidth: "100%", mx: "auto" }} />}
        {state.phase === "pages" && (
          <Box
            sx={{
              p: { xs: 1, sm: 2 },
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 2,
            }}
          >
            {state.urls.map((u, i) => (
              <Box
                key={u}
                component="img"
                src={u}
                alt={`${file.name} ${i + 1}쪽`}
                sx={{
                  display: "block",
                  width: "100%",
                  maxWidth: 820,
                  height: "auto",
                  bgcolor: "#FFFFFF",
                  boxShadow: "0 1px 4px rgba(0,0,0,0.25)",
                }}
              />
            ))}
            <Typography variant="caption" color="text.secondary" role="status">
              {state.done
                ? state.total > state.urls.length
                  ? `앞 ${state.urls.length}쪽만 표시했습니다 (전체 ${state.total}쪽). 나머지는 내려받아 확인하세요.`
                  : `전체 ${state.total}쪽 · 글꼴·표 배치는 원본과 조금 다를 수 있습니다.`
                : `${state.urls.length} / ${Math.min(state.total, MAX_HWP_PAGES)}쪽 그리는 중…`}
            </Typography>
          </Box>
        )}
      </Box>
    </Box>
  );
}

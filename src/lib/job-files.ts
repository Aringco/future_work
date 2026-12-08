/**
 * 잡알리오 첨부파일: 종류 판별, 다운로드 번호 추출, 우리 서버 프록시 응답 헤더.
 * 서버(프록시 라우트)와 화면(뷰어) 양쪽에서 쓰므로 순수 함수만 둔다.
 */

/** 프록시가 받아 오는 것을 허용하는 원본 주소 (잡알리오 상세 API files[].url) */
export const ALIO_DOWNLOAD_PREFIX = "https://www.alio.go.kr/download/";

/** 원본 파일 최대 크기. 넘으면 프록시하지 않고 원문 사이트 링크를 안내한다 */
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

export type AttachmentKind = "hwp" | "hwpx" | "pdf" | "image" | "other";

const IMAGE_TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif" };

export function fileExtension(name: string): string {
  const m = /\.([A-Za-z0-9]{1,8})\s*$/.exec(name);
  return m ? m[1].toLowerCase() : "";
}

export function attachmentKind(name: string): AttachmentKind {
  const ext = fileExtension(name);
  if (ext === "hwp" || ext === "hwpx" || ext === "pdf") return ext;
  if (ext in IMAGE_TYPES) return "image";
  return "other";
}

/** 화면에서 미리보기를 지원하는 종류 */
export function canPreview(kind: AttachmentKind): boolean {
  return kind !== "other";
}

/**
 * API가 주는 첨부 주소 두 형식에서 파일 번호(숫자)를 꺼낸다. 다른 주소면 null.
 * - https://www.alio.go.kr/download/download.json?fileNo=N  (정상 동작)
 * - https://opendata.alio.go.kr/recruit/downloadAtchFile?recrutAtchFileNo=N
 *   → 지금은 "청년 일자리 지원 서비스" 첫 화면으로 넘어가 버린다. 같은 번호 N을 위 주소로 받으면 같은 파일이 온다 (2026-12 확인)
 */
export function alioFileNo(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const no =
    u.hostname === "www.alio.go.kr" && u.pathname.startsWith("/download/")
      ? u.searchParams.get("fileNo")
      : u.hostname === "opendata.alio.go.kr" && u.pathname === "/recruit/downloadAtchFile"
        ? u.searchParams.get("recrutAtchFileNo")
        : null;
  return no && /^\d{1,12}$/.test(no) ? no : null;
}

/** 파일 번호 → 실제로 파일을 주는 원본 주소 */
export function alioDownloadUrl(fileNo: string): string {
  return `${ALIO_DOWNLOAD_PREFIX}download.json?fileNo=${encodeURIComponent(fileNo)}`;
}

/** 원본 응답의 Content-Disposition 파일명 (UTF-8 바이트가 latin1로 들어오는 경우까지 복원). 없으면 null */
export function dispositionFileName(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (star) {
    try {
      return decodeURIComponent(star[1]).trim();
    } catch {
      /* 아래 일반 형식으로 */
    }
  }
  const m = /filename="*([^";]+)"*/i.exec(header);
  if (!m) return null;
  const raw = m[1];
  // 바이트가 0~255 범위면 UTF-8로 다시 읽어 본다 (alio는 인코딩 표시 없이 UTF-8 바이트를 그대로 보냄)
  if (/^[\x00-\xff]*$/.test(raw)) {
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes).trim();
    } catch {
      return raw.trim();
    }
  }
  return raw.trim();
}

/** 원본 파일명과 API 파일명이 같은 파일을 가리키는지 (공백 차이·한쪽 잘림 허용) */
export function sameFileName(a: string, b: string): boolean {
  const n = (s: string) => s.normalize("NFC").replace(/\s+/g, "").toLowerCase();
  const x = n(a);
  const y = n(b);
  return !!x && !!y && (x === y || x.endsWith(y) || y.endsWith(x));
}

/** 우리 서버 프록시 주소. inline=true면 PDF·이미지를 브라우저 안에서 연다 */
export function attachmentProxyPath(jobId: string, fileNo: string, inline = false): string {
  return `/api/jobs/${encodeURIComponent(jobId)}/files/${encodeURIComponent(fileNo)}${inline ? "?inline=1" : ""}`;
}

/**
 * 프록시 응답 헤더. 원본의 Content-Type은 믿지 않고 확장자로 정한다.
 * - PDF·이미지만 inline 허용, 나머지(HWP 등)는 항상 내려받기(octet-stream)
 * - 파일명은 원본 헤더(인코딩 깨짐) 대신 API의 파일명으로 RFC 5987 형식
 */
export function attachmentHeaders(name: string, inline: boolean, size: number): Record<string, string> {
  const ext = fileExtension(name);
  const kind = attachmentKind(name);
  const type = kind === "pdf" ? "application/pdf" : kind === "image" ? IMAGE_TYPES[ext] : "application/octet-stream";
  const allowInline = inline && (kind === "pdf" || kind === "image");
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_") || "attachment";
  return {
    "Content-Type": type,
    "Content-Length": String(size),
    "Content-Disposition": `${allowInline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=3600",
  };
}

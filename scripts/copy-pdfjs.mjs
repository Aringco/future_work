/**
 * PDF 미리보기(pdf.js) 실행 파일을 public/pdfjs/ 로 복사한다. npm run dev·build 전에 자동으로 실행된다 (predev·prebuild).
 * - 라이브러리·워커는 번들러를 거치지 않고 같은 사이트 주소에서 그대로 불러온다 (Next 번들과의 충돌 방지)
 * - cmaps: 한글 등 CJK 글꼴 문자표, standard_fonts: 기본 14개 글꼴, wasm: 일부 이미지 압축 해제용, iccs: 색 프로파일
 * - legacy 빌드: 조금 오래된 모바일 브라우저(iOS Safari 16 등)에서도 동작
 * 복사본은 Git에 올리지 않는다 (.gitignore의 /public/pdfjs).
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules", "pdfjs-dist");
const out = join(root, "public", "pdfjs");

if (!existsSync(src)) {
  console.warn("[copy-pdfjs] pdfjs-dist가 설치되지 않아 건너뜁니다 (npm install 필요)");
  process.exit(0);
}

const FILES = ["pdf.min.mjs", "pdf.worker.min.mjs"];
const DIRS = ["cmaps", "standard_fonts", "wasm", "iccs"];
const version = JSON.parse(readFileSync(join(src, "package.json"), "utf8")).version;
// 버전이나 복사 목록이 바뀌었을 때만 다시 복사
const tag = `${version} ${[...FILES, ...DIRS].join(",")}`;
const stamp = join(out, "VERSION");
if (existsSync(stamp) && readFileSync(stamp, "utf8").trim() === tag) process.exit(0);

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of FILES) cpSync(join(src, "legacy", "build", f), join(out, f));
for (const d of DIRS) cpSync(join(src, d), join(out, d), { recursive: true });
cpSync(join(src, "LICENSE"), join(out, "LICENSE"));
writeFileSync(stamp, `${tag}\n`);
console.log(`[copy-pdfjs] pdfjs-dist ${version} → public/pdfjs`);

/** 서비스 정보 (이용약관·개인정보처리방침 등 공개 페이지에서 쓴다. 서버에서만 읽는다) */
export const SITE_NAME = "커리어 대시보드";

/**
 * 배포 방식. 빌드할 때 HOSTING_MODE로 정한다 (공개 페이지가 빌드 때 만들어지므로 바꾸면 다시 빌드).
 * - "self": 운영자 자체 서버(국내)에서 앱과 데이터베이스(자체 호스팅 Supabase)를 함께 운영 — Dockerfile이 이 값으로 빌드한다
 * - 그 외: Render(호스팅) + Supabase 클라우드(데이터베이스·로그인)
 */
export const SELF_HOSTED = process.env.HOSTING_MODE?.trim() === "self";

/**
 * 이용약관·개인정보처리방침 시행일 (내용을 바꾸면 함께 바꾸고, 이전 내용은 Git 기록으로 남는다).
 * 자체 서버로 옮길 때는 전환일을 환경변수 LEGAL_EFFECTIVE_DATE(예: "2026년 12월 20일")로 넣어 빌드한다.
 */
export const LEGAL_EFFECTIVE_DATE = process.env.LEGAL_EFFECTIVE_DATE?.trim() || "2026년 12월 10일";

/**
 * 운영자(개인정보 보호책임자) 연락 이메일. 서버 전용 환경변수 CONTACT_EMAIL에서 읽는다.
 * 공개 페이지는 빌드할 때 만들어지므로 값을 넣은 뒤 다시 빌드·배포해야 반영된다.
 */
export function contactEmail(): string | null {
  const v = process.env.CONTACT_EMAIL?.trim();
  return v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null;
}

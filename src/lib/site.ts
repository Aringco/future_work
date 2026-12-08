/** 서비스 정보 (이용약관·개인정보처리방침 등 공개 페이지에서 쓴다) */
export const SITE_NAME = "커리어 대시보드";

/** 이용약관·개인정보처리방침 시행일 (내용을 바꾸면 함께 바꾸고, 이전 내용은 Git 기록으로 남는다) */
export const LEGAL_EFFECTIVE_DATE = "2026년 12월 9일";

/**
 * 운영자(개인정보 보호책임자) 연락 이메일. 서버 전용 환경변수 CONTACT_EMAIL에서 읽는다.
 * 공개 페이지는 빌드할 때 만들어지므로 Render에서는 값을 넣은 뒤 다시 배포해야 반영된다.
 */
export function contactEmail(): string | null {
  const v = process.env.CONTACT_EMAIL?.trim();
  return v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null;
}

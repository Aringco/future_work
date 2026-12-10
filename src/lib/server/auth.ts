import "server-only";
import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";

/**
 * Google 로그인 (Auth.js / next-auth v4). 세션은 서명된 쿠키(JWT)라 DB에 로그인 정보를 따로 두지 않는다.
 * 사용자 ID는 Google 계정 고유 ID(sub)에서 만든 "google:<sub>" — 계정 데이터(user-data-db)의 키.
 *
 * 실행할 때 필요한 값: AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, NEXTAUTH_SECRET, NEXTAUTH_URL(예: https://career.tupd.site)
 * Google 콘솔의 승인된 리디렉션 URI: <NEXTAUTH_URL>/api/auth/callback/google
 */
const GOOGLE_ID = process.env.AUTH_GOOGLE_ID?.trim() ?? "";
const GOOGLE_SECRET = process.env.AUTH_GOOGLE_SECRET?.trim() ?? "";

export const authConfigured = GOOGLE_ID !== "" && GOOGLE_SECRET !== "" && Boolean(process.env.NEXTAUTH_SECRET?.trim());

export const authOptions: NextAuthOptions = {
  providers: authConfigured ? [GoogleProvider({ clientId: GOOGLE_ID, clientSecret: GOOGLE_SECRET })] : [],
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  // 로그인이 실패·취소되면 첫 화면으로 ?error=… 를 붙여 돌아온다 (useAuth가 알림으로 보여 준다)
  pages: { error: "/" },
  callbacks: {
    session({ session, token }) {
      if (session.user && token.sub) (session.user as SessionUser).id = `google:${token.sub}`;
      return session;
    },
  },
};

export interface SessionUser {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 자체 서버(Docker)용: 필요한 파일만 모은 .next/standalone 을 만든다 (Dockerfile이 NEXT_OUTPUT=standalone으로 빌드).
  // 값이 없으면 `next start`로 실행한다 (로컬 npm start).
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
};

export default nextConfig;

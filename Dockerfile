# syntax=docker/dockerfile:1
#
# 커리어 대시보드 앱 이미지 (자체 서버용, 로그인·계정 데이터까지 이 컨테이너 하나). 사용법: docs/self-hosting.md
#   docker compose -f deploy/docker-compose.yml --env-file deploy/.env build app
#
# 빌드 인자(ARG)는 빌드할 때 코드·공개 페이지에 들어가는 값만 받는다 (모두 공개해도 되는 값).
# 공공데이터포털 키 같은 비밀 값은 절대 ARG로 넘기지 않는다 (이미지 기록에 남음) → 실행할 때 환경변수로.

ARG NODE_IMAGE=node:24-bookworm-slim

# ── 1) 의존성 ─────────────────────────────────────────────
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund

# ── 2) 빌드 ───────────────────────────────────────────────
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# 브라우저 코드에 들어가는 값: Google 로그인을 쓰면 1 (로그인 비밀 값은 실행할 때 환경변수로)
ARG NEXT_PUBLIC_AUTH_ENABLED=""
# 이용약관·개인정보처리방침(빌드 때 생성)에 들어가는 값
ARG CONTACT_EMAIL=""
ARG HOSTING_MODE="self"
ARG LEGAL_EFFECTIVE_DATE=""

ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_OUTPUT=standalone \
    NEXT_PUBLIC_AUTH_ENABLED=${NEXT_PUBLIC_AUTH_ENABLED} \
    CONTACT_EMAIL=${CONTACT_EMAIL} \
    HOSTING_MODE=${HOSTING_MODE} \
    LEGAL_EFFECTIVE_DATE=${LEGAL_EFFECTIVE_DATE}

RUN npm run build

# ── 3) 실행 ───────────────────────────────────────────────
FROM ${NODE_IMAGE} AS run
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    # Docker 안에서는 모든 인터페이스에서 받아야 프록시(Caddy)가 접속할 수 있다
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    TZ=Asia/Seoul \
    # 계정 데이터(SQLite). compose가 /app/state를 볼륨으로 붙인다 (WAL 파일이 옆에 생기므로 폴더째)
    CAREER_DB_PATH=/app/state/career.db \
    # node:sqlite 실험 기능 경고를 로그에 남기지 않는다
    NODE_NO_WARNINGS=1

# standalone 서버 + 정적 파일 + public (폰트·favicon 등)
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public

# 서버 캐시(unstable_cache: 채용·자격·어학 일정)를 쓰는 자리. compose가 볼륨으로 붙인다
RUN mkdir -p .next/cache state && chown -R node:node .next/cache state

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]

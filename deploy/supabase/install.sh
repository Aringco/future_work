#!/usr/bin/env bash
#
# 자체 호스팅 Supabase(로그인 + 데이터베이스) 설치·설정. 서버에서 저장소 루트 기준으로 실행한다.
#
#   bash deploy/supabase/install.sh
#
# 하는 일 (여러 번 실행해도 안전. 이미 있는 비밀 값은 바꾸지 않는다):
#   1. 공식 Supabase docker 설정(고정 버전)을 $SUPABASE_DIR(기본 /opt/supabase)에 받는다
#   2. 처음이면 비밀 값(JWT·DB 비밀번호 등)을 새로 만들어 그 폴더 .env에 쓴다 (화면에 출력하지 않음)
#   3. 도메인·Google 로그인·가입 방식 설정, 커리어 대시보드용 덮어쓰기 파일 적용
#   4. Supabase를 띄우고 이 앱의 DB 테이블(supabase/migrations)을 만든다
#   5. 앱 설정(deploy/.env)에 Supabase 주소와 공개(anon) 키를 채운다
#
# 환경변수로 바꿀 수 있는 값: SUPABASE_DIR, APP_DOMAIN, API_DOMAIN, GOOGLE_CLIENT_ID, GOOGLE_SECRET
set -euo pipefail

SUPABASE_REF="self-hosted/v0.8.6"
SUPABASE_REPO="https://github.com/supabase/supabase.git"
SUPABASE_DIR="${SUPABASE_DIR:-/opt/supabase}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
APP_ENV="$REPO_ROOT/deploy/.env"

log() { printf '\n===> %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

command -v docker >/dev/null || die "docker가 없습니다. docs/self-hosting.md의 '서버 준비'를 먼저 하세요."
command -v git >/dev/null || die "git이 없습니다."
command -v openssl >/dev/null || die "openssl이 없습니다 (sudo apt install openssl)."
docker compose version >/dev/null 2>&1 || die "docker compose(플러그인)가 없습니다."

# .env 한 줄 읽기/쓰기 (값에 특수문자가 있어도 안전하게)
env_get() { # file key
  grep -E "^$2=" "$1" 2>/dev/null | tail -n1 | cut -d= -f2- || true
}
env_set() { # file key value
  local file="$1" key="$2" value="$3" tmp
  tmp="$(mktemp)"
  if grep -qE "^$key=" "$file"; then
    awk -v k="$key" -v v="$value" 'BEGIN{FS=OFS="="} $1==k {print k "=" v; next} {print}' "$file" >"$tmp"
  else
    cat "$file" >"$tmp"
    printf '%s=%s\n' "$key" "$value" >>"$tmp"
  fi
  cat "$tmp" >"$file"
  rm -f "$tmp"
}

# ── 앱 설정 파일 (도메인을 여기서 읽는다) ──
if [ ! -f "$APP_ENV" ]; then
  cp "$REPO_ROOT/deploy/.env.example" "$APP_ENV"
  chmod 600 "$APP_ENV"
  log "deploy/.env를 만들었습니다 (예시 값). 나중에 DATA_GO_KR_SERVICE_KEY·CONTACT_EMAIL을 채우세요."
fi
APP_DOMAIN="${APP_DOMAIN:-$(env_get "$APP_ENV" APP_DOMAIN)}"
API_DOMAIN="${API_DOMAIN:-$(env_get "$APP_ENV" API_DOMAIN)}"
[ -n "$APP_DOMAIN" ] && [ -n "$API_DOMAIN" ] || die "deploy/.env의 APP_DOMAIN·API_DOMAIN을 채우세요."

# ── 1) 공식 설정 받기 (고정 버전) ──
if [ -f "$SUPABASE_DIR/docker-compose.yml" ]; then
  log "Supabase 설정이 이미 있습니다: $SUPABASE_DIR ($(cat "$SUPABASE_DIR/.career-supabase-ref" 2>/dev/null || echo '버전 기록 없음'))"
else
  log "공식 Supabase docker 설정 받기: $SUPABASE_REF → $SUPABASE_DIR"
  mkdir -p "$SUPABASE_DIR" 2>/dev/null || die "$SUPABASE_DIR를 만들 수 없습니다. sudo mkdir -p $SUPABASE_DIR && sudo chown \$USER $SUPABASE_DIR 후 다시 실행하세요."
  tmp="$(mktemp -d)"
  git clone --quiet --filter=blob:none --no-checkout --depth=1 --branch "$SUPABASE_REF" "$SUPABASE_REPO" "$tmp/src"
  (cd "$tmp/src" && git sparse-checkout set --cone docker && git checkout --quiet)
  cp -a "$tmp/src/docker/." "$SUPABASE_DIR/"
  rm -rf "$tmp"
  echo "$SUPABASE_REF" >"$SUPABASE_DIR/.career-supabase-ref"
fi

SB_ENV="$SUPABASE_DIR/.env"

# ── 2) 비밀 값 (처음 한 번만) ──
if [ ! -f "$SB_ENV" ]; then
  log "비밀 값 만들기 (Supabase 폴더 .env, 화면에는 출력하지 않음)"
  cp "$SUPABASE_DIR/.env.example" "$SB_ENV"
  chmod 600 "$SB_ENV"
  (cd "$SUPABASE_DIR" && sh utils/generate-keys.sh --update-env >/dev/null)
  rm -f "$SB_ENV.old"
  env_set "$SB_ENV" POOLER_TENANT_ID "career-$(openssl rand -hex 4)"
else
  log "기존 비밀 값을 그대로 씁니다 ($SB_ENV)"
fi
chmod 600 "$SB_ENV"
grep -q "your-super-secret-jwt-token" "$SB_ENV" && die "$SB_ENV에 예시 JWT_SECRET이 남아 있습니다. 파일을 지우고 다시 실행하세요."

# ── 3) 도메인·로그인 방식 ──
log "도메인·로그인 설정: 앱 https://$APP_DOMAIN · API https://$API_DOMAIN"
env_set "$SB_ENV" SUPABASE_PUBLIC_URL "https://$API_DOMAIN"
env_set "$SB_ENV" API_EXTERNAL_URL "https://$API_DOMAIN/auth/v1"
env_set "$SB_ENV" SITE_URL "https://$APP_DOMAIN"
# 로그인 후 돌아올 수 있는 주소 (로그인을 시작한 페이지로 돌아오므로 /** 까지)
env_set "$SB_ENV" ADDITIONAL_REDIRECT_URLS "https://$APP_DOMAIN/**,https://www.$APP_DOMAIN/**"
# Google 로그인만 쓴다
env_set "$SB_ENV" ENABLE_EMAIL_SIGNUP false
env_set "$SB_ENV" ENABLE_EMAIL_AUTOCONFIRM false
env_set "$SB_ENV" ENABLE_PHONE_SIGNUP false
env_set "$SB_ENV" ENABLE_PHONE_AUTOCONFIRM false
env_set "$SB_ENV" ENABLE_ANONYMOUS_USERS false
# 공식 설정 + 커리어 대시보드용 덮어쓰기 (구분자를 ":"로 고정해 리눅스·윈도우 모두 같게)
env_set "$SB_ENV" COMPOSE_PATH_SEPARATOR ":"
env_set "$SB_ENV" COMPOSE_FILE "docker-compose.yml:docker-compose.career.yml"
cp "$REPO_ROOT/deploy/supabase/docker-compose.career.yml" "$SUPABASE_DIR/docker-compose.career.yml"

# Google OAuth 클라이언트 (환경변수 → 기존 값 → 물어보기)
gid="${GOOGLE_CLIENT_ID:-$(env_get "$SB_ENV" GOOGLE_CLIENT_ID)}"
gsecret="${GOOGLE_SECRET:-$(env_get "$SB_ENV" GOOGLE_SECRET)}"
if [ -z "$gid" ] && [ -t 0 ]; then read -r -p "Google OAuth 클라이언트 ID: " gid; fi
if [ -z "$gsecret" ] && [ -t 0 ]; then read -r -s -p "Google OAuth 클라이언트 보안 비밀번호(입력이 보이지 않음): " gsecret; echo; fi
[ -n "$gid" ] && [ -n "$gsecret" ] || die "Google OAuth 클라이언트 ID·보안 비밀번호가 필요합니다 (docs/self-hosting.md 4절). GOOGLE_CLIENT_ID=… GOOGLE_SECRET=… bash $0 으로도 넣을 수 있습니다."
env_set "$SB_ENV" GOOGLE_CLIENT_ID "$gid"
env_set "$SB_ENV" GOOGLE_SECRET "$gsecret"
unset gsecret

# ── 4) 실행 + 앱 테이블 ──
log "Supabase 이미지 받기·실행 (처음에는 몇 분 걸립니다)"
(cd "$SUPABASE_DIR" && docker compose pull --quiet && docker compose up -d)
bash "$REPO_ROOT/deploy/supabase/apply-migrations.sh"

# ── 5) 앱 설정에 Supabase 주소·공개 키 ──
env_set "$APP_ENV" NEXT_PUBLIC_SUPABASE_URL "https://$API_DOMAIN"
env_set "$APP_ENV" NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY "$(env_get "$SB_ENV" ANON_KEY)"
chmod 600 "$APP_ENV"

cat <<EOF

완료했습니다.
- Supabase 폴더: $SUPABASE_DIR (비밀 값: $SB_ENV — 잃어버리면 모든 로그인 키가 무효가 되므로 서버 밖에도 안전하게 백업하세요)
- 앱 설정: deploy/.env (NEXT_PUBLIC_SUPABASE_URL·PUBLISHABLE_KEY를 채웠습니다)

다음 단계 (docs/self-hosting.md):
  1. deploy/.env에 DATA_GO_KR_SERVICE_KEY, CONTACT_EMAIL, LEGAL_EFFECTIVE_DATE 채우기
  2. bash deploy/scripts/deploy-app.sh   (앱 빌드·실행, HTTPS 인증서 발급)
  3. bash deploy/scripts/install-backup-timer.sh   (매일 DB 백업)
EOF

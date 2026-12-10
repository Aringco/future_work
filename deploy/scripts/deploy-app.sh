#!/usr/bin/env bash
#
# 앱 배포·업데이트: 최신 코드 받기 → 이미지 빌드 → 교체 → 상태 확인. (Render의 자동 배포를 대신한다)
#
#   bash deploy/scripts/deploy-app.sh            # git pull 후 배포
#   bash deploy/scripts/deploy-app.sh --no-pull  # 지금 코드 그대로 배포
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$REPO_ROOT"
ENV_FILE="deploy/.env"

[ -f "$ENV_FILE" ] || { echo "ERROR: deploy/.env가 없습니다. cp deploy/.env.example deploy/.env 후 값을 채우세요." >&2; exit 1; }
PROXY="$(grep -E '^PROXY=' "$ENV_FILE" | tail -n1 | cut -d= -f2-)"
COMPOSE=(docker compose -f deploy/docker-compose.yml)
# nginx: 80·443을 가진 다른 nginx 컨테이너에 얹는다 (Caddy를 띄우지 않음)
[ "$PROXY" = nginx ] && COMPOSE+=(-f deploy/docker-compose.nginx.yml)
COMPOSE+=(--env-file "$ENV_FILE")
chmod 600 "$ENV_FILE"
env_get() { grep -E "^$1=" "$ENV_FILE" | tail -n1 | cut -d= -f2- || true; }
env_set() { # 값을 화면에 출력하지 않고 deploy/.env에 쓴다
  if grep -qE "^$1=" "$ENV_FILE"; then
    awk -v k="$1" -v v="$2" 'BEGIN{FS=OFS="="} $1==k {print k "=" v; next} {print}' "$ENV_FILE" >"$ENV_FILE.tmp"
    cat "$ENV_FILE.tmp" >"$ENV_FILE" && rm -f "$ENV_FILE.tmp"
  else
    printf '%s=%s\n' "$1" "$2" >>"$ENV_FILE"
  fi
}
for k in DATA_GO_KR_SERVICE_KEY APP_DOMAIN; do
  [ -n "$(env_get "$k")" ] || { echo "ERROR: deploy/.env의 $k가 비어 있습니다." >&2; exit 1; }
done

# Google 로그인: ID·보안 비밀번호가 둘 다 있으면 켠다 (화면에 로그인 메뉴가 보이도록 빌드 값도 맞춘다)
if [ -n "$(env_get AUTH_GOOGLE_ID)" ] && [ -n "$(env_get AUTH_GOOGLE_SECRET)" ]; then
  # 로그인 쿠키 서명 키: 없으면 한 번 만든다 (바꾸면 모두 로그아웃된다)
  [ -n "$(env_get NEXTAUTH_SECRET)" ] || env_set NEXTAUTH_SECRET "$(openssl rand -base64 32)"
  env_set NEXT_PUBLIC_AUTH_ENABLED 1
  echo "===> Google 로그인: 켬"
else
  env_set NEXT_PUBLIC_AUTH_ENABLED ""
  echo "===> Google 로그인: 끔 (deploy/.env의 AUTH_GOOGLE_ID·AUTH_GOOGLE_SECRET이 비어 있음 — 이 브라우저 저장만)"
fi

if [ "${1:-}" != "--no-pull" ]; then
  echo "===> 최신 코드 받기"
  git pull --ff-only
fi
echo "===> 배포할 커밋: $(git log -1 --format='%h %s')"

echo "===> 이미지 빌드 (몇 분 걸립니다)"
"${COMPOSE[@]}" build app

echo "===> 실행·교체"
"${COMPOSE[@]}" up -d

echo "===> 상태 확인 기다리기"
for i in $(seq 1 30); do
  status="$("${COMPOSE[@]}" ps --format '{{.Health}}' app 2>/dev/null || true)"
  [ "$status" = "healthy" ] && break
  [ "$i" = 30 ] && { echo "ERROR: 앱이 healthy가 되지 않았습니다. ${COMPOSE[*]} logs app 으로 확인하세요." >&2; exit 1; }
  sleep 5
done
docker image prune -f >/dev/null

if [ "$PROXY" = nginx ]; then
  echo "===> 앞단 nginx에 사이트 설정·인증서 반영"
  bash deploy/scripts/nginx-edge.sh
fi

APP_DOMAIN="$(grep -E '^APP_DOMAIN=' "$ENV_FILE" | cut -d= -f2-)"
echo "===> 완료: https://$APP_DOMAIN"
echo "     API 점검: npm run check:deploy -- https://$APP_DOMAIN   (이 PC나 개발 PC에서)"

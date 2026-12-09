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
COMPOSE=(docker compose -f deploy/docker-compose.yml --env-file "$ENV_FILE")

[ -f "$ENV_FILE" ] || { echo "ERROR: deploy/.env가 없습니다. cp deploy/.env.example deploy/.env 후 값을 채우세요." >&2; exit 1; }
chmod 600 "$ENV_FILE"
for k in DATA_GO_KR_SERVICE_KEY NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY APP_DOMAIN API_DOMAIN; do
  v="$(grep -E "^$k=" "$ENV_FILE" | tail -n1 | cut -d= -f2-)"
  [ -n "$v" ] || { echo "ERROR: deploy/.env의 $k가 비어 있습니다." >&2; exit 1; }
done
docker network inspect supabase_default >/dev/null 2>&1 || { echo "ERROR: Supabase가 실행 중이 아닙니다 (bash deploy/supabase/install.sh 먼저)." >&2; exit 1; }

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

APP_DOMAIN="$(grep -E '^APP_DOMAIN=' "$ENV_FILE" | cut -d= -f2-)"
echo "===> 완료: https://$APP_DOMAIN"
echo "     API 점검: npm run check:deploy -- https://$APP_DOMAIN   (이 PC나 개발 PC에서)"

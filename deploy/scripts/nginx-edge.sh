#!/usr/bin/env bash
#
# PROXY=nginx 모드: 80·443을 이미 쓰는 nginx 컨테이너(이 서버: card-battle)에 커리어 대시보드를 얹는다.
#   1. HTTPS 인증서(APP_DOMAIN)를 받거나, 만료 30일 전이면 갱신한다 (Let's Encrypt, webroot)
#   2. deploy/nginx/career.conf에 도메인을 채워 그 nginx에 넣고, nginx -t를 통과할 때만 reload한다
#      (통과하지 못하면 넣은 파일을 다시 빼서 그 nginx의 다른 사이트는 그대로 둔다)
#
#   bash deploy/scripts/nginx-edge.sh     # deploy-app.sh가 부른다. 매일 cron으로도 돌린다(인증서 갱신)
#
# deploy/.env에서 바꿀 수 있는 값 (기본값은 이 서버의 card-battle 구성):
#   NGINX_CONTAINER   앞단 nginx 컨테이너 이름            (card-battle)
#   NGINX_LETSENCRYPT 그 컨테이너의 /etc/letsencrypt 호스트 폴더 (/home/ch_user/card-battle/letsencrypt)
#   NGINX_WEBROOT     그 컨테이너의 /var/www/certbot 호스트 폴더 (/home/ch_user/card-battle/certbot-www)
#   NGINX_EXTRA_DIR   그 컨테이너가 /etc/nginx/extra로 붙여 include하는 호스트 폴더 (/home/ch_user/card-battle/nginx-extra)
#                     호스트 폴더에는 항상 쓴다 — 컨테이너를 새로 만들어도(card-battle promote.sh) 바로 다시 읽힌다.
#                     그 폴더가 아직 붙어 있지 않은 옛 컨테이너면 컨테이너 안 /etc/nginx/conf.d에도 넣는다.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="$REPO_ROOT/deploy/.env"
env_get() { grep -E "^$1=" "$ENV_FILE" 2>/dev/null | tail -n1 | cut -d= -f2- || true; }
log() { printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"; }
die() { log "ERROR: $*" >&2; exit 1; }

APP_DOMAIN="$(env_get APP_DOMAIN)"
[ -n "$APP_DOMAIN" ] || die "deploy/.env의 APP_DOMAIN을 채우세요."
CONTAINER="$(env_get NGINX_CONTAINER)";   CONTAINER="${CONTAINER:-card-battle}"
LE_DIR="$(env_get NGINX_LETSENCRYPT)";    LE_DIR="${LE_DIR:-/home/ch_user/card-battle/letsencrypt}"
WEBROOT="$(env_get NGINX_WEBROOT)";       WEBROOT="${WEBROOT:-/home/ch_user/card-battle/certbot-www}"
EXTRA_DIR="$(env_get NGINX_EXTRA_DIR)";   EXTRA_DIR="${EXTRA_DIR:-/home/ch_user/card-battle/nginx-extra}"

docker inspect "$CONTAINER" >/dev/null 2>&1 || die "nginx 컨테이너 '$CONTAINER'가 없습니다."
[ -d "$LE_DIR" ] && [ -d "$WEBROOT" ] || die "$LE_DIR 또는 $WEBROOT 폴더가 없습니다."

# ── 1) 인증서 ──
# 앞단 nginx의 HTTP 서버(server_name _)가 어느 도메인이든 /.well-known/acme-challenge/를 webroot에서 주므로
# 사이트 설정을 넣기 전에도 받을 수 있다. 앞단 인증서(tupd.site)와 섞지 않게 이름을 따로 둔다.
MARK="$WEBROOT/.career-deployed"
rm -f "$MARK"
if ! docker run --rm \
    -v "$LE_DIR:/etc/letsencrypt" \
    -v "$WEBROOT:/var/www/certbot" \
    certbot/certbot certonly --webroot -w /var/www/certbot \
    --cert-name "$APP_DOMAIN" -d "$APP_DOMAIN" \
    --agree-tos --register-unsafely-without-email --keep-until-expiring \
    --deploy-hook 'touch /var/www/certbot/.career-deployed' \
    --non-interactive --quiet; then
  # 인증서가 이미 있으면(갱신만 실패) 지금 것으로 계속한다
  docker exec "$CONTAINER" test -f "/etc/letsencrypt/live/$APP_DOMAIN/fullchain.pem" \
    || die "인증서를 받지 못했습니다 (DNS가 이 서버를 가리키는지, 80번이 열려 있는지 확인)."
  log "경고: 인증서 갱신 실패 — 지금 인증서로 계속합니다 (다음 실행 때 다시 시도)"
fi
CERT_CHANGED=0
[ -f "$MARK" ] && { CERT_CHANGED=1; rm -f "$MARK"; log "인증서 받음/갱신: $APP_DOMAIN"; }

# ── 2) 사이트 설정 ──
conf="$(sed -e "s/__APP_DOMAIN__/$APP_DOMAIN/g" "$REPO_ROOT/deploy/nginx/career.conf")"
# 호스트 사본은 항상 맞춰 둔다: 컨테이너를 새로 만들 때(/etc/nginx/extra로 붙여 include) 그대로 읽힌다
mkdir -p "$EXTRA_DIR"
host_current="$(cat "$EXTRA_DIR/career.conf" 2>/dev/null || true)"
if docker inspect "$CONTAINER" --format '{{range .Mounts}}{{println .Destination}}{{end}}' | grep -qx /etc/nginx/extra; then
  target_desc="$EXTRA_DIR/career.conf (호스트, /etc/nginx/extra)"
  current="$host_current"
  put()    { printf '%s\n' "$1" >"$EXTRA_DIR/career.conf"; }
  remove() { rm -f "$EXTRA_DIR/career.conf"; }
  # 예전 방식으로 컨테이너 안에 넣어 둔 사본이 있으면 같은 server_name이 두 번 생기므로 뺀다
  if docker exec "$CONTAINER" test -f /etc/nginx/conf.d/career.conf; then
    docker exec "$CONTAINER" rm -f /etc/nginx/conf.d/career.conf
    CERT_CHANGED=1 # reload가 필요하다
  fi
else
  target_desc="$CONTAINER:/etc/nginx/conf.d/career.conf (컨테이너 안)"
  current="$(docker exec "$CONTAINER" cat /etc/nginx/conf.d/career.conf 2>/dev/null || true)"
  put()    { printf '%s\n' "$1" | docker exec -i "$CONTAINER" sh -c 'cat > /etc/nginx/conf.d/career.conf'; }
  remove() { docker exec "$CONTAINER" rm -f /etc/nginx/conf.d/career.conf; }
fi

if [ "$current" = "$conf" ] && [ "$CERT_CHANGED" = 0 ]; then
  [ "$host_current" = "$conf" ] || printf '%s\n' "$conf" >"$EXTRA_DIR/career.conf"
  log "변경 없음 ($target_desc)"
  exit 0
fi

[ "$current" = "$conf" ] || put "$conf"
if ! docker exec "$CONTAINER" nginx -t >/dev/null 2>&1; then
  docker exec "$CONTAINER" nginx -t 2>&1 | tail -n 5 >&2 || true
  # 반영하지 않는다: 예전 설정으로 되돌리거나(있었으면) 뺀다 — 앞단 nginx의 다른 사이트를 지키기 위해
  if [ -n "$current" ]; then put "$current"; else remove; fi
  die "nginx 설정 검사 실패 — 반영하지 않았습니다."
fi
docker exec "$CONTAINER" nginx -s reload
# nginx 검사를 통과한 설정만 호스트 사본으로 남긴다
[ "$host_current" = "$conf" ] || printf '%s\n' "$conf" >"$EXTRA_DIR/career.conf"
log "반영 완료: $target_desc → https://$APP_DOMAIN"

#!/usr/bin/env bash
#
# Supabase 클라우드 → 이 서버(SQLite)로 사용자 데이터 옮기기.
# 클라우드의 사용자 ID(UUID) 대신 Google 계정 고유 ID(auth.identities.provider_id)로 이어 붙인다.
# 그래서 같은 Google 계정으로 새 주소에 로그인하면 자기 데이터가 보인다.
#
#   bash deploy/scripts/migrate-from-cloud.sh           # 이미 새 주소에 데이터가 있는 사용자는 건너뜀
#   bash deploy/scripts/migrate-from-cloud.sh --force   # 덮어씀
#   → 클라우드 DB 접속 주소를 물어본다 (입력은 화면에 보이지 않음)
#
# 접속 주소: Supabase 대시보드 → 프로젝트 → Connect → Session pooler (IPv4)
#   postgresql://postgres.<project-ref>:<DB 비밀번호>@aws-0-<region>.pooler.supabase.com:5432/postgres
set -euo pipefail

SCRIPTS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/career-dashboard}"
APP_CONTAINER="${APP_CONTAINER:-career-app-1}"
PG_IMAGE="${PG_IMAGE:-postgres:17-alpine}"

url="${CLOUD_DB_URL:-}"
if [ -z "$url" ]; then
  read -r -s -p "클라우드 DB 접속 주소(Session pooler, 입력이 보이지 않음): " url
  echo
fi
case "$url" in postgres://* | postgresql://*) ;; *) echo "ERROR: postgresql:// 로 시작하는 주소가 필요합니다." >&2; exit 1 ;; esac

umask 077
mkdir -p "$BACKUP_DIR"
out="$BACKUP_DIR/cloud-app-data-$(date +%Y%m%d-%H%M%S).json.gz"

echo "===> 클라우드에서 내려받기 (Google 로그인 사용자의 user_data)"
# 주소(비밀번호 포함)는 값 없이 -e 이름만 넘겨 환경변수로 전달한다 (프로세스 목록에 보이지 않게)
CLOUD_DB_URL="$url" docker run --rm -i -e CLOUD_DB_URL "$PG_IMAGE" sh -c 'psql "$CLOUD_DB_URL" -v ON_ERROR_STOP=1 -tA -f -' <<'SQL' | gzip >"$out"
select coalesce(json_agg(json_build_object('sub', i.provider_id, 'data', d.data, 'rev', d.rev, 'updated_at', d.updated_at)), '[]'::json)
from public.user_data d
join auth.identities i on i.user_id = d.user_id and i.provider = 'google';
SQL
unset url

rows=$(gunzip -c "$out" | grep -o '"sub"' | wc -l)
echo "===> 받음: ${rows}명 → $out (다른 백업처럼 14일 뒤 자동 삭제)"
[ "$rows" -gt 0 ] || { echo "ERROR: 하나도 받지 못했습니다. 주소·비밀번호를 확인하세요." >&2; exit 1; }

echo "===> 이 서버 DB에 넣기"
bash "$SCRIPTS/backup-db.sh" >/dev/null
tmp="/app/state/.cloud-$(date +%s).json"
gunzip -c "$out" | docker exec -i "$APP_CONTAINER" sh -c "cat > '$tmp'"
docker exec -i "$APP_CONTAINER" node --input-type=module - import-cloud "$tmp" "${1:-}" <"$SCRIPTS/db-tool.mjs"
docker exec "$APP_CONTAINER" rm -f "$tmp"
echo "완료. 새 주소에서 같은 Google 계정으로 로그인해 데이터가 보이는지 확인하세요."

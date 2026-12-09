#!/usr/bin/env bash
#
# Supabase 클라우드 → 자체 호스팅으로 계정·데이터 옮기기 (로그인 사용자 + 사용자 데이터).
# 사용자 ID(UUID)가 그대로 옮겨지므로, 같은 Google 계정으로 다시 로그인하면 자기 데이터가 보인다.
# (세션은 옮겨지지 않으므로 모두 한 번씩 다시 로그인해야 한다)
#
#   bash deploy/scripts/migrate-from-cloud.sh
#   → 클라우드 DB 접속 주소를 물어본다 (입력은 화면에 보이지 않음)
#
# 접속 주소: Supabase 대시보드 → 프로젝트 → Connect → Session pooler (IPv4)
#   postgresql://postgres.<project-ref>:<DB 비밀번호>@aws-0-<region>.pooler.supabase.com:5432/postgres
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/career-dashboard}"
DB_CONTAINER="${DB_CONTAINER:-supabase-db}"
SCRIPTS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

url="${CLOUD_DB_URL:-}"
if [ -z "$url" ]; then
  read -r -s -p "클라우드 DB 접속 주소(Session pooler, 입력이 보이지 않음): " url
  echo
fi
case "$url" in postgres://* | postgresql://*) ;; *) echo "ERROR: postgresql:// 로 시작하는 주소가 필요합니다." >&2; exit 1 ;; esac

umask 077
mkdir -p "$BACKUP_DIR"
out="$BACKUP_DIR/cloud-app-data-$(date +%Y%m%d-%H%M%S).sql.gz"

echo "===> 클라우드에서 내려받기 (auth.users, auth.identities, public.user_data)"
# 자체 호스팅 DB 컨테이너의 pg_dump(17)를 쓴다. 주소는 환경변수로만 넘겨 명령줄에 남기지 않는다
docker exec -e CLOUD_DB_URL="$url" "$DB_CONTAINER" sh -c \
  'pg_dump "$CLOUD_DB_URL" --data-only --column-inserts --table=auth.users --table=auth.identities --table=public.user_data' |
  gzip >"$out"
unset url

users=$(gunzip -c "$out" | grep -c '^INSERT INTO auth\.users ' || true)
rows=$(gunzip -c "$out" | grep -c '^INSERT INTO public\.user_data ' || true)
echo "===> 받음: 사용자 ${users}명, 사용자 데이터 ${rows}행 → $out"
[ "$users" -gt 0 ] || { echo "ERROR: 사용자를 하나도 받지 못했습니다. 주소·비밀번호를 확인하세요." >&2; exit 1; }

echo "===> 자체 호스팅 DB에 넣기"
if ! bash "$SCRIPTS/restore-db.sh" "$out"; then
  cat >&2 <<'EOF'

넣기에 실패했습니다. 클라우드와 자체 호스팅의 로그인 서버(GoTrue) 버전 차이로 auth 테이블 열이 다를 수 있습니다.
대안 (사용자가 적으면 가장 간단): 각 사용자가 예전 주소의 내 공간 → 데이터 관리 → JSON 내보내기,
새 주소에서 같은 Google 계정으로 로그인 → JSON 가져오기(합치기).
EOF
  exit 1
fi
echo "완료. 새 주소에서 같은 Google 계정으로 로그인해 데이터가 보이는지 확인하세요."

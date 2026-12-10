#!/usr/bin/env bash
#
# 계정 데이터 복원: backup-db.sh가 만든 career-db-*.db.gz를 되살린다.
# 지금 DB의 같은 사용자 행은 백업 내용으로 바뀌고, 백업에 없는 사용자는 그대로 남는다.
#
#   bash deploy/scripts/restore-db.sh /var/backups/career-dashboard/career-db-YYYYMMDD-HHMMSS.db.gz
set -euo pipefail

SCRIPTS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_CONTAINER="${APP_CONTAINER:-career-app-1}"
file="${1:-}"
[ -f "$file" ] || { echo "사용법: bash $0 <career-db-….db.gz>" >&2; exit 1; }

echo "복원할 파일: $file"
echo "이 파일에 있는 사용자의 데이터가 지금 DB의 같은 사용자 행을 덮어씁니다."
read -r -p "계속할까요? (yes 입력) " answer
[ "$answer" = "yes" ] || { echo "취소했습니다."; exit 1; }

# 먼저 지금 상태를 백업해 둔다
bash "$SCRIPTS/backup-db.sh"

tmp="/app/state/.restore-$(date +%s).db"
gunzip -c "$file" | docker exec -i "$APP_CONTAINER" sh -c "cat > '$tmp'"
docker exec -i "$APP_CONTAINER" node --input-type=module - restore "$tmp" <"$SCRIPTS/db-tool.mjs"
docker exec "$APP_CONTAINER" rm -f "$tmp"

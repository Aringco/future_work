#!/usr/bin/env bash
#
# 계정 데이터 백업: 앱 컨테이너의 SQLite DB(/app/state/career.db)를 한 파일로 복사·압축하고 오래된 백업을 지운다.
# 매일 자동 실행: bash deploy/scripts/install-backup-timer.sh
#
#   bash deploy/scripts/backup-db.sh
#
# 환경변수: BACKUP_DIR(기본 /var/backups/career-dashboard), KEEP_DAYS(기본 14), APP_CONTAINER(기본 career-app-1)
set -euo pipefail

SCRIPTS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/career-dashboard}"
KEEP_DAYS="${KEEP_DAYS:-14}"
APP_CONTAINER="${APP_CONTAINER:-career-app-1}"
stamp="$(date +%Y%m%d-%H%M%S)"
tmp="/app/state/.backup-$stamp.db"

umask 077
mkdir -p "$BACKUP_DIR"
out="$BACKUP_DIR/career-db-$stamp.db.gz"

# 실패해도 임시 파일을 남기지 않는다
trap 'docker exec "$APP_CONTAINER" rm -f "$tmp" >/dev/null 2>&1 || true; rm -f "$out.part"' EXIT
docker exec -i "$APP_CONTAINER" node --input-type=module - backup "$tmp" <"$SCRIPTS/db-tool.mjs"
docker exec "$APP_CONTAINER" cat "$tmp" | gzip >"$out.part"
mv "$out.part" "$out"

# 보관 기간이 지난 백업 삭제 (클라우드에서 옮겨 온 파일·복원 전 사본도 같은 기간 — 개인정보처리방침의 백업 보관 기간과 맞춘다)
find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'career-db-*.db.gz' -o -name 'cloud-app-data-*.json.gz' \) -mtime +"$KEEP_DAYS" -delete

echo "백업 완료: $out ($(du -h "$out" | cut -f1)), 보관 ${KEEP_DAYS}일 · 위치 $BACKUP_DIR"
echo "※ 서버 디스크가 고장 나면 백업도 함께 사라집니다. 이 폴더를 다른 곳(외장 디스크·다른 PC)에 주기적으로 복사하세요."

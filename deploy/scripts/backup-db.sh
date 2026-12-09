#!/usr/bin/env bash
#
# DB 백업: 자체 호스팅 Supabase DB 전체를 pg_dump(custom 형식)로 저장하고 오래된 백업을 지운다.
# 매일 자동 실행: bash deploy/scripts/install-backup-timer.sh
#
#   bash deploy/scripts/backup-db.sh
#
# 환경변수: BACKUP_DIR(기본 /var/backups/career-dashboard), KEEP_DAYS(기본 14), SUPABASE_DIR(기본 /opt/supabase)
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/career-dashboard}"
KEEP_DAYS="${KEEP_DAYS:-14}"
SUPABASE_DIR="${SUPABASE_DIR:-/opt/supabase}"
DB_CONTAINER="${DB_CONTAINER:-supabase-db}"
stamp="$(date +%Y%m%d-%H%M%S)"

umask 077
mkdir -p "$BACKUP_DIR"

out="$BACKUP_DIR/db-$stamp.dump"
# 전체 DB (auth 사용자 + 앱 데이터 + Supabase 내부 스키마). 복원: deploy/scripts/restore-db.sh
docker exec "$DB_CONTAINER" pg_dump -U supabase_admin -d postgres -Fc >"$out.part"
mv "$out.part" "$out"

# 앱 데이터만 (작고 사람이 읽을 수 있는 SQL. 다른 서버로 옮길 때 편하다)
docker exec "$DB_CONTAINER" pg_dump -U supabase_admin -d postgres --data-only --column-inserts \
  --table=auth.users --table=auth.identities --table=public.user_data | gzip >"$BACKUP_DIR/app-data-$stamp.sql.gz"

# 비밀 값(.env)도 함께 (없으면 DB를 살려도 로그인 키가 맞지 않는다). 하루 한 번만 바뀌었을 때 남긴다
if [ -f "$SUPABASE_DIR/.env" ]; then
  last="$(ls -1t "$BACKUP_DIR"/supabase-env-*.env 2>/dev/null | head -1 || true)"
  if [ -z "$last" ] || ! cmp -s "$last" "$SUPABASE_DIR/.env"; then
    cp "$SUPABASE_DIR/.env" "$BACKUP_DIR/supabase-env-$stamp.env"
  fi
fi

# 보관 기간이 지난 백업 삭제 (비밀 값 사본은 최근 3개는 항상 남긴다)
# (클라우드에서 옮겨 온 cloud-app-data-*·복원 전 사본도 같은 기간 — 개인정보처리방침의 백업 보관 기간과 맞춘다)
find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'db-*.dump' -o -name 'app-data-*.sql.gz' -o -name 'cloud-app-data-*.sql.gz' \) -mtime +"$KEEP_DAYS" -delete
ls -1t "$BACKUP_DIR"/supabase-env-*.env 2>/dev/null | tail -n +4 | while read -r f; do
  [ "$(find "$f" -mtime +"$KEEP_DAYS" -print)" ] && rm -f "$f"
done

echo "백업 완료: $out ($(du -h "$out" | cut -f1)), 보관 ${KEEP_DAYS}일 · 위치 $BACKUP_DIR"
echo "※ 서버 디스크가 고장 나면 백업도 함께 사라집니다. 이 폴더를 다른 곳(외장 디스크·다른 PC)에 주기적으로 복사하세요."

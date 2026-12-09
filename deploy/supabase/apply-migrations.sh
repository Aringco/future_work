#!/usr/bin/env bash
#
# 이 앱의 DB 테이블·보안 정책(supabase/migrations/*.sql)을 자체 호스팅 Supabase에 적용한다.
# SQL은 여러 번 실행해도 안전하게 쓰여 있다 (create if not exists, drop policy if exists …).
#
#   bash deploy/supabase/apply-migrations.sh
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DB_CONTAINER="${DB_CONTAINER:-supabase-db}"

psql_db() { docker exec -i "$DB_CONTAINER" psql -v ON_ERROR_STOP=1 -q -U supabase_admin -d postgres "$@"; }

echo "===> DB 준비 기다리기 ($DB_CONTAINER)"
for i in $(seq 1 60); do
  # 로그인 서버(auth)가 자기 테이블(auth.users)을 만든 뒤여야 한다
  if [ "$(psql_db -tAc "select to_regclass('auth.users') is not null" 2>/dev/null || true)" = "t" ]; then
    break
  fi
  [ "$i" = 60 ] && { echo "ERROR: 5분 안에 DB·auth가 준비되지 않았습니다. docker compose -f <Supabase 폴더>/docker-compose.yml logs auth db 를 확인하세요." >&2; exit 1; }
  sleep 5
done

for f in "$REPO_ROOT"/supabase/migrations/*.sql; do
  echo "===> 적용: $(basename "$f")"
  psql_db <"$f"
done
# PostgREST가 새 테이블을 바로 알도록
psql_db -c "notify pgrst, 'reload schema';"
echo "===> 완료: $(psql_db -tAc "select count(*) from public.user_data") 행 (user_data)"

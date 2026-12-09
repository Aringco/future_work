#!/usr/bin/env bash
#
# 앱 데이터 복원: backup-db.sh가 만든 app-data-*.sql.gz(로그인 사용자 + 사용자 데이터)를 되살린다.
# 지금 DB의 같은 사용자 행은 백업 내용으로 바뀌고, 백업에 없는 사용자는 그대로 남는다.
#
#   bash deploy/scripts/restore-db.sh /var/backups/career-dashboard/app-data-YYYYMMDD-HHMMSS.sql.gz
#
# DB 전체(db-*.dump)를 새 서버에 통째로 옮기는 방법은 docs/self-hosting.md 8절을 보세요.
set -euo pipefail

file="${1:-}"
DB_CONTAINER="${DB_CONTAINER:-supabase-db}"
[ -f "$file" ] || { echo "사용법: bash $0 <app-data-….sql.gz>" >&2; exit 1; }

echo "복원할 파일: $file"
echo "이 파일에 있는 사용자의 로그인 정보·데이터가 지금 DB의 같은 사용자 행을 덮어씁니다."
read -r -p "계속할까요? (yes 입력) " answer
[ "$answer" = "yes" ] || { echo "취소했습니다."; exit 1; }

# 먼저 지금 상태를 백업해 둔다
bash "$(dirname "${BASH_SOURCE[0]}")/backup-db.sh"

# INSERT를 "같은 키가 있으면 바꾸기"로 바꿔 적용 (한 트랜잭션)
{
  echo "begin;"
  gunzip -c "$file" | sed -E \
    -e 's/^(INSERT INTO auth\.users .*);$/\1 ON CONFLICT (id) DO NOTHING;/' \
    -e 's/^(INSERT INTO auth\.identities .*);$/\1 ON CONFLICT DO NOTHING;/' \
    -e 's/^(INSERT INTO public\.user_data .*);$/\1 ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, rev = EXCLUDED.rev, updated_at = EXCLUDED.updated_at;/'
  echo "commit;"
} | docker exec -i "$DB_CONTAINER" psql -v ON_ERROR_STOP=1 -q -U supabase_admin -d postgres

echo "복원 완료: $(docker exec "$DB_CONTAINER" psql -tA -U supabase_admin -d postgres -c 'select count(*) from public.user_data') 명의 데이터"

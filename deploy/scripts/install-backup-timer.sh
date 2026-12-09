#!/usr/bin/env bash
#
# 매일 새벽 4시 DB 백업(systemd 타이머) 설치. sudo 권한이 필요하다.
#   bash deploy/scripts/install-backup-timer.sh
#   확인: systemctl list-timers career-backup.timer · 로그: journalctl -u career-backup
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUN_USER="${SUDO_USER:-$USER}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/career-dashboard}"
SUPABASE_DIR="${SUPABASE_DIR:-/opt/supabase}"

sudo install -d -m 700 -o "$RUN_USER" "$BACKUP_DIR"

sudo tee /etc/systemd/system/career-backup.service >/dev/null <<EOF
[Unit]
Description=커리어 대시보드 DB 백업
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
User=$RUN_USER
Environment=BACKUP_DIR=$BACKUP_DIR
Environment=SUPABASE_DIR=$SUPABASE_DIR
Environment=KEEP_DAYS=14
ExecStart=/usr/bin/env bash $REPO_ROOT/deploy/scripts/backup-db.sh
EOF

sudo tee /etc/systemd/system/career-backup.timer >/dev/null <<'EOF'
[Unit]
Description=커리어 대시보드 DB 백업 (매일)

[Timer]
OnCalendar=*-*-* 04:00:00
RandomizedDelaySec=10m
Persistent=true

[Install]
WantedBy=timers.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now career-backup.timer
echo "설치 완료. 지금 한 번 실행해 보기: sudo systemctl start career-backup && journalctl -u career-backup -n 20"
systemctl list-timers career-backup.timer --no-pager

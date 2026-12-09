#!/usr/bin/env bash
#
# 자체 서버가 이 서비스를 돌릴 준비가 됐는지 점검한다 (아무것도 바꾸지 않음).
#   bash deploy/scripts/server-check.sh
set -uo pipefail

ok()   { printf '  [OK]   %s\n' "$*"; }
warn() { printf '  [주의] %s\n' "$*"; WARN=$((WARN + 1)); }
bad()  { printf '  [문제] %s\n' "$*"; BAD=$((BAD + 1)); }
WARN=0
BAD=0

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
APP_DOMAIN="$(grep -E '^APP_DOMAIN=' "$REPO_ROOT/deploy/.env" 2>/dev/null | cut -d= -f2- || true)"
API_DOMAIN="$(grep -E '^API_DOMAIN=' "$REPO_ROOT/deploy/.env" 2>/dev/null | cut -d= -f2- || true)"
APP_DOMAIN="${APP_DOMAIN:-tupd.site}"
API_DOMAIN="${API_DOMAIN:-api.$APP_DOMAIN}"

echo "== CPU =="
flags="$(grep -m1 '^flags' /proc/cpuinfo 2>/dev/null || true)"
model="$(grep -m1 'model name' /proc/cpuinfo 2>/dev/null | cut -d: -f2- | sed 's/^ //')"
echo "  $model ($(nproc) 스레드)"
has() { case " $flags " in *" $1 "*) return 0 ;; *) return 1 ;; esac; }
if has sse4_2 && has popcnt && has ssse3; then ok "x86-64-v2 지원 (Node·Postgres·Docker 이미지 실행 가능)"; else bad "x86-64-v2(SSE4.2/POPCNT) 미지원: 최신 이미지가 실행되지 않을 수 있습니다"; fi
if has avx2; then ok "AVX2 있음"; else warn "AVX2 없음 (Xeon E5 v1/v2). x86-64-v3 전용 이미지·OS(예: RHEL 10 계열)는 'Illegal instruction'으로 실패합니다. Ubuntu 24.04/Debian 12 권장"; fi

echo "== 메모리·디스크 =="
mem_gb=$(awk '/MemTotal/ {printf "%d", $2/1024/1024}' /proc/meminfo)
[ "$mem_gb" -ge 4 ] && ok "메모리 ${mem_gb}GB" || bad "메모리 ${mem_gb}GB (4GB 이상 권장)"
disk_free=$(df -BG --output=avail / | tail -1 | tr -dc '0-9')
[ "$disk_free" -ge 20 ] && ok "루트 여유 공간 ${disk_free}GB" || warn "루트 여유 공간 ${disk_free}GB (이미지·DB·백업에 20GB 이상 권장)"

echo "== 운영체제 =="
. /etc/os-release 2>/dev/null && echo "  $PRETTY_NAME"
case "${ID:-}" in ubuntu | debian) ok "지원 배포판" ;; *) warn "Ubuntu 24.04 LTS 또는 Debian 12에서 검증했습니다" ;; esac

echo "== Docker =="
if command -v docker >/dev/null; then
  ok "$(docker --version)"
  if docker info >/dev/null 2>&1; then ok "Docker 데몬 실행 중 (현재 사용자 권한 OK)"; else bad "docker info 실패: 데몬이 꺼졌거나 현재 사용자가 docker 그룹이 아닙니다 (sudo usermod -aG docker \$USER 후 다시 로그인)"; fi
  cv="$(docker compose version --short 2>/dev/null || true)"
  if [ -n "$cv" ]; then
    # !override 는 2.24.4 이상
    if printf '%s\n%s\n' "2.24.4" "${cv#v}" | sort -V -C; then ok "Docker Compose $cv"; else bad "Docker Compose $cv (2.24.4 이상 필요: Docker 공식 저장소로 설치)"; fi
  else
    bad "docker compose 플러그인이 없습니다"
  fi
  [ -f /etc/docker/daemon.json ] && grep -q max-size /etc/docker/daemon.json && ok "컨테이너 로그 용량 제한 설정됨" || warn "컨테이너 로그 용량 제한이 없습니다 (docs/self-hosting.md 2절 daemon.json)"
else
  bad "docker가 설치되어 있지 않습니다"
fi

echo "== Git (저장소가 SHA-256 형식) =="
if command -v git >/dev/null; then
  gv="$(git --version | awk '{print $3}')"
  if printf '%s\n%s\n' "2.42.0" "$gv" | sort -V -C; then ok "git $gv"; else warn "git $gv: SHA-256 저장소 복제에 2.42 이상 권장"; fi
  [ "$(git -C "$REPO_ROOT" rev-parse --show-object-format 2>/dev/null)" = "sha256" ] && ok "이 저장소 복제 정상 (sha256)"
else
  bad "git이 없습니다"
fi

echo "== 네트워크 =="
for p in 80 443; do
  if ss -ltnH "sport = :$p" 2>/dev/null | grep -q .; then
    who="$(ss -ltnpH "sport = :$p" 2>/dev/null | head -1)"
    case "$who" in *docker-proxy* | *caddy*) ok "포트 $p: Caddy(도커) 사용 중" ;; *) warn "포트 $p를 다른 프로그램이 쓰고 있습니다: $who" ;; esac
  else
    ok "포트 $p 비어 있음"
  fi
done
if command -v ufw >/dev/null && sudo -n true 2>/dev/null; then
  sudo ufw status | sed 's/^/  /'
else
  warn "방화벽 상태는 sudo ufw status 로 직접 확인하세요 (22·80·443만 허용 권장)"
fi
public_ip="$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)"
[ -n "$public_ip" ] && echo "  이 서버의 공인 IP: $public_ip"
for d in "$APP_DOMAIN" "$API_DOMAIN" "www.$APP_DOMAIN"; do
  ip="$(getent ahostsv4 "$d" 2>/dev/null | awk 'NR==1{print $1}')"
  if [ -z "$ip" ]; then
    bad "DNS: $d 가 아직 어떤 주소도 가리키지 않습니다 (A 레코드 추가)"
  elif [ -n "$public_ip" ] && [ "$ip" != "$public_ip" ]; then
    warn "DNS: $d → $ip (이 서버 공인 IP $public_ip 와 다름. Cloudflare 프록시를 켰다면 정상일 수 있음)"
  else
    ok "DNS: $d → $ip"
  fi
done

echo "== GPU =="
if command -v nvidia-smi >/dev/null; then echo "  $(nvidia-smi --query-gpu=name,memory.total --format=csv,noheader 2>/dev/null)"; fi
echo "  (이 서비스는 GPU를 쓰지 않습니다)"

echo
if [ "$BAD" -gt 0 ]; then echo "결과: 문제 $BAD건, 주의 $WARN건 — 문제를 먼저 해결하세요."; exit 1; fi
echo "결과: 문제 없음 (주의 $WARN건)"

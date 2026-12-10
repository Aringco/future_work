# 자체 서버로 옮기기 (career.tupd.site)

Render(앱 호스팅)와 Supabase 클라우드(로그인·DB)에서 **개인 서버 한 대, 앱 컨테이너 하나**로 옮기는 방법입니다.
Google 로그인은 앱이 직접 처리하고(Auth.js / next-auth v4), 계정 데이터(사용자당 JSON 한 행)는 앱 컨테이너의 **SQLite 파일**에 저장합니다. 별도 DB 서버나 API 주소는 없습니다.

## 0. 구성 한눈에

```
인터넷 ──80/443──▶ 앞단 프록시 (HTTPS 인증서)
                    └─ career.tupd.site ──▶ app (Next.js, Docker)
                                             ├─ /api/auth/*     Google 로그인 (세션: 서명된 쿠키)
                                             ├─ /api/account/*  계정 데이터 ──▶ /app/state/career.db (SQLite, 볼륨)
                                             └─ 나머지 화면·공공데이터 API
```

앞단 프록시는 두 가지 중 하나입니다 (`deploy/.env`의 `PROXY`).

| `PROXY` | 언제 | 하는 일 |
|---|---|---|
| `caddy` | 80·443이 비어 있는 서버 | 이 구성의 Caddy가 인증서를 받고 앱으로 넘긴다 (`deploy/Caddyfile`) |
| `nginx` | 80·443을 이미 다른 nginx 컨테이너가 쓰는 서버 (**지금 서버**) | 그 nginx에 사이트 설정을 얹는다 (7-1절) |

| 위치 (서버) | 내용 |
|---|---|
| 저장소 폴더 (예: `/opt/career-dashboard`) | 이 저장소 (`git clone`) |
| `deploy/.env` | 앱 설정·비밀 값 (git에 안 올라감, 권한 600) |
| Docker 볼륨 `career_app-state` | 계정 데이터 `career.db` (+ `-wal`·`-shm`) |
| `/var/backups/career-dashboard` | 매일 DB 백업 (14일 보관) |

저장소의 관련 파일:

| 파일 | 역할 |
|---|---|
| `Dockerfile`, `.dockerignore` | 앱 이미지 (Next.js standalone, 비루트 사용자, 상태 확인, `/app/state`) |
| `deploy/docker-compose.yml`, `deploy/Caddyfile` | 앱 + Caddy |
| `deploy/docker-compose.nginx.yml`, `deploy/nginx/career.conf` | `PROXY=nginx`: Caddy 없이 앱을 앞단 nginx 네트워크에 붙임, 그 nginx용 사이트 설정 |
| `deploy/scripts/nginx-edge.sh` | `PROXY=nginx`: 인증서 발급·갱신, 사이트 설정 반영 (`nginx -t` 통과할 때만) |
| `deploy/scripts/server-check.sh` | 서버 점검 (CPU·Docker·DNS·포트) |
| `deploy/scripts/deploy-app.sh` | 앱 배포·업데이트 |
| `deploy/scripts/backup-db.sh`, `restore-db.sh`, `install-backup-timer.sh`, `db-tool.mjs` | 백업·복원·매일 백업 |
| `deploy/scripts/migrate-from-cloud.sh` | Supabase 클라우드 → 이 서버로 사용자 데이터 옮기기 |

## 1. 미리 정할 것

- **서버 OS**: Ubuntu 24.04 LTS 서버판을 권장합니다. Xeon E5-2667(v1/v2)은 AVX2가 없어서 x86-64-v3 전용 OS(예: RHEL 10 계열)나 이미지는 "Illegal instruction"으로 실패합니다.
- **사양**: 앱 컨테이너 하나라 메모리 1GB 안팎이면 충분합니다. 디스크는 이미지·빌드 캐시로 10GB 이상 비워 두세요.
- **도메인**: `career.tupd.site` 하나. `deploy/.env`의 `APP_DOMAIN`으로 정합니다. 예전 구성에서 쓰던 `api.career.tupd.site`는 더 쓰지 않습니다(DNS 레코드를 지워도 됩니다).

## 2. 서버 준비 (한 번)

```bash
sudo timedatectl set-timezone Asia/Seoul
sudo apt update && sudo apt -y upgrade
sudo apt -y install git openssl curl ca-certificates ufw fail2ban unattended-upgrades

# Docker (공식 저장소)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER     # 적용하려면 로그아웃 후 다시 로그인

# 컨테이너 로그 용량 제한 (개인정보처리방침: 로그는 용량 기준으로 자동 삭제)
echo '{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "5" } }' | sudo tee /etc/docker/daemon.json
sudo systemctl restart docker

# 방화벽: SSH·HTTP·HTTPS만
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw allow 443/udp
sudo ufw enable
```

- SSH는 **키 로그인만** 허용하세요 (`/etc/ssh/sshd_config`: `PasswordAuthentication no`, `PermitRootLogin no`).
- 앱 컨테이너는 포트를 서버 밖으로 열지 않습니다. 인터넷에 열리는 것은 앞단 프록시의 80·443뿐입니다.

## 3. 도메인·공유기

1. **DNS**: `career` (career.tupd.site) A 레코드 → 서버 공인 IP.
2. **공유기 포트 포워딩**: 외부 80·443(TCP, 443은 UDP도) → 서버 내부 IP의 같은 포트.
3. 통신사가 80번을 막아 인증서 발급이 안 되면 Cloudflare Tunnel 같은 방법을 써야 합니다.

## 4. Google 로그인 설정

Google Cloud Console → **API 및 서비스 → 사용자 인증 정보 → OAuth 클라이언트(웹)** (기존 클라이언트를 그대로 써도 됩니다). 전환이 끝날 때까지 **예전 값은 지우지 말고 추가만** 하세요.

| 항목 | 값 |
|---|---|
| 승인된 JavaScript 원본 (추가) | `https://career.tupd.site` |
| 승인된 리디렉션 URI (추가) | `https://career.tupd.site/api/auth/callback/google` |
| 브랜딩: 애플리케이션 홈페이지 | `https://career.tupd.site` |
| 브랜딩: 개인정보처리방침 | `https://career.tupd.site/privacy` |
| 브랜딩: 서비스 약관 | `https://career.tupd.site/terms` |
| 브랜딩: 승인된 도메인 (추가) | `tupd.site` |

- 리디렉션 URI는 이제 **앱 주소**입니다 (예전: `api.career.tupd.site/auth/v1/callback`).
- 승인된 도메인은 등록한 도메인(`tupd.site`)만 넣습니다. JavaScript 원본과 리디렉션 URI는 전체 주소여야 합니다.

클라이언트 ID와 보안 비밀번호를 `deploy/.env`의 `AUTH_GOOGLE_ID`·`AUTH_GOOGLE_SECRET`에 넣습니다(7절).

## 5. 코드 받기·서버 점검

```bash
git clone https://github.com/Aringco/future_work.git /opt/career-dashboard   # 위치는 자유
cd /opt/career-dashboard
cp deploy/.env.example deploy/.env && chmod 600 deploy/.env
bash deploy/scripts/server-check.sh
```

- 저장소는 **SHA-256 형식**입니다. Ubuntu 24.04의 git(2.43)은 그대로 됩니다.
- `server-check.sh`의 **[문제]** 항목을 먼저 해결하세요. `PROXY=nginx`면 80·443 사용 중은 정상으로 나옵니다.

## 6. (예전 구성) Supabase

이 구성은 Supabase를 쓰지 않습니다. 예전에 띄운 자체 호스팅 Supabase가 있으면 데이터를 옮긴 뒤(8절) `cd /opt/supabase && docker compose down`으로 내리면 됩니다.

## 7. 앱 배포

```bash
nano deploy/.env     # 아래 값을 채운다 (권한 600 유지)
bash deploy/scripts/deploy-app.sh
```

| `deploy/.env` | 값 |
|---|---|
| `APP_DOMAIN` | `career.tupd.site` |
| `PROXY` | `caddy` 또는 `nginx` (0절) |
| `DATA_GO_KR_SERVICE_KEY` | 공공데이터포털 일반 인증키(Decoding) |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | 4절의 OAuth 클라이언트. 비우면 로그인 없이(이 브라우저 저장만) 동작 |
| `NEXTAUTH_SECRET` | 비워 두면 `deploy-app.sh`가 처음 한 번 만든다. 바꾸면 모두 로그아웃된다 |
| `CONTACT_EMAIL` | 이용약관·개인정보처리방침에 보일 운영자 이메일 |
| `LEGAL_EFFECTIVE_DATE` | 자체 서버로 옮기는 날 (예: `2026년 12월 20일`). 약관 시행일로 표시 |

- `deploy-app.sh`는 최신 코드 받기 → 이미지 빌드 → 교체 → 상태 확인까지 합니다. `--no-pull`이면 지금 코드 그대로 배포합니다.
- 로그인 메뉴 표시 여부(`NEXT_PUBLIC_AUTH_ENABLED`)는 빌드 때 정해집니다. Google 값을 넣거나 지운 뒤에는 `deploy-app.sh`를 다시 실행하세요.
- 확인: `npm run check:deploy -- https://career.tupd.site`.

### 7-1. 80·443을 이미 다른 nginx 컨테이너가 쓰는 서버 (`PROXY=nginx`)

지금 서버(`homeserver`)는 카드배틀 컨테이너(`card-battle`, nginx)가 80·443을 쓰고 tupd.site·test.tupd.site를 맡습니다. 이때는 Caddy를 띄우지 않고 그 nginx에 커리어 사이트를 얹습니다.

```
인터넷 ──80/443──▶ card-battle (nginx, Docker 네트워크 tupd)
                    ├─ tupd.site · test.tupd.site ──▶ 카드배틀 (그대로)
                    └─ career.tupd.site           ──▶ career-app:3000
```

- `deploy-app.sh`가 `deploy/docker-compose.nginx.yml`을 덧붙여 앱을 `tupd` 네트워크에 `career-app` 이름으로 붙이고, 끝에 `nginx-edge.sh`를 부릅니다.
- `nginx-edge.sh`는 인증서(`career.tupd.site`, 카드배틀 인증서와 따로)를 받고 `deploy/nginx/career.conf`를 그 nginx에 넣습니다. `nginx -t`를 통과할 때만 reload하므로 실패해도 tupd.site는 그대로입니다. 앱이 꺼져 있어도 nginx는 뜨고 커리어 주소만 502가 됩니다.
- 사이트 설정은 `~/card-battle/nginx-extra/career.conf`(호스트)에 항상 써 둡니다. 카드배틀 `promote.sh`가 이 폴더를 `/etc/nginx/extra`로 붙이고 `gen-nginx-conf`가 include하므로, 운영 컨테이너를 새로 만들어도 커리어 주소가 그대로 살아 있습니다. (그 폴더가 아직 붙지 않은 옛 컨테이너에는 컨테이너 안 `/etc/nginx/conf.d`에도 넣습니다.)
- **인증서 갱신**은 매일 cron으로 돌립니다 (만료 30일 전부터만 실제로 갱신). 저장소 경로를 실제 위치로 바꿔 넣으세요:
  ```bash
  ( crontab -l; echo "17 4 * * * cd /home/ch_user/workspace/projects/future_work && bash deploy/scripts/nginx-edge.sh >> /home/ch_user/career-nginx-edge.log 2>&1" ) | crontab -
  ```

## 8. 데이터 옮기기 (Supabase 클라우드 → 이 서버)

새 구성의 사용자 ID는 **Google 계정 고유 ID**(`google:<sub>`)입니다. 클라우드의 Supabase 사용자 ID와 다르므로 Google 계정을 기준으로 이어 붙입니다. 로그인 상태는 옮겨지지 않으므로 모두 **한 번 다시 로그인**해야 합니다.

**방법 A — DB에서 옮기기**

```bash
bash deploy/scripts/migrate-from-cloud.sh            # 이미 새 주소에 데이터가 있는 사용자는 건너뜀
# Supabase 대시보드 → 프로젝트 → Connect → Session pooler 주소를 붙여 넣는다 (입력이 보이지 않음)
```

클라우드의 `public.user_data`를 `auth.identities`(provider `google`)의 `provider_id`(= Google 계정 고유 ID)와 이어 받아 넣습니다. 받은 파일은 `/var/backups/career-dashboard/cloud-app-data-*.json.gz`에 14일 남습니다. 넣기 전에 지금 DB를 백업합니다.

> 새 주소에 먼저 로그인해 데이터가 생긴 사용자는 건너뜁니다(덮어쓰려면 `--force`). 먼저 로그인했더라도 계정이 따로 생기지는 않으므로, 옮긴 뒤 각자 예전 데이터를 JSON 가져오기로 합칠 수도 있습니다.

**방법 B — 사용자가 직접 (사용자가 몇 명이면 가장 간단)**

예전 주소의 내 공간 → 데이터 관리 → **JSON 내보내기**, 새 주소에서 같은 Google 계정으로 로그인 → **JSON 가져오기(합치기)**.

> 로그인하지 않고 쓰던 사람의 데이터는 그 브라우저의 예전 주소(`onrender.com`)에만 있습니다. 주소가 바뀌면 브라우저 저장소가 따로라서 방법 B로 옮겨야 합니다.

## 9. 전환 순서와 되돌리기

1. **7일 전 알림**: 개인정보처리방침은 "내용이 바뀌면 시행 7일 전부터 알린다"고 약속합니다. 이번 이전으로 수탁자(Supabase·Render)와 국외 이전 내용이 바뀌므로, 지금 사이트에서 이전 날짜와 바뀌는 내용을 먼저 알리고 `LEGAL_EFFECTIVE_DATE`를 그 알림으로부터 **7일 이상 뒤**로 정합니다.
2. 자체 서버에서 7절까지 끝내고 `https://career.tupd.site`의 화면·담기·로그인을 확인합니다.
3. 8절로 데이터를 옮긴 뒤, 평소 계정으로 로그인해 일정·계획이 그대로 보이는지 확인합니다.
4. 사용자에게 새 주소를 알립니다. 그 뒤에는 예전 주소에서 고치지 않도록 안내하세요 (예전 주소에서 바뀐 데이터는 옮겨지지 않습니다).
5. **1주일 정도 Render와 Supabase 클라우드를 그대로 둡니다** (되돌릴 길).
6. 안정되면 Render 서비스 삭제, Supabase 클라우드 프로젝트 삭제, Google OAuth의 예전 원본·리디렉션 URI 제거, `api.career` DNS 레코드 삭제.

## 10. 백업·복원

```bash
bash deploy/scripts/install-backup-timer.sh       # 매일 04시 백업 (systemd 타이머, sudo 필요)
sudo systemctl start career-backup && journalctl -u career-backup -n 20   # 지금 한 번 실행·확인
```

- 백업은 `career-db-*.db.gz`(SQLite DB 전체, 쓰는 중에도 안전한 `VACUUM INTO`) 하나이고 14일 보관합니다.
- **서버 밖으로도 복사하세요.** 예: `rsync -a <서버>:/var/backups/career-dashboard/ <내 PC 폴더>/`.
- **복원**: `bash deploy/scripts/restore-db.sh /var/backups/career-dashboard/career-db-YYYYMMDD-HHMMSS.db.gz` — 지금 상태를 먼저 백업한 뒤, 백업에 있는 사용자의 행을 되살립니다.
- **새 서버로 이전**: 새 서버에 7절까지 하고 `restore-db.sh`로 백업을 넣습니다. `NEXTAUTH_SECRET`은 옮기지 않아도 됩니다(모두 한 번 다시 로그인).
- 회원 탈퇴 요청: `docker exec -i career-app-1 node --input-type=module - count < deploy/scripts/db-tool.mjs`로 확인하고, 그 사용자의 행은 본인이 내 공간 → 계정 데이터 초기화로 지울 수 있습니다. 로그인 정보는 서버에 따로 저장하지 않습니다.

## 11. 운영

| 할 일 | 명령 (서버, 저장소 폴더) |
|---|---|
| 앱 업데이트 (git push 후) | `bash deploy/scripts/deploy-app.sh` |
| 앱 로그 | `docker compose -p career logs -f app` |
| 인증서·사이트 설정 다시 반영 (`PROXY=nginx`) | `bash deploy/scripts/nginx-edge.sh` |
| 계정 수 | `docker exec -i career-app-1 node --input-type=module - count < deploy/scripts/db-tool.mjs` |
| 서버 재부팅 후 | 컨테이너가 `restart: unless-stopped`라 자동으로 다시 켜집니다 |

## 12. 문제 해결

| 증상 | 확인할 것 |
|---|---|
| 컨테이너가 `Illegal instruction`으로 꺼짐 | CPU가 이미지에 맞지 않음. `server-check.sh`의 CPU 항목 |
| HTTPS 인증서가 안 나옴 | DNS가 서버 IP를 가리키는지, 80·443 포워딩, 통신사 80 차단 (`nginx-edge.sh` 출력 또는 Caddy 로그) |
| `career.tupd.site`가 502 | 앱이 꺼져 있거나 시작 중: `docker compose -p career ps`, `… logs app` |
| 로그인 후 `redirect_uri_mismatch` | Google 클라이언트의 리디렉션 URI에 `https://career.tupd.site/api/auth/callback/google`이 정확히 있는지 |
| 로그인 메뉴가 안 보임 | `deploy/.env`의 `AUTH_GOOGLE_ID`·`AUTH_GOOGLE_SECRET`을 채운 뒤 `deploy-app.sh`로 다시 빌드 |
| 로그인은 되는데 저장이 안 됨 | `… logs app`, 볼륨 `/app/state` 쓰기 권한 (`docker exec career-app-1 ls -la /app/state`) |

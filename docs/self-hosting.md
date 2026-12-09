# 자체 서버로 옮기기 (career.tupd.site)

Render(앱 호스팅)와 Supabase 클라우드(로그인·DB)에서 **개인 서버 한 대**로 옮기는 방법입니다.
앱 코드는 그대로이고, Supabase를 공식 Docker 구성으로 서버에 직접 띄웁니다. 그래서 Google 로그인·데이터 동기화·행 단위 보안(RLS)이 지금과 똑같이 동작하고, 사용자 ID도 그대로 옮겨집니다.

## 0. 구성 한눈에

```
인터넷 ──443──▶ Caddy (HTTPS 인증서 자동)
                ├─ career.tupd.site      ──▶ app (Next.js, Docker)
                └─ api.career.tupd.site  ──▶ Supabase API 게이트웨이 ──▶ auth(Google 로그인) · rest(데이터)
                     (/auth/v1, /rest/v1만 공개. 관리 화면 Studio는 SSH 터널로만)
                                                   └─ Postgres (서버 디스크, 매일 백업)
```

| 위치 (서버) | 내용 |
|---|---|
| `/opt/career-dashboard` | 이 저장소 (`git clone`) |
| `/opt/career-dashboard/deploy/.env` | 앱 설정·공공데이터 키 (git에 안 올라감, 권한 600) |
| `/opt/supabase` | 공식 Supabase docker 구성 (`self-hosted/v0.8.6` 고정) |
| `/opt/supabase/.env` | Supabase 비밀 값 (JWT·DB 비밀번호·Google 보안 비밀번호, 권한 600) |
| `/var/backups/career-dashboard` | 매일 DB 백업 (14일 보관) |

저장소의 관련 파일:

| 파일 | 역할 |
|---|---|
| `Dockerfile`, `.dockerignore` | 앱 이미지 (Next.js standalone, 비루트 사용자, 상태 확인) |
| `deploy/docker-compose.yml`, `deploy/Caddyfile` | 앱 + Caddy |
| `deploy/supabase/install.sh` | Supabase 받기·비밀 값 생성·도메인/Google 설정·실행·앱 테이블 생성 |
| `deploy/supabase/docker-compose.career.yml` | 공식 구성 위에 얹는 설정 (Google 로그인, 포트를 서버 안에서만) |
| `deploy/scripts/server-check.sh` | 서버 점검 (CPU·Docker·DNS·포트) |
| `deploy/scripts/deploy-app.sh` | 앱 배포·업데이트 (Render 자동 배포 대신) |
| `deploy/scripts/backup-db.sh`, `restore-db.sh`, `install-backup-timer.sh` | 백업·복원·매일 백업 |
| `deploy/scripts/migrate-from-cloud.sh` | Supabase 클라우드 → 자체 서버 데이터 옮기기 |

> 이 구성은 Windows PC의 Docker에서 실제로 띄워 확인했습니다: 앱 컨테이너 화면 테스트 101/101, API 점검 9/9, Supabase 설치 스크립트, Google 로그인 시작(콜백 주소), RLS(본인 행만·남의 행 거부·1MB 제한·동시 수정 감지), 백업→삭제→복원, Caddy 경로 차단.

## 1. 미리 정할 것

- **서버 OS**: Ubuntu 24.04 LTS 서버판을 권장합니다. Xeon E5-2667(v1/v2)은 AVX2가 없어서 x86-64-v3 전용 OS(예: RHEL 10 계열)나 이미지는 "Illegal instruction"으로 실패합니다. Ubuntu 24.04·Debian 12는 문제없습니다.
- **GPU**: 이 서비스는 GPU를 쓰지 않습니다. NVIDIA 드라이버·툴킷은 설치하지 않아도 됩니다.
- **사양**: 64GB RAM이면 Supabase 전체(약 3~4GB 사용)와 앱을 여유 있게 돌립니다. 디스크는 이미지·DB·백업으로 20GB 이상 비워 두세요.
- **도메인**: `career.tupd.site`(앱), `api.career.tupd.site`(로그인·DB API). `deploy/.env`의 `APP_DOMAIN`·`API_DOMAIN`으로 정하며, 다른 이름을 쓰면 이 문서의 주소도 그 이름으로 바꿔 읽으세요. www 주소는 쓰지 않습니다(필요하면 `deploy/Caddyfile` 맨 위 주석 참고).

## 2. 서버 준비 (한 번)

```bash
# 시간대·기본 패키지
sudo timedatectl set-timezone Asia/Seoul
sudo apt update && sudo apt -y upgrade
sudo apt -y install git openssl curl ca-certificates ufw fail2ban unattended-upgrades

# Docker (공식 저장소: docker compose 2.24.4 이상이 필요)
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
- Docker가 연 포트는 ufw 규칙을 우회합니다. 그래서 이 구성은 Supabase의 포트(8000·5432·6543)를 처음부터 `127.0.0.1`에만 엽니다. 인터넷에 열리는 것은 Caddy의 80·443뿐입니다.

## 3. 도메인·공유기

1. **DNS** (tupd.site의 DNS 관리 화면): 두 레코드 모두 서버의 공인 IP로.

   | 유형 | 이름 | 값 |
   |---|---|---|
   | A | `career` (career.tupd.site) | 서버 공인 IP |
   | A | `api.career` (api.career.tupd.site) | 서버 공인 IP |

   공인 IP가 바뀌는 회선(일반 가정용)이면 DDNS를 쓰거나, 도메인 관리 업체의 API로 IP를 자동 갱신해야 합니다.
2. **공유기 포트 포워딩**: 외부 80·443(TCP, 443은 UDP도) → 서버 내부 IP의 같은 포트. 서버 내부 IP는 공유기에서 고정 할당하세요.
3. 통신사가 80번을 막아 인증서 발급이 안 되면 **Cloudflare Tunnel**을 쓰는 방법이 있습니다(포트 포워딩 없이, 집 IP도 숨겨짐). 이 경우 Caddy 대신 cloudflared가 HTTPS를 맡으므로 문의 주세요.

## 4. Google 로그인 설정 바꾸기

Google Cloud Console → **API 및 서비스 → 사용자 인증 정보 → 기존 OAuth 클라이언트(웹)** 를 엽니다. 전환이 끝날 때까지 **예전 값은 지우지 말고 추가만** 하세요.

| 항목 | 값 |
|---|---|
| 승인된 JavaScript 원본 (추가) | `https://career.tupd.site` |
| 승인된 리디렉션 URI (추가) | `https://api.career.tupd.site/auth/v1/callback` |
| 브랜딩: 애플리케이션 홈페이지 | `https://career.tupd.site` |
| 브랜딩: 개인정보처리방침 | `https://career.tupd.site/privacy` |
| 브랜딩: 서비스 약관 | `https://career.tupd.site/terms` |
| 브랜딩: 승인된 도메인 (추가) | `tupd.site` |

- **승인된 도메인은 하위 도메인이 아니라 등록한 도메인(`tupd.site`)만** 넣습니다. `career.tupd.site`·`api.career.tupd.site` 같은 하위 도메인은 자동으로 포함됩니다. 반면 JavaScript 원본과 리디렉션 URI는 하위 도메인까지 정확한 전체 주소여야 합니다.
- 리디렉션 URI는 앱 주소가 아니라 **로그인 서버 주소**(`api.career.tupd.site`)입니다.
- 브랜딩을 바꾸면 Google이 `tupd.site` 소유 확인(Google Search Console에서 DNS TXT 레코드 추가)을 요구할 수 있습니다.

클라이언트 ID와 보안 비밀번호는 다음 단계에서 설치 스크립트가 물어봅니다. 보안 비밀번호를 잃어버렸으면 같은 클라이언트에 새 비밀번호를 추가하세요.

## 5. 코드 받기·서버 점검

```bash
sudo mkdir -p /opt/career-dashboard /opt/supabase && sudo chown $USER /opt/career-dashboard /opt/supabase
git clone https://github.com/Aringco/future_work.git /opt/career-dashboard
cd /opt/career-dashboard
bash deploy/scripts/server-check.sh
```

- 저장소는 **SHA-256 형식**입니다. Ubuntu 24.04의 git(2.43)은 그대로 됩니다. 비공개 저장소면 GitHub 개인 접근 토큰이나 배포 키(읽기 전용)를 쓰세요.
- `server-check.sh`가 CPU(x86-64-v2·AVX2), 메모리·디스크, Docker·Compose 버전, git, 80·443 포트, DNS가 이 서버를 가리키는지 확인합니다. **[문제]** 항목을 먼저 해결하세요. DNS가 아직 전파되지 않았으면 그 항목만 나중에 다시 확인하면 됩니다.

## 6. Supabase 설치 (로그인 + DB)

```bash
cd /opt/career-dashboard
bash deploy/supabase/install.sh
```

- Google OAuth **클라이언트 ID**와 **보안 비밀번호**를 물어봅니다(보안 비밀번호는 입력이 보이지 않음).
- 공식 Supabase 구성(`self-hosted/v0.8.6`)을 `/opt/supabase`에 받고, 비밀 값(JWT·DB 비밀번호·대시보드 비밀번호 등)을 **새로 만들어** `/opt/supabase/.env`에 씁니다. 화면에는 출력하지 않습니다.
- 이메일·전화·익명 가입은 끄고 Google 로그인만 켭니다. 로그인 후 돌아올 주소는 `https://career.tupd.site/**`입니다.
- 이 앱의 테이블(`user_data`)과 보안 정책(RLS)을 만들고, 앱 설정(`deploy/.env`)에 Supabase 주소와 공개 키를 채웁니다.
- 여러 번 실행해도 안전합니다. 이미 만든 비밀 값은 바꾸지 않습니다.

> **`/opt/supabase/.env`를 서버 밖에도 안전하게 보관하세요** (암호 관리자, 암호화한 USB 등). 이 파일을 잃으면 백업한 DB를 살려도 로그인 키가 맞지 않습니다. 매일 백업에도 사본이 들어가지만 같은 디스크에 있습니다.

### 관리 화면(Studio)

인터넷에는 열지 않습니다. 내 PC에서 SSH 터널로 엽니다.

```bash
ssh -L 8000:127.0.0.1:8000 <사용자>@<서버>
# 브라우저: http://localhost:8000  (아이디 supabase, 비밀번호는 /opt/supabase/.env의 DASHBOARD_PASSWORD)
```

회원 탈퇴 요청이 오면 Studio → **Authentication → Users**에서 그 사용자를 지웁니다(데이터 행도 함께 지워짐).

## 7. 앱 배포

```bash
cd /opt/career-dashboard
nano deploy/.env     # 아래 세 값을 채운다 (권한 600 유지)
bash deploy/scripts/deploy-app.sh
```

| `deploy/.env` | 값 |
|---|---|
| `DATA_GO_KR_SERVICE_KEY` | 공공데이터포털 일반 인증키(Decoding). 지금 Render에 넣은 값과 같음 |
| `CONTACT_EMAIL` | 이용약관·개인정보처리방침에 보일 운영자 이메일 |
| `LEGAL_EFFECTIVE_DATE` | 자체 서버로 옮기는 날 (예: `2026년 12월 20일`). 약관 시행일로 표시 |

- `deploy-app.sh`는 최신 코드 받기 → 이미지 빌드 → 교체 → 상태 확인까지 합니다. 처음 실행하면 Caddy가 Let's Encrypt 인증서를 받습니다(DNS·포트 포워딩이 맞아야 함).
- 자체 서버 빌드는 개인정보처리방침이 **자체 서버 운영 내용**(데이터는 운영자의 국내 서버, 국외 이전은 Google 로그인만)으로 바뀝니다. Render 빌드는 지금 내용 그대로입니다.
- 확인: 개발 PC에서 `npm run check:deploy -- https://career.tupd.site` (9개 항목 모두 ✅면 정상).

## 8. 데이터 옮기기

사용자 ID가 그대로 옮겨지면, 같은 Google 계정으로 다시 로그인했을 때 자기 일정·계획·발자취가 그대로 보입니다. 로그인 상태(세션)는 옮겨지지 않으므로 모두 **한 번 다시 로그인**해야 합니다.

> ⚠️ **옮기기 전에는 클라우드에도 있는 Google 계정으로 새 주소에 로그인하지 마세요.** 먼저 로그인하면 새 ID로 계정이 하나 더 생겨, 옮긴 데이터와 이어지지 않습니다. 시험 삼아 로그인해 봐야 한다면 클라우드에 없는 Google 계정을 쓰거나, 옮기기 전에 Studio → Authentication → Users에서 그 사용자를 지우세요. 스크립트도 자체 서버에 사용자가 있으면 멈춥니다(겹치는 계정이 없다고 확실할 때만 `--force`).

**방법 A — DB에서 옮기기 (권장)**

```bash
bash deploy/scripts/migrate-from-cloud.sh
# Supabase 대시보드 → 프로젝트 → Connect → Session pooler 주소를 붙여 넣는다 (입력이 보이지 않음)
# postgresql://postgres.<project-ref>:<DB 비밀번호>@aws-0-<region>.pooler.supabase.com:5432/postgres
```

`auth.users`·`auth.identities`·`public.user_data`만 옮깁니다. 받은 파일은 `/var/backups/career-dashboard/cloud-app-data-*.sql.gz`에 남습니다.

**방법 B — 사용자가 직접 (사용자가 몇 명이면 가장 간단)**

예전 주소의 내 공간 → 데이터 관리 → **JSON 내보내기**, 새 주소에서 같은 Google 계정으로 로그인 → **JSON 가져오기(합치기)**. 일정·계획·발자취 기록·화면 설정까지 모두 옮겨집니다.

> 로그인하지 않고 쓰던 사람의 데이터는 그 브라우저의 예전 주소(`onrender.com`)에만 있습니다. 주소가 바뀌면 브라우저 저장소가 따로라서 자동으로 넘어오지 않으므로 방법 B로 옮겨야 합니다.

## 9. 전환 순서와 되돌리기

1. **7일 전 알림**: 지금 개인정보처리방침은 "내용이 바뀌면 시행 7일 전부터 알린다"고 약속합니다. 이번 이전으로 수탁자(Supabase·Render)와 국외 이전 내용이 바뀌므로, 지금 사이트(Render)에서 이전 날짜와 바뀌는 내용을 먼저 알리고, `deploy/.env`의 `LEGAL_EFFECTIVE_DATE`를 그 알림으로부터 **7일 이상 뒤**로 정합니다.
2. 자체 서버에서 6·7절까지 끝내고, **클라우드에 없는 Google 계정**(또는 로그인 없이)으로 `https://career.tupd.site`의 화면·담기·로그인을 확인합니다.
3. 8절로 데이터를 옮긴 뒤, 평소 계정으로 로그인해 일정·계획이 그대로 보이는지 확인합니다.
4. 사용자에게 새 주소를 알립니다. (Render 주소는 그대로 두면 계속 Supabase 클라우드를 씁니다. 그 사이 클라우드에서 바뀐 데이터는 옮겨지지 않으므로, 알린 뒤에는 예전 주소에서 고치지 않도록 안내하세요)
5. **1주일 정도 Render와 Supabase 클라우드를 그대로 둡니다** (되돌릴 길). 문제가 생기면 사용자에게 예전 주소를 다시 안내하면 됩니다.
6. 안정되면 Render 서비스 삭제, Supabase 클라우드 프로젝트의 데이터 삭제(또는 프로젝트 삭제), Google OAuth의 예전 원본·리디렉션 URI·승인된 도메인 제거.

## 10. 백업·복원

```bash
bash deploy/scripts/install-backup-timer.sh       # 매일 04시 백업 (systemd 타이머)
sudo systemctl start career-backup && journalctl -u career-backup -n 20   # 지금 한 번 실행·확인
```

매번 세 파일이 생깁니다 (14일 보관):

| 파일 | 내용 |
|---|---|
| `db-*.dump` | DB 전체 (pg_dump custom 형식) |
| `app-data-*.sql.gz` | 로그인 사용자 + 사용자 데이터만 (작고 읽을 수 있는 SQL) |
| `supabase-env-*.env` | 비밀 값 사본 (바뀌었을 때만) |

- **서버 밖으로도 복사하세요.** 같은 디스크의 백업은 디스크 고장에 함께 사라집니다. 예: `rsync -a <서버>:/var/backups/career-dashboard/ <내 PC 폴더>/` 를 주기적으로.
- **복원** (같은 서버, 사용자 데이터): `bash deploy/scripts/restore-db.sh /var/backups/career-dashboard/app-data-YYYYMMDD-HHMMSS.sql.gz` — 먼저 지금 상태를 백업한 뒤 덮어씁니다.
- **새 서버로 통째 이전**: 새 서버에 6절까지 하되 `/opt/supabase/.env`를 **예전 서버의 사본으로 바꾼 뒤** `cd /opt/supabase && docker compose up -d`, 이어서 `restore-db.sh`로 `app-data` 파일을 넣습니다.

## 11. 운영

| 할 일 | 명령 (서버, `/opt/career-dashboard`) |
|---|---|
| 앱 업데이트 (git push 후) | `bash deploy/scripts/deploy-app.sh` |
| 앱 로그 | `docker compose -f deploy/docker-compose.yml --env-file deploy/.env logs -f app` |
| Caddy(인증서) 로그 | `… logs -f caddy` |
| Supabase 상태·로그 | `cd /opt/supabase && docker compose ps` · `docker compose logs -f auth rest db` |
| 앱 테이블 다시 적용 | `bash deploy/supabase/apply-migrations.sh` |
| Supabase 업데이트 | 백업 → `cd /opt/supabase && sh update.sh --dry-run && sh update.sh && docker compose pull && docker compose up -d` (공식 안내: supabase.com/docs/guides/self-hosting/updating) |
| 서버 재부팅 후 | 모든 컨테이너가 `restart: unless-stopped`라 자동으로 다시 켜집니다 |

- 자동 배포는 없습니다. 코드를 push한 뒤 서버에서 `deploy-app.sh`를 실행하세요(Render의 Manual Deploy와 같은 역할).
- 쓰지 않는 Supabase 기능(실시간·저장소·Edge Functions·이미지 변환)도 함께 켜져 있습니다. 메모리가 넉넉해 그대로 두어도 되고, 밖에는 열리지 않습니다.

## 12. 문제 해결

| 증상 | 확인할 것 |
|---|---|
| 컨테이너가 `Illegal instruction`으로 꺼짐 | CPU가 이미지에 맞지 않음. `server-check.sh`의 CPU 항목, OS를 Ubuntu 24.04로 |
| HTTPS 인증서가 안 나옴 | DNS가 서버 IP를 가리키는지, 공유기 80·443 포워딩, 통신사 80 차단 여부 (`… logs caddy`) |
| `career.tupd.site`가 502 | 앱이 아직 시작 중이거나 오류: `… ps`, `… logs app` |
| 로그인 후 `redirect_uri_mismatch` | Google 클라이언트의 리디렉션 URI에 `https://api.career.tupd.site/auth/v1/callback`이 정확히 있는지 |
| 로그인 후 앱으로 안 돌아옴 | `/opt/supabase/.env`의 `SITE_URL`·`ADDITIONAL_REDIRECT_URLS`가 `https://career.tupd.site`인지 → `cd /opt/supabase && docker compose up -d auth` |
| 로그인은 되는데 저장이 안 됨 | `bash deploy/supabase/apply-migrations.sh`로 테이블·정책 확인, `docker compose logs rest` |
| 앱의 공개 키를 바꿨는데 그대로 | `NEXT_PUBLIC_*`는 빌드 때 들어갑니다. `deploy-app.sh --no-pull`로 다시 빌드 |

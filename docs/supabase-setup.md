# Google 로그인·계정 동기화 설정 (Supabase)

> 이 문서는 **Supabase 클라우드 + Render** 구성입니다. 자체 서버(career.tupd.site)로 옮길 때는 [`self-hosting.md`](self-hosting.md)를 보세요.

로그인하면 달력·연간 계획·관심 종목·내 발자취 기록·내 공간 화면 설정이 Supabase(Postgres)에 저장되어 여러 기기에서 같은 내용을 봅니다.
아래 설정을 하지 않으면 로그인 메뉴가 보이지 않고, **내 공간에 담기 →**가 브라우저 localStorage에 바로 저장합니다.

준비물: Supabase 계정, Google Cloud 계정, 앱 주소 (로컬 `http://localhost:3000`, 배포 `https://<서비스>.onrender.com`)

## 흐름 한눈에

```
브라우저 ──(Google로 로그인)──▶ Google ──▶ Supabase /auth/v1/callback ──▶ 앱 주소로 복귀 (?code=…)
                                                                         └ 앱이 code를 세션으로 교환 (PKCE)
앱 ──(공개 키 + 로그인 토큰)──▶ Supabase DB user_data 테이블 (RLS: 본인 행만)
```

Google에 등록하는 리디렉션 주소는 **앱 주소가 아니라 Supabase 주소**입니다. 앱 주소는 Supabase의 Redirect URLs에 등록합니다.

## 1. Supabase 프로젝트

1. <https://supabase.com/dashboard>에서 **New project**를 만듭니다. Region은 `Northeast Asia (Seoul)`을 권장합니다.
2. **SQL Editor**에 [`supabase/migrations/20261209000000_user_data.sql`](../supabase/migrations/20261209000000_user_data.sql) 내용을 붙여 넣고 **Run**을 누릅니다.
   - `user_data` 테이블(사용자당 1행, JSON), 행 수준 보안(RLS) 정책, 1MB 크기 제한이 만들어집니다.
3. **Project Settings → API Keys**에서 두 값을 복사해 둡니다.
   - Project URL: `https://<project-ref>.supabase.co`
   - **Publishable key** (`sb_publishable_…`). 예전 프로젝트라면 `anon` 키도 됩니다.
   - `secret`/`service_role` 키는 이 앱에 쓰지 않습니다. 절대 `NEXT_PUBLIC_` 변수에 넣지 마세요.

## 2. Google OAuth 클라이언트

Google Cloud Console(<https://console.cloud.google.com>) → 프로젝트 선택(없으면 생성) → **Google Auth Platform**(API 및 서비스 → OAuth 동의 화면).

1. **브랜딩**: 앱 이름(예: 커리어 대시보드), 사용자 지원 이메일, 개발자 연락처를 입력합니다.
2. **대상**: 사용자 유형 **외부**. 게시 상태는 둘 중 하나를 고릅니다.
   - **테스트** (나만 또는 몇 명만): **테스트 사용자**에 로그인할 Google 계정을 추가합니다. 등록한 계정(최대 100개)만 로그인할 수 있습니다.
   - **프로덕션** (누구나 가입): **앱 게시**를 누릅니다. 테스트 사용자를 넣을 필요가 없습니다. 게시하려면 브랜딩 페이지를 먼저 채워야 합니다(아래 2-1).
   - 이메일·이름·프로필 사진(기본 범위)만 쓰므로 어느 쪽이든 Google 앱 심사는 필요 없습니다. 앱 로고는 올리지 않습니다(올리면 심사 대상).
3. **클라이언트 → 클라이언트 만들기 → 웹 애플리케이션**
   - 승인된 JavaScript 원본: `http://localhost:3000`, `https://<서비스>.onrender.com`
   - 승인된 리디렉션 URI: `https://<project-ref>.supabase.co/auth/v1/callback`
4. 만들어진 **클라이언트 ID**와 **클라이언트 보안 비밀번호**를 복사합니다. 보안 비밀번호는 만들 때 한 번만 보이므로 바로 보관합니다.

### 2-1. 브랜딩 (프로덕션으로 게시할 때)

앱에 이용약관(`/terms`)과 개인정보처리방침(`/privacy`) 페이지가 있고, 모든 화면 바닥글에서 링크합니다. **배포된 주소**를 넣어야 하므로 먼저 Render에 배포합니다.

| 브랜딩 항목 | 값 |
|---|---|
| 애플리케이션 홈페이지 | `https://<서비스>.onrender.com` |
| 개인정보처리방침 링크 | `https://<서비스>.onrender.com/privacy` |
| 서비스 약관 링크 | `https://<서비스>.onrender.com/terms` |
| 승인된 도메인 | `<서비스>.onrender.com`, `<project-ref>.supabase.co` |

- 두 페이지의 운영자 연락처는 환경변수 `CONTACT_EMAIL`에서 읽습니다. Render에 넣고 배포하지 않으면 "운영자 연락처 미설정"으로 보입니다.
- 내용은 이 앱이 실제로 저장하는 정보를 기준으로 쓴 초안입니다. 운영 방식이 바뀌면 함께 고치고 `src/lib/site.ts`의 시행일을 바꿉니다.

## 3. Supabase에 Google 연결

1. **Authentication → Sign In / Providers → Google**을 켜고, 위의 클라이언트 ID와 보안 비밀번호를 넣고 저장합니다.
2. **Authentication → URL Configuration**
   - Site URL: `https://<서비스>.onrender.com`
   - Redirect URLs: `http://localhost:3000/**`, `https://<서비스>.onrender.com/**`
   - 앱은 로그인을 시작한 페이지(예: `/my`)로 돌아오므로 `/**`까지 등록합니다.

## 4. 앱 환경변수

로컬 `.env.local`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Render: 대시보드 → 서비스 → **Environment**에 같은 두 값을 넣고 **다시 배포**합니다.
`NEXT_PUBLIC_` 값은 **빌드할 때** 코드에 들어가므로, 값을 바꾼 뒤에는 반드시 다시 빌드·배포해야 합니다.

공개 키는 브라우저에 그대로 보이는 값이고, 그래도 안전합니다. 다른 사람 데이터 접근은 DB의 RLS가 막습니다.

## 5. 확인

1. `npm run dev` → 상단 오른쪽 사람 아이콘 → **Google로 로그인**을 누릅니다.
2. 로그인 후 아이콘이 프로필 사진으로 바뀌고, **내 공간**(`/my`)에 계정 정보와 "계정과 동기화됨"이 보이면 성공입니다.
3. Supabase **Table Editor → user_data**에 내 행이 생겼는지 확인합니다.
4. 다른 브라우저(또는 시크릿 창)에서 같은 계정으로 로그인하면 같은 일정이 보여야 합니다.

## 동작 방식

| 상황 | 동작 |
|---|---|
| 로그인 안 함 | 카드를 골라 담을 항목에 모을 수 있지만, 내 공간에 담으려면 로그인해야 함 (화면 오른쪽 아래 **저장** → 로그인 창). 내 공간(`/my`)은 로그인 안내만 보임 |
| 저장 → 로그인 | Google 로그인 후 `/my`로 돌아와, 계정 데이터를 받은 뒤 모아 둔 항목을 자동으로 담음 (30분 안에 돌아왔을 때) |
| 처음 로그인 | 이 브라우저에 있던 데이터를 계정 데이터와 합쳐 저장 (계정 쪽 우선, 없는 일정만 추가) |
| 로그인 상태에서 담기 | **내 공간에 담기 →**를 누르면 바로 내 공간에 들어가고 계정에 저장 |
| 사용 중 | 변경 후 약 2초 뒤 계정에 저장. 창으로 돌아오면(30초 간격) 다른 기기 변경을 가져옴 |
| 두 기기에서 동시에 고침 | 버전(rev)이 어긋나면 계정 쪽 우선으로 합쳐 다시 저장 |
| 다른 계정으로 로그인 | 이 브라우저에 있던 이전 계정의 사본은 버리고 새 계정 데이터를 받음 (섞이지 않음) |
| 로그아웃 | 저장 못 한 변경을 먼저 올린 뒤, 이 브라우저의 사본을 지움 (공용 PC 대비). 데이터는 계정에 남음 |
| 인터넷 끊김 | 이 브라우저에는 계속 저장되고, 다시 연결되면 올림 |

## 운영 참고

- **가입 제한**: Google OAuth가 "테스트" 상태면 테스트 사용자만 로그인됩니다. 프로덕션으로 게시하면 누구나 가입할 수 있습니다(각자 자기 데이터만 보임). 이때 Supabase의 **Allow new users to sign up**은 켜 둡니다. 반대로 나만 쓰려면 내 계정을 만든 뒤 이 옵션을 끄면 신규 가입을 막을 수 있습니다.
- **회원 탈퇴 요청**: 이용자가 계정 삭제를 요청하면(개인정보처리방침의 연락처) Supabase **Authentication → Users**에서 그 사용자를 삭제합니다. 저장된 데이터 행도 함께 지워집니다.
- **무료 플랜 일시정지**: Supabase 무료 프로젝트는 약 1주일 동안 요청이 없으면 일시정지됩니다. 대시보드에서 **Restore**를 누르면 되살아나며, 그동안에도 앱은 브라우저 사본으로 동작합니다.
- **계정 완전 삭제**: 내 공간의 "계정 데이터 초기화"는 저장된 데이터만 지웁니다. 로그인 계정 자체를 지우려면 Supabase **Authentication → Users**에서 사용자를 삭제합니다(데이터 행도 함께 지워짐).
- **백업**: 내 공간 아래 데이터 관리의 JSON 내보내기를 쓰면 됩니다.

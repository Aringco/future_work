# 커리어 대시보드 (future_work)

공공기관 채용공고, 국가기술자격 시험 일정, 어학시험 일정을 한 화면에서 보고, 관심 일정을 골라 **내 공간**(개인 달력과 1년치 월별 계획)에 담아 관리하는 웹사이트입니다.

| 순서 | 섹션 | 데이터 |
|---|---|---|
| ① | 공공기관 채용공고: 마감 임박순 카드, 필터·검색, 상세에서 직무기술서·첨부문서 미리보기·내려받기 | 잡알리오 OpenAPI (공공데이터포털), 서버 캐시 1시간 |
| ② | 자격사항: 종목 검색 → 관심 종목(최대 10개) 회차 카드 | Q-net OpenAPI (종목 목록 7일, 일정 24시간 캐시) + 아래 표의 Q-net 밖 자격 |
| ③ | 어학자격: 시험을 골라(칩) 다가오는 회차 카드 — TOEIC·TOEIC Speaking·TEPS·JPT·JLPT·HSK(IBT)·FLEX | 각 시행기관 일정 페이지 수집, 24시간 캐시 · TOEIC은 실패 시 `data/toeic-fallback.json` |
| 내 공간 (`/my`) | 슬라이드 4장: ① **내 일정** (달력 \| 다가오는 일정 + 일정 추가) ② **월별 계획** (이번 달 + 연간) ③ **내 발자취** ④ **입사지원 정보**. 오른쪽 위 집 아이콘으로 첫 화면 지정, 톱니바퀴로 보이는 화면 선택. 아래에 데이터 관리(JSON 백업·초기화) | 담은 일정 + 직접 추가한 일정 (FullCalendar) |
| ③ 내 발자취 (`/my?slide=footprints`, 예전 `/footprints`) | 날짜가 지난 일정에 응시 여부·미응시 사유·합격 여부·점수·소감을 기록 → 보관함. 일정 비율(파이)과 자격증·채용 단계별 진척, 어학 점수(막대). 기록할 일정이 있으면 상단 내 공간 메뉴와 슬라이드 이름에 빨간 배지 | 내 공간 데이터 + 기록 |
| ④ 입사지원 정보 | 공공기관(NCS 기반) 입사지원서에 옮겨 적을 **자격사항**(구분·자격증명·발급기관·취득일자·자격번호), **학교성적**(학력: 구분·졸업 구분·입학/졸업년월·전공·평점/만점 + 학교교육 교과목: 교과목명·이수학점·성적·주요 내용), **직업교육**(과정명·교육기관·기간·시간·주요 내용), **경험사항**(소속조직·역할·활동기간·활동내용), **경력사항**(기관명·부서·직위·고용형태·근무기간·담당업무, 경력 합계 자동 계산). 자격증명·발급기관은 자격 구분에 맞춰 추천(Q-net 종목 + 주요 민간·공인 자격), 교육시간은 H 단위. **PDF로 내보내기**: 새 탭의 인쇄용 화면(`/my/resume-print`)에서 인쇄 창 → 'PDF로 저장'. 블라인드 채용이라 학교명·인적사항은 받지 않음 | 계정 데이터 (`resume`) |

- ①②③은 누르면 펼쳐지는 아코디언이며, 처음 펼칠 때 데이터를 불러옵니다. 카드는 데스크톱에서 한 번에 5장, 화살표·점으로 넘깁니다.
- 카드의 **담기**(또는 카드 아무 곳)를 누르면 장바구니처럼 화면 아래 **담을 항목** 막대에 모입니다(다시 누르면 빠짐, 새로고침해도 유지, 최대 50개). 막대의 **내 공간에 담기 →**를 누르면 모은 항목이 한 번에 내 공간의 달력에 들어가고, 그 달의 연간 계획에 목표(🚩)로 표시됩니다. 이미 담긴 카드는 "내 공간에 담김"으로 보이고, 빼려면 내 공간의 달력에서 일정을 지웁니다.
- 내 공간에서 일정을 지울 때 같은 시험 회차·채용공고의 일정이 더 있으면 **관련 일정 일괄 삭제**(기본 체크)로 한 번에 지웁니다. 월 목표(🚩)는 그 날짜의 일정에 연결되어 있어, 달력에서 지우면 이번 달·연간 계획에서도 함께 사라집니다. 목표는 **🚩 목표 입력 → 추가**로 여러 개 직접 넣을 수 있습니다.
- 내 발자취에서 불합격·미응시를 기록하면 그 단계 뒤의 일정(예: 서류 탈락 → 필기·면접)을 달력에서 함께 지울 수 있습니다(기본 체크).
- 로그인 기능(Supabase)이 설정되어 있으면 내 공간은 로그인해야 쓸 수 있습니다. 로그인하지 않았을 때는 막대 오른쪽 아래에 **저장** 버튼이 나오고, 누르면 로그인 창 → Google 로그인 → 내 공간으로 돌아와 모은 항목이 자동으로 담깁니다(30분 안에 로그인했을 때). 설정되지 않았으면 **내 공간에 담기 →**가 이 브라우저에 바로 저장합니다.
- 채용공고는 접수 기간(API 값)과 함께, 전형절차 문구에 적힌 서류·필기·면접·합격 발표·임용 날짜를 찾아 모두 담습니다(`src/lib/job-schedule.ts`). 문구에 날짜가 없는 공고(약 80%)는 접수 기간만 담기므로 상세보기의 "채용 일정"과 공고문을 함께 확인하세요.
- 공고 상세의 첨부문서를 누르면 창이 넓어지며 오른쪽(모바일은 아래)에 미리보기가 열립니다. HWP·HWPX는 브라우저 안에서 한 쪽씩 그리고(쪽 이동 버튼·←/→ 키, [`@rhwp/core`](https://github.com/edwardkim/rhwp), MIT — 처음 한 번 약 11MB 내려받음), PDF는 브라우저 내장 뷰어, ZIP 등은 내려받기만 됩니다. 파일은 우리 서버(`/api/jobs/{공고}/files/{번호}`)가 잡알리오에서 대신 받아 전달합니다(API가 주는 opendata 주소는 다른 사이트 첫 화면으로 넘어가기 때문).
- ② 자격사항은 Q-net 종목과 함께 아래 시험도 같은 검색창에서 추가합니다 (`src/config/certs.ts`, 24시간 캐시).

  | 시험 | 출처 | 비고 |
  |---|---|---|
  | 리눅스마스터 1·2급 | 한국정보통신진흥협회 시험일정 페이지 | robots.txt 없음, 약관에 자동 수집 제한 없음 |
  | 네트워크관리사 1·2급 | 한국정보통신자격협회 시험일정 페이지 | robots.txt `Allow: /` |
  | 한국사능력검정시험 | 공공데이터포털 파일데이터 오픈API (15155201) | **활용신청 필요**, 공공누리 제4유형(출처표시) |
  | ADsP·ADP·SQLD·SQLP·DAP·DAsP·빅데이터분석기사 | 공공데이터포털 파일데이터 오픈API (15062838) | **활용신청 필요**, 연 1회 갱신 |
  | 컴퓨터활용능력·워드 | — | 대한상공회의소 robots.txt가 수집 금지 → 안내만 |
  | AICE | — | 공개 일정 데이터 없음 → 안내만 |
  | 정보통신·정보보안·무선설비·방송통신·전파전자통신 기사·산업기사·기능사, 통신설비기능장, 정보통신기술사 (KCA 15종목) | 한국방송통신전파진흥원 연간시험일정을 옮겨 적은 [`data/kca-schedule.json`](data/kca-schedule.json) | 공공데이터는 1회성 HWP뿐이고 cq.or.kr은 접속 대기열을 거쳐야 열려 자동 수집하지 않음 → **해마다 새 공고로 갱신** (지난 해 일정만 남으면 화면에 갱신 안내) |

  공공데이터는 2006년부터 전 회차가 오므로 올해 이후 일정이 있는 회차만 보여 줍니다. 관심 종목(태그)을 지워도 달력에 담은 회차 카드는 계속 보이고, 달력에서 빼면 사라집니다.

- 컴활·AICE·정보보안기사 등 자동으로 받지 못하는 시험은 검색 시 시행기관·이유·공식 사이트를 안내하고, 내 공간의 일정 추가 폼으로 직접 추가합니다.
- 화면은 Windows(운영체제) 라이트/다크 설정을 따르며, 상단 오른쪽 스위치로 바꿀 수 있습니다. 운영체제와 같은 쪽으로 되돌리면 다시 자동으로 따라갑니다.
- 폰트: 한글은 나눔스퀘어 네오(`public/fonts/NanumSquareNeo/웹폰트/woff2`), 영문·숫자는 Noto Sans KR(라틴 글리프만, `@fontsource-variable/noto-sans-kr`). 원본 TTF/OTF 등은 용량이 커서 git에 올리지 않습니다.

기술: Next.js 15 (App Router) · TypeScript · Material UI v9 · FullCalendar 6 · zod · cheerio · Supabase(Google 로그인·동기화, 선택) · vitest

## 설치와 실행

```bash
npm install
cp .env.example .env.local   # Windows: copy .env.example .env.local
# .env.local 에 키 입력 (아래 참고)
npm run dev                  # http://localhost:3000
```

### API 키 (`.env.local`)

```dotenv
DATA_GO_KR_SERVICE_KEY=여기에_일반_인증키_Decoding

# (선택) Google 로그인·계정 동기화 — docs/supabase-setup.md
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

- 공공데이터포털 마이페이지의 **일반 인증키 (Decoding)** 값을 넣습니다. Encoding 키를 넣으면 두 번 인코딩되어 `SERVICE_KEY_IS_NOT_REGISTERED_ERROR`가 납니다.
- 잡알리오·Q-net이 같은 키를 씁니다. 서비스별로 다른 키를 쓰려면 `JOBALIO_SERVICE_KEY`, `QNET_SERVICE_KEY`를 추가로 지정하면 됩니다.
- `.env.local`은 git에 올라가지 않습니다. 키 값을 코드·커밋·이슈에 붙여 넣지 마세요.
- 키가 제대로 들어갔는지는 `http://localhost:3000/api/health`의 `hasKey: true`로 확인합니다 (키 값 자체는 보여 주지 않습니다).

### 회사·학교망에서 인증서 오류가 날 때

`SELF_SIGNED_CERT_IN_CHAIN` 오류는 보안 프로그램이 HTTPS를 검사하는 환경에서 생깁니다. `dev`/`build`/`start` 스크립트가 `NODE_USE_SYSTEM_CA=1`로 운영체제 인증서 저장소를 쓰도록 되어 있으므로 별도 조치가 필요 없습니다. TLS 검증을 끄는 설정(`NODE_TLS_REJECT_UNAUTHORIZED=0`)은 쓰지 마세요.

## 내 조건으로 바꾸기

| 바꿀 것 | 파일 |
|---|---|
| 채용공고 기본 필터 (지역·고용형태·학력·키워드 등) | `src/config/job-filters.ts` 의 `USER_DEFAULT_FILTERS` |
| 관심 자격 종목 탭 (종목코드) | `src/config/qnet.ts` 의 `FAVORITE_JM` |
| 캐시 주기 | `src/config/site.ts` |

## 테스트

```bash
npm run lint
npm run typecheck
npm test                                  # 단위 테스트 (vitest)
npm run dev -- -p 3123                    # 다른 터미널에서
npm run e2e -- http://localhost:3123      # 브라우저 E2E (로컬 Edge 사용)
```

E2E는 설치된 Microsoft Edge를 씁니다. Chrome을 쓰려면 `E2E_CHANNEL=chrome`을 지정하세요.

## 토익 폴백 데이터 갱신

토익 페이지 수집이 실패하면 `data/toeic-fallback.json`을 보여 주고 "수동 데이터" 배지를 표시합니다. 몇 달에 한 번 갱신하세요.

```bash
npm run toeic:fallback   # 현재 공식 페이지를 읽어 앞으로 6개월치를 저장
```

## 내 데이터 (일정·계획)

- 담은 일정, 직접 추가한 일정, 월별 계획, 관심 종목은 기본적으로 **이 브라우저의 localStorage**에 저장됩니다.
- **Google로 로그인**(상단 오른쪽 사람 아이콘)하면 같은 데이터가 계정(Supabase)에도 저장되어 다른 PC·휴대폰에서도 보입니다. 처음 로그인하면 이 브라우저의 데이터가 계정으로 옮겨지고, 로그아웃하면 이 브라우저의 사본은 지워집니다(데이터는 계정에 남음). 설정 방법과 동기화 규칙은 [docs/supabase-setup.md](docs/supabase-setup.md)를 보세요. Supabase 환경변수가 없으면 로그인 메뉴 없이 지금처럼 동작합니다.
- **내 공간**(`/my`) 위쪽에서 계정·동기화 상태를 보고, 맨 아래 **데이터 관리**에서 **JSON 내보내기**로 백업, **JSON 가져오기**로 복원(합치기 또는 덮어쓰기), 데이터 초기화를 합니다.
- 저장 데이터가 손상되면 `career-dashboard:corrupt:<시각>` 키로 원본을 보관한 뒤 빈 상태로 시작합니다.

## 배포 — 자체 서버 (career.tupd.site)

개인 서버 한 대에 앱(Docker)과 Supabase(로그인·DB, 공식 Docker 구성)를 함께 띄웁니다. 순서·백업·데이터 이전·되돌리기는 [`docs/self-hosting.md`](docs/self-hosting.md)를 따르세요.

```bash
bash deploy/scripts/server-check.sh     # 서버 점검
bash deploy/supabase/install.sh         # Supabase 설치·설정
bash deploy/scripts/deploy-app.sh       # 앱 빌드·실행 (업데이트도 같은 명령)
```

## 배포 (Render 파일럿)

저장소에 `render.yaml`(Blueprint)이 있어 Render가 설정을 자동으로 읽습니다.

1. [Render](https://render.com)에 가입하고 GitHub 계정을 연결합니다. `Aringco/future_work` 저장소 접근을 허용합니다.
2. 대시보드에서 **New → Blueprint**를 누르고 이 저장소를 고릅니다.
3. `DATA_GO_KR_SERVICE_KEY` 입력란에 **Decoding 키**를 넣고 **Apply**를 누릅니다.
4. 빌드가 끝나면 `https://career-dashboard.onrender.com` 같은 주소가 생깁니다 (이름이 겹치면 뒤에 문자가 붙습니다).
5. 배포 점검:

   ```bash
   npm run check:deploy -- https://<서비스 주소>
   ```

   키 설정, 잡알리오, Q-net, 토익 4개 항목이 모두 ✅이면 정상입니다.

참고:

- 무료 플랜은 15분 동안 접속이 없으면 잠들고, 다음 첫 접속은 30~60초 걸립니다. 서버 캐시도 그때 초기화됩니다.
- Render에는 한국 리전이 없어 싱가포르 리전을 씁니다. 공공 API나 토익 사이트가 해외 IP를 막으면 `check:deploy`에서 ❌로 나타납니다.
- `main` 브랜치에 push하면 자동으로 다시 배포됩니다.

## 문서

- [`ROADMAP.md`](ROADMAP.md): 개발 로드맵과 Phase별 완료 기준
- [`docs/api-notes.md`](docs/api-notes.md): 실제 호출로 확인한 API 스펙 (필드, 코드표, 오류 형식)
- [`docs/self-hosting.md`](docs/self-hosting.md): 자체 서버로 옮기기 (Docker, 자체 호스팅 Supabase, 백업·복원)
- [`docs/supabase-setup.md`](docs/supabase-setup.md): Supabase 클라우드 + Render 구성의 Google 로그인 설정

## 데이터 출처

공공데이터포털 잡알리오 채용정보, 한국산업인력공단 Q-net, YBM 한국TOEIC위원회. 각 출처의 이용 약관을 따릅니다.

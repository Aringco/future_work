# 커리어 대시보드 — 세부 개발 로드맵

> **이 문서의 독자**: 이 저장소를 구현할 AI 코딩 에이전트(Claude Opus / Sonnet)와 개발자.
> **목표**: 이 문서만 읽고 위에서 아래로 실행하면 요구사항이 **누락 없이** 구현되도록 한다.
> 마지막의 [요구사항 추적표](#부록-a-요구사항--phase-추적표)로 누락 여부를 최종 점검한다.

---

## 0. 프로젝트 개요

### 0.1 한 페이지 구성 (위 → 아래 순서 **고정**)

| # | 섹션 | 데이터 출처 | 방식 |
|---|------|-------------|------|
| ① | 채용공고 목록 (조건 필터링, 자동 갱신) | 잡알리오(공공기관 채용정보) | 공공데이터포털 Open API |
| ② | 국가자격 시험 일정 | 한국산업인력공단(Q-net) | 공공데이터포털 Open API |
| ③ | 토익 시험 일정 | YBM 한국TOEIC위원회 | 웹 크롤링 (서버 측) |
| ④ | 내가 담은 시험 일정 달력 | ②·③에서 "담기" + ⑤에서 직접 추가 | 로컬 저장소 |
| ⑤ | 달력에 일정 추가/수정 폼 | 사용자 입력 | 로컬 저장소 |
| ⑥ | 1년치(12개월) 월별 계획 | 사용자 입력 + ④ 일정 요약 | 로컬 저장소 |

### 0.2 현재 상태 (전제 조건)

- [x] 공공데이터포털(data.go.kr) API 활용신청 **완료** (잡알리오·산업인력공단 시험일정). 인증키 보유. `.env.local`에 입력 완료.
- [x] GitHub 원격 리포지토리 **생성 완료** (`Aringco/future_work`, SHA-256 형식). Phase 0에서 연결 완료.
- [x] Phase 0 완료: 세 데이터 소스의 실제 스펙을 확정해 [`docs/api-notes.md`](docs/api-notes.md)에 기록했다. **이 문서와 api-notes가 다르면 api-notes가 우선한다.**

### 0.3 사용자 결정이 필요한 항목 (구현을 막지 않음. 기본값으로 진행)

| 항목 | 기본값 (사용자가 바꾸지 않으면 이대로) | 수정 위치 |
|------|------------------------------------|-----------|
| 채용공고 필터 조건 | 진행 중 공고만, 키워드 없음, 전체 지역 | `src/config/job-filters.ts`의 `USER_DEFAULT_FILTERS` |
| 관심 자격 등급/종목 | 기사·산업기사(`getEList`), 관심 종목 `1320` 정보처리기사 | `src/config/qnet.ts` |
| 원격 리포 URL | `https://github.com/Aringco/future_work.git` ✅ | — |
| 배포 대상 | **Render (파일럿, 싱가포르 리전, `render.yaml`)** — 사용자 결정으로 Vercel에서 변경 | Phase 10 |

> ⚠️ **필터 조건은 사용자가 아직 확정하지 않았다.** 구현자는 묻느라 멈추지 말고, 설정 파일 + UI 필터 컨트롤로 구현한 뒤 `USER_DEFAULT_FILTERS`에 `// TODO(사용자): 원하는 조건으로 수정` 주석을 남긴다.

---

## 1. 구현자(AI) 작업 규칙

1. **Phase 순서대로** 진행한다. 각 Phase의 "완료 기준"을 모두 통과해야 다음으로 넘어간다.
2. 각 Phase 끝에 **지정된 커밋 메시지로 커밋**한다 (Conventional Commits). push는 Phase 0, 5, 9, 10 끝에서 한다.
3. **외부 API 스펙을 추측하지 않는다.** 이 문서에서 `🔎 검증 필요`로 표시된 값은 Phase 0 스파이크의 실제 응답과 공식 명세서(활용가이드)로 확정한 뒤 코드에 반영한다. 확정한 값은 `docs/api-notes.md`에 기록한다.
4. **API 키는 절대 커밋하지 않는다.** 코드, 테스트 픽스처, 로그, 문서 어디에도 키 문자열이 들어가면 안 된다. 커밋 전 `git grep -n "serviceKey="`로 확인한다.
5. 날짜는 **모두 KST(Asia/Seoul) 기준 `YYYY-MM-DD` 문자열**로 다룬다. `new Date("20260315")` 같은 암묵적 파싱을 금지하고 `src/lib/date.ts`의 함수만 사용한다.
6. 외부 데이터 소스 하나가 실패해도 **페이지 전체가 깨지면 안 된다.** 섹션별로 오류 UI를 표시한다.
7. 타입은 `any`를 쓰지 않는다. 외부 응답은 `zod`로 검증한 뒤 내부 타입으로 변환한다.

---

## 2. 기술 스택 (확정)

| 영역 | 선택 | 이유 |
|------|------|------|
| 프레임워크 | **Next.js 15 (App Router) + TypeScript** (메이저 버전 15 고정) | API 키를 서버(Route Handler)에 숨기는 프록시, 크롤링, 캐시를 한 프로젝트에서 처리 |
| 런타임 | Node.js 22.13 이상 (로컬·배포 24), npm | `engines`, `.node-version` |
| UI / 스타일 | **Material UI v9** (`@mui/material`, Emotion, `@mui/material-nextjs` App Router 캐시) | 사용자 요청으로 Tailwind 대신 사용. 달력만 일반 CSS(`.career-calendar`) |
| 달력 | FullCalendar (`@fullcalendar/react`, `daygrid`, `interaction`) (MIT) | 월간 달력, 한국어 로케일, 날짜 클릭 |
| 크롤링 | `cheerio` (정적 HTML일 때) | Phase 0 결과에 따라 내부 JSON 엔드포인트 호출로 대체 가능 |
| 검증 | `zod` | 외부 응답 및 로컬 저장 데이터 스키마 검증 |
| 날짜 | 자체 `src/lib/date.ts` (`Intl` + `Asia/Seoul`) | 의존성 없이 KST 처리. date-fns는 쓰지 않음 |
| 테스트 | `vitest` (단위), `playwright-core` + 로컬 Edge (E2E: `scripts/e2e-smoke.ts`) | 브라우저 별도 다운로드 없음 |
| 사용자 데이터 저장 | **브라우저 localStorage + JSON 내보내기/가져오기** | 개인용 사이트. 서버리스 환경에서는 파일 쓰기 불가, DB는 인증 범위까지 늘어남. 저장소는 인터페이스로 추상화해 추후 DB로 교체 가능 |
| 배포 | Render Web Service (`render.yaml` Blueprint) | 파일럿. 해외 리전이므로 배포 후 `npm run check:deploy`로 외부 접근 확인 |

> **순수 정적 사이트(GitHub Pages 등)는 불가**: data.go.kr은 브라우저 CORS 호출을 막는 경우가 많고, 키가 클라이언트 번들에 노출된다. 외부 호출은 반드시 `src/app/api/**` Route Handler(서버)에서 한다.

---

## 3. 최종 디렉터리 구조

```
future_work/
├─ .env.example              # 키 이름만 (값 없음). 커밋 O
├─ .env.local                # 실제 키. 커밋 X
├─ .gitignore
├─ README.md
├─ ROADMAP.md                # 이 문서
├─ docs/
│  └─ api-notes.md           # Phase 0에서 확정한 API 스펙 기록
├─ render.yaml               # Render Blueprint (Phase 10)
├─ next.config.ts
├─ vitest.config.mts
├─ package.json
├─ scripts/
│  └─ probe-apis.ts          # Phase 0 스파이크: 실제 호출 → 픽스처 저장
├─ data/
│  └─ toeic-fallback.json    # 크롤링 실패 시 수동 데이터
├─ tests/
│  ├─ fixtures/
│  │  ├─ jobalio-list.json
│  │  ├─ qnet-schedule.json
│  │  ├─ datagokr-error.xml
│  │  └─ toeic-schedule.html (또는 .json)
│  ├─ date.test.ts
│  ├─ jobalio.test.ts
│  ├─ qnet.test.ts
│  ├─ toeic.test.ts
│  ├─ to-events.test.ts
│  └─ local-store.test.ts
└─ src/
   ├─ app/
   │  ├─ layout.tsx
   │  ├─ page.tsx                       # 6개 섹션을 순서대로 배치
   │  ├─ globals.css
   │  └─ api/
   │     ├─ health/route.ts
   │     ├─ jobs/route.ts               # 잡알리오 프록시
   │     ├─ qnet/schedules/route.ts     # 산업인력공단 프록시
   │     └─ toeic/schedules/route.ts    # YBM 크롤러
   ├─ config/
   │  ├─ site.ts                        # 캐시 주기 등 상수
   │  ├─ job-filters.ts                 # 사용자 기본 필터 + 코드표
   │  └─ qnet.ts                        # 자격구분 코드 등
   ├─ lib/
   │  ├─ env.ts                         # 서버 전용 환경변수 로더 (server-only)
   │  ├─ http.ts                        # fetchWithTimeout, 재시도
   │  ├─ date.ts                        # KST 날짜 유틸
   │  ├─ datagokr.ts                    # data.go.kr 공통 URL 빌더 + 오류 파서
   │  ├─ sources/
   │  │  ├─ jobalio.ts
   │  │  ├─ qnet.ts
   │  │  └─ toeic.ts
   │  ├─ calendar/
   │  │  └─ to-events.ts                # 시험 일정 → 달력 이벤트 변환
   │  └─ storage/
   │     ├─ schema.ts                   # zod 스키마 + 마이그레이션
   │     ├─ store.ts                    # UserDataStore 인터페이스
   │     ├─ local-store.ts              # localStorage 구현
   │     └─ backup.ts                   # JSON 내보내기/가져오기
   ├─ hooks/
   │  ├─ useUserData.ts
   │  └─ useFetchSection.ts
   ├─ types/
   │  ├─ job.ts
   │  ├─ exam.ts
   │  └─ user-data.ts
   └─ components/
      ├─ ui/ (Section, Badge, Button, Spinner, ErrorBox, EmptyState, Modal)
      └─ sections/
         ├─ JobSection.tsx
         ├─ QnetSection.tsx
         ├─ ToeicSection.tsx
         ├─ CalendarSection.tsx
         ├─ EventFormSection.tsx
         └─ YearPlanSection.tsx
```

---

## 4. 외부 데이터 소스 명세 (Phase 0에서 확정)

### 4.1 공통: 공공데이터포털 인증키 처리 ⚠️ 가장 흔한 실패 지점

- data.go.kr은 **Encoding 키**와 **Decoding 키** 두 가지를 준다.
- **규칙**: `.env.local`에는 **Decoding 키**를 넣고, URL을 만들 때 `URLSearchParams`로 **정확히 한 번** 인코딩한다.
  - Encoding 키를 `URLSearchParams`에 넣으면 이중 인코딩이 되어 `SERVICE_KEY_IS_NOT_REGISTERED_ERROR`가 난다.
- 활용신청 승인 직후에는 키가 동기화되기까지 **최대 1~2시간** 걸릴 수 있다. 등록 오류가 나면 먼저 이 점을 의심한다.
- 형식 파라미터는 서비스마다 다르다. 잡알리오는 `resultType=json`, Q-net은 `dataFormat=json`이다 (✅ Phase 0 확인).
- **오류 응답은 JSON 또는 XML**이다 (✅ Phase 0 확인). 형식 파라미터가 있으면 JSON, 없으면 XML로 오며, 루트는 둘 다 `OpenAPI_ServiceResponse.cmmMsgHeader { errMsg, returnAuthMsg, returnReasonCode }`다. `datagokr.ts`는 두 형식을 모두 감지해 의미 있는 에러를 던진다. 코드표는 `docs/api-notes.md` 1절에 있다.
- 두 서비스 모두 같은 포털 계정이면 **키 하나를 공유**한다. 환경변수는 `DATA_GO_KR_SERVICE_KEY` 하나로 시작하고, 다르면 `JOBALIO_SERVICE_KEY`, `QNET_SERVICE_KEY`로 분리한다 (`env.ts`에서 앞의 것으로 폴백).

```ts
// src/lib/datagokr.ts (골격)
export function buildDataGoKrUrl(base: string, params: Record<string, string | number | undefined>, key: string) {
  const sp = new URLSearchParams();
  sp.set("serviceKey", key);            // Decoding 키 → 여기서 1회 인코딩
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") sp.set(k, String(v));
  return `${base}?${sp.toString()}`;
}
```

### 4.2 잡알리오 — 공공기관 채용정보 조회서비스

| 항목 | 값 | 상태 |
|------|-----|------|
| 서비스명 | 공공기관 채용정보 조회서비스 (data.go.kr) | 확인 |
| 목록 엔드포인트 | `https://apis.data.go.kr/1051000/recruitment/list` | ✅ 존재 확인 (Phase 0) |
| 상세 엔드포인트 | `https://apis.data.go.kr/1051000/recruitment/detail` (`sn`) | ✅ 존재 확인, 일련번호 필드명은 🔎 |
| 응답 | `{ resultCode: 200, totalCount, result: [...] }`, 일련번호 필드 `recrutPblntSn` | ✅ |
| 요청변수 | `numOfRows`, `pageNo`, `resultType=json`, `ongoingYn`, `hireTypeLst`, `workRgnLst`, `recrutSe`, `acbgCondLst`, `ncsCdLst`, `recrutPbancTtl`(**제목 키워드, 서버 검색**), `pbancBgngYmd`/`pbancEndYmd` 모두 동작 확인. 복수값은 쉼표 구분 OR | ✅ |
| 코드표 | 고용형태·지역·채용구분·학력·NCS 코드 확정 (api-notes 2절) | ✅ |
| `instClsf`(기관분류) | 코드값 미확인 → **UI에 노출하지 않음** | 보류 |

**내부 타입** (`src/types/job.ts`):

```ts
export interface JobPosting {
  id: string;              // 공고 일련번호(sn)
  title: string;           // 공고 제목
  institution: string;     // 기관명
  hireType: string[];      // 고용형태 (정규직/계약직 …) — 코드→라벨 변환 후
  recruitType: string;     // 신입/경력/신입+경력
  regions: string[];       // 근무지역
  education: string[];     // 학력조건
  ncs: string[];           // NCS 분류
  headcount?: number;      // 채용인원
  postedAt: string;        // 공고 시작일 YYYY-MM-DD
  deadline: string;        // 마감일 YYYY-MM-DD
  url: string;             // 원문/지원 링크 (없으면 잡알리오 상세 URL 조합)
  ongoing: boolean;        // 마감 전 여부 (서버에서 KST 오늘 기준 계산)
}
export interface JobFilters {
  keyword?: string; regions?: string[]; hireTypes?: string[]; recruitType?: string;
  education?: string[]; ncs?: string[]; instClsf?: string[]; ongoingOnly: boolean;
  page: number; pageSize: number;
}
```

### 4.3 한국산업인력공단 — 국가기술자격 시험일정 (Q-net OpenAPI) ✅ Phase 0 확정

> ⚠️ 초안의 `apis.data.go.kr/B490007/qualExamSchd`는 **보유 키로 승인되지 않은 서비스**다 (`SERVICE_KEY_IS_NOT_REGISTERED_ERROR`). 같은 키로 동작하는 **Q-net 자체 OpenAPI**를 쓴다. 상세 근거는 api-notes 3절.

| 항목 | 값 |
|------|-----|
| Base URL | `http://openapi.q-net.or.kr/api/service/rest/InquiryTestInformationNTQSVC` (**http 전용**, https는 타임아웃) |
| 인증 / 형식 | `serviceKey`(같은 Decoding 키), `_type=json` |
| 오퍼레이션 | `getPEList` 기술사 · `getMCList` 기능장 · `getEList` 기사·산업기사 · `getCList` 기능사 · `getJMList?jmCd=` 종목별 |
| 연도/페이징 | **없음**: 올해 일정 전체를 반환. **연도 선택 UI는 만들지 않는다** |
| 응답 | `response.body.items.item` (배열. 1건이면 객체일 수 있으므로 배열로 정규화) |
| 날짜 | **숫자** `20260130`, 미정은 `"XXXXXXXX"` → 해당 kind 생략 |
| 필드 | 등급별: `description`, `docregstartdt/docregenddt`, `docexamdt`, `docpassdt`, `pracregstartdt/pracregenddt`, `pracexamstartdt/pracexamenddt`, `pracpassdt`. 종목별(`getJMList`)은 `implplannm`, `jmfldnm`, `docexamstartdt/docexamenddt`(기간), `pracpassstartdt/pracpassenddt`(기간) 등 **이름이 다르다** |
| **중복 행** | 같은 회차가 2~3행으로 온다. 시험·발표일은 같고 **접수기간만 다름** (정기 + 빈자리 추가접수) → 회차 단위로 묶는다 |
| 범위 | 국가기술자격만 제공. 국가전문자격은 범위 밖 |

**내부 타입** (`src/types/exam.ts`):

```ts
export type ExamDateKind =
  | "writtenRegistration" | "writtenAdditionalRegistration" | "writtenExam" | "writtenResult"
  | "practicalRegistration" | "practicalAdditionalRegistration" | "practicalExam" | "finalResult" // Q-net
  | "registration" | "additionalRegistration" | "exam" | "scoreRelease";                          // TOEIC

export interface DateRange { start: string; end: string } // YYYY-MM-DD, end 포함(inclusive). 하루짜리는 start===end

export interface ExamSchedule {
  key: string;                 // 고유키. 예) "qnet:E:기사,산업기사(2026년도 제1회)" / "qnet:jm1320:2026년 정기 기사 1회" / "toeic:2026-12-13"
  source: "qnet" | "toeic";
  name: string;                // 예) "기사,산업기사(2026년도 제1회)" / "정보처리기사 · 2026년 정기 기사 1회" / "제585회 TOEIC"
  category?: string;           // 등급명(기술사/기능장/기사·산업기사/기능사) 또는 종목명
  dates: Partial<Record<ExamDateKind, DateRange[]>>; // kind마다 기간 배열 (추가접수가 여러 번일 수 있음). 대부분 길이 1
}
```

### 4.4 YBM 토익 시험 일정 — 크롤링

| 항목 | 내용 | 상태 |
|------|------|------|
| 대상 페이지 | `https://exam.toeic.co.kr/receipt/examSchList.php` | ✅ Phase 0 확인 |
| 수집 항목 | 회차, 시험일, 정기접수 기간, 특별추가 접수 기간(사이트 표기 "특별추가"), 성적발표일 | ✅ 테이블 구조는 `docs/api-notes.md` 4절 |
| 방식 | **① 서버 렌더 HTML을 `cheerio`로 파싱** (②·③은 쓰지 않음, ③ 수동 폴백 JSON은 장애 대비용으로만 유지) | ✅ Phase 0 확정 |
| 준수 사항 | robots.txt상 `/receipt/` 허용 ✅. 이용약관은 별도 검토하지 않았으며 개인·비상업 용도, 24시간 캐시로 운영 | 사용자 확인 권장 |
| 호출 빈도 | 서버 캐시 **24시간**, 사용자 요청마다 원본을 호출하지 않음 | 필수 |
| User-Agent | 일반 브라우저를 사칭하지 않고 식별 가능한 일반 클라이언트명 사용 (예: `career-dashboard/1.0`) | |

---

## 5. 사용자 데이터 모델 (localStorage)

```ts
// src/types/user-data.ts
export type EventCategory = "exam" | "registration" | "result" | "study" | "job" | "etc";

export interface UserEvent {
  id: string;                 // crypto.randomUUID()
  title: string;
  start: string;              // YYYY-MM-DD
  end?: string;               // YYYY-MM-DD, **포함(inclusive)**. 하루짜리는 생략
  category: EventCategory;
  source: "manual" | "qnet" | "toeic" | "job";
  sourceKey?: string;         // 중복 방지 키. 예) "qnet:2026-1-T:writtenExam"
  memo?: string;
  color?: string;             // 미지정 시 category 기본색
  createdAt: string;          // ISO
  updatedAt: string;
}

export interface PlanItem { id: string; text: string; done: boolean }
export interface MonthlyPlan { goal?: string; items: PlanItem[]; memo?: string }

export interface UserData {
  version: 1;
  events: UserEvent[];
  plans: Record<string, MonthlyPlan>;   // 키: "YYYY-MM"
  seenJobIds: string[];                 // 채용공고 NEW 배지용 (최대 2000개 유지)
  savedQnetFilters?: { grade?: "PE" | "MC" | "E" | "C" | "JM"; jmCd?: string };
}
```

- localStorage 키: `career-dashboard:v1`
- 저장소 인터페이스 `UserDataStore { load(): UserData; save(d: UserData): void; subscribe(cb): () => void }`. `local-store.ts`가 구현하고, 다른 탭과는 `storage` 이벤트로 동기화한다.
- 로드할 때 zod 검증에 실패하면 원본을 `career-dashboard:corrupt:<timestamp>`에 백업하고 빈 데이터로 시작한 뒤 경고 배너를 띄운다.
- **FullCalendar의 `end`는 배타적(exclusive)**이다. 변환할 때 `end + 1일`을 해야 한다. 이 변환은 `to-events.ts` 한 곳에서만 하고 테스트로 고정한다.

---

## 6. Phase별 상세 계획

### Phase 0 — 저장소 연결, 비밀값 보호, API 스펙 검증 스파이크

**목표**: Git 연결, 키 보호 장치, 세 데이터 소스의 실제 응답 확보.

**0-1. Git 연결** ✅ 완료 (폴더가 비어 있지 않으므로 `git clone` 대신 아래 방법을 썼다)

```powershell
cd c:\kipi_files\workspace\future_work
# 원격 저장소가 SHA-256 형식이므로 --object-format=sha256 필수 (아니면 "mismatched algorithms" 오류)
git init -b main --object-format=sha256
git remote add origin https://github.com/Aringco/future_work.git
git fetch origin
git checkout -b main --track origin/main   # 원격의 README.md(Initial commit) 위에서 작업
```

**0-2. 비밀값 보호. 첫 커밋 전에 반드시 수행**

- `.gitignore` 작성:
  ```gitignore
  node_modules/
  .next/
  out/
  coverage/
  .vercel/
  .env*
  !.env.example
  *.log
  .DS_Store
  Thumbs.db
  ```
  > `create-next-app`이 만드는 `.gitignore`에는 `.env*`가 있어 `.env.example`까지 무시된다. **`!.env.example` 예외를 꼭 넣는다.**
- `.env.example`:
  ```dotenv
  # 공공데이터포털 "Decoding" 인증키 (Encoding 키 아님)
  DATA_GO_KR_SERVICE_KEY=
  # 서비스별 키가 다를 때만 사용 (비우면 위 키 사용)
  JOBALIO_SERVICE_KEY=
  QNET_SERVICE_KEY=
  ```
- `.env.local`을 만들고 실제 Decoding 키를 넣는다. 사용자가 직접 입력하며, AI는 키 값을 출력하거나 기록하지 않는다.
- 확인: `git status`에 `.env.local`이 **보이지 않아야** 한다.

**0-3. 프로젝트 스캐폴딩**

`create-next-app`은 비어 있지 않은 폴더(`ROADMAP.md` 등)에서 충돌을 일으킬 수 있으므로 임시 폴더에 생성한 뒤 병합한다. ✅ 완료: Next.js 15.5.29, React 19.1

```powershell
# 메이저 버전을 15로 고정한다. 폴더 이름은 npm 규칙상 '_'로 시작할 수 없음
npx create-next-app@15 <임시경로>\future-work --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --no-turbopack --skip-install --disable-git
# README.md, .gitignore를 제외하고 루트로 복사 (.gitignore는 0-2 내용 사용)
npm i
npm i zod cheerio date-fns @date-fns/tz server-only
# FullCalendar는 v6로 통일 (v7은 패키지 구조가 바뀌었고 daygrid는 아직 v6)
npm i @fullcalendar/core@^6.1.22 @fullcalendar/react@^6.1.22 @fullcalendar/daygrid@^6.1.22 @fullcalendar/interaction@^6.1.22
# vitest 5는 @types/node 22+ 필요
npm i -D "@types/node@^24" vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom tsx dotenv cross-env
```

- `package.json`의 `overrides`에 `"postcss": "^8.5.23"`을 추가했다. Next 15에 번들된 PostCSS의 보안 경고(GHSA-qx2v-qp2m-jg93 등)를 Next 16 업그레이드 없이 해소한다. `npm audit` 결과는 0건이다.
- vitest 설정 파일은 ESM이어야 하므로 `vitest.config.mts`를 쓴다.
- **로컬 TLS 이슈**: 이 PC에서는 Node `fetch`가 `SELF_SIGNED_CERT_IN_CHAIN`으로 실패한다. `dev`/`build`/`start`/`probe` 스크립트에 `cross-env NODE_USE_SYSTEM_CA=1`을 붙여 Windows 인증서 저장소를 쓰게 했다 (`docs/api-notes.md` 0절). TLS 검증 해제(`NODE_TLS_REJECT_UNAUTHORIZED=0`)는 금지한다.

`package.json` scripts:
```json
"dev": "cross-env NODE_USE_SYSTEM_CA=1 next dev",
"build": "cross-env NODE_USE_SYSTEM_CA=1 next build",
"start": "cross-env NODE_USE_SYSTEM_CA=1 next start",
"lint": "eslint .", "test": "vitest run", "test:watch": "vitest", "typecheck": "tsc --noEmit",
"probe": "cross-env NODE_USE_SYSTEM_CA=1 tsx scripts/probe-apis.ts"
```

**0-4. API 스펙 검증 스파이크** (`scripts/probe-apis.ts`)

- `.env.local`을 `dotenv`로 읽어 아래를 호출하고, 원본 응답을 `tests/fixtures/`에 저장한다. **저장 전에 응답/URL에서 serviceKey 문자열을 제거한다.**
  1. 잡알리오 목록: `numOfRows=10&pageNo=1` + JSON 형식 파라미터 → `jobalio-list.json`
  2. 잡알리오 목록 + 필터 파라미터 1~2개 → 필터 동작 확인
  3. Q-net 시험일정: 등급별 4개 + 종목별 1개 오퍼레이션 → `qnet-pe/mc/e/c/jm.json`
  4. 잘못된 키로 1회 호출 → `datagokr-error.xml`, `datagokr-error.json` (오류 포맷 확보)
  5. TOEIC: `robots.txt` 확인 결과를 콘솔에 출력, 시험일정 페이지 원본 → `toeic-schedule.html`
- 확정 결과를 `docs/api-notes.md`에 기록한다: 엔드포인트, 형식 파라미터 이름, 요청변수 목록과 코드표, 응답 필드 매핑, 페이징 방식, TOEIC 수집 방식과 robots 판단 근거.

**완료 기준** ✅ 2026-12-08 완료
- [x] `git remote -v`에 origin이 보인다
- [x] `git status`에 `.env.local`이 안 보이고 `.env.example`은 보인다
- [x] `npm run build`가 성공한다
- [x] 픽스처가 저장되었고 키 문자열이 없다 (`<REDACTED>`로 치환됨)
- [x] `docs/api-notes.md`에 세 소스의 스펙이 확정되었다. 남은 미확정: 잡알리오 `instClsf` 코드값(UI 미노출로 처리), TOEIC 이용약관(사용자 확인)

**커밋 / push**: `chore: scaffold Next.js project, env template, API probe fixtures` → `git push -u origin main`

---

### Phase 1 — 공통 레이어 & 페이지 골격

**작업**
1. `src/lib/env.ts`: `import "server-only"`. 키를 읽고 없으면 명확한 에러를 낸다 (`DATA_GO_KR_SERVICE_KEY가 설정되지 않았습니다`). 서비스별 키는 공통 키로 폴백.
2. `src/lib/date.ts`:
   - `todayKST(): string`
   - `parseYmd(s: string): string | null`: `"20260315"`, `"2026-03-15"`, `"2026.03.15"`, `"2026. 3. 15."`를 `"2026-03-15"`로 바꾼다. 실패하면 null.
   - `addDays(ymd, n)`, `diffDays(a, b)`, `dDay(ymd)`: `"D-3"`/`"D-day"`/`"마감"`
   - `isWithin(ymd, range)`, `monthKey(ymd)`: `"YYYY-MM"`
3. `src/lib/http.ts`: `fetchWithTimeout(url, { timeoutMs=8000, retries=1, next })`. 5xx/네트워크 오류일 때만 재시도.
4. `src/lib/datagokr.ts`: `buildDataGoKrUrl` (4.1절), `detectDataGoKrError(text)`: 본문에 `OpenAPI_ServiceResponse`가 있으면(JSON/XML 모두) `DataGoKrError(reasonCode, errMsg, authMsg)`를 던진다. **성공 응답 구조는 소스마다 달라**(잡알리오 `resultCode: 200`, Q-net `response.header.resultCode: "00"`) 각 소스 모듈에서 검사한다. 테스트는 `datagokr-error.json/.xml`, `datagokr-no-service.xml` 픽스처로 한다.
5. API 공통 응답 형식:
   ```ts
   type ApiOk<T> = { ok: true; data: T; fetchedAt: string; stale?: boolean; source?: "live" | "fallback" };
   type ApiErr = { ok: false; error: { code: string; message: string } };
   ```
6. `src/app/api/health/route.ts`: 키 존재 여부(boolean만)와 서버 시각.
7. `src/app/page.tsx`: 6개 `<Section>`을 **①→⑥ 순서로** 배치한다 (내용은 placeholder). 상단 고정 내비게이션으로 앵커 이동 (`#jobs`, `#qnet`, `#toeic`, `#calendar`, `#add-event`, `#year-plan`).
8. `components/ui/*`: Section(제목, 마지막 갱신 시각, 새로고침 버튼 슬롯), Spinner, ErrorBox(재시도 버튼), EmptyState, Badge, Button, Modal.
9. `tests/date.test.ts`: 형식별 파싱, 윤년, 월말, KST 자정 경계, D-day.

**완료 기준**
- [ ] 페이지에 6개 섹션이 지정된 순서로 보인다
- [ ] `/api/health`가 `{ hasKey: true }`를 반환한다 (키 값은 노출하지 않음)
- [ ] `npm run test`, `npm run typecheck`, `npm run lint` 통과

**커밋**: `feat: common lib (env, date, http, data.go.kr client) and page skeleton`

---

### Phase 2 — ① 잡알리오 채용공고 섹션

**백엔드**
1. `src/config/job-filters.ts`
   - api-notes 2절의 **코드표**(고용형태·지역·채용구분·학력·NCS)를 `{ code, label }[]`로 정의. 기관분류(`instClsf`)는 코드 미확인이므로 제외
   - `USER_DEFAULT_FILTERS: JobFilters` + `// TODO(사용자): 원하는 조건으로 수정` 주석
2. `src/lib/sources/jobalio.ts`
   - `fetchJobs(filters: JobFilters): Promise<{ items: JobPosting[]; total: number }>`
   - 내부 필터 → API 요청변수 매핑: `keyword→recrutPbancTtl`, `regions→workRgnLst`, `hireTypes→hireTypeLst`, `recruitType→recrutSe`, `education→acbgCondLst`, `ncs→ncsCdLst`, `ongoingOnly→ongoingYn=Y`. 복수값은 **쉼표로 join** (OR 조건). **모든 필터가 서버에서 동작하므로 후처리 필터링은 하지 않는다**
   - 응답(`resultCode === 200`)을 zod로 검증한 뒤 `JobPosting`으로 변환. 라벨은 응답의 `*NmLst` 필드를 쉼표로 split해서 쓴다 (코드표 조회 불필요). 날짜는 `parseYmd`로, 필드 매핑은 api-notes 2절 표를 따른다
   - 정렬: API가 정렬 파라미터를 지원하지 않으므로 **현재 페이지 안에서만** 마감 임박순(기본)/최신 공고순으로 정렬한다. 화면에 "페이지 내 정렬"이라고 표시한다
3. `src/app/api/jobs/route.ts` (GET)
   - 쿼리스트링 → `JobFilters` (zod로 검증, `pageSize` 최대 50)
   - 외부 fetch에 `next: { revalidate: 3600 }` (**1시간 캐시**) → "자동 업데이트"
   - 오류는 `ApiErr`와 적절한 HTTP 상태로 응답 (키 오류 502, 파라미터 오류 400)

**프론트엔드** (`JobSection.tsx`, client component)
- 필터 바: 키워드 입력, 지역(다중), 고용형태(다중), 채용구분, 학력, NCS, "진행 중만" 토글, 초기화 버튼. **최초 값은 `USER_DEFAULT_FILTERS`**
- 필터 상태를 URL 쿼리에 반영해 새로고침해도 유지
- 목록 카드/테이블: 기관명, 제목(원문 새 탭 링크), 고용형태, 지역, 마감일 + D-day 배지 (D-3 이하는 강조), 채용인원
- **NEW 배지**: `seenJobIds`에 없는 공고. 섹션이 렌더되면 현재 목록 id를 seen에 추가
- 페이지네이션 (이전/다음 + 총 건수), 로딩 스켈레톤, 빈 결과, 오류 + 재시도
- 섹션 헤더에 "마지막 갱신: HH:mm"과 수동 새로고침 버튼
- (선택) 공고 마감일을 달력에 "담기": `source: "job"`, `category: "job"`

**테스트** (`tests/jobalio.test.ts`): `jobalio-list.json` 픽스처 → 변환 결과 스냅샷, 쉼표 구분 코드/라벨 split, 날짜 파싱, 필터 → 쿼리스트링 매핑, JSON/XML 오류 → `DataGoKrError`.

**완료 기준**
- [ ] 실제 키로 목록이 표시되고 필터를 바꾸면 결과가 달라진다
- [ ] 브라우저 Network 탭과 JS 번들에서 키 문자열을 찾을 수 없다
- [ ] 키를 일부러 틀리게 바꾸면 이 섹션만 오류 UI를 보이고 다른 섹션은 정상이다

**커밋**: `feat(jobs): JOB-ALIO recruitment list with filters and hourly refresh`

---

### Phase 3 — ② 국가자격 시험 일정 섹션

**백엔드**
1. `src/config/qnet.ts`
   - `QNET_BASE = "http://openapi.q-net.or.kr/api/service/rest/InquiryTestInformationNTQSVC"`
   - `GRADES = [{id:"PE",op:"getPEList",label:"기술사"},{id:"MC",op:"getMCList",label:"기능장"},{id:"E",op:"getEList",label:"기사·산업기사"},{id:"C",op:"getCList",label:"기능사"}]`, 기본값 `E`
   - `FAVORITE_JM = [{jmCd:"1320",label:"정보처리기사"}]` + `// TODO(사용자): 관심 종목 코드 추가` (코드는 Q-net 종목 검색에서 확인)
2. `src/lib/sources/qnet.ts`
   - `fetchQnetSchedules({ grade } | { jmCd }): Promise<ExamSchedule[]>`: `_type=json`으로 호출, `response.header.resultCode === "00"` 확인, `item`이 객체면 배열로 감싼다
   - `toYmd(v: number | string)`: `20260130` → `"2026-01-30"`, `"XXXXXXXX"`/빈 값 → `null`
   - **등급별 필드 → `ExamDateKind`**:
     | 응답 필드 | ExamDateKind |
     |-----------|--------------|
     | docregstartdt ~ docregenddt | writtenRegistration |
     | docexamdt (하루) | writtenExam |
     | docpassdt | writtenResult |
     | pracregstartdt ~ pracregenddt | practicalRegistration |
     | pracexamstartdt ~ pracexamenddt | practicalExam |
     | pracpassdt | finalResult |
   - **종목별(`getJMList`) 필드**: `docexamstartdt~docexamenddt` → writtenExam(기간), `pracpassstartdt~pracpassenddt` → finalResult(기간), 이름은 `"{jmfldnm} · {implplannm}"`. 나머지는 위와 같다
   - **회차 그룹핑** (`groupRounds`): `description`(종목별은 `implplannm`)이 같은 행을 묶는다
     - 필기 접수 시작일이 가장 이른 행 → `writtenRegistration`/`practicalRegistration` (정기)
     - 다른 행의 접수기간 중 정기와 **다른 것** → `writtenAdditionalRegistration`/`practicalAdditionalRegistration` 배열에 추가 (중복 제거)
     - 시험·발표일은 첫 행 기준
   - 날짜가 null이면 해당 kind를 생략한다 (예외로 던지지 않음). 예: 기능사 "필기면제검정"은 필기 일정이 없다
   - `key = "qnet:{grade}:{description}"` 또는 `"qnet:jm{jmCd}:{implplannm}"`
3. `src/app/api/qnet/schedules/route.ts`: `?grade=E` 또는 `?jmCd=1320` (둘 중 하나, zod 검증). 캐시 **24시간** (`revalidate: 86400`). Q-net이 http 전용이므로 `fetch("http://…")`를 쓴다 (서버 측이라 문제없음)

**프론트엔드** (`QnetSection.tsx`)
- 탭/셀렉트: 기술사 / 기능장 / 기사·산업기사 / 기능사 / **관심 종목**(`FAVORITE_JM`). 연도 선택은 없다 (API가 올해만 제공한다는 안내 문구 표시)
- 표: 회차명 | 필기 접수 | 필기 시험 | 필기 발표 | 실기 접수 | 실기 시험 | 최종 발표. 추가접수가 있으면 접수 칸 아래에 작게 "추가 MM.DD~MM.DD"
- **현재 진행 중인 기간**(오늘이 접수기간 안)은 "접수 중" 배지, 모든 일정이 지난 회차는 흐리게 (기본 숨김 토글)
- 각 행에 **[담기]** 버튼 → 모달에서 담을 항목 체크 (기본: 필기 접수, 필기 시험, 실기 접수, 실기 시험, 최종 발표 체크, 추가접수는 체크 해제) → Phase 5의 `addExamToCalendar()` 호출
- 이미 담긴 항목은 버튼이 "담김 ✓"으로 바뀌고 다시 누르면 담기 해제 옵션 제공

**테스트** (`tests/qnet.test.ts`): `qnet-e.json`(중복 회차 → 3개 회차로 그룹핑, 추가접수 추출), `qnet-c.json`(`XXXXXXXX` → 필기 kind 생략), `qnet-jm.json`(기간형 필드), 숫자 날짜 변환, `item` 단일 객체 정규화.

**완료 기준**
- [ ] 기사·산업기사 2026년 회차가 **3행**(제1~3회)으로 보인다 (원본 7행)
- [ ] 등급/관심 종목을 바꾸면 갱신된다
- [ ] (Phase 5 이후) 담기를 하면 달력에 표시된다

**커밋**: `feat(qnet): national qualification exam schedules`

---

### Phase 4 — ③ 토익 시험 일정 섹션 (크롤링)

**백엔드**
1. `src/lib/sources/toeic.ts`
   - `fetchToeicSchedules(): Promise<{ items: ExamSchedule[]; source: "live" | "fallback" }>`
   - Phase 0에서 정한 방식(①cheerio / ②내부 JSON / ③폴백 전용)으로 구현
   - 파싱 함수 `parseToeicSchedule(htmlOrJson): ExamSchedule[]`를 **분리**해서 픽스처로 테스트
   - 셀렉터는 파일 상단 상수로 모으고, 테이블 헤더 텍스트("시험일", "접수", "성적발표")로 열 위치를 찾아 마크업 변경에 덜 취약하게 만든다
   - 매핑: 시험일 → `exam`, 정기접수 → `registration`, **특별추가**(사이트 표기) → `additionalRegistration`, 성적발표 → `scoreRelease`. 각 값은 `DateRange[]` (길이 1). 테이블 구조는 api-notes 4절
   - `key = "toeic:{시험일 YYYY-MM-DD}"`
   - **실패 처리**: 네트워크 오류, 파싱 결과 0건, 날짜 파싱 실패율 50% 이상이면 `data/toeic-fallback.json`을 반환하고 `source: "fallback"`, 서버 로그에 경고
2. `data/toeic-fallback.json`: 공식 사이트를 보고 **다음 6개월 일정을 수동 입력**한 `ExamSchedule[]`. 갱신 방법을 README에 적는다.
3. `src/app/api/toeic/schedules/route.ts`: 캐시 **24시간**. 응답에 `source` 포함.

**프론트엔드** (`ToeicSection.tsx`)
- 표: 회차 | 시험일 | 정기접수 | 추가접수 | 성적발표, 지난 시험 숨김 토글 (기본: 숨김)
- `source === "fallback"`이면 "수동 입력 데이터 (자동 수집 실패)" 경고 배지와 원문 링크
- 각 행 **[담기]** (기본 체크: 정기접수, 시험일, 성적발표)

**테스트** (`tests/toeic.test.ts`): 픽스처 파싱 건수와 필드, 깨진 HTML이면 폴백, 날짜 형식 변형.

**완료 기준**
- [ ] 향후 토익 일정이 표시된다 (live 또는 fallback이 명시됨)
- [ ] robots/약관 판단 근거가 `docs/api-notes.md`에 있다
- [ ] 개발 중 반복 새로고침해도 원본 사이트 요청은 캐시 주기당 1회 이하다 (서버 로그로 확인)

**커밋**: `feat(toeic): YBM TOEIC schedule crawler with cache and fallback`

---

### Phase 5 — 사용자 데이터 저장소 & "담기" 연결

**작업**
1. `src/lib/storage/schema.ts`: 5장 모델의 zod 스키마, `emptyUserData()`, `migrate(raw)` (version 필드 기반, 지금은 v1)
2. `src/lib/storage/local-store.ts`: SSR에서 안전하게 동작 (`typeof window` 검사). 저장은 debounce 300ms. 다른 탭과 `storage` 이벤트로 동기화.
3. `src/hooks/useUserData.ts`: **하이드레이션 불일치 방지**. 서버 렌더와 첫 클라이언트 렌더에는 빈 상태와 `loaded=false`를 쓰고, `useEffect`에서 로드한다. 제공 API:
   - `addEvent`, `updateEvent`, `removeEvent`
   - `addExamToCalendar(schedule: ExamSchedule, kinds: ExamDateKind[])`: kind의 **기간마다** `UserEvent` 1개 생성 (`dates[kind]`는 배열), `sourceKey = "{schedule.key}:{kind}:{index}"`, **같은 sourceKey가 있으면 건너뜀** (중복 방지), 추가/중복 건수 반환 → 토스트 "3개 추가, 1개는 이미 담겨 있음"
   - `removeExamFromCalendar(scheduleKey)`: 해당 prefix의 이벤트 일괄 삭제
   - `isExamAdded(scheduleKey, kind?)`
   - `setPlan(monthKey, plan)`, `markJobsSeen(ids)`
4. `src/lib/calendar/to-events.ts`
   - `examToUserEvents(schedule, kinds)`: 제목 규칙 `"[{소스}] {회차명} · {kind 라벨}"`, kind → category 매핑 (접수류 → registration, 시험 → exam, 발표 → result)
   - `userEventToFullCalendar(e)`: **end + 1일 변환** (exclusive), category별 색상
5. `src/lib/storage/backup.ts`: `exportJson()`로 `career-dashboard-YYYYMMDD.json` 다운로드, `importJson(file, mode: "merge" | "replace")`. merge는 id/sourceKey 기준으로 중복 제거하고, 스키마 검증 실패 시 거부.

**테스트** (`to-events.test.ts`, `local-store.test.ts`): 중복 담기 방지, end exclusive 변환, 손상 데이터 복구, merge 중복 제거.

**완료 기준**
- [ ] ②·③에서 담기하면 localStorage에 이벤트가 생기고, 같은 항목을 다시 담아도 늘어나지 않는다
- [ ] 새로고침 후에도 유지되고 콘솔에 hydration 경고가 없다

**커밋 / push**: `feat(storage): local user data store and add-to-calendar flow` → push

---

### Phase 6 — ④ 내가 담은 시험 일정 달력

**작업** (`CalendarSection.tsx`, `"use client"`. FullCalendar는 `next/dynamic`으로 `ssr: false` 로드)
- `dayGridMonth` 기본, 툴바: 이전/오늘/다음 + 월 제목, 한국어 로케일 (`@fullcalendar/core/locales/ko`), 일요일 시작
- 이벤트 소스: `userData.events.map(userEventToFullCalendar)`
- 색상 범례: 시험 / 접수 / 발표 / 공부 / 채용 / 기타
- 소스 필터 체크박스: Q-net / TOEIC / 직접 입력 / 채용
- **이벤트 클릭** → 상세 모달 (제목, 기간, 메모, 소스) + [수정] (⑤ 폼에 로드하고 스크롤) + [삭제]
- **날짜 클릭** → ⑤ 폼의 시작일에 그 날짜를 채우고 `#add-event`로 스크롤
- 달력 아래 "다가오는 일정" 리스트: 오늘부터 30일 이내, D-day 포함, 최대 10개
- 한 칸에 이벤트가 많으면 `dayMaxEvents: 3` + "+n개"

**완료 기준**
- [ ] 담은 시험의 접수기간(범위)이 마지막 날까지 정확히 칠해진다 (end 경계 확인)
- [ ] 클릭/수정/삭제가 즉시 반영된다
- [ ] 모바일 폭(375px)에서 레이아웃이 깨지지 않는다

**커밋**: `feat(calendar): monthly calendar of saved exam schedules`

---

### Phase 7 — ⑤ 달력에 일정 추가 폼

**작업** (`EventFormSection.tsx`)
- 필드: 제목(필수, 1~60자), 분류(category), 시작일(필수), 종료일(선택, 시작일 이상), 메모(최대 500자), 색상(선택: 기본 팔레트 6~8색)
- 모드: **추가** / **수정** (달력에서 넘어온 경우 이벤트 로드, [취소] 버튼, 소스가 qnet/toeic인 이벤트도 제목·메모·색상 수정 허용)
- 검증 오류는 필드 아래 표시. 저장하면 토스트를 띄우고 폼을 초기화하며, 달력은 해당 월로 이동 (선택)
- 빠른 입력 프리셋 (선택): "공부 D-30 카운트" 같은 템플릿은 범위 밖, 구현하지 않음

**완료 기준**
- [ ] 추가한 일정이 ④에 즉시 표시된다
- [ ] 종료일 < 시작일이면 저장되지 않는다
- [ ] 달력에서 [수정]을 누르면 폼이 채워지고 저장 시 기존 이벤트가 갱신된다 (새로 생기지 않음)

**커밋**: `feat(event-form): add and edit calendar events`

---

### Phase 8 — ⑥ 1년치 월별 계획

**작업** (`YearPlanSection.tsx`)
- 연도 선택 (기본: 올해, ±1년). **12개월 카드 그리드** (데스크톱 4×3, 태블릿 3×4 또는 2×6, 모바일 1열)
- 카드 내용:
  - 월 제목, **이번 달** 카드 강조
  - **월 목표** 한 줄 입력 (`goal`)
  - **할 일 체크리스트**: 추가 / 수정(인라인) / 완료 체크 / 삭제 / 순서 위·아래 이동
  - 진행률 바 (완료 / 전체)
  - **이 달의 일정 요약**: ④ 이벤트 중 해당 월에 걸치는 시험(exam)·접수(registration) 건수와 상위 3개 제목 (클릭하면 달력이 그 달로 이동)
  - 메모 (접이식)
- 저장 키: `plans["YYYY-MM"]`. 입력 중 자동 저장 (debounce)
- 섹션 하단: **[JSON 내보내기] [JSON 가져오기(병합/덮어쓰기)]** 백업 버튼. 사용자 데이터 전체 대상이며 Phase 5의 `backup.ts`를 쓴다

**완료 기준**
- [x] 12개 카드 모두에서 목표·할 일 CRUD가 동작하고 새로고침 후 유지된다
- [x] 연도를 바꾸면 해당 연도의 계획이 보인다
- [x] 달력에 담은 시험이 해당 월 카드의 요약에 나타난다
- [ ] 내보낸 JSON을 다른 브라우저에서 가져오면 동일하게 복원된다 (같은 브라우저 합치기만 E2E로 확인. 배포 후 localhost → Render 이전 때 확인)

**커밋**: `feat(year-plan): 12-month planner with event summary and backup`

---

### Phase 9 — 품질 마감

**체크리스트**
- [x] **반응형**: 375 / 768 / 1280px에서 6개 섹션 모두 확인
- [x] **접근성**: 버튼·입력 `label`, 모달 포커스 트랩과 ESC 닫기, 색상만으로 정보 전달하지 않음 (배지에 텍스트 포함), 대비 4.5:1
- [x] **오류 격리**: 세 외부 소스를 각각 강제로 실패시켜도 나머지 섹션은 정상
- [x] **로딩 상태**: 모든 비동기 섹션에 스켈레톤/스피너
- [x] **보안**: `git grep -n -i "servicekey"` 결과가 코드의 파라미터 이름 외에 없음. `NEXT_PUBLIC_` 접두사로 키를 노출하지 않음. 외부 링크는 `rel="noopener noreferrer"`. 크롤링 텍스트는 React 텍스트로만 렌더 (`dangerouslySetInnerHTML` 금지)
- [x] **성능**: 첫 화면에서 외부 API를 병렬 호출 (섹션별 독립 fetch). FullCalendar는 동적 import
- [x] `npm run lint && npm run typecheck && npm run test && npm run build` 모두 통과
- [x] `README.md` (스크린샷은 배포 후 추가 예정): 소개, 설치(`npm i`), `.env.local` 설정법 (**Decoding 키** 강조), 실행, 테스트, 토익 폴백 JSON 갱신 방법, 데이터 백업 안내 (localStorage는 브라우저별 저장)

**커밋 / push**: `chore: polish, a11y, docs` → push

---

### Phase 10 — 배포 (Render 파일럿)

> 사용자 결정으로 배포 대상을 Vercel → **Render**로 바꿨다. 저장소에 준비된 것: `render.yaml`, `.node-version`, `package.json`의 `engines`, `scripts/check-deploy.ts`.

1. (사용자) Render 가입 → GitHub 계정 연결 → `Aringco/future_work` 접근 허용
2. (사용자) **New → Blueprint** → 저장소 선택 → `render.yaml` 인식 → `DATA_GO_KR_SERVICE_KEY`에 **Decoding 키** 입력 → Apply
3. 빌드: `npm ci --include=dev && npm run build`, 시작: `npm start` (`next start`가 `$PORT` 사용), 헬스체크 `/api/health`
4. 배포 후 확인: `npm run check:deploy -- https://<서비스>.onrender.com` → 4개 항목(키·잡알리오·Q-net·토익)이 모두 ✅
5. 브라우저에서 6개 섹션, 담기·달력·연간 계획 동작 확인

**완료 기준**
- [x] `check:deploy` 모두 정상 (해외 IP 차단 여부 확인 포함) — 2026-12-09 https://career-dashboard-4o1a.onrender.com 4/4
- [x] 키는 Render 환경변수에만 있음 (저장소·로그에 없음)

**커밋 / push**: `chore(deploy): render blueprint and deploy check` → push

### Phase 11 — 자체 서버 이전 (career.tupd.site)

> Render + Supabase 클라우드 → 개인 서버 한 대 (Xeon E5-2667, 64GB). 앱은 Docker, Supabase는 공식 Docker 구성(`self-hosted/v0.8.6`)을 그대로 써서 코드 변경 없이 Google 로그인·RLS·사용자 ID를 유지한다. 절차: `docs/self-hosting.md`.

- 준비된 것: `Dockerfile`(standalone, `NEXT_OUTPUT=standalone`일 때만 — Render 빌드는 그대로), `deploy/`(compose·Caddy·Supabase 덮어쓰기·설치·배포·백업·복원·클라우드 이전 스크립트), 개인정보처리방침·이용약관의 자체 서버판(`HOSTING_MODE=self`)
- 로컬 Docker 검증: 앱 컨테이너 E2E 101/101, `check:deploy` 9/9, Supabase 설치 스크립트, RLS·크기 제한·rev 충돌, Google 로그인 시작 리디렉션, 백업→복원, Caddy 경로 차단(`/auth/v1`·`/rest/v1`만 공개)

**완료 기준** (사용자: 서버·DNS·공유기·Google 콘솔)
- [ ] `server-check.sh` 문제 0건
- [ ] `https://career.tupd.site`에서 `check:deploy` 9/9, Google 로그인·동기화 확인
- [ ] 클라우드 데이터 이전, 매일 백업 타이머·서버 밖 사본
- [ ] 1주 병행 후 Render·Supabase 클라우드 정리

---

## 7. 리스크와 대응

| 리스크 | 증상 | 대응 |
|--------|------|------|
| 인증키 이중 인코딩 | `SERVICE_KEY_IS_NOT_REGISTERED_ERROR` | Decoding 키 + `URLSearchParams` 1회 인코딩 (4.1) |
| 승인 직후 키 미동기화 | 위와 동일 | 1~2시간 후 재시도. 코드 수정 전에 의심할 것 |
| 오류 응답이 XML | JSON 파싱 예외 | `parseDataGoKrResponse`에서 XML 감지 |
| API 스펙이 문서와 다름 | 필드 undefined | Phase 0 픽스처 기준으로 구현, zod 검증 |
| YBM 마크업 변경 / 차단 | 0건 파싱 | 헤더 텍스트 기반 열 탐색, 폴백 JSON, 경고 배지 |
| robots/약관상 크롤링 불가 | — | 폴백 JSON만 운영 (Phase 0에서 결정) |
| FullCalendar end 배타적 | 범위가 하루 짧게 표시 | `to-events.ts`에서 +1일, 테스트로 고정 |
| SSR과 localStorage 충돌 | hydration 경고 | `useEffect` 로드, 달력 `ssr:false` |
| 시간대 차이 (Render 서버는 UTC) | D-day가 하루 어긋남 | 모든 "오늘" 계산은 `todayKST()` |
| 브라우저 데이터 유실 | 계획/일정 사라짐 | JSON 내보내기/가져오기, 손상 시 자동 백업 |
| 해외 리전(Render 싱가포르)에서 국내 사이트 접근 차단 | 잡알리오/Q-net 502, 토익 fallback | `npm run check:deploy`로 확인. 막히면 국내 리전 호스팅(예: 국내 클라우드) 검토 |
| Render 무료 플랜 절전 | 15분 무접속 후 첫 접속 30~60초 지연, 서버 캐시 초기화 | 파일럿에서는 감수. 상시 운영 시 유료 플랜 |

### 구현 중 바뀐 점 (원래 계획 대비)

| 항목 | 계획 | 실제 |
|------|------|------|
| UI | Tailwind CSS | Material UI v9 (사용자 요청) |
| 날짜 | date-fns | 자체 `date.ts` (의존성 없음) |
| 달력 | FullCalendar | FullCalendar **v6** 고정 (v7과 패키지 버전 불일치) |
| Q-net | data.go.kr 게이트웨이 | Q-net OpenAPI (`openapi.q-net.or.kr`, 등급 탭 + 관심 종목 탭) |
| 테스트 설정 | `vitest.config.ts` | `vitest.config.mts` (ESM) |
| E2E | 없음 | `playwright-core` + 로컬 Edge, `npm run e2e -- <URL> [스크린샷폴더]` |
| 배포 | Vercel `icn1` | Render 파일럿 (`render.yaml`) |
| ①②③ 화면 | 표 + 섹션 카드 | 아코디언 + 카드 캐러셀(한 번에 5장). 채용은 전체 기준 마감 임박순(서버에서 최대 1,000건 받아 정렬) |
| Q-net 종목 | 등급 탭 + 고정 관심 종목 | 종목 목록 API로 검색해 관심 종목 추가(최대 10개, localStorage `savedQnetFilters.jm`) |
| 연간 계획 | 목표 직접 입력 | 담은 일정이 그 달 `targets`(목표)로 자동 삽입·삭제, 직접 입력 목표와 별도 |
| 채용 상세 | 원문 링크 | 잡알리오 상세 API의 첨부문서(직무기술서 우선) 목록 + 서버 프록시 내려받기 + 모달 오른쪽 미리보기(HWP/HWPX: `@rhwp/core` WASM, PDF: 내장 뷰어) |
| 채용공고 담기 | 마감일 1개 | 접수 기간 + 전형절차 문구에서 찾은 서류·필기·면접·발표·임용 날짜 전부, 달마다 목표. 상세 API `steps[].rsnOcrnYmd`는 대부분 비어 있어 미사용. 예전에 담긴 `job:{id}:deadline`도 담김으로 인식 |
| ② 섹션 이름 | 국가자격 시험 일정 | **자격사항** (Q-net + Q-net 밖 자격) |
| ③ 섹션 | 토익 시험 일정 | **어학자격**: TOEIC·TOEIC Speaking·TEPS·JPT·JLPT·HSK·FLEX를 칩으로 골라 보기(`savedLangTests`), TOEFL·OPIc·G-TELP는 안내만 (docs/api-notes.md 6절) |
| Q-net 밖 자격 | 안내만 | 리눅스마스터(KAIT 페이지)·네트워크관리사(ICQA 페이지)·한국사/데이터자격검정(공공데이터포털 odcloud, 활용신청 필요)을 `source: "cert"`로 같은 카드·달력·목표 흐름에. dataq.or.kr 사이트 자체는 robots.txt가 막아 수집하지 않고 공공데이터포털 데이터만 사용. 컴활(robots 금지)·AICE(공개 데이터 없음)는 안내만 |
| 지방공공기관 채용 | 없음 | 2026-12 추가: 메인 ② **지방공공기관 채용공고** (한국지역정보개발원 채용정보 API 15159757, 시도 16곳을 4곳씩 나눠 받아 시도별 1시간 캐시, 한 시도가 실패해도 나머지 표시). 섹션 순서는 ① 공공기관 ② 지방공공기관 ③ 자격사항 ④ 어학자격. 원문 사이트(job.cleaneye.go.kr)는 robots.txt가 모두 막아 링크만 걸고 수집하지 않음 |
| 신입 초봉 순위 | 없음 | 2026-12 추가: 국가 = ALIO 단일항목 통계 「신입사원 초임」 기관별 순위(공공데이터포털 API 없음, ALIO 화면 JSON) + 「신입사원 평균초임」 기관 유형별 표, 지방 = 신입사원 평균임금 API(15056680, 지방공기업만, 최근 공시 연도). 합계 6천만원 초과 공시값은 순위에서 제외 |
| 필터 기억 | 주소창만 | ①·② 필터를 사용자 데이터(`savedJobFilters`·`savedLocalJobFilters`)에 저장해 다음 방문에 적용. 주소창 > 저장값 > 기본값, 초기화하면 저장값 삭제 |
| 테마·폰트 | 라이트, 시스템 폰트 | 라이트/다크(운영체제 따름 + 스위치), 나눔스퀘어 네오 + Noto Sans KR(영문) |

---

## 8. 범위 밖 (확장 아이디어, 지금은 구현하지 않음)

- ~~여러 기기 동기화 (Supabase/Firebase + 로그인)~~ → 2026-12 구현: Supabase Google 로그인 + `user_data` 테이블 동기화, 내 공간(`/my`: 달력|이번 달 계획, 전체 보기, 일정 추가). 메인 ①②③은 장바구니처럼 담을 항목에 모아 [내 공간에 담기 →]. localStorage는 캐시로 유지 (docs/supabase-setup.md). 2026-12 자체 서버 전환 때 Supabase → Auth.js(Google 로그인) + SQLite(`/api/account/data`)로 교체 (docs/self-hosting.md)
- 2026-12 추가: 내 공간을 슬라이드 3장(내 일정 | 다가오는 일정 · 이번 달 계획 | 일정 추가 · 연간 월별 계획)으로, 집 아이콘(첫 화면)·톱니바퀴(보일 화면). 새 기능은 슬라이드 한 장씩 추가 (`src/components/my/MySpace.tsx`의 SLIDE_IDS). 관련 일정 일괄 삭제, 월 목표는 날짜가 맞는 일정에 연결(달력에서 지우면 계획에서도 사라짐), 목표 여러 개 직접 입력. 내 발자취(`/footprints`): 지난 일정 기록(응시·미응시 사유·합격·점수·소감) → 보관함, 불합격·미응시 뒤 일정 일괄 삭제, 일정 비율 파이·단계별 진척·어학 점수 막대
- 2026-12-09 추가: 내 발자취를 내 공간 슬라이드로 옮김(`/footprints`는 `/my?slide=footprints`로 이동, 상단 메뉴 탭 제거 → 배지는 내 공간 메뉴·슬라이드 이름에). 새 슬라이드 **입사지원 정보**: 공공기관 NCS 기반 입사지원서 칸(자격사항·학교성적[학력 + 학교교육 교과목]·직업교육·경험사항·경력사항)을 저장(`src/lib/resume.ts`, `src/components/my/ResumeSlide.tsx`, 계정 데이터 `resume`). 설정 문구 "보일 화면" → "보이는 화면"
- 2026-12-09 추가: KCA(한국방송통신전파진흥원) 국가기술자격 15종목을 자격사항 검색에 추가. 2027년도 연간시험일정을 `data/kca-schedule.json`에 옮겨 적고(`src/lib/sources/kca-parse.ts`가 종목별 회차로 풀어냄) `provider: "kca"`로 같은 카드·달력 흐름에. TOEIC의 폴백 데이터처럼 파일을 쓰되 자동 수집은 없음 → 새 연간 일정이 공고되면(보통 11~12월) 파일 갱신
- 2026-12-09 추가: 입사지원 정보 — 자격증명·발급기관 추천(자격 구분별, `CERT_PRESETS` + Q-net 종목 목록), 교육시간 단위 H, PDF로 내보내기(인쇄용 화면 `/my/resume-print` → 브라우저 'PDF로 저장', 서버로 보내지 않음). KCA(정보통신기사·무선설비기사 등) 일정 자동 수집은 보류: 공공데이터는 1회성 HWP 파일뿐이고 cq.or.kr은 대기열(NetFunnel)을 거쳐야 열림
- 공휴일 표시 (공공데이터포털 특일정보 API)
- 마감 임박 알림 (이메일/푸시)
- 채용공고 상세 페이지, 즐겨찾기
- TOEIC Speaking/Writing, 기타 어학시험 일정

---

## 부록 A. 요구사항 → Phase 추적표

| # | 사용자 요구사항 | 구현 Phase | 검증 방법 |
|---|----------------|-----------|-----------|
| R1 | 잡알리오 API로 **특정 조건 필터링**한 채용공고 목록 | Phase 2 | 필터 변경 시 결과 변화, `USER_DEFAULT_FILTERS` 적용 확인 |
| R2 | 채용공고가 **업데이트**됨 | Phase 2 | 1시간 캐시 갱신, 수동 새로고침, NEW 배지, 마지막 갱신 시각 |
| R3 | 그 아래 **한국산업인력공단 자격증 스케줄 (API)** | Phase 3 | 등급별·관심 종목별 회차 표 (Q-net OpenAPI) |
| R4 | 그 아래 **YBM 토익 시험 스케줄 (크롤링)** | Phase 4 | live/fallback 표시, 24시간 캐시 |
| R5 | 그 아래 **내가 담은 시험 일정 달력** | Phase 5 (담기) + Phase 6 (달력) | ②·③ 담기 → 달력 표시, 중복 방지 |
| R6 | 그 아래 **달력에 추가할 수 있는 입력** | Phase 7 | 추가·수정 → 달력 즉시 반영 |
| R7 | 그 아래 **1년치 월별 계획** | Phase 8 | 12개월 카드 CRUD, 연도 전환, 일정 요약 |
| R8 | 섹션 **세로 순서** ①→⑥ | Phase 1 (골격), Phase 9 (최종 확인) | 페이지에서 육안 확인 |
| R9 | **API 키 신청 완료** 상태 반영 | Phase 0 (`.env.local`, 스파이크), Phase 1 (`env.ts`), Phase 10 (배포 환경변수) | `/api/health`, 실데이터 표시 |
| R10 | **Git 리포지토리 생성 완료** 상태 반영 | Phase 0 (`remote add`, 키 보호 `.gitignore`), 각 Phase 커밋 | `git remote -v`, `.env.local` 미추적 |

## 부록 B. 최종 인수 체크리스트

- [ ] R1~R10 모두 "검증 방법" 통과
- [ ] 이 문서의 모든 `🔎 검증 필요`가 `docs/api-notes.md`에서 확정됨
- [ ] 저장소 어디에도 API 키 값이 없음
- [ ] `npm run lint && npm run typecheck && npm run test && npm run build` 통과
- [ ] 배포 URL 정상 동작

## 부록 C. 참고 출처

- 공공데이터포털: https://www.data.go.kr (각 서비스 상세 → 활용가이드/코드표, 마이페이지 → End Point)
- 국가자격 시험일정 서비스 후보 페이지 (🔎 미확인): https://www.data.go.kr/data/15074408/openapi.do
- 공공데이터 OpenAPI 요청변수 정리 (2차 자료): https://wikidocs.net/475747 (잡알리오), https://wikidocs.net/475724 (산업인력공단)
- YBM 한국TOEIC위원회 공식 사이트 (시험일정 페이지 URL은 Phase 0에서 확정)

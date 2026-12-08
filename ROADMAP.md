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

- [x] 공공데이터포털(data.go.kr) API 활용신청 **완료** (잡알리오·산업인력공단 시험일정). 인증키 보유.
- [x] GitHub 원격 리포지토리 **생성 완료**. 단, 로컬 폴더 `future_work`는 **아직 git 저장소가 아님**. Phase 0에서 연결.
- [ ] 로컬 폴더에는 이 `ROADMAP.md`만 있음.

### 0.3 사용자 결정이 필요한 항목 (구현을 막지 않음. 기본값으로 진행)

| 항목 | 기본값 (사용자가 바꾸지 않으면 이대로) | 수정 위치 |
|------|------------------------------------|-----------|
| 채용공고 필터 조건 | 진행 중 공고만, 키워드 없음, 전체 지역 | `src/config/job-filters.ts`의 `USER_DEFAULT_FILTERS` |
| 관심 자격 구분 | `T`(국가기술자격) | `src/config/qnet.ts` |
| 원격 리포 URL | `<REPO_URL>` 자리표시자 | Phase 0 명령어 |
| 배포 대상 | Vercel (서울 리전 `icn1`) | Phase 10 |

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
| 런타임 | Node.js 20 LTS 이상, npm | |
| 스타일 | Tailwind CSS | |
| 달력 | FullCalendar (`@fullcalendar/react`, `daygrid`, `interaction`) (MIT) | 월간 달력, 한국어 로케일, 날짜 클릭 |
| 크롤링 | `cheerio` (정적 HTML일 때) | Phase 0 결과에 따라 내부 JSON 엔드포인트 호출로 대체 가능 |
| 검증 | `zod` | 외부 응답 및 로컬 저장 데이터 스키마 검증 |
| 날짜 | `date-fns` + `@date-fns/tz` | KST 처리 |
| 테스트 | `vitest` (+ `@testing-library/react`) | 파서·변환 로직 단위 테스트 |
| 사용자 데이터 저장 | **브라우저 localStorage + JSON 내보내기/가져오기** | 개인용 사이트. 서버리스 환경에서는 파일 쓰기 불가, DB는 인증 범위까지 늘어남. 저장소는 인터페이스로 추상화해 추후 DB로 교체 가능 |
| 배포 | Vercel (`regions: ["icn1"]`) | 국내 사이트 크롤링·API 지연 최소화 |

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
├─ vercel.json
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
| 확인된 요청변수 | `sn`(공고 일련번호), `workRgnLst`(근무지역), `acbgCondLst`(학력), `hireTypeLst`(고용형태), `instClsf`(기관분류) 외 다수 | 일부 확인 ([출처](https://wikidocs.net/475747)) |
| 추정 요청변수 | `numOfRows`, `pageNo`, `resultType=json`, `recrutSe`(신입/경력), `ncsCdLst`(NCS), `recrutPbancTtl`(제목 검색), `pbancBgngYmd`/`pbancEndYmd`(공고기간), `ongoingYn`(진행중) | 🔎 검증 필요 |
| 코드표 | 지역·학력·고용형태·NCS 코드 | 🔎 활용가이드(첨부 문서)의 코드표에서 `config/job-filters.ts`로 옮김 |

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

### 4.3 한국산업인력공단 — 국가자격 시험일정 조회 서비스

| 항목 | 값 | 상태 |
|------|-----|------|
| 서비스명 | 한국산업인력공단_국가자격 시험일정 조회 서비스 | 확인 |
| 엔드포인트 | `https://apis.data.go.kr/B490007/qualExamSchd/getQualExamSchdList` | ✅ 존재 확인 (Phase 0) |
| 요청변수 | `implYy`(시행년도, **필수**), `qualgbCd`(자격구분, 선택), `jmCd`(종목코드, 선택), `numOfRows`, `pageNo`, `dataFormat=json` | `implYy`·`qualgbCd`·`jmCd`는 2차 자료로 확인 ([wikidocs 카탈로그](https://wikidocs.net/475724)). 나머지 🔎. 공식 서비스 페이지 후보: [data.go.kr 15074408](https://www.data.go.kr/data/15074408/openapi.do) 🔎 (시험일정 서비스가 맞는지 미확인) |
| `qualgbCd` 값 | `T` 국가기술자격, `C` 과정평가형, `W` 일학습병행, `S` 국가전문자격 | 확인 (같은 기관의 국가자격 시행계획 API 기준. 이 서비스에서도 동일한지 🔎) |
| 응답 필드 (예상) | `implYy`, `implSeq`(회차), `qualgbCd`, `qualgbNm`, `description`(회차 설명), `docRegStartDt`/`docRegEndDt`(필기 접수), `docExamStartDt`/`docExamEndDt`(필기 시험), `docPassDt`(필기 발표), `pracRegStartDt`/`pracRegEndDt`(실기 접수), `pracExamStartDt`/`pracExamEndDt`(실기 시험), `pracPassDt`(최종 발표) | 🔎 검증 필요 |
| 종목코드 | 특정 종목(예: 정보처리기사) 필터에 `jmCd` 필요. 별도 "국가자격 종목 목록" 서비스가 있을 수 있음 | 🔎 확인 후, 필요하면 **주요 종목 코드만 `config/qnet.ts`에 상수로** 두고 별도 API 연동은 하지 않음 |

**내부 타입** (`src/types/exam.ts`):

```ts
export type ExamDateKind =
  | "writtenRegistration" | "writtenExam" | "writtenResult"
  | "practicalRegistration" | "practicalExam" | "finalResult"   // Q-net
  | "registration" | "additionalRegistration" | "exam" | "scoreRelease"; // TOEIC

export interface DateRange { start: string; end: string } // YYYY-MM-DD, end 포함(inclusive)

export interface ExamSchedule {
  key: string;                 // 고유키. 예) "qnet:2026-1-T" / "toeic:2026-03-08"
  source: "qnet" | "toeic";
  name: string;                // 예) "2026년 정기 기사 제1회" / "제5xx회 TOEIC"
  category?: string;           // qualgbNm 등
  dates: Partial<Record<ExamDateKind, DateRange>>;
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
  savedQnetFilters?: { qualgbCd?: string; jmCd?: string };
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
  3. Q-net 시험일정: `implYy=<올해>&qualgbCd=T` → `qnet-schedule.json`
  4. 잘못된 키로 1회 호출 → `datagokr-error.xml` (오류 포맷 확보)
  5. TOEIC: `robots.txt` 확인 결과를 콘솔에 출력, 시험일정 페이지 원본 → `toeic-schedule.html` (또는 XHR 응답 → `.json`)
- 수동 확인: data.go.kr 마이페이지에서 각 서비스의 **End Point, 활용가이드(코드표)**를 내려받아 확인한다.
- 확정 결과를 `docs/api-notes.md`에 기록한다: 엔드포인트, 형식 파라미터 이름, 요청변수 목록과 코드표, 응답 필드 매핑, 페이징 방식(totalCount 위치), TOEIC 수집 방식(①/②/③)과 robots 판단 근거.

**완료 기준**
- [ ] `git remote -v`에 origin이 보인다
- [ ] `git status`에 `.env.local`이 안 보이고 `.env.example`은 보인다
- [ ] `npm run dev`로 기본 페이지가 뜬다
- [ ] 픽스처 4~5개가 저장되었고 `git grep -n -i "servicekey=" -- tests docs`의 결과가 없다
- [ ] `docs/api-notes.md`에서 이 문서의 모든 `🔎` 항목이 확정되었다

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
4. `src/lib/datagokr.ts`: `buildDataGoKrUrl` (4.1절), `parseDataGoKrResponse(text)`: XML 오류 감지 → `DataGoKrError(code, message)`. JSON `resultCode`/헤더 검사 (Phase 0에서 확정한 구조로).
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
   - Phase 0에서 확정한 **코드표**(지역·고용형태·학력·채용구분·NCS·기관분류)를 `{ code, label }[]`로 정의
   - `USER_DEFAULT_FILTERS: JobFilters` + `// TODO(사용자): 원하는 조건으로 수정` 주석
2. `src/lib/sources/jobalio.ts`
   - `fetchJobs(filters: JobFilters): Promise<{ items: JobPosting[]; total: number }>`
   - 내부 필터 → API 요청변수 매핑 (복수값 구분자는 명세서대로, 🔎 보통 `,`)
   - 응답을 zod로 검증한 뒤 `JobPosting`으로 변환 (코드는 라벨로, 날짜는 `parseYmd`로)
   - API가 지원하지 않는 필터(예: 키워드)는 **서버에서 후처리 필터링**하고 그 사실을 `docs/api-notes.md`에 기록
   - 정렬: 마감 임박순(기본), 최신 공고순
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

**테스트** (`tests/jobalio.test.ts`): 픽스처 → 변환 결과 스냅샷, 코드→라벨, 날짜 파싱, 후처리 키워드 필터, XML 오류 → `DataGoKrError`.

**완료 기준**
- [ ] 실제 키로 목록이 표시되고 필터를 바꾸면 결과가 달라진다
- [ ] 브라우저 Network 탭과 JS 번들에서 키 문자열을 찾을 수 없다
- [ ] 키를 일부러 틀리게 바꾸면 이 섹션만 오류 UI를 보이고 다른 섹션은 정상이다

**커밋**: `feat(jobs): JOB-ALIO recruitment list with filters and hourly refresh`

---

### Phase 3 — ② 국가자격 시험 일정 섹션

**백엔드**
1. `src/config/qnet.ts`: `QUALGB = [{code:"T",label:"국가기술자격"},{code:"C",…},{code:"W",…},{code:"S",…}]`, 기본값 `T`. (필요 시) 주요 종목 `jmCd` 상수.
2. `src/lib/sources/qnet.ts`: `fetchQnetSchedules({ year, qualgbCd?, jmCd? }): Promise<ExamSchedule[]>`
   - 응답 필드 → `ExamSchedule.dates` 매핑:
     | 응답 필드 | ExamDateKind |
     |-----------|--------------|
     | docRegStartDt ~ docRegEndDt | writtenRegistration |
     | docExamStartDt ~ docExamEndDt | writtenExam |
     | docPassDt | writtenResult |
     | pracRegStartDt ~ pracRegEndDt | practicalRegistration |
     | pracExamStartDt ~ pracExamEndDt | practicalExam |
     | pracPassDt | finalResult |
   - 빈 값이나 파싱 실패한 날짜는 해당 kind를 생략 (예외로 던지지 않음)
   - `key = "qnet:{implYy}-{implSeq}-{qualgbCd}[-{jmCd}]"`
   - 페이징이 있으면 전 페이지를 순회해 합친다 (`totalCount` 기준, 최대 10페이지 안전장치)
3. `src/app/api/qnet/schedules/route.ts`: `?year=2026&qualgbCd=T&jmCd=`. 캐시 **24시간** (`revalidate: 86400`).

**프론트엔드** (`QnetSection.tsx`)
- 연도 선택 (올해 / 내년), 자격구분 선택, (선택) 종목 선택
- 표: 회차명 | 필기 접수 | 필기 시험 | 필기 발표 | 실기 접수 | 실기 시험 | 최종 발표
- **현재 진행 중인 기간**(오늘이 접수기간 안)은 "접수 중" 배지, 지난 회차는 흐리게
- 각 행에 **[담기]** 버튼 → 모달에서 담을 항목 체크 (기본: 필기 접수, 필기 시험, 실기 접수, 실기 시험, 발표일 전부 체크) → Phase 5의 `addExamToCalendar()` 호출
- 이미 담긴 항목은 버튼이 "담김 ✓"으로 바뀌고 다시 누르면 담기 해제 옵션 제공

**테스트** (`tests/qnet.test.ts`): 필드 매핑, 빈 날짜, key 생성, 다중 페이지 병합.

**완료 기준**
- [ ] 올해 국가기술자격 회차 일정이 표로 보인다
- [ ] 연도·자격구분을 바꾸면 갱신된다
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
   - 매핑: 시험일 → `exam`, 정기접수 → `registration`, 추가접수 → `additionalRegistration`, 성적발표 → `scoreRelease`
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
   - `addExamToCalendar(schedule: ExamSchedule, kinds: ExamDateKind[])`: kind마다 `UserEvent` 1개 생성, `sourceKey = "{schedule.key}:{kind}"`, **같은 sourceKey가 있으면 건너뜀** (중복 방지), 추가/중복 건수 반환 → 토스트 "3개 추가, 1개는 이미 담겨 있음"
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
- [ ] 12개 카드 모두에서 목표·할 일 CRUD가 동작하고 새로고침 후 유지된다
- [ ] 연도를 바꾸면 해당 연도의 계획이 보인다
- [ ] 달력에 담은 시험이 해당 월 카드의 요약에 나타난다
- [ ] 내보낸 JSON을 다른 브라우저에서 가져오면 동일하게 복원된다

**커밋**: `feat(year-plan): 12-month planner with event summary and backup`

---

### Phase 9 — 품질 마감

**체크리스트**
- [ ] **반응형**: 375 / 768 / 1280px에서 6개 섹션 모두 확인
- [ ] **접근성**: 버튼·입력 `label`, 모달 포커스 트랩과 ESC 닫기, 색상만으로 정보 전달하지 않음 (배지에 텍스트 포함), 대비 4.5:1
- [ ] **오류 격리**: 세 외부 소스를 각각 강제로 실패시켜도 나머지 섹션은 정상
- [ ] **로딩 상태**: 모든 비동기 섹션에 스켈레톤/스피너
- [ ] **보안**: `git grep -n -i "servicekey"` 결과가 코드의 파라미터 이름 외에 없음. `NEXT_PUBLIC_` 접두사로 키를 노출하지 않음. 외부 링크는 `rel="noopener noreferrer"`. 크롤링 텍스트는 React 텍스트로만 렌더 (`dangerouslySetInnerHTML` 금지)
- [ ] **성능**: 첫 화면에서 외부 API를 병렬 호출 (섹션별 독립 fetch). FullCalendar는 동적 import
- [ ] `npm run lint && npm run typecheck && npm run test && npm run build` 모두 통과
- [ ] `README.md`: 소개, 스크린샷 자리, 설치(`npm i`), `.env.local` 설정법 (**Decoding 키** 강조), 실행, 테스트, 토익 폴백 JSON 갱신 방법, 데이터 백업 안내 (localStorage는 브라우저별 저장)

**커밋 / push**: `chore: polish, a11y, docs` → push

---

### Phase 10 — 배포 (Vercel)

1. Vercel에서 GitHub 리포 Import
2. 프로젝트 Settings → Environment Variables에 `DATA_GO_KR_SERVICE_KEY` (Production/Preview) 등록
3. `vercel.json`:
   ```json
   { "regions": ["icn1"] }
   ```
4. 배포 후 확인: `/api/health`, 6개 섹션 정상, 캐시 동작 (두 번째 로드가 빠른지)
5. (선택) data.go.kr 일일 트래픽 한도 확인. 캐시 주기(1h/24h) 기준이면 한도에 한참 못 미친다

**완료 기준**
- [ ] 배포 URL에서 모든 섹션 정상
- [ ] 키는 Vercel 환경변수에만 있음

**커밋 / push**: `chore: vercel deploy config` → push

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
| 시간대 차이 (Vercel은 UTC) | D-day가 하루 어긋남 | 모든 "오늘" 계산은 `todayKST()` |
| 브라우저 데이터 유실 | 계획/일정 사라짐 | JSON 내보내기/가져오기, 손상 시 자동 백업 |

---

## 8. 범위 밖 (확장 아이디어, 지금은 구현하지 않음)

- 여러 기기 동기화 (Supabase/Firebase + 로그인), `UserDataStore` 인터페이스로 교체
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
| R3 | 그 아래 **한국산업인력공단 자격증 스케줄 (API)** | Phase 3 | 연도·자격구분별 회차 표 |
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

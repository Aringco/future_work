# API 스펙 확정 노트 (Phase 0)

> `ROADMAP.md`의 `🔎 검증 필요` 항목을 실제 호출로 확정해 기록하는 문서.
> 원본 응답은 `tests/fixtures/`에 있다 (`npm run probe`로 재생성, 키는 `<REDACTED>`로 치환됨).
> 상태 표기: ✅ 확정 · ⏳ 인증키로 호출 후 확정 · ❓ 사용자 판단 필요

마지막 갱신: 2026-12-08

---

## 0. 로컬 개발 환경 이슈

### TLS: `SELF_SIGNED_CERT_IN_CHAIN` ✅

- 이 PC의 네트워크(보안 제품 또는 프록시의 TLS 검사로 추정)가 자체 루트 인증서를 끼워 넣는다. curl/브라우저는 Windows 인증서 저장소를 쓰므로 문제가 없지만, Node의 `fetch`는 내장 CA 목록만 써서 **모든 HTTPS 요청이 실패**한다.
- 해결: `NODE_USE_SYSTEM_CA=1` (Node 24 지원)로 Windows 인증서 저장소를 신뢰하게 한다. `package.json`의 `dev`/`build`/`start`/`probe` 스크립트에 `cross-env`로 적용함.
- **`NODE_TLS_REJECT_UNAUTHORIZED=0` 같은 검증 해제는 쓰지 않는다.**
- Vercel 배포 환경에서는 이 변수가 있어도 무해하다.

### Git: 원격 저장소가 SHA-256 형식 ✅

- `Aringco/future_work`는 SHA-256 object format 저장소다. 로컬은 `git init --object-format=sha256`으로 만들어야 fetch가 된다 (기본 SHA-1로 만들면 `mismatched algorithms` 오류).

---

## 1. 공공데이터포털 공통

| 항목 | 결과 | 상태 |
|------|------|------|
| 인증키 파라미터 | `serviceKey` (Decoding 키를 `URLSearchParams`로 1회 인코딩) | ✅ |
| 오류 응답 형식 | **형식 파라미터(`resultType=json`/`dataFormat=json`)가 있으면 JSON, 없으면 XML.** 루트는 둘 다 `OpenAPI_ServiceResponse.cmmMsgHeader` | ✅ |
| 오류 필드 | `errMsg`, `returnAuthMsg`, `returnReasonCode` | ✅ |
| HTTP 상태 | 키 없음 401, 미등록 키 403, 없는 서비스 400 | ✅ |

확인한 오류 코드 (`returnReasonCode` / `errMsg`):

| 코드 | errMsg | 의미 | HTTP |
|------|--------|------|------|
| 12 | `NO_OPENAPI_SERVICE_ERROR` | 해당 오픈API 서비스가 없거나 폐기됨 (엔드포인트 경로 오류) | 400 |
| 20 | `SERVICE_KEY_IS_NULL` | 키 누락 | 401 |
| 30 | `SERVICE_KEY_IS_NOT_REGISTERED_ERROR` | 등록되지 않은 키 (이중 인코딩, 승인 직후 미동기화 포함) | 403 |

→ `src/lib/datagokr.ts`의 `parseDataGoKrResponse`는 **JSON과 XML 오류를 모두** 처리해야 한다. 본문이 `<`로 시작하면 XML, `{`로 시작하면 JSON으로 판단하고, `OpenAPI_ServiceResponse` 루트가 있으면 오류로 처리한다.

픽스처: `datagokr-error.json`, `datagokr-error.xml`, `datagokr-no-service.xml`

---

## 2. 잡알리오 — 공공기관 채용정보 조회서비스

| 항목 | 결과 | 상태 |
|------|------|------|
| 목록 엔드포인트 | `https://apis.data.go.kr/1051000/recruitment/list` | ✅ 존재 확인 (키 없이 호출하면 `SERVICE_KEY_IS_NULL`; 없는 경로는 `NO_OPENAPI_SERVICE_ERROR`) |
| 상세 엔드포인트 | `https://apis.data.go.kr/1051000/recruitment/detail` | ✅ 존재 확인 |
| 형식 파라미터 | `resultType=json` | ✅ (JSON 오류 응답이 돌아옴) |
| 응답 구조 (목록 위치, totalCount 위치) | | ⏳ `jobalio-list.json` |
| 공고 일련번호 필드명 | | ⏳ `npm run probe -- jobalio-detail` 출력 |
| 응답 필드 → `JobPosting` 매핑 | | ⏳ |
| 필터 요청변수와 코드표 | 지역·학력·고용형태·채용구분·NCS·기관분류·진행중 여부 | ⏳ data.go.kr 활용가이드(첨부 문서)의 코드표 |
| 복수값 구분자 | | ⏳ |

## 3. 한국산업인력공단 — 국가자격 시험일정 조회 서비스

| 항목 | 결과 | 상태 |
|------|------|------|
| 엔드포인트 | `https://apis.data.go.kr/B490007/qualExamSchd/getQualExamSchdList` | ✅ 존재 확인 |
| 형식 파라미터 | `dataFormat=json` | ✅ (JSON 오류 응답이 돌아옴) |
| 요청변수 | `implYy`(필수), `qualgbCd`, `jmCd`, `numOfRows`, `pageNo` | ⏳ |
| 응답 필드 (docRegStartDt 등) | | ⏳ `qnet-schedule.json` |
| 날짜 형식 | | ⏳ |

## 4. YBM TOEIC 시험일정 (크롤링)

| 항목 | 결과 | 상태 |
|------|------|------|
| 대상 URL | `https://exam.toeic.co.kr/receipt/examSchList.php` | ✅ |
| robots.txt | `Disallow`: `/_common/`, `/design/`, `/sample/`, `/webhook/`, `/wellconn/`. **`/receipt/`는 허용** | ✅ |
| 렌더링 방식 | **서버 렌더 HTML** (`<table class="list link_list num">`). 수집 방식 ① **cheerio 파싱**으로 확정 | ✅ |
| 이용약관 | 별도 검토하지 않음. 개인·비상업 용도, 24시간 캐시(하루 1회 이하 요청)로 운영 | ❓ 사용자 확인 권장 |
| User-Agent | `career-dashboard/1.0` | ✅ |

### 테이블 구조 ✅

헤더: `회차 | 시험일시 | 성적발표일시 | 접수기간(colspan=2)`. 행 하나의 `<td>` 구성:

| td | 내용 예시 | 매핑 |
|----|-----------|------|
| 1 | `제585회` | `name` = "제585회 TOEIC" |
| 2 | `2026.12.13 (일) <br>09:20` | `exam` (시작=종료=시험일), 시간 09:20 |
| 3 | `2026.12.22 (화) 12:00` | `scoreRelease` |
| 4 | `<p class="exam_schedule_date">` 안에 `정기접수 : 2026.10.26 (월) 10:00~2026.11.30 (월) 10:00` `<br>` `특별추가 : 2026.12.02 (수) 10:00~2026.12.10 (목) 13:00` | `registration`, `additionalRegistration` (사이트 표기는 **"특별추가"**) |
| 5 | 접수하기 버튼 / `접수예정` / 숨김 | 무시 (접수 상태는 날짜로 계산) |

- 날짜 형식: `YYYY.MM.DD`, 요일 `<span>`과 시간 `HH:mm`이 섞여 있음 → **텍스트를 공백 정규화한 뒤 정규식** `(\d{4})\.(\d{2})\.(\d{2})`로 추출한다.
- `<tr class="ing">`: 현재 접수 가능한 회차로 추정. 파싱에는 쓰지 않는다.
- 2026-12-08 기준 약 29개 회차가 노출됨 (2027년 일정 포함).
- `특별추가`가 없는 행이 있을 수 있으므로 선택 항목으로 처리한다.

픽스처: `toeic-schedule.html`

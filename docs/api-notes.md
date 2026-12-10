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
| 성공 응답 형식 | 서비스마다 다르다. 잡알리오는 `{resultCode: 200, result}`, Q-net은 `{response:{header:{resultCode:"00"},body:{items:{item}}}}`. **공통 파서는 오류 감지만** 하고, 성공 응답 파싱은 소스별로 한다 | ✅ |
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
| 응답 구조 | `{ resultCode: 200, resultMsg: "성공했습니다.", totalCount, result: [...] }`. 성공 코드는 **숫자 200** (data.go.kr 일반 서비스의 `"00"`과 다름) | ✅ |
| 상세 응답 구조 | `{ resultCode, resultMsg, result: {…목록 필드 + files[], steps[]} }` (`result`가 객체) | ✅ |
| 공고 일련번호 필드명 | `recrutPblntSn` (숫자). 상세 요청 시 파라미터명은 `sn` | ✅ |
| 페이징 | `numOfRows`(100까지 확인), `pageNo` 동작 | ✅ |
| 복수값 구분자 | 요청·응답 모두 **쉼표(`,`)**. 요청의 복수값은 **OR** 조건 | ✅ |
| 날짜 형식 | 문자열 `YYYYMMDD` (`pbancBgngYmd`, `pbancEndYmd`) | ✅ |

### 응답 필드 → `JobPosting` 매핑 ✅

| 응답 필드 | 의미 | `JobPosting` |
|-----------|------|--------------|
| `recrutPblntSn` | 공고 일련번호 | `id` (문자열로 변환) |
| `recrutPbancTtl` | 공고 제목 | `title` |
| `instNm` | 기관명 | `institution` |
| `hireTypeLst` / `hireTypeNmLst` | 고용형태 코드/이름 (쉼표 구분) | `hireType` (이름 배열) |
| `recrutSe` / `recrutSeNm` | 채용구분 코드/이름 | `recruitType` |
| `workRgnLst` / `workRgnNmLst` | 근무지역 | `regions` |
| `acbgCondLst` / `acbgCondNmLst` | 학력조건 | `education` |
| `ncsCdLst` / `ncsCdNmLst` | NCS 분류 | `ncs` |
| `recrutNope` | 채용인원 (숫자) | `headcount` |
| `pbancBgngYmd` | 공고 시작일 | `postedAt` |
| `pbancEndYmd` | 공고 마감일 | `deadline` |
| `srcUrl` | 원문 URL (기관 채용 페이지) | `url` |
| `ongoingYn` | 진행 중 여부 `"Y"`/`"N"` | `ongoing` |
| `decimalDay` | 마감까지 남은 일수 (음수 = 지남). 서버 기준 값 | 참고용. D-day는 `todayKST()`로 직접 계산 |
| `replmprYn` | `Y/N` 플래그 (의미 미확인. 활용가이드 확인 필요) | 사용 안 함 |
| `aplyQlfcCn`, `prefCn`, `disqlfcRsn`, `scrnprcdrMthdExpln` | 지원자격, 우대, 결격사유, 전형절차 (긴 텍스트, `\r\n` 포함) | 상세 펼치기용 (선택) |
| `files[]` | 첨부파일 (`atchFileNm`, `url`, `sortNo`). `url`은 두 형식: `https://www.alio.go.kr/download/download.json?fileNo=N`(정상) 또는 `https://opendata.alio.go.kr/recruit/downloadAtchFile?recrutAtchFileNo=N`(대부분. **2026-12 현재 "청년 일자리 지원 서비스" 첫 화면으로 302 → 파일 아님**). 같은 N을 www 주소로 받으면 같은 파일이 온다(파일명 일치 확인) | 공고 상세의 첨부문서 목록·미리보기. 프록시 `/api/jobs/{sn}/files/{N}`이 www 주소로 받아 전달하며, 원본 Content-Disposition 파일명(UTF-8 바이트가 latin1로 옴)이 API 파일명과 다르면 거부 |
| `steps[]` | 전형단계 | 사용 안 함 |

- **잡알리오 웹 상세 URL** ✅: `https://job.alio.go.kr/recruitview.do?idx={recrutPblntSn}` (HTTP 200 확인). 제목 링크는 항상 이 주소를 쓰고, `srcUrl`(기관 원문)은 있을 때만 별도 링크로 보여준다. 진행 중 공고 200건 중 6건은 `srcUrl`이 없다.
- **기본 정렬**: 일련번호 내림차순 (최신 등록순). 정렬 파라미터는 없다.

### 필터 요청변수 ✅ (2026-12-08 실호출로 동작 확인, `ongoingYn=Y` 기준 건수)

| 요청변수 | 의미 | 예시 → 결과 |
|----------|------|-------------|
| `ongoingYn` | 진행 중 `Y`/`N` | 없음 116,392건 → `Y` 578건 |
| `hireTypeLst` | 고용형태 (복수 OR) | `R1010` 134건, `R1010,R1040` 483건 |
| `workRgnLst` | 근무지역 (복수 OR) | `R3010` 121건, `R3010,R3017` 175건 |
| `recrutSe` | 채용구분 (**단일값만**. `R2010,R2020`은 0건) | `R2010` 174건, `R2020` 29건 |
| `acbgCondLst` | 학력 | `R7010` 457건 |
| `ncsCdLst` | NCS | `R600002` 89건 |
| `recrutPbancTtl` | **제목 키워드 검색 (서버에서 부분일치)** | `청소` 20건 → 키워드는 서버 후처리 불필요 |
| `pbancBgngYmd` | 공고 시작일 (이 날짜 이후) | `20261207` 48건 |
| `pbancEndYmd` | 마감일 (이 날짜 이전) | `20261215` 269건 |
| `replmprYn` | 재공고 여부 | `N` 490건 |
| `instClsf` | 기관분류 | `A` 0건. **코드값 미확인**, 활용가이드 코드표 필요. 확인 전에는 UI에 노출하지 않음 |

### 코드표 ✅ (실제 응답에서 관측된 값. 활용가이드에 더 있을 수 있음)

- **고용형태** `hireTypeLst`: R1010 정규직, R1030 무기계약직, R1040 비정규직, R1060 청년인턴(체험형), R1070 청년인턴(채용형). *R1020, R1050은 관측되지 않음.*
- **근무지역** `workRgnLst`: R3010 서울, R3011 인천, R3012 대전, R3013 대구, R3014 부산, R3015 광주, R3016 울산, R3017 경기, R3018 강원, R3019 충남, R3020 충북, R3021 경북, R3022 경남, R3024 전북, R3025 제주, R3026 세종, R3027 전남광주, R3030 해외. *R3023(전남으로 추정)은 관측되지 않음.*
- **채용구분** `recrutSe`: R2010 신입, R2020 경력, R2030 신입+경력
- **학력** `acbgCondLst`: R7010 학력무관, R7020 중졸이하, R7030 고졸, R7040 대졸(2~3년), R7050 대졸(4년), R7060 석사, R7070 박사
- **NCS** `ncsCdLst`: R600001 사업관리, R600002 경영.회계.사무, R600003 금융.보험, R600004 교육.자연.사회과학, R600005 법률.경찰.소방.교도.국방, R600006 보건.의료, R600007 사회복지.종교, R600008 문화.예술.디자인.방송, R600009 운전.운송, R600010 영업판매, R600011 경비.청소, R600012 이용.숙박.여행.오락.스포츠, R600013 음식서비스, R600014 건설, R600015 기계, R600016 재료, R600017 화학, R600018 섬유.의복, R600019 전기.전자, R600020 정보통신, R600023 환경.에너지.안전, R600024 농림어업, R600025 연구. *R600021, R600022는 관측되지 않음 (NCS 대분류상 인쇄.목재.가구.공예, 식품가공으로 추정).*

픽스처: `jobalio-list.json`, `jobalio-list-filtered.json`, `jobalio-detail.json`

## 3. 한국산업인력공단 — 국가기술자격 시험일정 ✅

### ⚠️ 서비스 변경: data.go.kr 게이트웨이 → Q-net 자체 OpenAPI

- ROADMAP 초안의 `apis.data.go.kr/B490007/qualExamSchd/getQualExamSchdList`는 존재하지만, **보유한 키로는 `SERVICE_KEY_IS_NOT_REGISTERED_ERROR`(30)**가 난다. 같은 키로 잡알리오는 정상 동작하므로 키 값이나 인코딩 문제는 아니다. 이 서비스에 대한 활용 승인이 없는 것이다.
- **같은 키로 정상 동작하는 서비스**: `http://openapi.q-net.or.kr/api/service/rest/InquiryTestInformationNTQSVC` (국가기술자격 시험일정). **이 서비스를 사용한다.**

| 항목 | 결과 |
|------|------|
| Base URL | `http://openapi.q-net.or.kr/api/service/rest/InquiryTestInformationNTQSVC` |
| 프로토콜 | **http 전용** (https:443은 연결 타임아웃). 서버에서만 호출하므로 브라우저 혼합 콘텐츠 문제는 없음 |
| 인증 | `serviceKey` (같은 data.go.kr Decoding 키) |
| JSON | `_type=json` (`dataFormat=json`은 무시되고 XML 반환) |
| 연도/페이징 | **없음.** `implYy`, `numOfRows`, `pageNo`는 무시되고 **올해 일정 전체**를 반환한다. 내년 일정은 내년에 공개된다 |
| 응답 구조 | `{ response: { header: { resultCode: "00", resultMsg: "NORMAL SERVICE." }, body: { items: { item: [...] } } } }`. 항목이 1개면 `item`이 배열이 아닌 객체일 수 있으므로 정규화 필요 (Q-net/공공 API의 일반적 동작, 미관측) |
| 날짜 형식 | **숫자** `20260130` (JSON에서 number). 미정 날짜는 문자열 **`"XXXXXXXX"`** → null 처리 |

### 오퍼레이션 ✅

| 오퍼레이션 | 등급 | 건수(2026) |
|-----------|------|-----------|
| `getPEList` | 기술사 | 9 |
| `getMCList` | 기능장 | 4 |
| `getEList` | 기사·산업기사 | 7 |
| `getCList` | 기능사 | 34 |
| `getJMList?jmCd=` | **종목별** (예: `1320` 정보처리기사) | 3 |

### 등급별 오퍼레이션(`getPE/MC/E/CList`) 응답 필드

| 필드 | 의미 | ExamDateKind |
|------|------|--------------|
| `description` | 회차명. 예) `기사,산업기사(2026년도 제1회)`, `2026년 정기 기능사 1회` | `name` |
| `docregstartdt` ~ `docregenddt` | 필기 원서접수 | `writtenRegistration` |
| `docexamdt` | 필기 시험일 (하루) | `writtenExam` |
| `docpassdt` | 필기 합격발표 | `writtenResult` |
| `docsubmitstartdt` ~ `docsubmitentdt` | 응시자격 서류제출 (**`ent` 오타 그대로**). 기능사(`getCList`)에는 없음 | 사용 안 함 (선택) |
| `pracregstartdt` ~ `pracregenddt` | 실기 원서접수 | `practicalRegistration` |
| `pracexamstartdt` ~ `pracexamenddt` | 실기 시험기간 | `practicalExam` |
| `pracpassdt` | 최종 합격발표 | `finalResult` |

### 종목별 오퍼레이션(`getJMList`) 응답 필드 (등급별과 다름)

`implplannm`(시행계획명, 예: `2026년 정기 기사 1회`), `jmfldnm`(종목명), `obligfldcd/nm`(직무분야), `mdobligfldcd/nm`(중직무분야), `docexamstartdt`~`docexamenddt`(필기 시험**기간**, CBT), `docsubmitstartdt`~`docsubmitenddt`(**정상 철자**), `pracpassstartdt`~`pracpassenddt`(발표**기간**), 나머지 `docreg*`/`pracreg*`/`pracexam*`/`docpassdt`는 동일.

### ⚠️ 같은 회차가 여러 행으로 온다 ✅

등급별 오퍼레이션에서 같은 `description`이 2~3행 반복된다. 시험일과 발표일은 같고 **접수기간만 다르다**:

```
기사,산업기사(2026년도 제1회)  필기접수 0112~0115  실기접수 0323~0326   ← 정기 접수 (기간이 가장 이르고 긺)
기사,산업기사(2026년도 제1회)  필기접수 0124~0125  실기접수 0412~0413   ← 빈자리 추가접수 (2일)
```

→ **Phase 3 처리 규칙**: `description` 기준으로 묶어 회차 1개로 만든다. 접수 시작일이 가장 이른 행의 접수기간을 정기 접수(`writtenRegistration`/`practicalRegistration`)로 쓰고, 나머지 행에서 다른 접수기간은 **추가 접수**(`writtenAdditionalRegistration`/`practicalAdditionalRegistration`)로 넣는다. 여러 개면 배열로 둔다. 시험·발표일은 첫 행 기준.

### 종목코드 `jmCd`

- `1320` = 정보처리기사 ✅, `2290` = 정보처리산업기사, `1150` = 전기기사.
- **종목 목록 API** ✅ (2026-12-09 확인, 같은 키로 동작): `http://openapi.q-net.or.kr/api/service/rest/InquiryListNationalQualifcationSVC/getList?_type=json`
  - 서비스명 철자가 **`Qualifcation`(i 빠짐)** 이다. 정상 철자(`Qualification`)는 404.
  - 페이징 없이 **613개 종목 전체**를 한 번에 반환. 필드: `jmcd`(종목코드, **숫자 또는 문자열**. `"0752"`처럼 0으로 시작하면 문자열 → 4자리로 정규화), `jmfldnm`(종목명), `qualgbcd/nm`(`T` 국가기술자격, `S` 국가전문자격), `seriescd/nm`(기술사·기능장·기사·기능사·공인중개사 등), `obligfldcd/nm`, `mdobligfldcd/nm`(직무분야).
  - 국가전문자격(`S`)도 `getJMList`로 일정이 대부분 나온다 (공인중개사·세무사·공인노무사 1행, 가맹거래사 0행). 0행이면 `items: ""`.
- **Q-net에 없는 시험**: 빅데이터분석기사(한국데이터산업진흥원 dataq.or.kr), 정보보안기사(KISA), 컴퓨터활용능력(대한상공회의소)은 시행기관이 달라 목록·일정 모두 없다.
- 픽스처: `qnet-jm-items.json`(목록 일부 7건), `qnet-jm-pro.json`(국가전문자격 1행 = `item`이 객체)

### 국가전문자격 / 과정평가형

- 이 서비스는 **국가기술자격만** 제공한다. 국가전문자격(공인중개사 등)은 다른 서비스가 필요하며 범위 밖이다.

픽스처: `qnet-pe.json`, `qnet-mc.json`, `qnet-e.json`, `qnet-c.json`, `qnet-jm.json`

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

## 5. Q-net 밖 자격시험 (자격사항 섹션) — 2026-12 조사

| 시험 | 출처 | 수집 근거 / 제한 |
|---|---|---|
| 리눅스마스터 | `https://www.ihd.or.kr/guidecert1.do` 정적 표 (rowspan, 연도 없는 날짜 → 회차 2601의 앞 두 자리가 연도) | robots.txt 404, 서비스이용약관에 자동 수집 조항 없음 |
| 네트워크관리사 | `https://www.icqa.or.kr/cn/page/network` 정적 표 (회수·등급·과목·접수기간·수검일자·합격발표) | robots.txt `User-agent: * / Allow: /` |
| 한국사능력검정시험 | 공공데이터포털 파일데이터 15155201 → odcloud `https://api.odcloud.kr/api/15155201/v1/uddi:cc0a47e6-…` | 공공누리 제4유형(출처표시·상업적 이용금지·변경금지). **데이터셋별 활용신청 필요** (안 하면 401 `{"code":-4,"msg":"등록되지 않은 인증키 입니다."}`) |
| 데이터자격검정(ADsP 등) | 공공데이터포털 파일데이터 15062838 → odcloud 경로 2개(`uddi:aca01695-…`, `uddi:203e0beb-…`) | 이용허락 제한 없음, 연 1회 갱신(2026-01-08 수정). 활용신청 필요. `dataq.or.kr`은 robots.txt가 `/` 외 전부 Disallow라 직접 수집하지 않음 |
| 컴퓨터활용능력·워드 | — | `license.korcham.net/robots.txt` `Disallow: /kor/` → 수집 안 함 |
| AICE | — | 공개 일정 페이지·API 없음(로그인용 내부 API만) → 수집 안 함 |
| 정보보안기사·산업기사 | — | Q-net 종목 목록(613개)에 없음. 시행기관이 한국방송통신전파진흥원으로, www.kisq.or.kr은 DNS 없음. https://www.cq.or.kr/robots.txt = User-Agent: * / Disallow: / → 수집 안 함. 공공데이터포털에는 출제기준 PDF(15140079)만 있고 일정 데이터 없음 |

- odcloud 스키마: `https://infuser.odcloud.kr/oas/docs?namespace=15155201/v1` (한국사: 제목·시험연도·회차·원서접수일시(from/to)·취소좌석접수일시(from/to)·시험일시·합격자발표), `…namespace=15062838/v1` (순번·시험명·시험구분·회차·시험일·시험시작시간·접수시작일·접수마감일·시험장소·합격자발표일·시험유형)
- 파일 직접 내려받기(`/cmm/cmm/fileDownload.do`)는 `check-limit.json` + 캡차가 걸려 있어 쓰지 않는다
- 실제 응답 (활용신청 후 확인): 한국사 48행(2017~2026, 날짜 "2026-04-21 10:00"), 데이터자격검정 947행(2006~2026). 데이터자격검정은 필기·실기가 별도 행("데이터 분석 전문가(ADP)-실기", 시험유형 "필기"/"실기")이며 같은 회차로 묶는다
- 픽스처: `kait-linux.html`, `icqa-network.html`

## 6. 어학시험 (어학자격 섹션) — 2026-12 조사

| 시험 | 출처 | 형식 | 수집 근거 |
|---|---|---|---|
| TOEIC | `https://exam.toeic.co.kr/receipt/examSchList.php` | 표(회차·시험일시·성적발표·정기/특별추가 접수) | robots.txt가 `/receipt/` 를 막지 않음 (`/_common/` 등만 Disallow) |
| TOEIC Speaking | `https://www.toeicswt.co.kr/receipt/examSchList.php` | 같은 형식, 회차 열 없음, 같은 날 여러 줄 | 동일 robots.txt |
| JPT | `https://www.jpt.co.kr/receipt/examSchList.php` | TOEIC과 같은 형식 | 동일 robots.txt |
| TEPS | `https://www.teps.or.kr/receiption/examschedule`의 `#selyear1 option`(data-from/to 회차 범위) → `/receiption/scheduleList1?seqfrom=&seqto=` | 표, 날짜 `27.01.09(토) 14:20` | robots.txt는 `/Info/`·`/School/`·`/InfoBoard/`만 Disallow |
| HSK (IBT) | `https://www.hsk.or.kr/?c1=100&c2=002&c3=002&c4=006` | 표 3개(2026 1~6급, 2027 1~6급, 2027 7~9급), 연도는 표 위 제목, 날짜 `1월 9일(토)` | robots.txt `Allow: /` |
| JLPT | `https://www.jlpt.or.kr/html/` 첫 화면 "2026년 제2회 JLPT 일정 안내" | 이번 회차만, 성적발표 "1월 말"은 날짜 아님 | robots.txt 403 → RFC 9309상 4xx는 제한 없음, 이용약관에 수집 제한 없음 |
| FLEX | `https://flex.hufs.ac.kr/` 첫 화면 "2026년 1 회차 시험 - 2026.5.31(일) 접수 : …" | 글자 | robots.txt가 첫 화면을 막지 않음(`/bbs/*` 등만 Disallow) |
| TOEFL | — | 한국 시험일은 ETS 계정 안에서만 조회, 약관이 내용 저장 제한 | 수집 안 함 |
| OPIc | — | `opic.co.kr/robots.txt` `User-agent: * / Disallow: /` | 수집 안 함 |
| G-TELP | `https://www.g-telp.co.kr:335/receipt/schedule.asp` | 포트 335 접속 시간 초과 | 수집 안 함 |

- 키: TOEIC은 저장된 일정 호환을 위해 `toeic:{시험일}` 그대로, 나머지는 `lang:{시험}:{회차 또는 시험일}`. 달력 이벤트·연간 계획 목표는 모두 "어학"(`source: "toeic"`) 묶음
- 픽스처: `ybm-jpt.html`, `ybm-toeic-speaking.html`, `teps-2026.html`, `teps-2027.html`, `hsk-ibt.html`, `jlpt-main.html`, `flex-home.html`

## 7. 지방공공기관 채용정보·신입 초봉 — 2026-12 조사

### 7.1 한국지역정보개발원_채용정보 조회 서비스 (15159757)

- `GET https://apis.data.go.kr/B551982/openApiEmployInfo/openXmlEmployInfo?serviceKey=…&sidoCd=007001&type=xml`
- **XML만** 온다. 페이지 파라미터 없음(시도별 전체), `totalCount`는 항목 수와 맞지 않아(0) 쓰지 않는다.
- `resultCode` 0 = SUCCESS_INFO, 3 = NONOTEXISTDATA_ERROR(데이터 없음 → 빈 목록).
- 시도코드: 007001 서울, 002 부산, 003 대구, 004 인천, 005 광주(전남광주통합특별시로 합쳐져 항상 비어 있음 → 뺌), 006 대전, 007 울산, 008 경기, 009 강원, 010 충북, 011 충남, 012 전북, 013 전남광주통합특별시, 014 경북, 015 경남, 016 제주, 017 세종. 018~020은 비어 있음.
- 2026-12-10 기준 전체 656건(모집중 610, 모집예정 46).
- 빈 값은 `"null"`·`"-"`(가끔 `"없음"`) 문자열.
- 주요 필드: ENT_NAME(기관), ENT_TITLE(제목), ENT_GB(지방공사·지방공단·지방출연기관·지방출자기관), ENT_KIND, SIDO_CD(시도 이름), STATUS, ENT_RECRUIT(NCS 대분류 이름 또는 기타), EMPLOY_NUM, EMPLOY_GB(신입·경력·신입+경력), JOB_TYPE(일반정규직·무기계약직·일반계약직·전문계약직·기간제·인턴·비상임), YEARINCOME("3000만원 이상" 같은 구간 문구), JUDGE_METHOD(심사방법), LOCAL_YN·LOCAL_NAME·LOCAL_REASON(지역제한), ENT_LICENSE1~4, SPECIAL_ITEM(우대), PUB_DATE·PUB_END_DATE, FILE_NAME1~3(파일 이름만, 내려받기 주소 없음), URL(`https://job.cleaneye.go.kr/user/ypCareersData.do?idx=N`), NO(공고 번호, 시도와 상관없이 고유).
- job.cleaneye.go.kr·www.cleaneye.go.kr의 robots.txt는 `Disallow: /` → **페이지를 받지 않고 링크만** 건다. 첨부파일도 사이트에서 직접 받도록 안내.

### 7.2 한국지역정보개발원_신입사원 평균임금 조회 서비스 (15056680)

- `GET https://apis.data.go.kr/B551982/openApiNewAverPay2/openXmlNewAverPay2?serviceKey=…&ac_year=2025&pageNo=1&numOfRows=500&type=xml` (type과 상관없이 XML)
- 필드: AC_YEAR, ENT_NAME, BASIC_PAY(기본급), BENEFIT_PAY(급여성 복리후생비), EXTRA_PAY(수당), OVERTIME_PAY(시간외근무수당), N_SUM(합계), STAFF(직원수, 0·소수 있음). 단위 천원.
- 지방공기업(공사·공단) 경영공시만 들어 있고 지방 출자·출연기관은 없다. 2025년 166곳, 2024년 165곳, 2026년은 아직 없음(빈 응답) → 올해부터 두 해 전까지 차례로 찾는다.
- 합계 0(미공시) 2곳, 비현실적으로 큰 값 5곳(서산시시설관리공단 542,640·부산 남구 190,835·단양관광공사 118,056 등, 인원 합계로 입력된 것으로 보임) → 6만(천원) 초과는 순위에서 빼고 따로 표시.

### 7.3 국가 공공기관 신입 초임

- 연결된 API(잡알리오 목록·상세)에는 보수 필드가 없다. `1051000/public_inst`(공공기관 정보)는 기관 목록이고 활용신청 전이라 403.
- 공공데이터포털에 기관별 신입 초임 API·파일데이터 없음(2026-12 검색).
- ALIO `https://www.alio.go.kr/statistics/employeeAvg.do`(robots.txt 허용)의 「신입사원 평균초임」 표: 기관 유형(전체·공기업·시장형·준시장형·준정부기관·기금관리형·위탁집행형·기타공공기관) × 최근 5개년, 단위 천원 → 7일 캐시로 읽는다.
- 그 밖에 확인한 것(모두 기관별 초임 없음): 알리오플러스 오픈API(시설·행사·사업·기관·채용), 재정경제부_공공기관 임직원수 현황(15087790, 정원·현원), 기관이 따로 올린 파일(한국해양수산연수원 신입사원 초임 15139003, 한국도로공사서비스 직원 평균 보수 15159390 등 한 기관씩).
- **기관별 값**: ALIO 「통계분석 › 단일항목 통계」(`/statisticsSearch/singleStatisticsSearch.do`)가 부르는 JSON을 쓴다. 공식 오픈API가 아니라 화면 개편 시 바뀔 수 있다(실패하면 기관별 탭만 오류, 유형별 탭은 그대로).
  - `GET https://www.alio.go.kr/statisticsSearch/findSingleItemSearchList.json?pageNo&countPerPage&reportFormNo=20601&itemNo=GI02xx` — 키·쿠키 불필요. `countPerPage`는 100까지만 적용(2026년 355곳 → 4쪽).
  - 항목(서식 20601 「직원 평균보수 현황 › 신입사원 초임」): GI0201 기본급, GI0202 고정수당, GI0203 실적수당, GI0204 급여성 복리후생비, GI0205 성과상여금, GI0206 (경영평가 성과급, 성과상여금에 포함), GI0207 기타, GI0208 합계. 합계 = 0201~0205 + 0207 (355곳 모두 일치 확인).
  - 응답 `data.result[]`: `apbaId`, `apbaNa`(기관명), `apbaTypeNm`(공기업(시장형) 등), `jidtDptmNa`(주무부처), `itmsUnitNm`(천원), `subFlag`(Y 13곳), `yy0`~`yy5`. `yy0` = 화면의 `GB_alioYear`(2026), `yy5` = 5년 전. 결과가 없으면 `result: null`.
  - 2025년 열 평균 40,211 ≈ 유형별 표 2025년 전체 40,316 → 연도 대응 확인. 당해 연도(2026) 값은 예산 기준일 수 있다고 화면에 적는다.
  - 합계 0: 한국통계정보원·대한석탄공사(2026) → 순위에서 빼고 따로 적는다.
  - 호출: 기준 연도용 화면 1번 + 항목 7개 × 4쪽(항목끼리 동시, 쪽은 차례로), 7일 캐시(`alio-institution-pay-v1`, 태그 `salaries-institutions`: 다른 초봉 표의 새로고침과 따로).

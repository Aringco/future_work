import { describe, expect, it } from "vitest";
import { jobScheduleItems } from "@/lib/job-schedule";

const base = { postedAt: "2026-12-08", deadline: "2026-12-22" };

describe("jobScheduleItems", () => {
  it("전형절차가 없으면 접수 기간만", () => {
    expect(jobScheduleItems({ ...base, procedure: null })).toEqual([{ kind: "apply", label: "접수", start: "2026-12-08", end: "2026-12-22" }]);
  });

  it("시작일이 없으면 마감일 하루", () => {
    expect(jobScheduleItems({ postedAt: null, deadline: "2026-12-22", procedure: null })).toEqual([{ kind: "apply", label: "접수 마감", start: "2026-12-22" }]);
  });

  it("서류·면접 날짜 (연도 포함, 다음 해)", () => {
    const procedure =
      "1. 접수기간: 2026. 12. 08. ~ 2026. 12. 22. 12:00 2. 접수방법: 온라인 3. 선발방법 가. 서류전형: 2026. 12. 23.(수) - 적합자 전원 선발 나. 면접전형: 2027. 1. 5.(화) - 직무적합성";
    expect(jobScheduleItems({ ...base, procedure })).toEqual([
      { kind: "apply", label: "접수", start: "2026-12-08", end: "2026-12-22" },
      { kind: "document", label: "서류전형", start: "2026-12-23" },
      { kind: "interview", label: "면접", start: "2027-01-05" },
    ]);
  });

  it("발표·임용, 공고 시작 전 날짜(오타)는 버림", () => {
    const procedure =
      "나. 서류심사(1차): 응시원서 심사 - 서류전형: 2026.12.15.(화) 14:00 - 합격자(면접대상자) 발표: 2025.12.16.(수) 합격자에 한하여 개별통보 마. 임용예정일: 2027.1.4.(월)";
    const items = jobScheduleItems({ postedAt: "2026-12-07", deadline: "2026-12-14", procedure });
    expect(items.map((i) => [i.label, i.start])).toEqual([
      ["접수", "2026-12-07"],
      ["서류전형", "2026-12-15"],
      ["임용 예정", "2027-01-04"],
    ]);
  });

  it("‘26.12.7. 형식과 접수 문구는 API 접수 기간과 중복이라 제외", () => {
    const procedure = "- 접수기간: ‘26.12.7.(월) ~ ’26.12.17.(목) 09:00까지 2. 서류심사(적,부) 3. 면접시험 - 블라인드";
    expect(jobScheduleItems({ postedAt: "2026-12-07", deadline: "2026-12-17", procedure }).map((i) => i.kind)).toEqual(["apply"]);
  });

  it("번호 매기기(1. 2.)나 배수·비율 숫자를 날짜로 오인하지 않음", () => {
    const procedure = "1. 서류전형 : 10배수 2. 면접전형 3. 최종합격 - 서류 30%, 면접 70% 합산 ※ 2022.08.22. 인사위원회";
    expect(jobScheduleItems({ ...base, procedure }).map((i) => i.kind)).toEqual(["apply"]);
  });

  it("구절 단위 판별: 앞 구절의 단어에 끌려가지 않음, 서류등록·근로개시, 발표 우선", () => {
    const procedure =
      "2. 면접전형 대상자(서류전형 합격자)에게 별도 안내 예정 4. 최종합격자 발표: 2027. 1. 11. 채용홈페이지 ㅇ 서류전형 합격자 발표 및 면접안내 : 12.28(월) 16:00 ㅇ 신체검사 등 합격자 서류등록 : 12. 29.(화) ~ 12. 31.(목) ㅇ 근로계약체결 및 근로개시일 : 2027. 1. 18.(월) 예정";
    expect(jobScheduleItems({ ...base, procedure }).map((i) => [i.label, i.start, i.end])).toEqual([
      ["접수", "2026-12-08", "2026-12-22"],
      ["서류 합격 발표", "2026-12-28", undefined],
      ["서류 등록·검증", "2026-12-29", "2026-12-31"],
      ["최종 합격 발표", "2027-01-11", undefined],
      ["임용 예정", "2027-01-18", undefined],
    ]);
  });

  it("항목명과 날짜가 줄로 나뉜 경우", () => {
    const procedure =
      "O 2차(면접전형) \n - 면접시험 실시일 및 장소 \n   : 2026. 12. 28.(월) 14:00/ 보훈원\n - 합격자 서류등록 : 2026. 12. 29.(화) ~ 2026. 12. 31.(목)";
    expect(jobScheduleItems({ ...base, procedure }).map((i) => [i.label, i.start, i.end])).toEqual([
      ["접수", "2026-12-08", "2026-12-22"],
      ["면접", "2026-12-28", undefined],
      ["서류 등록·검증", "2026-12-29", "2026-12-31"],
    ]);
  });

  it("마감 전에 시작하는 '서류전형 기간'은 접수와 같으므로 제외", () => {
    const procedure =
      "① 서류전형 : 2026. 12. 08.(월) ~ 2026. 12. 21.(월), 입사지원서(적·부) 합격자 발표: 2026. 12. 23.(수) ② 면접시험 : 2026. 12. 28.(월) 10:30";
    expect(jobScheduleItems({ ...base, procedure }).map((i) => [i.label, i.start])).toEqual([
      ["접수", "2026-12-08"],
      ["합격 발표", "2026-12-23"],
      ["면접", "2026-12-28"],
    ]);
  });

  it("월·일 한글 표기와 기간", () => {
    const procedure = "○ 필기시험: 12월 27일(일) ○ 면접: 2027년 1월 12일 ~ 1월 14일 ○ 최종합격자 발표 : 1월 20일(수)";
    expect(jobScheduleItems({ ...base, procedure })).toEqual([
      { kind: "apply", label: "접수", start: "2026-12-08", end: "2026-12-22" },
      { kind: "written", label: "필기·인성검사", start: "2026-12-27" },
      { kind: "interview", label: "면접", start: "2027-01-12", end: "2027-01-14" },
      { kind: "result", label: "최종 합격 발표", start: "2027-01-20" },
    ]);
  });
});

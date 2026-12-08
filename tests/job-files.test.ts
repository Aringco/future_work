import { describe, expect, it } from "vitest";
import { alioDownloadUrl, alioFileNo, attachmentHeaders, attachmentKind, dispositionFileName, sameFileName } from "@/lib/job-files";

describe("alioFileNo", () => {
  it("www.alio.go.kr 다운로드 주소에서 fileNo", () => {
    expect(alioFileNo("https://www.alio.go.kr/download/download.json?fileNo=3093164")).toBe("3093164");
  });
  it("opendata 주소(지금은 다른 사이트로 넘어감)에서 recrutAtchFileNo", () => {
    expect(alioFileNo("https://opendata.alio.go.kr/recruit/downloadAtchFile?recrutAtchFileNo=3091845")).toBe("3091845");
  });
  it("다른 호스트·경로·숫자 아닌 번호는 null (열린 프록시 방지)", () => {
    expect(alioFileNo("https://evil.example.com/download/download.json?fileNo=1")).toBeNull();
    expect(alioFileNo("https://www.alio.go.kr/other?fileNo=1")).toBeNull();
    expect(alioFileNo("https://www.alio.go.kr/download/download.json?fileNo=1;rm")).toBeNull();
    expect(alioFileNo("not a url")).toBeNull();
  });
  it("번호 → 실제 다운로드 주소", () => {
    expect(alioDownloadUrl("3091845")).toBe("https://www.alio.go.kr/download/download.json?fileNo=3091845");
  });
});

describe("attachmentKind / attachmentHeaders", () => {
  it("확장자로 종류 판별", () => {
    expect(attachmentKind("공고문.HWP")).toBe("hwp");
    expect(attachmentKind("공고문.hwpx")).toBe("hwpx");
    expect(attachmentKind("지원서.pdf")).toBe("pdf");
    expect(attachmentKind("안내.jpg")).toBe("image");
    expect(attachmentKind("직무기술서.zip")).toBe("other");
  });
  it("HWP는 inline 요청이어도 octet-stream 내려받기, 파일명은 RFC 5987", () => {
    const h = attachmentHeaders("직무기술서.hwp", true, 10);
    expect(h["Content-Type"]).toBe("application/octet-stream");
    expect(h["Content-Disposition"]).toMatch(/^attachment; filename="[^"]*"; filename\*=UTF-8''%EC%A7%81/);
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
  });
  it("PDF는 inline 허용", () => {
    const h = attachmentHeaders("공고.pdf", true, 10);
    expect(h["Content-Type"]).toBe("application/pdf");
    expect(h["Content-Disposition"]).toMatch(/^inline;/);
  });
  it("파일명의 따옴표·역슬래시는 헤더에서 제거", () => {
    expect(attachmentHeaders('a"b\\c.pdf', false, 1)["Content-Disposition"]).toContain('filename="a_b_c.pdf"');
  });
});

describe("dispositionFileName / sameFileName", () => {
  it("alio처럼 UTF-8 바이트가 latin1로 들어온 이름 복원", () => {
    const raw = Array.from(new TextEncoder().encode("직무기술서.hwp"), (b) => String.fromCharCode(b)).join("");
    expect(dispositionFileName(`attachment; filename=""${raw}"";`)).toBe("직무기술서.hwp");
  });
  it("filename* 우선", () => {
    expect(dispositionFileName("attachment; filename=\"x\"; filename*=UTF-8''%EA%B3%B5%EA%B3%A0.pdf")).toBe("공고.pdf");
  });
  it("공백 차이·한쪽 잘림은 같은 파일로", () => {
    expect(sameFileName("261208 [순천병원] 직무기술서.hwp", "[순천병원]  직무기술서.hwp")).toBe(true);
    expect(sameFileName("입사지원서.hwp", "직무기술서.hwp")).toBe(false);
  });
});

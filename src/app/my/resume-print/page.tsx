import type { Metadata } from "next";
import { ResumePrint } from "@/components/my/ResumePrint";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `입사지원 정보 · ${SITE_NAME}`,
  robots: { index: false },
};

/** 입사지원 정보 PDF 내보내기: 인쇄용 화면 (상단 메뉴 없이 종이 한 장 모양) */
export default function ResumePrintPage() {
  return (
    <main>
      <ResumePrint />
    </main>
  );
}

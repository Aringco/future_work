"use client";

import PrintIcon from "@mui/icons-material/PrintOutlined";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { useUserData } from "@/hooks/useUserData";
import { todayKST } from "@/lib/date";
import { careerMonths, daysInclusive, gpaMaxLabel, hasResumeContent, isBlankRow, monthSpan, monthsLabel } from "@/lib/resume";
import type { Resume } from "@/types/user-data";

/** "2025-06-13" → "2025.06.13", "2019-03" → "2019.03" */
const dot = (d: string | undefined) => (d ? d.replaceAll("-", ".") : "");
const range = (a: string | undefined, b: string | undefined) => (a || b ? `${dot(a)} ~ ${dot(b)}` : "");
const filled = <T extends object>(list: T[] | undefined): T[] => (list ?? []).filter((r) => !isBlankRow(r));

/** 종이에 찍히는 색: 화면의 어두운 테마와 상관없이 흰 바탕·검은 글자 */
const INK = "#111";
const LINE = "#9ca3af";
const HEAD_BG = "#f1f5f9";

/**
 * 입사지원 정보 인쇄용 화면 (/my/resume-print). 열리면 인쇄 창을 띄우고, 대상에서 "PDF로 저장"을 고르면 PDF가 된다.
 * 데이터는 이 브라우저(로그인하면 계정)의 입사지원 정보를 그대로 쓰며 서버로 보내지 않는다.
 */
export function ResumePrint() {
  const ud = useUserData();
  const resume: Resume = ud.data.resume ?? {};
  const ready = ud.loaded && hasResumeContent(resume);
  const printed = useRef(false);

  // 처음 한 번만 자동으로 인쇄 창 (글꼴을 받은 뒤)
  useEffect(() => {
    if (!ready || printed.current) return;
    printed.current = true;
    void document.fonts.ready.then(() => window.print());
  }, [ready]);

  return (
    <>
      <style>{`
        @page { size: A4; margin: 14mm 12mm; }
        @media print {
          body { background: #fff !important; }
          .rp-screen-only { display: none !important; }
          .rp-sheet { box-shadow: none !important; margin: 0 !important; padding: 0 !important; max-width: none !important; }
        }
        .rp-sheet { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .rp-sheet table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9.5pt; }
        .rp-sheet th, .rp-sheet td { border: 1px solid ${LINE}; padding: 4px 6px; text-align: left; vertical-align: top; word-break: keep-all; overflow-wrap: anywhere; }
        .rp-sheet th { background: ${HEAD_BG}; font-weight: 700; }
        .rp-sheet td.pre { white-space: pre-wrap; }
        .rp-sheet tfoot td { font-weight: 700; background: ${HEAD_BG}; }
        .rp-sheet section { break-inside: auto; margin-top: 14px; }
        .rp-sheet tr { break-inside: avoid; }
        .rp-sheet h2 { break-after: avoid; }
      `}</style>

      <Stack className="rp-screen-only" direction="row" spacing={1.5} sx={{ alignItems: "center", justifyContent: "center", flexWrap: "wrap", py: 2, px: 2 }}>
        <Button variant="primary" startIcon={<PrintIcon />} onClick={() => window.print()} disabled={!ready}>
          인쇄 / PDF로 저장
        </Button>
        <Typography variant="body2" color="text.secondary">
          인쇄 창의 대상에서 &lsquo;PDF로 저장&rsquo;을 고르세요.{" "}
          <Link component={NextLink} href="/my?slide=resume">
            내 공간으로
          </Link>
        </Typography>
      </Stack>

      {!ud.loaded ? (
        <Box className="rp-screen-only" sx={{ maxWidth: 820, mx: "auto", px: 2 }}>
          <Skeleton variant="rounded" height={480} />
        </Box>
      ) : !ready ? (
        <Typography sx={{ textAlign: "center", py: 8 }} color="text.secondary">
          내보낼 입사지원 정보가 없습니다. 내 공간의 입사지원 정보에서 먼저 적어 주세요.
        </Typography>
      ) : (
        <Box
          className="rp-sheet"
          component="article"
          aria-label="입사지원 정보 인쇄용"
          sx={{ bgcolor: "#fff", color: INK, maxWidth: 820, mx: "auto", mb: 4, p: { xs: 2, sm: 5 }, boxShadow: 3, borderRadius: 1, lineHeight: 1.5 }}
        >
          <Stack direction="row" sx={{ alignItems: "baseline", justifyContent: "space-between", borderBottom: `2px solid ${INK}`, pb: 1 }}>
            <Typography component="h1" sx={{ fontSize: "18pt", fontWeight: 800, color: INK }}>
              입사지원 정보
            </Typography>
            <Typography sx={{ fontSize: "9pt", color: INK }}>작성일 {dot(todayKST())}</Typography>
          </Stack>
          <ResumeTables resume={resume} />
        </Box>
      )}
    </>
  );
}

function ResumeTables({ resume }: { resume: Resume }) {
  const today = todayKST();
  const certs = filled(resume.certs);
  const schools = filled(resume.schools);
  const courses = filled(resume.courses);
  const trainings = filled(resume.trainings);
  const experiences = filled(resume.experiences);
  const careers = filled(resume.careers);
  const credits = courses.reduce((n, c) => n + (c.credits ?? 0), 0);
  const hours = trainings.reduce((n, t) => n + (t.hours ?? 0), 0);
  const careerTotal = careers.reduce((n, c) => n + (careerMonths(c, today) ?? 0), 0);

  return (
    <>
      {certs.length > 0 && (
        <Part title="자격사항">
          <Table
            widths={[16, 28, 22, 14, 20]}
            head={["자격 구분", "자격증명", "발급기관", "취득일자", "자격번호"]}
            rows={certs.map((c) => [c.kind, c.name, c.issuer, dot(c.date), c.number])}
          />
        </Part>
      )}
      {(schools.length > 0 || courses.length > 0) && (
        <Part title="학교성적">
          {schools.length > 0 && (
            <Table
              caption="학력"
              widths={[17, 10, 22, 22, 17, 12]}
              head={["학력 구분", "졸업 구분", "재학기간", "전공", "부·복수전공", "평점"]}
              rows={schools.map((s) => [
                s.level,
                s.status,
                range(s.start, s.end),
                s.major,
                s.minor,
                s.gpa === undefined ? "" : `${s.gpa}${s.gpaMax === undefined ? "" : ` / ${gpaMaxLabel(s.gpaMax)}`}`,
              ])}
            />
          )}
          {courses.length > 0 && (
            <Table
              caption="학교교육 (교과목)"
              widths={[26, 10, 10, 54]}
              head={["교과목명", "이수학점", "성적", "주요 내용"]}
              pre={[3]}
              rows={courses.map((c) => [c.name, c.credits === undefined ? "" : String(c.credits), c.grade, c.content])}
              foot={`합계 ${courses.length}과목 · ${credits}학점`}
            />
          )}
        </Part>
      )}
      {trainings.length > 0 && (
        <Part title="직업교육">
          <Table
            widths={[22, 18, 22, 9, 29]}
            head={["교육과정명", "교육기관", "교육기간", "교육시간", "주요 내용"]}
            pre={[4]}
            rows={trainings.map((t) => [t.name, t.org, range(t.start, t.end), t.hours === undefined ? "" : `${t.hours}H`, t.content])}
            foot={hours > 0 ? `총 교육시간 ${hours}H` : undefined}
          />
        </Part>
      )}
      {experiences.length > 0 && (
        <Part title="경험사항">
          <Table
            widths={[20, 14, 24, 42]}
            head={["소속조직", "역할", "활동기간", "활동내용"]}
            pre={[3]}
            rows={experiences.map((e) => [
              e.org,
              e.role,
              `${range(e.start, e.end)}${e.start && e.end && e.end >= e.start ? ` (${monthsLabel(monthSpan(e.start, e.end))})` : ""}`,
              e.content,
            ])}
          />
        </Part>
      )}
      {careers.length > 0 && (
        <Part title="경력사항">
          <Table
            widths={[17, 13, 12, 10, 22, 26]}
            head={["기관명", "부서명", "직위·직급", "고용형태", "근무기간", "담당업무"]}
            pre={[5]}
            rows={careers.map((c) => {
              const end = c.current ? today : c.end;
              const months = careerMonths(c, today);
              return [
                c.org,
                c.dept,
                c.position,
                c.type,
                `${dot(c.start)} ~ ${c.current ? "재직 중" : dot(c.end)}${months !== null && c.start && end ? ` (${monthsLabel(months)}, ${daysInclusive(c.start, end).toLocaleString()}일)` : ""}`,
                c.duty,
              ];
            })}
            foot={careerTotal > 0 ? `경력 합계 ${monthsLabel(careerTotal)}` : undefined}
          />
        </Part>
      )}
    </>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <Typography component="h2" sx={{ fontSize: "12pt", fontWeight: 800, color: INK, mb: 0.75 }}>
        {title}
      </Typography>
      <Stack spacing={1.25}>{children}</Stack>
    </section>
  );
}

function Table({
  caption,
  head,
  rows,
  widths,
  pre = [],
  foot,
}: {
  caption?: string;
  head: string[];
  rows: (string | undefined)[][];
  /** 열 너비(%) */
  widths: number[];
  /** 줄바꿈을 살리는 열(주요 내용 등) */
  pre?: number[];
  foot?: string;
}) {
  return (
    <table>
      {caption && (
        <caption style={{ textAlign: "left", fontWeight: 700, fontSize: "10pt", padding: "2px 0", color: INK, captionSide: "top" }}>{caption}</caption>
      )}
      <colgroup>
        {widths.map((w, i) => (
          <col key={i} style={{ width: `${w}%` }} />
        ))}
      </colgroup>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((v, j) => (
              <td key={j} className={pre.includes(j) ? "pre" : undefined}>
                {v ?? ""}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      {foot && (
        <tfoot>
          <tr>
            <td colSpan={head.length} style={{ textAlign: "right" }}>
              {foot}
            </td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}

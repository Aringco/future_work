"use client";

import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import type { PickState } from "@/lib/cart";
import { dDayLabel, formatYmdKo } from "@/lib/date";
import { jobScheduleItems } from "@/lib/job-schedule";
import type { JobAttachment, JobPosting } from "@/types/job";
import { AttachmentViewer, JobFiles } from "./JobAttachments";

const JOB_MODAL_WIDTH = 780;

/** 짧은 추가 항목은 표(dl)로, 긴 문구는 글 상자로 */
const isShort = (v: string) => v.length <= 60 && !v.includes("\n");

const textBoxSx = {
  whiteSpace: "pre-line",
  wordBreak: "keep-all",
  maxHeight: 200,
  overflowY: "auto",
  bgcolor: "var(--app-subtle)",
  borderRadius: 1,
  p: 1,
} as const;

function TextBlock({ label, text }: { label: string; text: string }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
        {label}
      </Typography>
      <Box sx={textBoxSx}>{text}</Box>
    </Box>
  );
}

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} target="_blank" rel="noopener noreferrer" underline="hover" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
      {children} <OpenInNewIcon sx={{ fontSize: 14 }} />
    </Link>
  );
}

/**
 * 채용공고 상세 (잡알리오·지방공공기관 공용).
 * 지방공공기관(origin "klid") 공고는 첨부 내려받기 API가 없어 파일 이름만 보여 주고 클린아이 공고로 안내한다.
 */
export function JobDetailModal({
  job,
  today,
  onClose,
  pick,
  onToggle,
}: {
  job: JobPosting | null;
  today: string;
  onClose: () => void;
  pick?: PickState;
  onToggle?: () => void;
}) {
  const schedule = useMemo(() => (job ? jobScheduleItems(job) : []), [job]);
  // 첨부문서를 누르면 모달이 넓어지고 오른쪽(모바일은 아래)에 미리보기가 열린다
  const [preview, setPreview] = useState<JobAttachment | null>(null);
  const [shownJob, setShownJob] = useState(job);
  if (job !== shownJob) {
    setShownJob(job);
    setPreview(null);
  }
  const local = job?.origin === "klid";
  const extra = job?.extra ?? [];
  const rows: [string, string][] = job
    ? [
        ["고용형태", job.hireTypes.join(", ")],
        ["채용구분", job.recruitType],
        ["지역", job.regions.join(", ")],
        ...(local ? [] : ([["학력", job.education.join(", ")]] as [string, string][])),
        [local ? "모집분야" : "NCS", job.ncs.join(", ")],
        ["인원", job.headcount ? `${job.headcount}명` : ""],
        ...(local ? ([["연봉", job.income ?? ""]] as [string, string][]) : []),
        ...extra.filter((e) => isShort(e.value)).map((e) => [e.label, e.value] as [string, string]),
      ]
    : [];
  return (
    <Modal
      open={!!job}
      title={local ? "지방공공기관 채용공고 상세" : "채용공고 상세"}
      onClose={onClose}
      maxWidth={preview ? "xl" : "md"}
      // 기본 상세 창은 sm(600px)의 1.3배
      paperMaxWidth={preview ? undefined : JOB_MODAL_WIDTH}
      footer={
        <>
          {pick !== undefined && onToggle && (
            <Button variant={pick === "none" ? "primary" : "secondary"} onClick={onToggle} aria-pressed={pick === "saved" ? undefined : pick === "selected"} disabled={pick === "saved"}>
              {pick === "saved" ? "내 공간에 담김" : pick === "selected" ? "선택 해제" : `담기 (일정 ${schedule.length}개)`}
            </Button>
          )}
          <Button variant={pick === undefined ? "primary" : "secondary"} onClick={onClose}>
            닫기
          </Button>
        </>
      }
    >
      {job && (
        <Box
          sx={
            preview
              ? {
                  display: "grid",
                  gap: 2,
                  gridTemplateColumns: { xs: "1fr", md: "minmax(300px, 380px) minmax(0, 1fr)" },
                  height: { md: "calc(100vh - 220px)" },
                  minHeight: { md: 420 },
                }
              : undefined
          }
        >
          <Stack spacing={1.5} sx={{ fontSize: 14, minWidth: 0, ...(preview ? { overflowY: { md: "auto" }, pr: { md: 1 } } : {}) }}>
            <Box>
              <Typography sx={{ fontWeight: 700 }}>{job.title}</Typography>
              <Typography variant="body2" color="text.secondary">
                {job.institution}
                {job.deadline && ` · 마감 ${formatYmdKo(job.deadline)} (${dDayLabel(job.deadline, today)})`}
              </Typography>
            </Box>
            <Box
              component="dl"
              sx={{ m: 0, display: "grid", gridTemplateColumns: "5rem 1fr", rowGap: 0.75, "& dt": { color: "text.secondary" }, "& dd": { m: 0, wordBreak: "keep-all" } }}
            >
              {rows.map(([label, value]) => (
                <Box key={label} sx={{ display: "contents" }}>
                  <dt>{label}</dt>
                  <dd>{value || "–"}</dd>
                </Box>
              ))}
            </Box>
            {schedule.length > 0 && (
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  채용 일정 {pick === "saved" ? <Badge tone="green">내 공간에 담김</Badge> : pick === "selected" ? <Badge tone="brand">선택됨</Badge> : null}
                </Typography>
                <Box
                  component="ul"
                  aria-label="채용 일정"
                  sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 1.5, rowGap: 0.25 }}
                >
                  {schedule.map((it) => (
                    <Box component="li" key={`${it.kind}-${it.start}`} sx={{ display: "contents" }}>
                      <Box component="span" sx={{ fontVariantNumeric: "tabular-nums", color: "var(--app-text)" }}>
                        {formatYmdKo(it.start)}
                        {it.end && ` ~ ${formatYmdKo(it.end)}`}
                      </Box>
                      <Box component="span" sx={{ color: "text.secondary" }}>
                        {it.label}
                      </Box>
                    </Box>
                  ))}
                </Box>
                <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
                  {schedule.length === 1
                    ? `${local ? "심사방법" : "전형절차"}에 날짜가 없어 접수 기간만 담습니다. 서류·면접 일정은 ${local ? "클린아이 공고문" : "첨부된 공고문"}을 확인하세요.`
                    : `서류·면접 등은 ${local ? "심사방법" : "전형절차"} 문구에서 찾은 날짜입니다. 정확한 일정은 공고문으로 확인하세요.`}
                </Typography>
              </Box>
            )}
            {(
              [
                ["지원자격", job.qualification],
                ["우대사항", job.preference],
                [local ? "심사방법" : "전형절차", job.procedure],
              ] as const
            ).map(([label, text]) => (text ? <TextBlock key={label} label={label} text={text} /> : null))}
            {extra
              .filter((e) => !isShort(e.value))
              .map((e) => (
                <TextBlock key={e.label} label={e.label} text={e.value} />
              ))}
            {local ? (
              job.fileNames?.length ? (
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                    첨부파일
                  </Typography>
                  <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                    {job.fileNames.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </Box>
                  <Typography variant="caption" color="text.secondary" component="p">
                    첨부파일은 클린아이 공고 페이지에서 받을 수 있습니다.
                  </Typography>
                </Box>
              ) : null
            ) : (
              <JobFiles jobId={job.id} selected={preview} onPreview={(f) => setPreview((cur) => (cur?.url === f.url ? null : f))} />
            )}
            <Stack direction="row" spacing={2}>
              <ExternalLink href={job.alioUrl}>{local ? "클린아이 공고" : "잡알리오 공고"}</ExternalLink>
              {job.sourceUrl && <ExternalLink href={job.sourceUrl}>기관 원문</ExternalLink>}
            </Stack>
          </Stack>
          {preview && <AttachmentViewer jobId={job.id} file={preview} onClose={() => setPreview(null)} />}
        </Box>
      )}
    </Modal>
  );
}

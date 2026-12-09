import type { Resume, ResumeCareer } from "@/types/user-data";

/**
 * 입사지원 정보 (공공기관 NCS 기반 입사지원서의 자격사항·학교교육·직업교육·경험·경력 칸).
 * 지원서마다 세부 양식이 조금씩 다르므로 공통으로 묻는 칸을 모았다. 블라인드 채용이라 학교명·인적사항은 받지 않는다.
 */

/** 항목별 최대 줄 수 (계정 데이터 1MB 제한 안에 넉넉히 들도록) */
export const RESUME_LIMITS = { certs: 30, schools: 6, courses: 40, trainings: 20, experiences: 20, careers: 20 } as const;
export type ResumeListKey = keyof typeof RESUME_LIMITS;
export const RESUME_KEYS = Object.keys(RESUME_LIMITS) as ResumeListKey[];

/** 짧은 칸(이름·기관 등) · 긴 칸(주요 내용·활동내용·담당업무) 글자 수 */
export const RESUME_SHORT_MAX = 100;
export const RESUME_LONG_MAX = 500;

/** PDF 내보내기(인쇄용 화면) 주소 */
export const RESUME_PRINT_PATH = "/my/resume-print";

export const CERT_KINDS = ["국가기술자격", "국가전문자격", "국가공인민간자격", "민간자격", "기타"] as const;
export const SCHOOL_LEVELS = ["고등학교", "전문대학(2·3년제)", "대학교(4년제)", "대학원(석사)", "대학원(박사)"] as const;
export const SCHOOL_STATUS = ["졸업", "졸업예정", "재학", "휴학", "수료", "중퇴"] as const;
export const GPA_MAX = [4.5, 4.3, 4.0, 100] as const;
export const COURSE_GRADES = ["A+", "A0", "A-", "B+", "B0", "B-", "C+", "C0", "C-", "D+", "D0", "D-", "F", "P"] as const;
export const CAREER_TYPES = ["정규직", "계약직", "인턴", "시간제", "기타"] as const;

// ── 자격사항 입력 추천 ──
export type CertKind = (typeof CERT_KINDS)[number];

const HRDK = "한국산업인력공단";
const KORCHAM = "대한상공회의소";
const KCA = "한국방송통신전파진흥원";
const KDATA = "한국데이터산업진흥원";

/** 자격 구분별 발급기관 추천 (자주 보는 기관부터) */
export const CERT_ISSUERS: Record<Exclude<CertKind, "민간자격" | "기타">, string[]> = {
  국가기술자격: [HRDK, KORCHAM, KCA, KDATA],
  국가전문자격: [HRDK, "한국보건의료인국가시험원", "보건복지부", "국토교통부", "법무부", "금융위원회"],
  국가공인민간자격: [KDATA, "한국정보통신진흥협회", "한국정보통신자격협회", "한국생산성본부", "한국경제신문", "매일경제신문"],
};

export interface CertPreset {
  name: string;
  kind?: CertKind;
  issuer?: string;
}

/**
 * 기본 추천 자격 (Q-net 종목 목록을 못 받아도 보이도록. Q-net 종목은 화면에서 더한다).
 * 시행기관이 한국산업인력공단이 아닌 국가기술자격(대한상공회의소·전파진흥원 등)과 주요 국가공인 민간자격
 */
export const CERT_PRESETS: CertPreset[] = [
  ...[
    "정보처리기사",
    "정보처리산업기사",
    "전기기사",
    "전기산업기사",
    "산업안전기사",
    "건축기사",
    "토목기사",
    "전자계산기조직응용기사",
    "사회조사분석사 2급",
  ].map((name) => ({ name, kind: "국가기술자격" as const, issuer: HRDK })),
  ...["컴퓨터활용능력 1급", "컴퓨터활용능력 2급", "워드프로세서", "전산회계운용사 1급", "전산회계운용사 2급"].map((name) => ({
    name,
    kind: "국가기술자격" as const,
    issuer: KORCHAM,
  })),
  ...["정보통신기사", "정보통신산업기사", "정보보안기사", "무선설비기사", "방송통신기사", "전파전자통신기사"].map((name) => ({
    name,
    kind: "국가기술자격" as const,
    issuer: KCA,
  })),
  { name: "빅데이터분석기사", kind: "국가기술자격", issuer: KDATA },
  ...["공인노무사", "감정평가사", "세무사", "공인중개사", "사회복지사 1급", "공인회계사", "변호사"].map((name) => ({ name, kind: "국가전문자격" as const })),
  ...[
    "데이터분석 전문가(ADP)",
    "데이터분석 준전문가(ADsP)",
    "SQL 전문가(SQLP)",
    "SQL 개발자(SQLD)",
    "데이터아키텍처 전문가(DAP)",
    "데이터아키텍처 준전문가(DAsP)",
  ].map((name) => ({ name, kind: "국가공인민간자격" as const, issuer: KDATA })),
  ...["리눅스마스터 1급", "리눅스마스터 2급"].map((name) => ({ name, kind: "국가공인민간자격" as const, issuer: "한국정보통신진흥협회" })),
  ...["네트워크관리사 1급", "네트워크관리사 2급"].map((name) => ({ name, kind: "국가공인민간자격" as const, issuer: "한국정보통신자격협회" })),
  ...["ITQ", "GTQ"].map((name) => ({ name, kind: "국가공인민간자격" as const, issuer: "한국생산성본부" })),
  { name: "TESAT(경제이해력검증시험)", kind: "국가공인민간자격", issuer: "한국경제신문" },
  { name: "매경TEST", kind: "국가공인민간자격", issuer: "매일경제신문" },
  { name: "한국사능력검정시험", issuer: "국사편찬위원회" },
];

/** Q-net 종목 (getList: professional=국가전문자격, 아니면 국가기술자격) → 추천 형식. 기술자격은 대부분 한국산업인력공단 시행 */
export function qnetPresets(items: { name: string; professional: boolean }[]): CertPreset[] {
  return items.map((it) => (it.professional ? { name: it.name, kind: "국가전문자격" } : { name: it.name, kind: "국가기술자격", issuer: HRDK }));
}

const flat = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/** 기본 추천 + Q-net 종목 (같은 이름은 기본 추천을 남긴다: 발급기관이 더 정확) */
export function mergeCertPresets(extra: CertPreset[]): CertPreset[] {
  const out = [...CERT_PRESETS];
  const seen = new Set(out.map((p) => flat(p.name)));
  for (const p of extra) {
    if (seen.has(flat(p.name))) continue;
    seen.add(flat(p.name));
    out.push(p);
  }
  return out;
}

/**
 * 자격증명 추천: 고른 자격 구분의 자격만 (구분이 없으면 전부, "기타"는 구분 없는 자격).
 * 공백 무시 부분일치, 앞에서 일치하는 이름 먼저. 입력이 없으면 기본 추천 순서대로
 */
export function suggestCertNames(presets: CertPreset[], kind: string | undefined, query: string, limit = 20): CertPreset[] {
  const pool = presets.filter((p) => !kind || (kind === "기타" ? !p.kind : p.kind === kind));
  const q = flat(query);
  if (!q) return pool.slice(0, limit);
  return pool
    .map((p) => ({ p, i: flat(p.name).indexOf(q) }))
    .filter((x) => x.i >= 0)
    .sort((a, b) => a.i - b.i || a.p.name.length - b.p.name.length || a.p.name.localeCompare(b.p.name, "ko"))
    .slice(0, limit)
    .map((x) => x.p);
}

/** 발급기관 추천: 자격증명에서 아는 기관을 먼저, 그다음 자격 구분별 기관 (구분이 없거나 민간·기타면 전부) */
export function suggestCertIssuers(presets: CertPreset[], kind: string | undefined, name: string | undefined): string[] {
  const known = name ? presets.find((p) => flat(p.name) === flat(name))?.issuer : undefined;
  const byKind = kind && kind in CERT_ISSUERS ? CERT_ISSUERS[kind as keyof typeof CERT_ISSUERS] : Object.values(CERT_ISSUERS).flat();
  return [...new Set([...(known ? [known] : []), ...byKind])];
}

export function newResumeId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** 줄 수 제한 (앞쪽 = 먼저 입력한 줄을 남긴다) */
export function capResume(r: Resume): Resume {
  const out: Resume = {};
  for (const k of RESUME_KEYS) {
    const list = r[k];
    if (list?.length) (out as Record<string, unknown[]>)[k] = list.slice(0, RESUME_LIMITS[k]);
  }
  return out;
}

/** 병합: 기존 줄을 그대로 두고 가져온 줄 중 id가 없는 것만 뒤에 붙인다 */
export function mergeResume(base: Resume | undefined, incoming: Resume | undefined): Resume | undefined {
  if (!base) return incoming;
  if (!incoming) return base;
  const out: Record<string, unknown[]> = {};
  for (const k of RESUME_KEYS) {
    const a = (base[k] ?? []) as { id: string }[];
    const ids = new Set(a.map((x) => x.id));
    const b = ((incoming[k] ?? []) as { id: string }[]).filter((x) => !ids.has(x.id));
    if (a.length || b.length) out[k] = [...a, ...b];
  }
  return capResume(out as Resume);
}

export function isEmptyResume(r: Resume | undefined): boolean {
  return !r || RESUME_KEYS.every((k) => !r[k]?.length);
}

/** 아무것도 적지 않은 줄 (id만 있음) */
export function isBlankRow(row: object): boolean {
  return Object.entries(row).every(([k, v]) => k === "id" || v === undefined || v === "" || v === false);
}

/** 내용이 있는 줄이 하나라도 있는지 (PDF 내보내기 가능 여부) */
export function hasResumeContent(r: Resume | undefined): boolean {
  return !!r && RESUME_KEYS.some((k) => (r[k] ?? []).some((row) => !isBlankRow(row)));
}

/** 만점 표시: 4 → "4.0", 100 → "100" */
export const gpaMaxLabel = (n: number) => (Number.isInteger(n) && n >= 10 ? String(n) : n.toFixed(1));

/** 경력 한 줄의 근무 개월 수 (재직 중이면 오늘까지). 날짜가 없거나 거꾸로면 null */
export function careerMonths(r: ResumeCareer, today: string): number | null {
  const end = r.current ? today : r.end;
  return r.start && end && end >= r.start ? fullMonths(r.start, end) : null;
}

export function resumeRowCount(r: Resume | undefined): number {
  return r ? RESUME_KEYS.reduce((n, k) => n + (r[k]?.length ?? 0), 0) : 0;
}

const parseYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d };
};

/**
 * 근무·교육 기간의 개월 수 (끝 날짜 포함). 시작일부터 끝 날짜 다음 날까지 꽉 찬 달만 센다.
 * 예) 2024-03-01 ~ 2025-02-28 → 12개월, 2024-03-15 ~ 2024-04-13 → 0개월(30일)
 */
export function fullMonths(start: string, end: string): number {
  const next = new Date(`${end}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const a = parseYmd(start);
  const b = { y: next.getUTCFullYear(), m: next.getUTCMonth() + 1, d: next.getUTCDate() };
  const months = (b.y - a.y) * 12 + (b.m - a.m) - (b.d < a.d ? 1 : 0);
  return Math.max(0, months);
}

/** 끝 날짜 포함 일수 */
export function daysInclusive(start: string, end: string): number {
  const ms = Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.max(0, Math.round(ms / 86_400_000) + 1) : 0;
}

/** "1년 3개월" · "5개월" · "0개월" */
export function monthsLabel(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  return y ? (m ? `${y}년 ${m}개월` : `${y}년`) : `${m}개월`;
}

/** 년월 두 개 사이 개월 수 (끝 달 포함). 2024-03 ~ 2024-08 → 6 */
export function monthSpan(start: string, end: string): number {
  const [y1, m1] = start.split("-").map(Number);
  const [y2, m2] = end.split("-").map(Number);
  return Math.max(0, (y2 - y1) * 12 + (m2 - m1) + 1);
}

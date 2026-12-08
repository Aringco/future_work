import AppBar from "@mui/material/AppBar";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import { Dashboard } from "@/components/Dashboard";
import { ThemeToggle } from "@/components/ThemeToggle";

const NAV = [
  { id: "jobs", label: "채용공고" },
  { id: "qnet", label: "자격사항" },
  { id: "toeic", label: "어학자격" },
  { id: "calendar", label: "달력" },
  { id: "add-event", label: "일정 추가" },
  { id: "year-plan", label: "연간 계획" },
];

export default function Home() {
  return (
    <>
      <AppBar position="sticky" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: "divider", bgcolor: "var(--app-appbar)", backdropFilter: "blur(8px)" }}>
        <Container maxWidth="lg">
          <Toolbar disableGutters variant="dense" sx={{ gap: 2, minHeight: 56 }}>
            <Link href="#" underline="none" color="text.primary" sx={{ flexShrink: 0, fontWeight: 800, letterSpacing: "-0.02em" }}>
              커리어 대시보드
            </Link>
            <Stack component="nav" aria-label="섹션 바로가기" direction="row" spacing={0.5} sx={{ minWidth: 0, overflowX: "auto" }}>
              {NAV.map((n) => (
                <Link
                  key={n.id}
                  href={`#${n.id}`}
                  underline="none"
                  color="text.secondary"
                  sx={{ whiteSpace: "nowrap", borderRadius: 1, px: 1, py: 0.5, fontSize: 14, "&:hover": { bgcolor: "action.hover", color: "text.primary" } }}
                >
                  {n.label}
                </Link>
              ))}
            </Stack>
            <ThemeToggle />
          </Toolbar>
        </Container>
      </AppBar>

      <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 4 } }}>
        <Stack spacing={3}>
          <Dashboard />
        </Stack>
      </Container>

      <Container component="footer" maxWidth="lg" sx={{ pb: 5 }}>
        <Typography variant="caption" color="text.secondary">
          데이터 출처: 공공데이터포털(잡알리오, 교육부 국사편찬위원회 「한국사능력검정시험 일정」 공공누리 제4유형, 한국데이터산업진흥원 「데이터 자격검정 시험 정보」), 한국산업인력공단 Q-net, 한국정보통신진흥협회, 한국정보통신자격협회, YBM 한국TOEIC위원회. 개인 일정·계획은 이 브라우저에만 저장됩니다.
        </Typography>
      </Container>
    </>
  );
}

import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { AppHeader } from "@/components/AppHeader";
import { LegalLinks } from "@/components/LegalLinks";
import { LEGAL_EFFECTIVE_DATE, contactEmail } from "@/lib/site";

/** 이용약관·개인정보처리방침 공통 틀 (서버 컴포넌트, 로그인 없이 열림) */
export function LegalDoc({ title, intro, children }: { title: string; intro: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <AppHeader />
      <Container component="main" maxWidth="md" sx={{ py: { xs: 3, sm: 5 } }}>
        <Typography variant="h4" component="h1" sx={{ fontWeight: 800, letterSpacing: "-0.02em" }}>
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          시행일: {LEGAL_EFFECTIVE_DATE}
        </Typography>
        <Typography sx={{ mt: 3 }}>{intro}</Typography>
        <Box
          sx={{
            mt: 2,
            "& h2": { typography: "h6", fontWeight: 700, mt: 4, mb: 1 },
            "& p, & li": { typography: "body1", lineHeight: 1.75 },
            "& ul, & ol": { pl: 3, my: 1 },
            "& table": { width: "100%", borderCollapse: "collapse", my: 1.5, typography: "body2" },
            "& th, & td": { border: 1, borderColor: "divider", p: 1, textAlign: "left", verticalAlign: "top" },
            "& th": { bgcolor: "action.hover", fontWeight: 700, whiteSpace: "nowrap" },
            "& .table-wrap": { overflowX: "auto" },
            "& a": { color: "primary.main" },
          }}
        >
          {children}
        </Box>
      </Container>
      <Container component="footer" maxWidth="md" sx={{ pb: 5 }}>
        <LegalLinks />
      </Container>
    </>
  );
}

/** 운영자 연락처: 환경변수가 없으면 비어 보이지 않게 "미설정"을 드러낸다 */
export function Contact() {
  const email = contactEmail();
  if (email) return <a href={`mailto:${email}`}>{email}</a>;
  return (
    <Box component="strong" sx={{ color: "warning.main" }}>
      (운영자 연락처 미설정)
    </Box>
  );
}

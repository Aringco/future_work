import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import { AppHeader } from "@/components/AppHeader";
import { Dashboard } from "@/components/Dashboard";
import { LegalLinks } from "@/components/LegalLinks";
import { StorageNote } from "@/components/StorageNote";

export default function Home() {
  return (
    <>
      <AppHeader />

      <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 4 } }}>
        <Stack spacing={3}>
          <Dashboard />
        </Stack>
      </Container>

      <Container component="footer" maxWidth="lg" sx={{ pb: 5 }}>
        <StorageNote prefix="데이터 출처: 공공데이터포털(잡알리오, 행정안전부 한국지역정보개발원 「채용정보」·「신입사원 평균임금」(클린아이), 교육부 국사편찬위원회 「한국사능력검정시험 일정」 공공누리 제4유형, 한국데이터산업진흥원 「데이터 자격검정 시험 정보」), ALIO 공공기관 경영정보 공개시스템, 한국산업인력공단 Q-net, 한국정보통신진흥협회, 한국정보통신자격협회, 한국방송통신전파진흥원, YBM 한국TOEIC위원회." />
        <LegalLinks />
      </Container>
    </>
  );
}

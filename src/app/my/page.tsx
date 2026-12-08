import Container from "@mui/material/Container";
import type { Metadata } from "next";
import { AppHeader } from "@/components/AppHeader";
import { MySpace } from "@/components/my/MySpace";
import { LegalLinks } from "@/components/LegalLinks";
import { StorageNote } from "@/components/StorageNote";

export const metadata: Metadata = {
  title: "내 공간 · 커리어 대시보드",
};

export default function MyPage() {
  return (
    <>
      <AppHeader />
      <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 4 } }}>
        <MySpace />
      </Container>
      <Container component="footer" maxWidth="lg" sx={{ pb: 5 }}>
        <StorageNote />
        <LegalLinks />
      </Container>
    </>
  );
}

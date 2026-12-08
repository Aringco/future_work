import Container from "@mui/material/Container";
import type { Metadata } from "next";
import { AppHeader } from "@/components/AppHeader";
import { Footprints } from "@/components/footprints/Footprints";
import { LegalLinks } from "@/components/LegalLinks";
import { StorageNote } from "@/components/StorageNote";

export const metadata: Metadata = {
  title: "내 발자취 · 커리어 대시보드",
};

export default function FootprintsPage() {
  return (
    <>
      <AppHeader />
      <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 4 } }}>
        <Footprints />
      </Container>
      <Container component="footer" maxWidth="lg" sx={{ pb: 5 }}>
        <StorageNote />
        <LegalLinks />
      </Container>
    </>
  );
}

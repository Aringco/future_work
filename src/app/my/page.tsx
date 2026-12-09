import Container from "@mui/material/Container";
import Skeleton from "@mui/material/Skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";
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
        {/* MySpace가 주소의 ?slide=를 읽는다 (useSearchParams는 Suspense 안에서) */}
        <Suspense fallback={<Skeleton variant="rounded" height={480} />}>
          <MySpace />
        </Suspense>
      </Container>
      <Container component="footer" maxWidth="lg" sx={{ pb: 5 }}>
        <StorageNote />
        <LegalLinks />
      </Container>
    </>
  );
}

import { redirect } from "next/navigation";

/** 내 발자취는 내 공간의 슬라이드가 되었다. 예전 주소(즐겨찾기·로그인 후 돌아오는 주소)는 그 슬라이드로 보낸다 */
export default function FootprintsPage() {
  redirect("/my?slide=footprints");
}

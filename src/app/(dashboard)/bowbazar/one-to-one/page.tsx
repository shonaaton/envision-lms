import OneToOneClient from "@/components/bowbazar/OneToOneClient";
import { requireBranchPage } from "@/lib/branch/page";

export const dynamic = "force-dynamic";

export default async function BowbazarOneToOnePage() {
  const { can } = await requireBranchPage("attendance");
  return <OneToOneClient can={can} />;
}

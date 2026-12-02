import Link from "next/link";
import { BellOff } from "lucide-react";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import WhatsAppWorkspace from "@/components/admin/WhatsAppWorkspace";
import { canAccessFeature } from "@/lib/featureAccess";

export const dynamic = "force-dynamic";

export default async function AdminWhatsAppPage() {
  const session = await auth();
  if (!["admin", "sub-admin", "instructor"].includes(String((session?.user as any)?.role || ""))) redirect("/dashboard");
  const canManage = (session!.user as any).role !== "instructor" && await canAccessFeature("whatsapp", session!.user as any, "manage");
  const role = (session!.user as any).role;
  return (
    <>
      {role !== "instructor" ? (
        <div className="mb-2 flex justify-end">
          <Link href="/admin/whatsapp/opt-outs" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
            <BellOff size={14} /> Opt-outs
          </Link>
        </div>
      ) : null}
      <WhatsAppWorkspace actorId={String((session!.user as any).id)} role={role} canManage={canManage} />
    </>
  );
}

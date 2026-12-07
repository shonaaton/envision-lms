import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ArrowLeft, BellOff, ExternalLink } from "lucide-react";
import { auth } from "@/lib/auth";
import { academyDateTime } from "@/lib/academyTime";
import { canAccessFeature } from "@/lib/featureAccess";
import { listMessagingOptOuts, setPromotionalOptOut } from "@/lib/messagingOptOut";
import { OPT_OUT_PAGE_PATH, OPT_OUT_SOURCE_LABELS } from "@/lib/messagingOptOutRules";
import { DIAL_CODE_OPTIONS } from "@/lib/phoneCountryCodes";

export const dynamic = "force-dynamic";

/**
 * Who has asked for no promotional WhatsApp (2026-12-02). Anyone with the
 * WhatsApp workspace can look; those who can manage it can add a number (a
 * parent who asked on a call) or switch one back on (only when the parent asks).
 */
async function staff(level: "view" | "manage") {
  const session = await auth();
  const user = session?.user as any;
  if (!user || !["admin", "sub-admin"].includes(String(user.role || ""))) return null;
  if (!(await canAccessFeature("whatsapp", user, level))) return null;
  return { id: String(user.id || ""), name: String(user.name || "Staff") };
}

async function addOptOut(formData: FormData) {
  "use server";
  const actor = await staff("manage");
  if (!actor) throw new Error("Forbidden");
  const result = await setPromotionalOptOut({
    phone: String(formData.get("phone") || ""),
    countryCode: String(formData.get("countryCode") || "91"),
    optedOut: true,
    via: "staff",
    by: actor.id,
    byName: actor.name,
    note: String(formData.get("note") || ""),
    contactName: String(formData.get("contactName") || ""),
  });
  revalidatePath("/admin/whatsapp/opt-outs");
  redirect(`/admin/whatsapp/opt-outs?${result ? "added=1" : "invalid=1"}`);
}

async function switchBackOn(formData: FormData) {
  "use server";
  const actor = await staff("manage");
  if (!actor) throw new Error("Forbidden");
  const note = String(formData.get("note") || "").trim();
  if (!note) redirect("/admin/whatsapp/opt-outs?noteRequired=1");
  await setPromotionalOptOut({ phone: String(formData.get("digits") || ""), optedOut: false, via: "staff", by: actor.id, byName: actor.name, note });
  revalidatePath("/admin/whatsapp/opt-outs");
}

export default async function MessagingOptOutsPage({ searchParams }: { searchParams: { q?: string; state?: string; added?: string; invalid?: string; noteRequired?: string } }) {
  const viewer = await staff("view");
  if (!viewer) redirect("/dashboard");
  const canManage = Boolean(await staff("manage"));
  const state = searchParams.state === "in" || searchParams.state === "all" ? searchParams.state : "out";
  const { rows, optedOut, optedBackIn } = await listMessagingOptOuts({ q: searchParams.q, state });

  return (
    <div className="space-y-5 p-2 text-slate-950">
      <header>
        <Link href="/admin/whatsapp" className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">
          <ArrowLeft size={14} /> WhatsApp
        </Link>
        <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-rose-100 px-3 py-1 text-xs font-black uppercase tracking-[0.18em] text-rose-800">
          <BellOff size={14} /> Opt-outs
        </div>
        <h1 className="mt-2 text-3xl font-black text-brand">Promotional message opt-outs</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Numbers on this list get no Marketing templates (nurture campaign, review requests, marketing broadcasts) and no weekly progress update. Class,
          fee, schedule and verification messages still go. Families join it by replying STOP, tapping Stop updates, or on the public page{" "}
          <a href={OPT_OUT_PAGE_PATH} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-brand underline">
            {OPT_OUT_PAGE_PATH} <ExternalLink size={12} />
          </a>
          ; START takes them off again.
        </p>
      </header>

      <section className="grid gap-3 md:grid-cols-[1fr_1.4fr]">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">Opted out now</p>
            <p className="text-3xl font-black">{optedOut}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">Opted back in</p>
            <p className="text-3xl font-black">{optedBackIn}</p>
          </div>
        </div>
        {canManage ? (
          <form action={addOptOut} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-xs font-black uppercase tracking-[0.12em] text-slate-500">Add a number</h2>
            <p className="mt-1 text-xs text-slate-500">For a parent who asked on a call or by email.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <select name="countryCode" defaultValue="91" className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" aria-label="Country code">
                {DIAL_CODE_OPTIONS.map((entry) => (
                  <option key={entry.country} value={entry.code}>
                    +{entry.code} {entry.country}
                  </option>
                ))}
              </select>
              <input name="phone" required placeholder="WhatsApp number" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
              <input name="contactName" placeholder="Name (optional)" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
            </div>
            <input name="note" placeholder="Note, e.g. asked on the call of 2 Dec" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
            <button className="btn-primary mt-2 text-sm">Add to opt-out list</button>
            {searchParams.added ? <p className="mt-2 text-xs font-semibold text-emerald-700">Added.</p> : null}
            {searchParams.invalid ? <p className="mt-2 text-xs font-semibold text-red-700">That is not a valid WhatsApp number.</p> : null}
          </form>
        ) : null}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <form className="flex flex-wrap items-center gap-2">
          <input name="q" defaultValue={searchParams.q || ""} placeholder="Search name or number" className="min-w-[200px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
          <select name="state" defaultValue={state} className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" aria-label="Show">
            <option value="out">Opted out</option>
            <option value="in">Opted back in</option>
            <option value="all">All</option>
          </select>
          <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold">Show</button>
        </form>
        {searchParams.noteRequired ? <p className="mt-2 text-xs font-semibold text-red-700">Write why it is being switched back on (e.g. the parent asked on a call).</p> : null}

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">
              <tr>
                <th className="py-2 pr-3">Number</th>
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">How</th>
                <th className="py-2 pr-3">When</th>
                <th className="py-2 pr-3">Note</th>
                {canManage ? <th className="py-2" /> : null}
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((row) => (
                  <tr key={row.digits} className="border-t border-slate-100 align-top">
                    <td className="py-2 pr-3 font-mono text-xs">+{row.digits}</td>
                    <td className="py-2 pr-3">{row.contactName || "–"}</td>
                    <td className="py-2 pr-3">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${row.optedOut ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"}`}>
                        {row.optedOut ? "Opted out" : "Opted back in"}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-xs">
                      {OPT_OUT_SOURCE_LABELS[row.via] || row.via}
                      {row.via === "staff" && row.byName ? ` (${row.byName})` : ""}
                    </td>
                    <td className="py-2 pr-3 text-xs">{row.at ? String(academyDateTime(new Date(row.at))) : ""}</td>
                    <td className="py-2 pr-3 text-xs text-slate-600">{row.note || ""}</td>
                    {canManage ? (
                      <td className="py-2">
                        {row.optedOut ? (
                          <form action={switchBackOn} className="flex gap-1">
                            <input type="hidden" name="digits" value={row.digits} />
                            <input name="note" placeholder="Why (required)" className="w-36 rounded border border-slate-300 px-2 py-1 text-xs" />
                            <button className="rounded border border-slate-300 px-2 py-1 text-xs font-bold">Switch back on</button>
                          </form>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-sm text-slate-500">
                    No numbers here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

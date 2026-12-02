import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ArrowLeft, FileText, Megaphone } from "lucide-react";
import { NurtureMediaUpload } from "@/components/sales/NurtureMediaUpload";
import { academyDateTime } from "@/lib/academyTime";
import { demoLeadViewer } from "@/lib/demoLeadCrm";
import { assessmentFormFunnel, getNurtureSettings, nurtureCampaignStats, updateNurtureSettings } from "@/lib/demoNurture";
import { NURTURE_MEDIA_BASE_PATH, NURTURE_SEND_FROM, NURTURE_SEND_UNTIL_HOUR, NURTURE_STEPS } from "@/lib/demoNurtureRules";
import { isWhatsAppAutomationTemplateEnabled } from "@/lib/whatsappAutomationSettings";
import { renderWhatsAppTemplatePreview } from "@/lib/whatsappTemplateRegistry";
import { logSalesAction, logSalesView, requireSalesViewer } from "@/lib/salesAudit";

export const dynamic = "force-dynamic";

/**
 * The WhatsApp nurture campaign (2026-12-02): the six messages a nurture lead
 * gets, the image or PDF each one carries (admins can replace them), the
 * campaign switch, and how it is doing. Every salesperson can look; only
 * admins change anything.
 */
async function viewer() {
  const sales = await requireSalesViewer("contactEnquiries", ["view", "manage"]);
  if (!sales) return null;
  return { sales, lead: await demoLeadViewer(sales) };
}

async function saveSwitches(formData: FormData) {
  "use server";
  const current = await viewer();
  if (!current?.lead.seesAll) throw new Error("Forbidden");
  const enabled = formData.get("enabled") === "on";
  const includePriority = formData.get("includePriority") === "on";
  await updateNurtureSettings({ enabled, includePriority }, current.sales.name);
  logSalesAction(current.sales, `${current.sales.name} ${enabled ? "switched on" : "switched off"} the nurture campaign`, { enabled, includePriority });
  revalidatePath("/sales/leads/nurture");
}

function days(hours: number) {
  if (hours < 24) return `${hours} hours`;
  const value = hours / 24;
  return `day ${Number.isInteger(value) ? value : value.toFixed(1)}`;
}

function percent(part: number, whole: number) {
  return whole ? `${Math.round((part / whole) * 100)}%` : "–";
}

export default async function NurtureCampaignPage() {
  const current = await viewer();
  if (!current) redirect("/dashboard");
  const isAdmin = current.lead.seesAll;
  logSalesView(current.sales, "contactEnquiries", { surface: "demoNurture" });

  const [settings, stats, funnel, templatesOn] = await Promise.all([
    getNurtureSettings(),
    nurtureCampaignStats(),
    assessmentFormFunnel(),
    Promise.all(NURTURE_STEPS.map((step) => isWhatsAppAutomationTemplateEnabled(step.template))),
  ]);
  const offCount = templatesOn.filter((on) => !on).length;

  const funnelRows = [
    { label: "Assessment form leads", value: String(funnel.total), note: "Submitted with the new questions" },
    { label: "Parent-verified", value: percent(funnel.verified, funnel.total), note: `${funnel.verified} entered the WhatsApp code` },
    { label: "Price-qualified", value: percent(funnel.priceQualified, funnel.total), note: `${funnel.priceQualified} comfortable with fees from ₹3,000` },
    { label: "Slot chosen", value: percent(funnel.slot, funnel.total), note: `${funnel.slot} picked an assessment time` },
    { label: "Demo taken", value: percent(funnel.attended, funnel.total), note: `${funnel.attended} reached Demo taken or Converted` },
    { label: "Converted", value: percent(funnel.converted, funnel.attended), note: `${funnel.converted} paid, of those who had the demo` },
  ];

  return (
    <div className="space-y-5 p-2 text-slate-950">
      <header>
        <Link href="/sales/leads" className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">
          <ArrowLeft size={14} /> Demo Leads
        </Link>
        <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-sky-100 px-3 py-1 text-xs font-black uppercase tracking-[0.18em] text-sky-800">
          <Megaphone size={14} /> Nurture campaign
        </div>
        <h1 className="mt-2 text-3xl font-black text-brand">WhatsApp nurture sequence</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Six WhatsApp messages with an image or PDF each, for parents who want to understand the programme before deciding (Nurture) or are only exploring
          (Long nurture, timings doubled). Priority leads get a personal call instead. Messages go out between {NURTURE_SEND_FROM} and {NURTURE_SEND_UNTIL_HOUR}:00
          IST, at least 20 hours apart, and stop when the lead reaches Demo taken, Converted, Lost or Offline, or when the parent taps Book assessment, Stop
          updates or replies STOP. Every message has a Book assessment button that tells the salesperson and gives them a call task.
        </p>
      </header>

      <section className="grid gap-3 md:grid-cols-[1fr_1fr]">
        <form action={saveSwitches} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-xs font-black uppercase tracking-[0.12em] text-slate-500">Campaign switch</h2>
          <p className={`mt-2 text-lg font-black ${settings.enabled ? "text-emerald-700" : "text-slate-500"}`}>{settings.enabled ? "On: sending" : "Off: nothing is sent"}</p>
          {isAdmin ? (
            <>
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input type="checkbox" name="enabled" defaultChecked={settings.enabled} /> Send the nurture messages
              </label>
              <label className="mt-2 flex items-center gap-2 text-sm">
                <input type="checkbox" name="includePriority" defaultChecked={settings.includePriority} /> Also enrol Priority leads automatically
              </label>
              <button className="btn-primary mt-3 text-sm">Save</button>
            </>
          ) : (
            <p className="mt-2 text-xs text-slate-500">Only admins can change this.</p>
          )}
          {offCount ? (
            <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs font-semibold text-amber-900">
              {offCount} of {NURTURE_STEPS.length} templates are switched off in the WhatsApp workspace (they start off until Meta approves them). A switched-off
              message is skipped for each lead, not held. Turn them on in{" "}
              <Link href="/admin/whatsapp" className="underline">
                WhatsApp
              </Link>{" "}
              once Meta shows them approved.
            </p>
          ) : null}
          {settings.updatedByName ? <p className="mt-2 text-[11px] text-slate-500">Last changed by {settings.updatedByName}</p> : null}
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-xs font-black uppercase tracking-[0.12em] text-slate-500">Leads in the sequence</h2>
          <dl className="mt-2 grid grid-cols-3 gap-3 text-center">
            {[
              ["Running", stats.active],
              ["Finished", stats.completed],
              ["Stopped", stats.stopped],
              ["Tapped Book", stats.booked],
              ["Asked to stop", stats.optedOut],
              ["Booked rate", percent(stats.booked, stats.active + stats.completed + stats.stopped)],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl bg-slate-50 p-2">
                <dt className="text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">{label}</dt>
                <dd className="text-xl font-black text-slate-950">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-black uppercase tracking-[0.12em] text-slate-500">The six messages</h2>
        {NURTURE_STEPS.map((step, index) => {
          const uploaded = settings.media[step.key];
          const previewPath = uploaded?.url || `${NURTURE_MEDIA_BASE_PATH}/${step.defaultFile}`;
          const counts = stats.steps[step.key];
          return (
            <article key={step.key} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[220px_1fr]">
              <div>
                {step.media === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element -- an uploaded file; next/image would need its host configured.
                  <img src={previewPath} alt={`${step.title} image`} className="aspect-square w-full rounded-xl border border-slate-200 object-cover" />
                ) : (
                  <a href={previewPath} target="_blank" rel="noreferrer" className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 text-center text-sm font-bold text-brand hover:bg-slate-100">
                    <FileText size={40} />
                    {uploaded?.filename || step.documentName}
                    <span className="text-xs font-semibold text-slate-500">Open PDF</span>
                  </a>
                )}
                <p className="mt-1 text-[11px] text-slate-500">
                  {uploaded ? `Uploaded by ${uploaded.byName || "an admin"}${uploaded.uploadedAt ? ` · ${academyDateTime(new Date(uploaded.uploadedAt))}` : ""}` : "Default file"}
                </p>
              </div>
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-black text-white">{index + 1}</span>
                  <h3 className="text-base font-black text-slate-950">{step.title}</h3>
                  <span className="text-xs text-slate-500">
                    {days(step.afterHours)} (long nurture {days(step.afterHours * 2)})
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${templatesOn[index] ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>
                    {step.template}: {templatesOn[index] ? "on" : "off"}
                  </span>
                </div>
                <p className="whitespace-pre-line rounded-xl bg-[#e7f8dc] p-3 text-sm leading-6 text-slate-900">{renderWhatsAppTemplatePreview(step.template, ["Priya", "Aarav"])}</p>
                <p className="text-xs text-slate-500">Buttons: Book assessment · Stop updates</p>
                <p className="text-xs text-slate-600">
                  Sent {counts?.sent || 0} · skipped {counts?.skipped || 0} · failed {counts?.failed || 0}
                </p>
                {isAdmin ? <NurtureMediaUpload step={step.key} media={step.media} custom={Boolean(uploaded)} /> : null}
              </div>
            </article>
          );
        })}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-xs font-black uppercase tracking-[0.12em] text-slate-500">Assessment form funnel</h2>
        <p className="mt-1 text-xs text-slate-500">
          Judge the form by enrolments, not volume. Lead types: {funnel.tiers.priority || 0} priority · {funnel.tiers.nurture || 0} nurture · {funnel.tiers.long_nurture || 0} long nurture.
        </p>
        <dl className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {funnelRows.map((row) => (
            <div key={row.label} className="rounded-xl bg-slate-50 p-3">
              <dt className="text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">{row.label}</dt>
              <dd className="text-2xl font-black text-slate-950">{row.value}</dd>
              <dd className="text-[11px] text-slate-500">{row.note}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

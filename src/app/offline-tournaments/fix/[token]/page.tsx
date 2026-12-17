import QRCode from "qrcode";
import { CalendarDays, MapPin } from "lucide-react";
import RegistrationForm, { type EditRegistration } from "@/components/offlineTournaments/RegistrationForm";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/MarketingChrome";
import { eventUpiUri, formatEventDate } from "@/lib/offlineTournaments/config";
import { getRegistrationForEdit, publicTournament } from "@/lib/offlineTournaments/service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fix your registration | Envision Chess Academy", robots: { index: false, follow: false } };

/**
 * The private link from a payment-rejected email: the player's saved form,
 * the reason, and a way to send it again (with a new screenshot).
 */
export default async function FixRegistrationPage({ params }: { params: { token: string } }) {
  const found = await getRegistrationForEdit(params.token);
  if (!found) {
    return (
      <>
        <MarketingHeader demoHref="/book-free-demo-class" />
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <h1 className="text-2xl font-black text-brand-900">This link no longer works</h1>
          <p className="mt-3 text-brand-900/70">
            It may have been used already, replaced by a newer email, or the tournament has passed. If your payment still needs sorting out, please contact Envision Chess Academy.
          </p>
        </main>
        <MarketingFooter />
      </>
    );
  }
  const { event, registration: reg } = found;
  const upiUri = event.entryFee > 0 ? eventUpiUri({ upiId: event.upiId, upiName: event.upiName, amount: event.entryFee, note: event.title }) : "";
  const qrSvg = upiUri ? await QRCode.toString(upiUri, { type: "svg", margin: 1, errorCorrectionLevel: "M" }) : "";
  const edit: EditRegistration = {
    token: params.token,
    regNo: reg.regNo,
    rejectReason: reg.paymentRejectReason,
    hasScreenshot: Boolean(reg.screenshot),
    values: {
      name: reg.name,
      countryCode: reg.countryCode,
      phone: reg.phone,
      email: reg.email,
      dob: reg.dob,
      category: reg.category,
      fideId: reg.fideId,
      fideRating: reg.fideRating ? String(reg.fideRating) : "",
      lunch: reg.lunch,
      branch: reg.branch,
    },
    answers: reg.answers.map((item) => ({ id: item.id, type: item.type, answer: item.answer })),
  };
  return (
    <>
      <MarketingHeader demoHref="/book-free-demo-class" />
      <main className="bg-[#fbf8fc]">
        <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
          <p className="text-xs font-black uppercase tracking-[0.14em] text-brand-900/60">Offline tournament · Fix your registration</p>
          <h1 className="mt-1 text-2xl font-black leading-tight text-brand-900 sm:text-3xl">{event.title}</h1>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-brand-900/75">
            <span className="inline-flex items-center gap-1.5"><CalendarDays size={15} /> {formatEventDate(event.date)}</span>
            {event.venue ? <span className="inline-flex items-start gap-1.5"><MapPin size={15} className="mt-0.5 shrink-0" /> {event.venue}</span> : null}
          </div>
          <div className="mt-6">
            <RegistrationForm event={publicTournament(event)} upiUri={upiUri} qrSvg={qrSvg} edit={edit} />
          </div>
        </div>
      </main>
      <MarketingFooter />
    </>
  );
}

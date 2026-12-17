import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { CalendarDays, Clock3, MapPin, Users } from "lucide-react";
import RegistrationForm from "@/components/offlineTournaments/RegistrationForm";
import TournamentNotes from "@/components/offlineTournaments/TournamentNotes";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/MarketingChrome";
import { eventUpiUri, formatEventDate } from "@/lib/offlineTournaments/config";
import { getPublicTournament, publicTournament } from "@/lib/offlineTournaments/service";
import { publicMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { slug: string } }) {
  const event = await getPublicTournament(params.slug).catch(() => null);
  if (!event) return publicMetadata({ path: `/offline-tournaments/${params.slug}`, title: "Tournament not found | Envision Chess Academy", description: "This tournament is not available.", noindex: true });
  return publicMetadata({
    path: `/offline-tournaments/${event.slug}`,
    title: `${event.title} | Register | Envision Chess Academy`,
    description: `Register for the ${event.title} on ${formatEventDate(event.date)}${event.venue ? ` at ${event.venue}` : ""}.`,
    noindex: true,
  });
}

export default async function OfflineTournamentRegistrationPage({ params }: { params: { slug: string } }) {
  const event = await getPublicTournament(params.slug).catch(() => null);
  if (!event) notFound();

  const upiUri = event.entryFee > 0 ? eventUpiUri({ upiId: event.upiId, upiName: event.upiName, amount: event.entryFee, note: event.title }) : "";
  const qrSvg = upiUri ? await QRCode.toString(upiUri, { type: "svg", margin: 1, errorCorrectionLevel: "M" }) : "";

  return (
    <main className="landing-compact min-h-screen bg-white text-brand-900">
      <MarketingHeader demoHref="/book-free-demo-class" />

      <section className="relative isolate overflow-hidden bg-[#f5edf8]">
        <div className="absolute inset-0 bg-[linear-gradient(118deg,#ffffff_0%,#f5edf8_52%,#e8d4f0_100%)]" />
        <div className="relative mx-auto max-w-6xl px-4 py-9 sm:px-6 lg:py-11">
          {event.tagline ? <span className="inline-block rounded-full bg-accent px-3 py-1 text-xs font-black uppercase tracking-wide text-brand-900">{event.tagline}</span> : null}
          <p className="mt-3 text-xs font-black uppercase tracking-[0.14em] text-brand-900/55">Offline tournament · Registration</p>
          <h1 className="mt-1 text-[1.8rem] font-bold leading-[1.1] sm:text-[2.3rem]">{event.title}</h1>
          <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm font-bold text-brand-900/75">
            <span className="inline-flex items-center gap-1.5"><CalendarDays size={15} /> {formatEventDate(event.date)}</span>
            {event.reportingTime ? <span className="inline-flex items-center gap-1.5"><Clock3 size={15} /> Reporting {event.reportingTime}</span> : null}
            {event.venue ? <span className="inline-flex items-start gap-1.5"><MapPin size={15} className="mt-0.5 shrink-0" /> {event.venue}</span> : null}
            {event.venueMapUrl ? (
              <a href={event.venueMapUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-bold text-brand ring-1 ring-brand/20 hover:bg-brand/5">
                <MapPin size={15} /> Open in Maps
              </a>
            ) : null}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {event.state === "open" ? (
              <a href="#register" className="btn-primary inline-flex h-12 items-center px-7">
                {event.entryFee > 0 ? `Register now · ₹${event.entryFee}` : "Register now"}
              </a>
            ) : null}
            <span
              className={`inline-flex h-12 items-center gap-2 rounded-xl border-2 px-4 text-base font-black ${
                event.state === "open" ? (event.seatsLeft <= 5 ? "border-rose-300 bg-rose-50 text-rose-700" : "border-brand/20 bg-white text-brand") : "border-slate-300 bg-slate-50 text-slate-600"
              }`}
            >
              <Users size={18} />
              {event.state === "open"
                ? `${event.seatsLeft} of ${event.seats} slots left`
                : event.state === "full"
                  ? `All ${event.seats} slots filled`
                  : "Registration closed"}
            </span>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_minmax(380px,480px)] lg:items-start">
        <div className="min-w-0 space-y-6">
          {event.posterUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={event.posterUrl} alt={`${event.title} poster`} className="w-full rounded-2xl border border-brand/10 object-contain shadow-sm" />
          ) : null}
          {event.description ? (
            <div className="rounded-2xl border border-brand/10 bg-[#fbf8fc] p-5 sm:p-6">
              <h2 className="text-lg font-black">Tournament description</h2>
              <TournamentNotes text={event.description} />
            </div>
          ) : null}
          {event.entryFee > 0 ? (
            <div className="rounded-2xl border border-brand/10 p-5 text-sm leading-6 text-brand-900/80">
              <h2 className="text-base font-black text-brand-900">How to register</h2>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>Pay the entry fee of <b>₹{event.entryFee}</b> by UPI: tap <b>Pay with a UPI app</b> on your phone, or scan the QR code.</li>
                <li>Take a screenshot of the successful payment.</li>
                <li>Fill in the form and upload the screenshot (up to 3 MB).</li>
                <li>You get a confirmation email and WhatsApp message with your registration number.</li>
              </ol>
            </div>
          ) : null}
        </div>

        <div id="register" className="lg:sticky lg:top-24">
          <RegistrationForm event={publicTournament(event)} upiUri={upiUri} qrSvg={qrSvg} />
        </div>
      </section>

      <MarketingFooter />
    </main>
  );
}

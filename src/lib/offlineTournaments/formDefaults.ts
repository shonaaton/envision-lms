import { DEFAULT_NOTIFY_EMAILS, type ChoiceMode, type CustomQuestion, type FieldMode } from "@/lib/offlineTournaments/config";

/** The create/edit form's values, and a new tournament's starting point (shared by the server page and the client form). */
export type TournamentFormValues = {
  title: string;
  tagline: string;
  date: string;
  reportingTime: string;
  venue: string;
  venueMapUrl: string;
  description: string;
  posterUrl: string;
  seats: number | string;
  entryFee: number | string;
  upiId: string;
  upiName: string;
  categories: string[];
  lunchOptions: string[];
  branchOptions: string[];
  dobMode: FieldMode;
  fideIdMode: FieldMode;
  fideRatingMode: FieldMode;
  categoryMode: FieldMode;
  lunchMode: FieldMode;
  branchMode: FieldMode;
  emailMode: ChoiceMode;
  screenshotMode: ChoiceMode;
  questions: CustomQuestion[];
  whatsappGroupLink: string;
  confirmationMessage: string;
  notifyEmails: string[];
  status: "draft" | "open" | "closed";
  closesAt: string | null;
};

export function emptyTournament(payment: { upiId: string; upiName: string }): TournamentFormValues {
  return {
    title: "",
    tagline: "",
    date: "",
    reportingTime: "",
    venue: "",
    venueMapUrl: "",
    description: "",
    posterUrl: "",
    seats: 28,
    entryFee: 0,
    upiId: payment.upiId,
    upiName: payment.upiName,
    categories: [],
    lunchOptions: [],
    branchOptions: [],
    dobMode: "required",
    fideIdMode: "optional",
    fideRatingMode: "optional",
    categoryMode: "required",
    lunchMode: "required",
    branchMode: "required",
    emailMode: "required",
    screenshotMode: "required",
    questions: [],
    whatsappGroupLink: "",
    confirmationMessage: "",
    notifyEmails: [...DEFAULT_NOTIFY_EMAILS],
    status: "open",
    closesAt: null,
  };
}

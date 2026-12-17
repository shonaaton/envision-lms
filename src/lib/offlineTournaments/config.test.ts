import { describe, expect, it } from "vitest";
import { ageOn, eventUpiUri, findDuplicates, nameKey, offlineTournamentSchema, registrationState, slugify, validateRegistration, type RegistrationRules } from "@/lib/offlineTournaments/config";

const rules: RegistrationRules = {
  categories: ["Open", "Under 13"],
  lunchOptions: ["Veg", "Non-Veg"],
  branchOptions: ["Bowbazar", "Haridevpur"],
  dobMode: "required",
  fideIdMode: "optional",
  fideRatingMode: "optional",
  entryFee: 900,
};

const good = { name: "Soham Dey", countryCode: "+91", phone: "9291051450", email: "Soham@Example.com", dob: "2004-12-15", category: "Open", fideId: "46678131", fideRating: "1006", lunch: "Non-Veg", branch: "Haridevpur" };

describe("validateRegistration", () => {
  it("accepts a full registration and normalises it", () => {
    const result = validateRegistration(rules, good, "2026-12-17");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.values.email).toBe("soham@example.com");
      expect(result.values.fideRating).toBe(1006);
      expect(result.values.phone).toBe("9291051450");
    }
  });

  it("names the field that is wrong", () => {
    expect(validateRegistration(rules, { ...good, phone: "12345" }, "2026-12-17")).toMatchObject({ ok: false, field: "phone" });
    expect(validateRegistration(rules, { ...good, email: "nope" }, "2026-12-17")).toMatchObject({ ok: false, field: "email" });
    expect(validateRegistration(rules, { ...good, dob: "" }, "2026-12-17")).toMatchObject({ ok: false, field: "dob" });
    expect(validateRegistration(rules, { ...good, dob: "2030-01-01" }, "2026-12-17")).toMatchObject({ ok: false, field: "dob" });
    expect(validateRegistration(rules, { ...good, category: "Women" }, "2026-12-17")).toMatchObject({ ok: false, field: "category" });
    expect(validateRegistration(rules, { ...good, fideId: "abc" }, "2026-12-17")).toMatchObject({ ok: false, field: "fideId" });
    expect(validateRegistration(rules, { ...good, lunch: "" }, "2026-12-17")).toMatchObject({ ok: false, field: "lunch" });
    expect(validateRegistration(rules, { ...good, branch: "Mars" }, "2026-12-17")).toMatchObject({ ok: false, field: "branch" });
  });

  it("skips questions the organisers turned off", () => {
    const bare: RegistrationRules = { ...rules, categories: [], lunchOptions: [], branchOptions: [], dobMode: "off", fideIdMode: "off", fideRatingMode: "off" };
    const result = validateRegistration(bare, { name: "Riya", countryCode: "+91", phone: "9876543210", email: "riya@example.com", category: "anything" }, "2026-12-17");
    expect(result).toMatchObject({ ok: true, values: { category: "", lunch: "", branch: "", dob: "" } });
  });

  it("keeps an unrated player's 0 rating", () => {
    const result = validateRegistration(rules, { ...good, fideRating: "0" }, "2026-12-17");
    expect(result).toMatchObject({ ok: true, values: { fideRating: 0 } });
  });
});

describe("registrationState", () => {
  const base = { status: "open", seats: 28, seatsTaken: 3, date: "2026-12-20", closesAt: null };
  const now = new Date("2026-12-17T10:00:00Z");
  it("is open with seats left", () => expect(registrationState(base, now)).toBe("open"));
  it("is full when every seat is taken", () => expect(registrationState({ ...base, seatsTaken: 28 }, now)).toBe("full"));
  it("closes after the day or the close time", () => {
    expect(registrationState({ ...base, date: "2026-12-16" }, now)).toBe("closed");
    expect(registrationState({ ...base, closesAt: "2026-12-17T09:00:00Z" }, now)).toBe("closed");
  });
  it("draft stays draft", () => expect(registrationState({ ...base, status: "draft" }, now)).toBe("draft"));
});

describe("tournament settings", () => {
  const event = { title: "7th ECA Invitational", date: "2026-12-13", seats: 28, entryFee: 900, upiId: "sayan@okhdfcbank", upiName: "Sayan Bose" };
  it("needs a UPI account when there is a fee", () => {
    expect(offlineTournamentSchema.safeParse(event).success).toBe(true);
    expect(offlineTournamentSchema.safeParse({ ...event, upiId: "" }).success).toBe(false);
    expect(offlineTournamentSchema.safeParse({ ...event, entryFee: 0, upiId: "", upiName: "" }).success).toBe(true);
  });
  it("defaults the admin emails", () => {
    const parsed = offlineTournamentSchema.parse(event);
    expect(parsed.notifyEmails).toEqual(["sayantanchandra12@gmail.com", "sayanthsbose@gmail.com"]);
  });
  it("rejects a non-WhatsApp group link", () => {
    expect(offlineTournamentSchema.safeParse({ ...event, whatsappGroupLink: "https://evil.example/x" }).success).toBe(false);
    expect(offlineTournamentSchema.safeParse({ ...event, whatsappGroupLink: "https://chat.whatsapp.com/AbC123" }).success).toBe(true);
  });
});

describe("helpers", () => {
  it("builds a UPI intent with the amount", () => {
    const uri = eventUpiUri({ upiId: "sayan@okhdfcbank", upiName: "Sayan Bose", amount: 900, note: "7th ECA Invitational (Open)" });
    expect(uri.startsWith("upi://pay?")).toBe(true);
    const params = new URLSearchParams(uri.slice("upi://pay?".length));
    expect(params.get("pa")).toBe("sayan@okhdfcbank");
    expect(params.get("am")).toBe("900.00");
    expect(params.get("cu")).toBe("INR");
    expect(uri).not.toContain("+");
  });
  it("ages and slugs", () => {
    expect(ageOn("2004-12-15", "2026-12-13")).toBe(21);
    expect(ageOn("2004-12-13", "2026-12-13")).toBe(22);
    expect(slugify("7th ECA Invitational Chess Championship (Open)")).toBe("7th-eca-invitational-chess-championship-open");
  });
});

describe("optional fields and the organisers' own questions", () => {
  const questions = [
    { id: "school01", text: "School name", help: "", type: "text" as const, options: [], required: true },
    { id: "tshirt01", text: "T-shirt size", help: "", type: "choice" as const, options: ["S", "M", "L"], required: false },
    { id: "events01", text: "Also playing", help: "", type: "checkboxes" as const, options: ["Blitz", "Rapid"], required: false },
    { id: "parent01", text: "Parent will stay?", help: "", type: "yesno" as const, options: [], required: true },
  ];
  const withQuestions: RegistrationRules = { ...rules, categoryMode: "optional", lunchMode: "optional", branchMode: "optional", emailMode: "optional", questions };
  const base = { ...good, email: "", category: "", lunch: "", branch: "", answers: { school01: "DPS Ruby Park", parent01: "Yes", events01: ["Rapid", "Bogus"] } };

  it("lets optional lists and email be left blank", () => {
    const result = validateRegistration(withQuestions, base, "2026-12-17");
    expect(result).toMatchObject({ ok: true, values: { email: "", category: "", lunch: "", branch: "" } });
  });

  it("still checks an optional answer that is given", () => {
    expect(validateRegistration(withQuestions, { ...base, category: "Women" }, "2026-12-17")).toMatchObject({ ok: false, field: "category" });
    expect(validateRegistration(withQuestions, { ...base, email: "bad" }, "2026-12-17")).toMatchObject({ ok: false, field: "email" });
  });

  it("saves answers in order, drops unknown ticks, skips blank optional ones", () => {
    const result = validateRegistration(withQuestions, base, "2026-12-17");
    expect(result.ok && result.values.answers).toEqual([
      { id: "school01", question: "School name", type: "text", answer: "DPS Ruby Park" },
      { id: "events01", question: "Also playing", type: "checkboxes", answer: "Rapid" },
      { id: "parent01", question: "Parent will stay?", type: "yesno", answer: "Yes" },
    ]);
  });

  it("names the unanswered required question", () => {
    expect(validateRegistration(withQuestions, { ...base, answers: { parent01: "Yes" } }, "2026-12-17")).toMatchObject({ ok: false, field: "q_school01" });
    expect(validateRegistration(withQuestions, { ...base, answers: { ...base.answers, tshirt01: "XXL" } }, "2026-12-17")).toMatchObject({ ok: false, field: "q_tshirt01" });
  });

  it("a choice question needs 2 choices", () => {
    const event = { title: "Test", date: "2026-12-13", seats: 10, entryFee: 0 };
    expect(offlineTournamentSchema.safeParse({ ...event, questions: [{ id: "abcd1234", text: "Size", type: "choice", options: ["S"] }] }).success).toBe(false);
    expect(offlineTournamentSchema.safeParse({ ...event, questions: [{ id: "abcd1234", text: "Size", type: "choice", options: ["S", "M"] }] }).success).toBe(true);
  });
});

describe("Don't ask on a choice list", () => {
  it("skips the question but the choices stay saved", () => {
    const off: RegistrationRules = { ...rules, categoryMode: "off", lunchMode: "off", branchMode: "off" };
    const result = validateRegistration(off, { ...good, category: "", lunch: "", branch: "Mars" }, "2026-12-17");
    expect(result).toMatchObject({ ok: true, values: { category: "", lunch: "", branch: "" } });
    const event = { title: "Test", date: "2026-12-13", seats: 10, entryFee: 0, categories: ["Open"], categoryMode: "off" };
    expect(offlineTournamentSchema.parse(event)).toMatchObject({ categories: ["Open"], categoryMode: "off" });
  });
});

describe("findDuplicates", () => {
  const base = { status: "registered", countryCode: "+91", email: "", fideId: "" };
  it("flags same number, email, FIDE ID or reordered name, and skips cancelled", () => {
    const rows = [
      { ...base, id: "a", regNo: 1, name: "Soham Dey", phone: "9000000001", email: "x@y.com" },
      { ...base, id: "b", regNo: 2, name: "Riya Dey", phone: "9000000001" },
      { ...base, id: "c", regNo: 3, name: "dey  soham.", phone: "9000000003" },
      { ...base, id: "d", regNo: 4, name: "Amit", phone: "9000000004", fideId: "123", email: "X@Y.com" },
      { ...base, id: "e", regNo: 5, name: "Other", phone: "9000000005", fideId: "123" },
      { ...base, id: "f", regNo: 6, name: "Amit", phone: "9000000006", status: "cancelled" },
      { ...base, id: "g", regNo: 7, name: "Alone", phone: "9000000007" },
    ];
    const found = findDuplicates(rows);
    expect(found.get("a")?.map((m) => [m.regNo, m.reasons])).toEqual([[2, ["phone"]], [3, ["name"]], [4, ["email"]]]);
    expect(found.get("d")?.map((m) => m.regNo)).toEqual([1, 5]);
    expect(found.get("e")?.[0].reasons).toEqual(["fideId"]);
    expect(found.has("f")).toBe(false);
    expect(found.has("g")).toBe(false);
    expect(nameKey("Dey, Soham")).toBe("dey soham");
  });
});

describe("venue map link", () => {
  const event = { title: "Test", date: "2026-12-13", seats: 10, entryFee: 0 };
  it("takes an https link or nothing", () => {
    expect(offlineTournamentSchema.parse({ ...event, venueMapUrl: "https://maps.app.goo.gl/abc123" }).venueMapUrl).toBe("https://maps.app.goo.gl/abc123");
    expect(offlineTournamentSchema.parse(event).venueMapUrl).toBe("");
    expect(offlineTournamentSchema.safeParse({ ...event, venueMapUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(offlineTournamentSchema.safeParse({ ...event, venueMapUrl: "maps.google.com/x" }).success).toBe(false);
  });
});

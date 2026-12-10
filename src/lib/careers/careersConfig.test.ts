import { describe, expect, it } from "vitest";
import { OPENING_PRESETS, answerText, isPostingAcceptingApplications, jobPostingSchema, slugify, rejectionReasonsFor, validateApplication, type JobQuestion } from "@/lib/careers/careersConfig";

const questions: JobQuestion[] = [
  { id: "years", text: "Years coaching?", help: "", type: "choice", options: ["0-1", "1-3", "3+"], required: true, active: true },
  { id: "levels", text: "Levels you teach", help: "", type: "multichoice", options: ["Beginner", "Advanced"], required: false, active: true },
  { id: "online", text: "Taught online?", help: "", type: "yesno", options: [], required: true, active: true },
  { id: "hidden", text: "Old question", help: "", type: "text", options: [], required: true, active: false },
  { id: "salary", text: "Expected pay", help: "", type: "number", options: [], required: false, active: true },
];
const posting = { basicFields: { email: "required", city: "optional", age: "off" } as any, resume: "optional" as const, questions };
const good = { name: "Priya Sen", countryCode: "+91", phone: "9123456789", email: "Priya@Example.com", answers: { years: "1-3", online: "yes", levels: ["Beginner"], salary: "25,000" } };

describe("validateApplication", () => {
  it("accepts a complete application and keeps the question text with each answer", () => {
    const result = validateApplication(posting, good);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.basics.email).toBe("priya@example.com");
    expect(result.answers.map((a) => a.questionId)).toEqual(["years", "levels", "online", "salary"]);
    expect(result.answers.find((a) => a.questionId === "online")?.answer).toBe(true);
    expect(result.answers.find((a) => a.questionId === "salary")?.answer).toBe(25000);
    expect(result.answers[0].question).toBe("Years coaching?");
  });

  it("requires required questions but ignores hidden ones", () => {
    const result = validateApplication(posting, { ...good, answers: { years: "1-3" } });
    expect(result).toMatchObject({ ok: false, field: "q:online" });
  });

  it("refuses an option that is not on the list", () => {
    expect(validateApplication(posting, { ...good, answers: { ...good.answers, years: "10+" } })).toMatchObject({ ok: false, field: "q:years" });
    expect(validateApplication(posting, { ...good, answers: { ...good.answers, levels: ["Grandmaster"] } })).toMatchObject({ ok: false, field: "q:levels" });
  });

  it("needs a real WhatsApp number for the dialling code", () => {
    expect(validateApplication(posting, { ...good, phone: "91234" })).toMatchObject({ ok: false, field: "phone" });
  });

  it("honours required / off basic fields", () => {
    expect(validateApplication(posting, { ...good, email: "" })).toMatchObject({ ok: false, field: "email" });
    const result = validateApplication(posting, { ...good, age: "30" });
    expect(result.ok && "age" in result.basics).toBe(false);
  });
});

describe("jobPostingSchema", () => {
  const base = { title: "Online Chess Coach", department: "coaching", employmentType: "part_time", workMode: "remote", summary: "Teach kids chess online, evenings IST." };

  it("fills defaults", () => {
    const parsed = jobPostingSchema.parse(base);
    expect(parsed.status).toBe("draft");
    expect(parsed.resume).toBe("optional");
    expect(parsed.basicFields.email).toBe("required");
  });

  it("needs two options on a choice question", () => {
    expect(() => jobPostingSchema.parse({ ...base, questions: [{ id: "a", text: "Pick one", type: "choice", options: ["Only"] }] })).toThrow();
  });

  it("drops options from non-choice questions", () => {
    const parsed = jobPostingSchema.parse({ ...base, questions: [{ id: "a", text: "Tell us more", type: "longtext", options: ["x", "y"] }] });
    expect(parsed.questions[0].options).toEqual([]);
  });

  it("only allows a named role on a staff account", () => {
    expect(() => jobPostingSchema.parse({ ...base, hireRole: "instructor", hireAccessRole: "5f1d7f2e4b3a2c1d0e9f8a7b" })).toThrow();
  });
});

describe("helpers", () => {
  it("slugifies titles", () => expect(slugify("Sales Counsellor (Kolkata)!")).toBe("sales-counsellor-kolkata"));
  it("reads answers", () => {
    expect(answerText(true)).toBe("Yes");
    expect(answerText(["A", "B"])).toBe("A, B");
  });
  it("stops taking applications after the closing date", () => {
    expect(isPostingAcceptingApplications({ status: "open", closesAt: new Date("2020-01-01") })).toBe(false);
    expect(isPostingAcceptingApplications({ status: "open", closesAt: null })).toBe(true);
    expect(isPostingAcceptingApplications({ status: "draft" })).toBe(false);
  });
});

describe("consent questions and presets", () => {
  it("refuses an application until the confirmation is ticked, whatever its required flag says", () => {
    const consent: JobQuestion = { id: "terms", text: "No PF or ESI - I accept", help: "", type: "consent", options: [], required: false, active: true };
    const withConsent = { ...posting, questions: [consent] };
    expect(validateApplication(withConsent, { ...good, answers: {} })).toMatchObject({ ok: false, field: "q:terms" });
    expect(validateApplication(withConsent, { ...good, answers: { terms: false } })).toMatchObject({ ok: false, field: "q:terms" });
    const result = validateApplication(withConsent, { ...good, answers: { terms: true } });
    expect(result.ok && result.answers[0].answer).toBe(true);
  });

  it("the sales consultant preset is a valid opening with the role terms first", () => {
    const preset = OPENING_PRESETS.sales_consultant.posting;
    const parsed = jobPostingSchema.parse({ ...preset, questions: preset.questions.map((question, index) => ({ ...question, id: `q${index}` })) });
    expect(parsed.employmentType).toBe("consultancy_full_time");
    expect(parsed.questions[0].type).toBe("consent");
    expect(parsed.questions[0].text).toMatch(/PF/);
    expect(parsed.questions.some((question) => /1,000/.test(question.text))).toBe(true);
  });

  it("the business development preset is a valid staff opening covering sales and post-sales", () => {
    const preset = OPENING_PRESETS.business_development.posting;
    const parsed = jobPostingSchema.parse({ ...preset, questions: preset.questions.map((question, index) => ({ ...question, id: `q${index}` })) });
    expect(parsed.department).toBe("sales");
    expect(parsed.hireRole).toBe("sub-admin");
    expect(parsed.description).toMatch(/Post-sales/);
    expect(parsed.questions.some((question) => /^Sales:/.test(question.text))).toBe(true);
    expect(parsed.questions.some((question) => /^Post-sales:/.test(question.text))).toBe(true);
  });
});

describe("weekly time slots and the chess coach preset", () => {
  const slots: JobQuestion = { id: "slots", text: "Free slots", help: "", type: "weekslots", options: ["6-7 PM", "7-8 PM"], required: true, active: true };
  const withSlots = { ...posting, questions: [slots] };

  it("takes several slots on several days and stores them in week order", () => {
    const result = validateApplication(withSlots, { ...good, answers: { slots: ["Tuesday · 6-7 PM", "Monday · 7-8 PM", "Monday · 6-7 PM"] } });
    expect(result.ok && result.answers[0].answer).toEqual(["Monday · 6-7 PM", "Monday · 7-8 PM", "Tuesday · 6-7 PM"]);
    expect(answerText(result.ok ? result.answers[0].answer : null, "weekslots")).toBe("Mon: 6-7 PM, 7-8 PM\nTue: 6-7 PM");
  });

  it("refuses a slot that is not offered, and an empty answer when required", () => {
    expect(validateApplication(withSlots, { ...good, answers: { slots: ["Monday · 9-10 PM"] } })).toMatchObject({ ok: false, field: "q:slots" });
    expect(validateApplication(withSlots, { ...good, answers: { slots: [] } })).toMatchObject({ ok: false, field: "q:slots" });
  });

  it("the chess coach preset is a valid opening asking everything on the coach form", () => {
    const preset = OPENING_PRESETS.chess_coach.posting;
    const parsed = jobPostingSchema.parse({ ...preset, questions: preset.questions.map((question, index) => ({ ...question, id: `q${index}` })) });
    expect(parsed.department).toBe("coaching");
    expect(parsed.hireRole).toBe("instructor");
    expect(parsed.basicFields).toMatchObject({ email: "required", fideId: "optional", experienceYears: "required" });
    expect(parsed.resume).not.toBe("off");
    const types = parsed.questions.map((question) => question.type);
    expect(types[0]).toBe("yesno");
    expect(types).toContain("weekslots");
    expect(parsed.questions.find((question) => question.type === "weekslots")!.options.length).toBeGreaterThan(15);
    expect(parsed.questions.some((question) => /6 hours a day, 6 days a week/.test(question.text))).toBe(true);
  });

  it("keeps ordinary choice questions to 15 options", () => {
    const many = Array.from({ length: 16 }, (_, index) => `Option ${index}`);
    expect(() => jobPostingSchema.parse({ ...OPENING_PRESETS.chess_coach.posting, questions: [{ id: "a", text: "Pick one", type: "choice", options: many }] })).toThrow(/at most 15/);
  });
});

describe("rejectionReasonsFor", () => {
  const values = (department?: string) => rejectionReasonsFor(department).map((item) => item.value);

  it("offers sales reasons only for sales openings", () => {
    expect(values("sales")).toEqual(expect.arrayContaining(["sales_pitch", "sales_targets", "experience", "other"]));
    expect(values("sales")).not.toContain("chess_level");
  });

  it("offers coaching reasons only for coaching openings", () => {
    expect(values("coaching")).toEqual(expect.arrayContaining(["chess_level", "teaching", "other"]));
    expect(values("coaching")).not.toContain("sales_pitch");
  });

  it("offers just the general reasons elsewhere", () => {
    expect(values("marketing")).not.toContain("chess_level");
    expect(values("marketing")).not.toContain("sales_pitch");
    expect(values("marketing")).toContain("position_filled");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  coachGroups: vi.fn(),
  userFindById: vi.fn(),
  userFind: vi.fn(),
  notificationCreate: vi.fn(),
  sendEmail: vi.fn(),
  sendWhatsApp: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/studentDiscontinuedNotifications", () => ({ studentCoachGroups: mocks.coachGroups }));
vi.mock("@/models/User", () => ({ User: { findById: mocks.userFindById, find: mocks.userFind } }));
vi.mock("@/models/Fee", () => ({ Notification: { create: mocks.notificationCreate } }));
vi.mock("@/lib/emailAutomation", () => ({ sendAutomationEmail: mocks.sendEmail }));
vi.mock("@/lib/whatsappAutomationEvents", () => ({
  sendWhatsAppAutomationTemplate: mocks.sendWhatsApp,
  whatsappRecipientName: (user: any, fallback = "there") => String(user?.name || user?.username || fallback),
}));

import { notifyCoachesStudentPaused, notifyCoachesStudentResumed } from "./studentPauseCoachNotifications";

const STUDENT = "aaaaaaaaaaaaaaaaaaaaaaa1";
const BATCH_COACH = "cccccccccccccccccccccc01";
const PRIVATE_COACH = "cccccccccccccccccccccc02";
const PAUSE = "pppppppppppppppppppppp01";

const chain = (value: unknown) => ({ select: () => ({ lean: () => Promise.resolve(value) }) });

const pause = {
  _id: PAUSE,
  student: STUDENT,
  pausedFrom: new Date("2026-12-01T00:00:00+05:30"),
  pausedUntil: new Date("2026-12-31T23:59:59+05:30"),
  expectedRestartDate: new Date("2027-01-05T00:00:00+05:30"),
  reason: "Exams",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.coachGroups.mockResolvedValue(new Map([[BATCH_COACH, ["I2-100"]], [PRIVATE_COACH, ["Aarav 1:1"]]]));
  mocks.userFindById.mockImplementation(() => chain({ _id: STUDENT, name: "Aarav Sharma", role: "student" }));
  mocks.userFind.mockImplementation(() => chain([
    { _id: BATCH_COACH, name: "Coach Sanjib", email: "sanjib@example.com", phone: "9000000001" },
    { _id: PRIVATE_COACH, name: "Coach Ritu", email: "ritu@example.com", phone: "9000000002" },
  ]));
  mocks.notificationCreate.mockResolvedValue({});
  mocks.sendEmail.mockResolvedValue({});
  mocks.sendWhatsApp.mockResolvedValue({ ok: true, delivered: true });
});

describe("student pause coach notices", () => {
  it("tells every coach teaching the student, in-app, by email and on WhatsApp", async () => {
    await notifyCoachesStudentPaused(pause);

    expect(mocks.notificationCreate.mock.calls.map(([call]) => call.user).sort()).toEqual([BATCH_COACH, PRIVATE_COACH]);
    const email = mocks.sendEmail.mock.calls.map(([call]) => call).find((call) => call.to === "sanjib@example.com");
    expect(email.subject).toBe("Aarav Sharma is on a break: I2-100");
    expect(email.message).toMatch(/from 1 Dec 2026 and is expected back on 5 Jan 2027/);
    // Never the reason, never fees.
    expect(email.message).not.toMatch(/Exams|fee|billing|invoice/i);

    const whatsApp = mocks.sendWhatsApp.mock.calls.map(([call]) => call).find((call) => call.user._id === BATCH_COACH);
    expect(whatsApp.templateName).toBe("student_paused_coach");
    expect(whatsApp.bodyParameters).toEqual(["Coach Sanjib", "Aarav Sharma", "1 Dec 2026", "5 Jan 2027", "I2-100"]);
  });

  it("tells the coaches when the student is back", async () => {
    await notifyCoachesStudentResumed(pause, new Date("2027-01-05T00:00:00+05:30"));
    const whatsApp = mocks.sendWhatsApp.mock.calls.map(([call]) => call);
    expect(whatsApp.map((call) => call.templateName)).toEqual(["student_resumed_coach", "student_resumed_coach"]);
    expect(whatsApp.find((call) => call.user._id === PRIVATE_COACH).bodyParameters).toEqual(["Coach Ritu", "Aarav Sharma", "5 Jan 2027", "Aarav 1:1"]);
  });

  it("sends nothing when no coach teaches the student", async () => {
    mocks.coachGroups.mockResolvedValue(new Map());
    await notifyCoachesStudentPaused(pause);
    expect(mocks.notificationCreate).not.toHaveBeenCalled();
    expect(mocks.sendWhatsApp).not.toHaveBeenCalled();
  });
});

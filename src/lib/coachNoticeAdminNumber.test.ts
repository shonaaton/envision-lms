import { afterEach, describe, expect, it, vi } from "vitest";
import { coachNoticeAdminNumbers } from "./coachNoticeAdminNumber";

const phones = (...args: Parameters<typeof coachNoticeAdminNumbers>) => coachNoticeAdminNumbers(...args).map((r) => r.phone);

describe("coachNoticeAdminNumbers", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses the academy admin number by default", () => {
    vi.stubEnv("COACH_NOTICE_ADMIN_WHATSAPP", "");
    expect(phones()).toEqual(["919230534867"]);
  });

  it("does not message the number twice when a recipient already has it", () => {
    vi.stubEnv("COACH_NOTICE_ADMIN_WHATSAPP", "");
    expect(phones([null, { phone: "9230534867", countryCode: "+91" }])).toEqual([]);
    expect(phones([{ phone: "9230534866", countryCode: "+91" }])).toEqual(["919230534867"]);
  });

  it("reads several numbers from the environment", () => {
    vi.stubEnv("COACH_NOTICE_ADMIN_WHATSAPP", "9000000001, +91 90000 00002, 919000000001");
    expect(phones()).toEqual(["919000000001", "919000000002"]);
  });
});

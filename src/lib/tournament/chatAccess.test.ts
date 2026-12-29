import { describe, expect, it } from "vitest";
import { guestIsRegistered, memberCanChat } from "@/lib/tournament/chatAccess";

const tournament = {
  access: { allActiveStudents: true },
  participants: ["p1", { _id: "p2", name: "Populated" }],
  externalParticipants: [{ username: "Guest1" }],
};

describe("tournament chat access", () => {
  it("lets players post, whether or not the list is populated", () => {
    expect(memberCanChat("student", "p1", tournament)).toBe(true);
    expect(memberCanChat("student", "p2", tournament)).toBe(true);
  });

  it("refuses a student who can only watch", () => {
    expect(memberCanChat("student", "p3", tournament)).toBe(false);
    expect(memberCanChat("student", "", tournament)).toBe(false);
  });

  it("lets staff post without playing", () => {
    for (const role of ["admin", "sub-admin", "instructor"]) expect(memberCanChat(role, "s1", tournament)).toBe(true);
  });

  it("lets only a registered guest post", () => {
    expect(guestIsRegistered("guest1", tournament)).toBe(true);
    expect(guestIsRegistered("removed", tournament)).toBe(false);
    expect(guestIsRegistered("", { externalParticipants: [{}] })).toBe(false);
  });
});

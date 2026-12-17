import { describe, expect, it } from "vitest";
import { fromLichessFide, parseFideProfile } from "@/lib/offlineTournaments/fideProfile";

// Trimmed from ratings.fide.com/profile/1503014 as served on 2026-12-17.
const page = (rapid: string) => `
<h1 class="player-title">Carlsen, Magnus
</h1>
<div class="profile-standart profile-game ">
  <img src="/img/logo_std.svg" alt="standart" height=25>
  <p>2804</p><p style="font-size: 8px;">STANDARD <span class=inactiv_note></span></p></div>
<div class="profile-rapid profile-game ">
  <img src="/img/logo_rpd.svg" alt="rapid"  height=25>
  <p>${rapid}</p><p style="font-size: 8px;">RAPID<span class=inactiv_note></p></div>
<div class="profile-blitz profile-game ">
  <img src="/img/logo_blitz.svg " alt="blitz"  height=25>
  <p>2867</p><p style="font-size: 8px;">BLITZ</p></div>
<p class="profile-info-byear ">1990 </p>`;

describe("parseFideProfile", () => {
  it("reads name, ratings and birth year", () => {
    expect(parseFideProfile("1503014", page("2792"))).toEqual({ fideId: "1503014", name: "Carlsen, Magnus", standard: 2804, rapid: 2792, blitz: 2867, birthYear: 1990 });
  });
  it("treats an unrated box as null", () => {
    expect(parseFideProfile("1", page("Not rated"))?.rapid).toBeNull();
  });
  it("returns null for a page that is not a player", () => {
    expect(parseFideProfile("1", "<html><body>Not found</body></html>")).toBeNull();
  });
});

describe("fromLichessFide", () => {
  it("reads the Lichess FIDE mirror", () => {
    const data = { id: 1503014, name: "Carlsen, Magnus", federation: "NOR", year: 1990, standard: 2804, rapid: 2792, blitz: 2867 };
    expect(fromLichessFide("1503014", data)).toEqual({ fideId: "1503014", name: "Carlsen, Magnus", standard: 2804, rapid: 2792, blitz: 2867, birthYear: 1990 });
    expect(fromLichessFide("5", { id: 5, name: "New Player", year: 2015 })?.rapid).toBeNull();
    expect(fromLichessFide("5", {})).toBeNull();
  });
});

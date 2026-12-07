import type { PostPerson } from "@/lib/blog/types";

/**
 * The two players of the 2026 title match, for the `mentions` schema on every
 * World Championship post. `sameAs` points at their official FIDE rating
 * profiles and their Wikipedia articles, which is how search engines tie the
 * names in the copy to the right people.
 */
export const WCC_2026_PLAYERS: PostPerson[] = [
  {
    name: "Gukesh Dommaraju",
    alternateName: "D. Gukesh",
    sameAs: ["https://ratings.fide.com/profile/46616543", "https://en.wikipedia.org/wiki/Gukesh_Dommaraju"],
  },
  {
    name: "Javokhir Sindarov",
    sameAs: ["https://ratings.fide.com/profile/14205483", "https://en.wikipedia.org/wiki/Javokhir_Sindarov"],
  },
];

export const FIDE_PHOTO_CREDIT = "Photo: FIDE / Michal Walusza and Y.E. Nisenbaum";

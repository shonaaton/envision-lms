import type { BlogPost } from "@/lib/blog/types";
import { FIDE_PHOTO_CREDIT, WCC_2026_PLAYERS } from "@/lib/blog/wcc2026";

/**
 * The result of the 2026 title match, and the Game 13 review in one post.
 *
 * It owns the "new world chess champion" search rather than a "game 13" one:
 * that is what people look for once the match is decided.
 *
 * Facts checked on 2026-12-11 against FIDE's "Javokhir Sindarov is the new
 * World Champion" (Yannick Pelletier) and Chess.com's Game 13 report. Neither
 * prints the full score, so the post quotes only moves they name. All three
 * diagrams are read off FIDE's own (DG01 after 28.g4, DG00 after 42.Qe2, DG03
 * Black to play move 56).
 *
 * Deliberately not claimed: "youngest champion" (Gukesh was 18) and "first
 * from Uzbekistan" (Rustam Kasimdzhanov won FIDE's knockout title in 2004) -
 * neither source makes either claim. FIDE calls 56...Bf8 a strong alternative,
 * Chess.com calls it winning, so the copy gives both.
 */
const GUKESH = "[D. Gukesh](https://ratings.fide.com/profile/46616543)";
const SINDAROV = "[Javokhir Sindarov](https://ratings.fide.com/profile/14205483)";
const IMG = "/blog/new-world-chess-champion-javokhir-sindarov";

const post: BlogPost = {
  slug: "new-world-chess-champion-javokhir-sindarov",
  title: "New World Chess Champion 2026: Javokhir Sindarov | Envision",
  h1: "New World Chess Champion: Javokhir Sindarov Beats Gukesh 7½–5½ to Win the Title",
  description:
    "Javokhir Sindarov is the new World Chess Champion. He drew Game 13 to beat Gukesh 7½–5½ in Geneva: every result, the key moments and what students can learn.",
  keyword: "new world chess champion",
  keywords: [
    "new world chess champion",
    "javokhir sindarov world chess champion",
    "world chess champion 2026",
    "who won world chess championship 2026",
    "gukesh vs sindarov result",
    "world chess championship 2026 game 13",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "Javokhir Sindarov is the 19th World Chess Champion. The 21-year-old from Uzbekistan drew a nerve-racking Game 13 to beat D. Gukesh 7½–5½ with a game to spare. Here is how the match was won.",
  publishedAt: "2026-12-11",
  updatedAt: "2026-12-11",
  relatedCourses: ["beginner-chess-course", "intermediate-chess-course", "semi-pro-chess-course"],
  relatedPosts: [
    "world-chess-championship-2026-game-12",
    "world-chess-championship-2026-game-11",
    "world-chess-championship-2026-game-6",
    "fide-world-chess-championship-2026",
    "world-chess-championship-2026-predictions",
  ],
  priority: 110,
  featuredImage: {
    src: "/blog/new-world-chess-champion-javokhir-sindarov/featured.jpg",
    width: 1200,
    height: 630,
    alt: "Javokhir Sindarov, the new World Chess Champion, and D. Gukesh reach out to shake hands across the board in Game 13 of the World Chess Championship 2026.",
    credit: FIDE_PHOTO_CREDIT,
  },
  people: WCC_2026_PLAYERS,
  body: [
    {
      type: "p",
      text: `The chess world has a **new World Champion**. On Thursday, 10 December 2026, ${SINDAROV} of Uzbekistan drew Game 13 against ${GUKESH} in Geneva to win the title match **7½–5½**. He is 21 years old, and the **19th World Chess Champion**. Game 14 is not needed and will not be played.`,
    },
    {
      type: "p",
      text: "It was no easy final step. Needing only a draw, Sindarov drifted into real danger, and for one move Gukesh had a chance to keep his title alive. This article tells the story of that last game with three diagrams from FIDE's report, looks back at how all 13 games went, and ends with what young players can learn from both of them.",
    },
    {
      type: "callout",
      title: "The result at a glance",
      text: "**New World Champion:** Javokhir Sindarov (Uzbekistan). **Final score:** Sindarov 7½, Gukesh 5½. **Wins:** Sindarov 3 (Games 5, 6 and 12), Gukesh 1 (Game 11), with 9 draws. **Deciding game:** Game 13, a 68-move draw on 10 December 2026. **Where:** Fondation Martin Bodmer, Cologny, Geneva. **Closing ceremony:** Saturday, 12 December, at CERN.",
    },
    {
      type: "image",
      src: `${IMG}/sindarov-flag.webp`,
      width: 1200,
      height: 794,
      caption: "Javokhir Sindarov, wrapped in the flag of Uzbekistan, after becoming World Champion. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Javokhir Sindarov stands with the blue, white and green flag of Uzbekistan around his shoulders at night, with a World Championship Geneva 2026 banner behind him.",
    },
    { type: "h2", id: "who-is-sindarov", text: "Who is Javokhir Sindarov?" },
    {
      type: "p",
      text: "Sindarov became a grandmaster at 12 and has spent the last year winning almost everything that led to this match. He won the **FIDE World Cup 2025** in Goa, then the **Candidates Tournament 2026** in Cyprus without losing a game. According to Chess.com, he was ranked number 46 in the world when Gukesh became champion in December 2024. Two years later he is number 4, and holds the title himself. He turned 21 during the match and celebrated by winning [Game 12](/blog/world-chess-championship-2026-game-12).",
    },
    { type: "h2", id: "game-13", text: "Game 13: one draw from the title" },
    {
      type: "image",
      src: `${IMG}/first-move.webp`,
      width: 1200,
      height: 779,
      caption: "The ceremonial first move of Game 13. FIDE names the guests as Alexandra Kosteniuk and John Fernandez. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "A woman leans over the board to make the ceremonial first move between Sindarov, seated on the left, and Gukesh, seated on the right with his head down. Two men stand behind the table watching.",
    },
    {
      type: "p",
      text: "Gukesh had to win with Black, so after **1.e4** he chose the fighting **Sicilian Defence**. Sindarov replied with the calm **Alapin Variation, 2.c3**, which Chess.com says had never been played in a World Championship match before. It is a favourite of club players for a good reason: it avoids most of Black's sharpest lines.",
    },
    {
      type: "p",
      text: "Gukesh got the kind of game he wanted. He had the pair of bishops, freed his position with **24...c5**, and after 25 moves was 25 minutes ahead on the clock, FIDE reported. Then Sindarov gave him something to aim at.",
    },
    {
      type: "diagram",
      fen: "r1q3k1/5pp1/p3p2p/3pP3/6P1/bP1Q1N1P/P4P2/5RK1 b - - 0 28",
      highlight: ["g4"],
      arrows: ["a3c1", "a6a5", "g7g6"],
      caption: "After 28.g4, Black to play. Gukesh thought for almost 40 minutes and chose 28...g6. Chess.com preferred 28...Bc1 and FIDE 28...a5.",
      alt: "Position after 28.g4, Black to move. White: king g1, queen d3, rook f1, knight f3, pawns a2, b3, e5, f2, g4, h3. Black: king g8, queen c8, rook a8, bishop a3, pawns a6, d5, e6, f7, g7, h6. Arrows show the bishop from a3 to c1, the pawn from a6 to a5 and the pawn from g7 to g6. The pawn on g4 is highlighted.",
    },
    {
      type: "p",
      text: "**28.g4?!** loosened the white king, and Gukesh sank into thought for almost **40 minutes**, spending his whole lead on the clock. His **28...g6** was playable, but both reports thought he had better. The rooks were exchanged and both players reached move 40 safely.",
    },
    { type: "h2", id: "danger", text: "The champion-to-be in trouble: 42.Qe2" },
    {
      type: "diagram",
      fen: "6k1/2q2pb1/3Np2p/p2pP1p1/P5P1/1P5P/4QPK1/8 b - - 0 42",
      highlight: ["e5"],
      arrows: ["c7c3"],
      caption: "After 42.Qe2, Black to play. Gukesh's 42...Qc3 attacks the e5 pawn, the one holding White's position together.",
      alt: "Position after 42.Qe2, Black to move. White: king g2, queen e2, knight d6, pawns a4, b3, e5, f2, g4, h3. Black: king g8, queen c7, bishop g7, pawns a5, d5, e6, f7, g5, h6. An arrow shows the black queen moving from c7 to c3. White's pawn on e5 is highlighted.",
    },
    {
      type: "p",
      text: "Both reports call **42.Qe2** the critical decision. It let Gukesh's queen in with **42...Qc3**, hitting the pawn on **e5**. Look at the diagram: that pawn supports White's knight deep in Black's position. Engines still called it equal, Chess.com noted, but only if White found a string of hard moves. Sindarov found them, with **45.Qd7** and **48.Nd8**, and ended up giving his knight for pawns.",
    },
    {
      type: "image",
      src: `${IMG}/tension.webp`,
      width: 1200,
      height: 773,
      caption: "The tension of Game 13: Sindarov (left) and Gukesh both with their faces in their hands. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Javokhir Sindarov covers his face with both hands on the left of the board, and D. Gukesh rests his forehead on his hand on the right. The Uzbek and Indian flags stand between them.",
    },
    { type: "h2", id: "missed-chance", text: "Gukesh's last chance: 56...Bf8" },
    {
      type: "diagram",
      fen: "8/6bk/8/p3q1p1/P5P1/1P5P/5PK1/3Q4 b - - 0 56",
      highlight: ["g7"],
      arrows: ["g7f8", "e5e4"],
      caption: "Black to play move 56. Gukesh gave check with 56...Qe4+. Both reports point to the quiet 56...Bf8 instead.",
      alt: "Position with Black to move on move 56. White: king g2, queen d1, pawns a4, b3, f2, g4, h3. Black: king h7, queen e5, bishop g7, pawns a5 and g5. Arrows show the bishop from g7 to f8 and the queen from e5 to e4. The black bishop on g7 is highlighted.",
    },
    {
      type: "p",
      text: "On move 55 Sindarov took a pawn with check, and it was a mistake; FIDE showed that 55.Qxd1 would have held. For one move the door was open. Gukesh, with a bishop against three extra pawns, played the natural check **56...Qe4+**. Both reports point instead to the quiet retreat **56...Bf8!!**. FIDE calls it a strong alternative, and Chess.com calls it winning, though a very computer-like move to find. Gukesh said he could not be sure he would have found it.",
    },
    {
      type: "p",
      text: "Sindarov did not give him another chance. After **57.f3! Qd4 58.Qc2+ Kh6** he played **59.h4!!**, a pawn sacrifice Chess.com called brilliant. He said he only felt confident after **66.f4**. Two moves later, on **move 68**, the game was drawn, and the title had a new owner.",
    },
    {
      type: "callout",
      title: "Why are quiet moves so hard to find?",
      text: "When we sense a win, we look for checks and captures. But 56...Qe4+ was a check that let the win slip, and 56...Bf8 was a backward move that kept it. Before you give a check, ask what it achieves. If the answer is only that it is a check, look for something better.",
    },
    { type: "h2", id: "all-results", text: "All 13 games: how the match was won" },
    {
      type: "table",
      caption: "World Chess Championship 2026: every result",
      head: ["Game", "Date", "White", "Result", "Score (Sindarov–Gukesh)"],
      rows: [
        ["Game 1", "24 Nov", "Sindarov", "Draw", "½–½"],
        ["Game 2", "25 Nov", "Gukesh", "Draw", "1–1"],
        ["Game 3", "26 Nov", "Sindarov", "Draw", "1½–1½"],
        ["Game 4", "28 Nov", "Gukesh", "Draw", "2–2"],
        ["Game 5", "29 Nov", "Sindarov", "Sindarov won", "3–2"],
        ["Game 6", "30 Nov", "Gukesh", "Sindarov won", "4–2"],
        ["Game 7", "2 Dec", "Sindarov", "Draw", "4½–2½"],
        ["Game 8", "3 Dec", "Gukesh", "Draw", "5–3"],
        ["Game 9", "4 Dec", "Sindarov", "Draw", "5½–3½"],
        ["Game 10", "6 Dec", "Gukesh", "Draw", "6–4"],
        ["Game 11", "7 Dec", "Sindarov", "Gukesh won", "6–5"],
        ["Game 12", "8 Dec", "Gukesh", "Sindarov won", "7–5"],
        ["Game 13", "10 Dec", "Sindarov", "Draw", "7½–5½"],
      ],
    },
    {
      type: "p",
      text: "Four games decided everything. In [Game 5](/blog/world-chess-championship-2026-game-5) a queen trade in time trouble cost Gukesh the first point. In [Game 6](/blog/world-chess-championship-2026-game-6) Sindarov played the game of the match, sacrificing a rook for a knight and winning in 25 moves. Gukesh hit back in [Game 11](/blog/world-chess-championship-2026-game-11) to make it 6–5, and the very next day Sindarov answered in [Game 12](/blog/world-chess-championship-2026-game-12). Just as important were the wins that got away: Gukesh was winning in [Game 10](/blog/world-chess-championship-2026-game-10), and Sindarov missed his own chance in [Game 9](/blog/world-chess-championship-2026-game-9).",
    },
    { type: "h2", id: "reactions", text: "Two champions, one handshake" },
    {
      type: "image",
      src: `${IMG}/press-conference.webp`,
      width: 1200,
      height: 771,
      caption: "Gukesh (left), moderator Maurice Ashley and Sindarov at the final press conference. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "D. Gukesh, moderator Maurice Ashley and Javokhir Sindarov sit behind microphones at a long table. The banner below reads Salesforce FIDE World Championship Geneva 2026.",
    },
    {
      type: "p",
      text: "Gukesh lost his title with great dignity. He congratulated his rival at the press conference, telling him, \"I wish you an amazing career.\" He said he was very proud of the way he had fought, and would take time to recover before thinking about what comes next. Sindarov returned the respect, thanking Gukesh for the match and saying he hopes to see him come back stronger than ever.",
    },
    {
      type: "p",
      text: "Indian fans have plenty to be proud of. Gukesh became champion at 18, the youngest undisputed World Champion in history, and held the title for two years. Two points down, he kept choosing fighting chess, won with Black in Game 11, and was a single move from a very different Game 13. He is still only 20.",
    },
    {
      type: "image",
      src: `${IMG}/sindarov-fans.webp`,
      width: 1200,
      height: 794,
      caption: "Sindarov celebrates with supporters and the flag of Uzbekistan in Geneva. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Javokhir Sindarov stands in the middle of a large crowd of smiling supporters who hold a big flag of Uzbekistan in front of them.",
    },
    { type: "h2", id: "prize", text: "The prize fund and the closing ceremony" },
    {
      type: "p",
      text: "The total prize fund was **US $2.5 million**. Each win was worth $200,000, and the rest was split equally. Chess.com works that out as **$1.45 million for Sindarov** and **$1.05 million for Gukesh**. The closing ceremony is on **Saturday, 12 December** at CERN, the physics laboratory near Geneva.",
    },
    { type: "h2", id: "our-view", text: "Our view: why Sindarov won" },
    {
      type: "p",
      text: "Before the match our [World Chess Championship 2026 predictions](/blog/world-chess-championship-2026-predictions) called it 50–50: Sindarov had the form, Gukesh the experience, and mindset would decide. The bookmakers made Sindarov a strong favourite, and they were right. But mindset really was the difference. After losing Game 11, with his lead cut to one point, Sindarov came back the next day and won with Black. That is what champions do.",
    },
    {
      type: "p",
      text: "The clock mattered too. Gukesh often spent too long in the early middlegame, and paid for it in Game 5 and again with the 40-minute think in Game 13. He was never outclassed. He simply left himself too little time for the moments that decided the match.",
    },
    { type: "h2", id: "lessons", text: "Four lessons for young players" },
    {
      type: "ol",
      items: [
        "**Bounce back quickly.** Sindarov lost Game 11 and won Game 12 the next day. A loss is one game, not the whole tournament.",
        "**Save your time for the big moments.** Forty minutes on one move leaves very little for the next ten. Our guide to [balancing chess and studies](/blog/how-to-balance-chess-and-studies) has ideas for managing time away from the board too.",
        "**Look for quiet moves.** 56...Bf8 was stronger than a check. The best move is not always the loudest.",
        "**Lose with grace.** Gukesh's handshake and his kind words are as good a lesson as any move he played.",
      ],
    },
    {
      type: "p",
      text: "Both players began in small local events. If this match has inspired your child, our [online chess tournaments for students](/blog/online-chess-tournaments-for-students) are a friendly place to start, and our guide to [getting a FIDE rating in India](/blog/how-to-get-fide-rating-india) explains the first step on the ladder that Gukesh and Sindarov climbed. To revisit the whole event, see our [guide to the FIDE World Chess Championship 2026](/blog/fide-world-chess-championship-2026).",
    },
    {
      type: "cta",
      heading: "Could your child be a future champion?",
      text: "Book a free demo class and our coaches will find the right level and batch for your child, from first moves to tournament play.",
      href: "/book-free-demo-class",
      label: "Book a free demo class",
    },
  ],
  faqs: [
    {
      q: "Who is the new World Chess Champion?",
      a: "Javokhir Sindarov of Uzbekistan. He became the 19th World Chess Champion on 10 December 2026, beating D. Gukesh 7½–5½ in Geneva.",
    },
    {
      q: "How old is Javokhir Sindarov?",
      a: "He is 21. He turned 21 on 8 December 2026, during the match, and won Game 12 on his birthday.",
    },
    {
      q: "What was the final score between Gukesh and Sindarov?",
      a: "Sindarov won 7½–5½ after 13 games. He won Games 5, 6 and 12, Gukesh won Game 11, and the other nine games were drawn.",
    },
    {
      q: "Will Game 14 be played?",
      a: "No. Sindarov reached the 7½ points he needed in Game 13, so Game 14 and the tiebreaks are not needed. The closing ceremony is on 12 December 2026.",
    },
    {
      q: "Is Gukesh still the youngest World Chess Champion ever?",
      a: "Yes. Gukesh won the title at 18 in December 2024 and is still the youngest undisputed World Champion in history. Sindarov won it at 21.",
    },
    {
      q: "How much prize money did the new World Champion win?",
      a: "Chess.com calculates $1.45 million for Sindarov and $1.05 million for Gukesh, from a total prize fund of $2.5 million.",
    },
  ],
};

export default post;

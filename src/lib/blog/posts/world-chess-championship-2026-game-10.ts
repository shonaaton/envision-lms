import type { BlogPost } from "@/lib/blog/types";
import { FIDE_PHOTO_CREDIT, WCC_2026_PLAYERS } from "@/lib/blog/wcc2026";

/**
 * Round 10 review of the 2026 title match.
 *
 * Facts checked on 2026-12-07 against FIDE's Game 10 report (Yannick
 * Pelletier, "Gukesh misses a chance to strike back"), Chess.com's report
 * (Colin McGourty; the article is at .../game-10-1) and ChessBase India's
 * report (Devansh Singh). No source printed the full score in text, so the
 * post quotes only moves the reports name. Both diagrams are read off FIDE's
 * own diagrams: DG01 after 16...Bf6, White to play (arrow Ng5); DG02 White to
 * play move 25 (arrows a4 and f4).
 *
 * ChessBase India's "27.a4?!" contradicts FIDE and Chess.com (25.f4 played,
 * 25.a4 the missed win) and FIDE's own diagram, so it is left out. FIDE says
 * the game ended in perpetual check; Chess.com describes a repetition after
 * 40.Rh4 Nc6 and says Gukesh offered the draw. 18...Rfe8 took 28 (FIDE) or
 * almost 29 (Chess.com) minutes: the copy says "almost half an hour".
 *
 * Photos are FIDE's (Y.E. Nisenbaum and Michal Walusza) from its Game 10
 * report, resized to WebP in public/blog/world-chess-championship-2026-game-10/.
 */
const GUKESH = "[D. Gukesh](https://ratings.fide.com/profile/46616543)";
const SINDAROV = "[Javokhir Sindarov](https://ratings.fide.com/profile/14205483)";
const IMG = "/blog/world-chess-championship-2026-game-10";

const post: BlogPost = {
  slug: "world-chess-championship-2026-game-10",
  title: "World Chess Championship 2026 Game 10 Review | Envision",
  h1: "World Chess Championship 2026 Game 10: Gukesh's 17.Ng5!! and the Missed 25.a4",
  description:
    "Round 10 review of the World Chess Championship 2026: Gukesh's 17.Ng5 exchange sacrifice, Sindarov's 23...Qe5, the missed 25.a4 and a 43-move draw. Score 6–4.",
  keyword: "world chess championship 2026 game 10",
  keywords: [
    "world chess championship 2026 game 10",
    "gukesh sindarov game 10",
    "world chess championship 2026 round 10",
    "petroff defence",
    "gukesh vs sindarov game 10 analysis",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "Gukesh sacrificed the exchange with 17.Ng5!! and was winning after Sindarov's 23...Qe5, but missed the only winning move, 25.a4. The 43-move draw leaves Sindarov 6–4 up with four games left.",
  publishedAt: "2026-12-07",
  updatedAt: "2026-12-07",
  relatedCourses: ["intermediate-chess-course", "semi-pro-chess-course"],
  relatedPosts: [
    "world-chess-championship-2026-game-11",
    "world-chess-championship-2026-game-9",
    "world-chess-championship-2026-game-4",
    "fide-world-chess-championship-2026",
    "chess-tactics-forks-pins-skewers",
  ],
  priority: 104,
  featuredImage: {
    src: "/blog/world-chess-championship-2026-game-10/featured.jpg",
    width: 1200,
    height: 630,
    alt: "D. Gukesh, chin on his hand, and Javokhir Sindarov at the board in Game 10 of the World Chess Championship 2026.",
    credit: FIDE_PHOTO_CREDIT,
  },
  people: WCC_2026_PLAYERS,
  body: [
    {
      type: "p",
      text: `Game 10 was the champion's best game of the match, and it still ended in a draw. ${GUKESH} met ${SINDAROV}'s Petroff Defence with a fresh idea, sacrificed the exchange with **17.Ng5!!**, and after Sindarov's mistake on move 23 he was objectively winning. But he missed the only winning move, **25.a4**, and the challenger escaped. After **43 moves** the game was drawn, and Sindarov leads **6–4** with four games left.`,
    },
    {
      type: "p",
      text: "This review explains Gukesh's attacking plan, the exchange sacrifice and the missed win, with two diagrams taken from FIDE's report. For the game before, read our [Game 9 review](/blog/world-chess-championship-2026-game-9); for the first time Sindarov played the Petroff in this match, see our [Game 4 review](/blog/world-chess-championship-2026-game-4).",
    },
    {
      type: "callout",
      title: "Game 10 at a glance",
      text: "**White:** D. Gukesh (India). **Black:** Javokhir Sindarov (Uzbekistan). **Date:** Sunday, 6 December 2026, Geneva. **Opening:** Petroff Defence, 3.Nxe5 with 8.Qe2. **Result:** draw, 43 moves. **Match score:** Sindarov 6, Gukesh 4. **Next:** Game 11 on Monday, 7 December, 7:30 pm IST, with Sindarov playing White.",
    },
    {
      type: "image",
      src: `${IMG}/game-10-at-the-board.webp`,
      width: 1200,
      height: 779,
      caption: "Gukesh (left), chin on his hand, and Sindarov at the board in Game 10. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Gukesh, in a maroon jacket, leans over the board on the left with his chin on his hand. Sindarov, in a dark suit, sits back in his chair on the right. The Indian and Uzbek flags stand behind the clock.",
    },
    { type: "h2", id: "opening", text: "The opening: the Petroff and 8.Qe2" },
    {
      type: "image",
      src: `${IMG}/game-10-first-move.webp`,
      width: 1200,
      height: 796,
      caption: "The Mayor of Cologny, Alexandre Bodmer, makes the ceremonial first move before Game 10. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "A man wearing a red and yellow mayoral sash leans over the board to move a pawn. Gukesh sits on the left with his chin on his hand, Sindarov sits on the right, and a woman with an accreditation badge stands behind them smiling.",
    },
    {
      type: "p",
      text: "According to FIDE, the ceremonial first move was shared by Irina Gladkikh of the International Olympic Committee and **Alexandre Bodmer**, Mayor of Cologny, whose grandfather founded the Fondation Martin Bodmer that hosts the match. Then Gukesh went back to **1.e4**, and Sindarov answered with the **Petroff Defence**, **1...e5 2.Nf3 Nf6**, as in Game 4.",
    },
    {
      type: "p",
      text: "This time Gukesh chose **3.Nxe5**, the main line, rather than the 3.d4 he played in Game 4. His surprise came on move 8: **8.Qe2**, a rare move that FIDE called a novelty, preparing to castle queenside and attack. After **8...0-0 9.0-0-0**, the kings were on opposite wings, and Sindarov's **9...Rb8** took the game away from Gukesh's preparation. The champion needed about 23 minutes for his reply, Chess.com reported.",
    },
    {
      type: "p",
      text: "By around move 16, White's attacking chances were clear. Commentator Arturs Neiksans called it the best position the World Champion had had with White in the match, even though the engines still rated it as roughly equal.",
    },
    { type: "h2", id: "ng5", text: "The key moment: 17.Ng5!!" },
    {
      type: "diagram",
      fen: "1r3rk1/ppp2ppp/2np1b2/7b/q6P/2PBBN2/PPP2PPQ/1K1R3R w - - 0 17",
      highlight: ["f3", "d1", "h5"],
      arrows: ["f3g5"],
      caption: "After 16...Bf6, White to play. Gukesh thought for 18 minutes and played 17.Ng5!!, letting Black's bishop on h5 take his rook on d1.",
      alt: "Position after 16...Bf6, White to move. White: king b1, queen h2, rooks d1 and h1, bishops d3 and e3, knight f3, pawns a2, b2, c2, c3, f2, g2, h4. Black: king g8, queen a4, rooks b8 and f8, bishops f6 and h5, knight c6, pawns a7, b7, c7, d6, f7, g7, h7. An arrow shows the knight moving from f3 to g5. The knight, the rook on d1 and the black bishop on h5 are highlighted.",
    },
    {
      type: "p",
      text: "Sindarov's **16...Bf6** was played quickly, and FIDE called it an inaccuracy. Look at the diagram: Black's bishop on h5 attacks White's rook on d1. Gukesh thought for **18 minutes** and then played **17.Ng5!!**, ignoring the threat. After **17...Bxd1** Black has won a rook for a bishop (the exchange), but that bishop has gone far from its king, and White's knight on g5, bishop on d3 and queen on h2 all point at the black king on g8, with the h7 pawn as the target.",
    },
    {
      type: "p",
      text: "Gukesh took back with **18.Rxd1** rather than going straight for **18.Bxh7+**, keeping both attacking options open, which Chess.com judged the stronger practical choice. Sindarov then spent almost half an hour on **18...Rfe8!**, a defensive move Neiksans called genius-level, giving his king the f8 square to run to. Gukesh had foreseen the line as far as **22.Qg3!**, and the position was still balanced.",
    },
    {
      type: "callout",
      title: "Why sacrifice the exchange?",
      text: "A rook is usually worth about two points more than a knight or bishop. But if the pieces you keep can attack the enemy king while your opponent's extra rook does nothing, the material does not matter. In Game 10, letting Black's bishop take a rook far away on d1 pulled it away from its own king just as White's pieces arrived. Sindarov used the same idea to beat Gukesh in our [Game 6 review](/blog/world-chess-championship-2026-game-6).",
    },
    { type: "h2", id: "qe5", text: "Sindarov's mistake: 23...Qe5?" },
    {
      type: "p",
      text: "Then came the mistake. Sindarov played **23...Qe5?**, which both players agreed after the game was a blunder, and which Chess.com called his first objectively losing move of the match. The only way to hold, both players also agreed, was **23...g5!**, closing the position near his king. Neither of them had seen it during the game.",
    },
    {
      type: "p",
      text: "Gukesh answered with the very smart **24.Be4!**, threatening both to capture on c6 and to bring his rook to h8. After **24...Re8**, the engines gave White an advantage of about three pawns, according to Chess.com. Gukesh was winning, but he needed to find one precise move.",
    },
    { type: "h2", id: "a4", text: "The missed win: 25.a4!! instead of 25.f4" },
    {
      type: "diagram",
      fen: "4rk2/ppp2pp1/2np4/4q3/4B3/2P1Q3/PPP2PP1/1K5R w - - 0 25",
      highlight: ["a2", "f2", "e5"],
      arrows: ["a2a4", "f2f4"],
      caption: "White to play move 25. 25.a4!! was the only winning move; Gukesh thought for 15 minutes and played 25.f4, and Sindarov was able to equalise.",
      alt: "Position with White to move on move 25. White: king b1, queen e3, rook h1, bishop e4, pawns a2, b2, c2, c3, f2, g2. Black: king f8, queen e5, rook e8, knight c6, pawns a7, b7, c7, d6, f7, g7. Arrows show the pawn from a2 to a4 and the pawn from f2 to f4.",
    },
    {
      type: "p",
      text: "This is the position GM Rafael Leitao, annotating for Chess.com, called a critical moment of the match. The only winning move was the quiet **25.a4!!**. Instead, after 15 minutes, Gukesh played **25.f4**, attacking the black queen. It looks more forceful, but it lets Black's pieces back into the game, and Sindarov managed to equalise.",
    },
    {
      type: "p",
      text: "Why is a quiet pawn move the winner? It keeps all of White's threats in place while giving Black nothing to attack. FIDE showed one line: after 25...Re6 26.Bxc6 Qxe3 27.Rh8+ Ke7 28.Re8+ Kf6 29.fxe3 bxc6 30.Ra8, White's rook gets behind Black's pawns and the ending is winning. After 25.f4, by contrast, Black's queen was driven to better squares and his pieces came back to life.",
    },
    {
      type: "callout",
      title: "The lesson of 25.a4",
      text: "When you are winning, don't only look at checks, captures and attacks on the queen. A quiet move that keeps your threats and takes away your opponent's ideas can be stronger than any forcing move. Chess players call this prophylaxis: stopping your opponent's counterplay before it starts.",
    },
    { type: "h2", id: "ending", text: "The ending: 39.f6! with 1:31 on the clock" },
    {
      type: "p",
      text: "After the missed chance, the game turned around. FIDE called **30.Bc4** hesitant, and with about 17 minutes against Gukesh's eight, Sindarov began to take over. **33.Rh7?!** was met by **33...c5!**, and Gukesh spent five of his last seven minutes on a king move to a2. Sindarov later regretted not playing **38...Re5**, chose **38...Qd2**, and then Gukesh, with **1 minute 31 seconds** left, found the only saving move in about 30 seconds: **39.f6!**.",
    },
    {
      type: "p",
      text: "After **39...gxf6 40.Rh4 Nc6** both players reached the time control, and the moves began to repeat. Chess.com reported that Gukesh offered the draw and Sindarov accepted at once; FIDE described the finish as a perpetual check. The game was drawn on **move 43**.",
    },
    {
      type: "image",
      src: `${IMG}/game-10-handshake.webp`,
      width: 1200,
      height: 800,
      caption: "Gukesh (left) and Sindarov shake hands at the end of Game 10. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Seen from above, Gukesh in a maroon jacket and Sindarov in a dark suit shake hands across the board, which still has several pieces on it. The Indian and Uzbek flags stand at the end of the table.",
    },
    { type: "h2", id: "what-they-said", text: "What the players and experts said" },
    {
      type: "ul",
      items: [
        "**Gukesh** said he felt he should have been completely winning, was happy with how he played, and was disappointed not to convert. Looking ahead, he summed it up as four more tries (via Chess.com).",
        "**Sindarov** praised his opponent, calling it probably Gukesh's best game of the match. After 17.Ng5, he said, he could find no counterplay and could only defend.",
        "**Anish Giri** called it an insanely high-level game, and **Rafael Leitao** described 25.a4 as a critical moment of the whole match.",
      ],
    },
    {
      type: "image",
      src: `${IMG}/game-10-gukesh-fans.webp`,
      width: 1200,
      height: 801,
      caption: "Gukesh signs a chessboard for fans in the Fan Zone after Game 10. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Gukesh, in a maroon jacket with an accreditation badge, signs a wooden chessboard held out by fans. A crowd of smiling fans with phones surrounds him.",
    },
    { type: "h2", id: "analysis", text: "Our analysis: four games left" },
    {
      type: "p",
      text: "Game 10 showed Gukesh at his best for 24 moves: fresh preparation, a brave sacrifice and a winning position. One quiet move separated him from cutting the lead to a single point. Instead, Sindarov is now **6–4** ahead and needs only **1½ points from the last four games** to become World Champion. Gukesh needs 3 points from 4 just to force tiebreaks.",
    },
    {
      type: "p",
      text: "History is not on Gukesh's side, but he still has White in Games 12 and 14, and he has now shown twice, in Games 7 and 10, that he can create winning chances. Our pre-match view, set out in our [World Chess Championship 2026 predictions](/blog/world-chess-championship-2026-predictions), was that it is **anybody's game**. After Game 10, Sindarov is a heavy favourite.",
    },
    { type: "h2", id: "lessons", text: "Three lessons for students from Game 10" },
    {
      type: "ol",
      items: [
        "**Count attackers, not just material.** 17.Ng5!! gave up a rook because the bishop that took it ended up far from Black's king.",
        "**Look for the quiet move.** 25.a4!! won; the more forceful 25.f4 did not. When you are winning, check the quiet moves as well as the forcing ones.",
        "**Never give up in time trouble.** Gukesh found 39.f6! with 1:31 on the clock to save a game that had turned against him.",
      ],
    },
    {
      type: "p",
      text: "Our guide to [chess tactics like forks, pins and skewers](/blog/chess-tactics-forks-pins-skewers) explains the attacking patterns behind 17.Ng5, and Envision students can try their own sacrifices in our [online chess tournaments for students](/blog/online-chess-tournaments-for-students).",
    },
    { type: "h2", id: "game-11", text: "What's next: Game 11" },
    {
      type: "p",
      text: "Game 11 is on **Monday, 7 December**, at **7:30 pm IST** (3:00 pm in Geneva), and **Sindarov has White**. Game 12 follows on Tuesday, 8 December, Sindarov's 21st birthday, with Gukesh playing White. For the full schedule, see our [guide to the FIDE World Chess Championship 2026](/blog/fide-world-chess-championship-2026). Read our [Game 11 review](/blog/world-chess-championship-2026-game-11): Gukesh won it with Black.",
    },
    {
      type: "cta",
      heading: "Want your child to find moves like 17.Ng5?",
      text: "Book a free demo class and our coaches will find the right level and batch for your child, from first moves to tournament play.",
      href: "/book-free-demo-class",
      label: "Book a free demo class",
    },
  ],
  faqs: [
    {
      q: "What was the result of Game 10 of the World Chess Championship 2026?",
      a: "Game 10 between D. Gukesh (White) and Javokhir Sindarov (Black) on 6 December 2026 was drawn after 43 moves. Sindarov leads the match 6–4 with four games left.",
    },
    {
      q: "What was 17.Ng5 in Game 10?",
      a: "An exchange sacrifice. Gukesh let Black's bishop take his rook on d1 so that his knight, bishop and queen could attack the black king. It gave him a very strong position.",
    },
    {
      q: "Did Gukesh miss a win in Game 10?",
      a: "Yes. After Sindarov's 23...Qe5, Gukesh was winning, but on move 25 he played 25.f4 instead of the only winning move, 25.a4, and Sindarov equalised.",
    },
    {
      q: "How many points does Sindarov need to win the World Championship?",
      a: "After Game 10 Sindarov has 6 points and needs 7½, so 1½ more points from the last four games. Gukesh needs 3 points from 4 to force tiebreaks.",
    },
    {
      q: "When is Game 11 of the World Chess Championship 2026?",
      a: "Game 11 is on Monday, 7 December 2026, at 7:30 pm IST (3:00 pm in Geneva). Sindarov plays White.",
    },
  ],
};

export default post;

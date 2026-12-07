import type { BlogPost } from "@/lib/blog/types";
import { FIDE_PHOTO_CREDIT, WCC_2026_PLAYERS } from "@/lib/blog/wcc2026";

/**
 * Round 6 review of the 2026 title match, written on the rest day after it.
 *
 * Facts checked on 2026-12-01 against FIDE's Game 6 report (Yannick
 * Pelletier), Chess.com's report and ChessBase India's report. No source
 * printed the full score in text, so the post quotes only moves the reports
 * name. Both diagrams are read off FIDE's own diagrams (DG01: Black to play
 * move 13, arrows ...Rxf3 and the two recaptures Qxf3 / gxf3; DG02: after
 * 23.Qg4, arrow ...Na4).
 *
 * Move 14: Chess.com says Gukesh recaptured 14.Qxf3; FIDE's text reads as if
 * he played 14.gxf3. FIDE's own later diagram still has White's g2 pawn, so
 * the copy follows Chess.com. FIDE's "15.Qe2" clashes with Chess.com's later
 * 21.Qe2 and is left out. No source gives the time of resignation.
 *
 * Photos are FIDE's (Y.E. Nisenbaum and Michal Walusza) from its Game 6
 * report, resized to WebP in public/blog/world-chess-championship-2026-game-6/.
 */
const GUKESH = "[D. Gukesh](https://ratings.fide.com/profile/46616543)";
const SINDAROV = "[Javokhir Sindarov](https://ratings.fide.com/profile/14205483)";
const IMG = "/blog/world-chess-championship-2026-game-6";

const post: BlogPost = {
  slug: "world-chess-championship-2026-game-6",
  title: "World Chess Championship 2026 Game 6 Review | Envision",
  h1: "World Chess Championship 2026 Game 6: Sindarov's Dragon and the 13...Rxf3 Sacrifice",
  description:
    "Round 6 review of the World Chess Championship 2026: Sindarov's Hyper-Accelerated Dragon, the 13...Rxf3 exchange sacrifice and a 25-move win to lead 4–2.",
  keyword: "world chess championship 2026 game 6",
  keywords: [
    "world chess championship 2026 game 6",
    "gukesh sindarov game 6",
    "world chess championship 2026 round 6",
    "hyper accelerated dragon",
    "exchange sacrifice",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "Sindarov surprised Gukesh with the Hyper-Accelerated Dragon, gave up a rook for a knight with 13...Rxf3, and won with Black in just 25 moves. He now leads the match 4–2.",
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  relatedCourses: ["intermediate-chess-course", "semi-pro-chess-course"],
  relatedPosts: [
    "world-chess-championship-2026-game-7",
    "world-chess-championship-2026-game-5",
    "world-chess-championship-2026-game-4",
    "fide-world-chess-championship-2026",
    "chess-tactics-forks-pins-skewers",
  ],
  priority: 100,
  featuredImage: {
    src: "/blog/world-chess-championship-2026-game-6/featured.jpg",
    width: 1200,
    height: 630,
    alt: "D. Gukesh and Javokhir Sindarov, chins on their hands, at the board in Game 6 of the World Chess Championship 2026.",
    credit: FIDE_PHOTO_CREDIT,
  },
  people: WCC_2026_PLAYERS,
  body: [
    {
      type: "p",
      text: `Game 6 was the most spectacular game of the World Chess Championship 2026 so far. With the black pieces, ${SINDAROV} chose the rare **Hyper-Accelerated Dragon**, gave up a rook for a knight with **13...Rxf3**, and beat ${GUKESH} in just **25 moves**. It was the challenger's second win in a row, and he now leads the match **4–2** with eight games left.`,
    },
    {
      type: "p",
      text: "Winning with Black against the World Champion in 25 moves is rare at this level, and the commentators were full of praise. This review explains the opening surprise, the exchange sacrifice in a diagram you can study, Gukesh's mistakes under time pressure and what the result means for the match. For the game before, read our [Game 5 review](/blog/world-chess-championship-2026-game-5); for Gukesh's earlier White games, see the [Game 4 review](/blog/world-chess-championship-2026-game-4).",
    },
    {
      type: "callout",
      title: "Game 6 at a glance",
      text: "**White:** D. Gukesh (India). **Black:** Javokhir Sindarov (Uzbekistan). **Date:** Monday, 30 November 2026, Geneva. **Opening:** Sicilian Defence, Hyper-Accelerated Dragon. **Result:** Sindarov won, 25 moves. **Match score:** Sindarov 4, Gukesh 2. **Next:** rest day on 1 December, then Game 7 on Wednesday, 2 December, 7:30 pm IST, with Sindarov playing White.",
    },
    {
      type: "image",
      src: `${IMG}/game-6-at-the-board.webp`,
      width: 1200,
      height: 773,
      caption: "Gukesh (left) and Sindarov in Game 6. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Gukesh, in a maroon jacket, rests his chin on his hand and writes on his scoresheet on the left. Sindarov, in a black suit, sits on the right with his hand on his chin. The board between them is still full of pieces, with the Indian and Uzbek flags behind the clock.",
    },
    { type: "h2", id: "opening", text: "The surprise: the Hyper-Accelerated Dragon" },
    {
      type: "image",
      src: `${IMG}/game-6-first-move.webp`,
      width: 1200,
      height: 779,
      caption: "Jacques Berchtold, outgoing director of the Fondation Martin Bodmer, plays 1.e4 for Gukesh. This time the guest's move matched the champion's choice. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "An older man in glasses and a grey suit leans over the board and moves White's e-pawn. Gukesh sits on the left with his arms crossed, Sindarov sits on the right with his back to the camera, and a commentator holding a microphone smiles on the right.",
    },
    {
      type: "p",
      text: "After **1.e4**, most observers expected Sindarov to repeat the solid Petroff Defence from Game 4. Instead he played **1...c5 2.Nf3 g6**, the **Hyper-Accelerated Dragon**, a rare line of the Sicilian. Black fianchettoes the bishop on g7 straight away, before playing ...Nc6 or ...d6. Sindarov said he wanted to test Gukesh's preparation, and Chess.com noted that he had played the line in rapid and blitz before.",
    },
    {
      type: "p",
      text: "The game continued **3.d4 cxd4 4.Qxd4**. Taking back with the queen is unusual, because the queen can be chased by Black's knights, but it is a known way to avoid the main lines. FIDE's report said Gukesh had never played it in this position. On move 7 he chose **7.Bd2**, a sideline, and castled queenside.",
    },
    {
      type: "p",
      text: "Then Sindarov played **10...f6** in about ten seconds, and Gukesh sank into thought. He spent nearly **25 minutes** on **11.exf6** and about **22 more** on **12.Qg3**. He admitted afterwards that he couldn't really recall his notes. By then, Chess.com calculated, Gukesh had used 51 minutes and Sindarov only three. Interestingly, Sindarov had mostly prepared for 12.Qh4, so both players were now on their own.",
    },
    { type: "h2", id: "sacrifice", text: "The key moment: 13...Rxf3!" },
    {
      type: "diagram",
      fen: "r1bq2k1/pp2p1bp/1nn2rp1/3p4/8/2N1BNQ1/PPP2PPP/2KR1B1R b - - 1 13",
      highlight: ["f6", "f3", "g7"],
      arrows: ["f6f3", "g3f3", "g2f3"],
      caption: "Black to play move 13. Sindarov thought for 13 minutes and gave up his rook for the knight with 13...Rxf3! Gukesh recaptured with the queen.",
      alt: "Position with Black to move on move 13. White: king c1, queen g3, rooks d1 and h1, bishops e3 and f1, knights c3 and f3, pawns a2, b2, c2, f2, g2, h2. Black: king g8, queen d8, rooks a8 and f6, bishops c8 and g7, knights b6 and c6, pawns a7, b7, d5, e7, g6, h7. Arrows show the rook from f6 taking on f3, and the two ways White can recapture, with the queen from g3 or the pawn from g2.",
    },
    {
      type: "p",
      text: "After **13.Be3**, Sindarov spent 13 minutes and then played **13...Rxf3!**, an **exchange sacrifice**: he gave up his rook (worth about five points) for White's knight (about three). Gukesh recaptured with **14.Qxf3**, keeping his pawn structure intact.",
    },
    {
      type: "p",
      text: "Why give up material? Look at what the knight on f3 was doing. It controlled the **d4 and e5** squares, holding back Black's centre and blocking the long diagonal of the **bishop on g7**. Once it was gone, ChessBase India explained, the Dragon bishop came alive, Black's d-pawn could advance, and both black knights gained new squares. Engines rated the position as slightly better for Black even after the sacrifice, which tells you how much the activity was worth. Magnus Carlsen, commentating for Chess.com, said he was surprised by the idea and found the position abstract.",
    },
    {
      type: "callout",
      title: "What is an exchange sacrifice?",
      text: "\"The exchange\" means the difference between a rook and a minor piece (a bishop or knight). Giving up a rook for a minor piece is an exchange sacrifice. You lose about two points of material, but if the minor piece you remove was a key defender, or your own pieces become much more active, the trade can be worth it. Count the activity, not only the points.",
    },
    { type: "h2", id: "middlegame", text: "The middlegame: Sindarov keeps the fight going" },
    {
      type: "p",
      text: "The game was not over yet. Sindarov's **16...Bd5** was an inaccuracy according to both FIDE and Chess.com, who preferred **16...Rc8**, and the position became roughly equal. Gukesh shuffled with **17.a3 Qd7 18.Nc5 Qc8 19.Ne4**, and here Sindarov could have repeated moves with 19...Qd7 20.Nc5. Instead he chose **19...Na5**, keeping the game alive. He said Gukesh's approaching time trouble and the state of the match played a part in that decision.",
    },
    {
      type: "p",
      text: "After **20.Bd3 Qc6**, Gukesh played **21.Qe2?**, which Chess.com called a mistake. It suggested **21.Rhe1**, which keeps the queen free to go to h3. Gukesh said afterwards that he had rushed a little. At that point he had about **23 minutes** left to Sindarov's 33.",
    },
    { type: "h2", id: "qg4", text: "The decisive mistake: 23.Qg4? Na4!" },
    {
      type: "diagram",
      fen: "2r3k1/pp2p1bp/1nq3p1/3b4/2npNBQ1/P2B4/1PP2PPP/2K1R2R b - - 0 23",
      highlight: ["g4", "c1", "b6"],
      arrows: ["b6a4"],
      caption: "After 23.Qg4?, Black to play. Sindarov needed just over a minute to find 23...Na4!, bringing a second knight towards White's king on c1.",
      alt: "Position after 23.Qg4, Black to move. White: king c1, queen g4, rooks e1 and h1, bishops d3 and f4, knight e4, pawns a3, b2, c2, f2, g2, h2. Black: king g8, queen c6, rook c8, bishops d5 and g7, knights b6 and c4, pawns a7, b7, d4, e7, g6, h7. An arrow shows the knight from b6 to a4. The white queen on g4, the white king on c1 and the black knight on b6 are highlighted.",
    },
    {
      type: "p",
      text: "Gukesh spent about ten minutes and played **23.Qg4?**, aiming his queen at Black's kingside. Chess.com called it the decisive mistake. The problem is that White's own king on **c1** was the one in danger. Look at the diagram: Black's queen and rook are lined up on the **c-file**, pointing straight at the c2 pawn and the king behind it, and the knight on c4 is already in the attack. Sindarov answered in just over a minute with **23...Na4!**, bringing a second knight towards b2 and the white king. The attack was too strong, and Gukesh resigned two moves later, on **move 25**.",
    },
    {
      type: "callout",
      title: "The lesson of 23.Qg4",
      text: "Before you attack, check your own king. White's queen went to the kingside to look for threats, but Black's pieces were already pointing at White's king on c1. When both sides attack, the player who is faster, and whose king is safer, usually wins. Our guide to [chess tactics like forks, pins and skewers](/blog/chess-tactics-forks-pins-skewers) shows how pieces on open files and diagonals combine against a king.",
    },
    { type: "h2", id: "what-they-said", text: "What the players and experts said" },
    {
      type: "image",
      src: `${IMG}/game-6-press-conference.webp`,
      width: 1200,
      height: 748,
      caption: "Gukesh (left), moderator Maurice Ashley and Sindarov at the press conference after Game 6. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Three people sit behind a long table with microphones and name plates. Gukesh, in a maroon jacket, sits on the left with his hand on his chin; moderator Maurice Ashley, in a blue suit, sits in the middle; Sindarov, in a black suit, sits on the right with a finger on his temple. The banner reads Salesforce FIDE World Championship Geneva 2026.",
    },
    {
      type: "ul",
      items: [
        "**Sindarov** said he loves sacrificing material to attack the king. He expects Gukesh to come back stronger after the rest day.",
        "**Gukesh** said the sacrifice caught him out and that he should have sensed the danger earlier. He also said he had missed a key reply, 16...Qc8, in one of the lines he calculated.",
        "**Peter Svidler**, quoted by Chess.com, rated it among the finest games of any title match: \"It goes into potentially the best games in the world championships.\"",
        "**Magnus Carlsen**, commentating for Chess.com, said the match could be close to decided after this game.",
      ],
    },
    { type: "h2", id: "analysis", text: "Our analysis: can Gukesh come back from 4–2?" },
    {
      type: "p",
      text: "Two points down with eight games left is a very difficult position in a World Championship match. According to FIDE's report, the last player to come back from two points behind and win the title was Bobby Fischer against Boris Spassky in 1972. Sindarov has now won two games in a row, one with each colour, and his preparation has been excellent.",
    },
    {
      type: "p",
      text: "But the match is not over. Gukesh has won big games under pressure before, including Game 14 of his 2024 title match. To level the score he needs two wins, and he will look for chances in his White games while staying solid with Black. Our pre-match view was that it is **anybody's game**, as explained in our [World Chess Championship 2026 predictions](/blog/world-chess-championship-2026-predictions). After Game 6, Sindarov is the clear favourite, but eight games is enough time for a comeback.",
    },
    { type: "h2", id: "lessons", text: "Three lessons for students from Game 6" },
    {
      type: "ol",
      items: [
        "**Material is not everything.** Sindarov gave up a rook for a knight because the knight was White's key defender. Ask what a piece does, not just what it is worth.",
        "**Keep the tension when your opponent is short of time.** Sindarov avoided a repetition on move 19 because Gukesh was running low on the clock. A complicated position is harder to play with little time.",
        "**Check your own king before you attack.** 23.Qg4 went for Black's king, but White's own king was the one in danger.",
      ],
    },
    {
      type: "p",
      text: "Students who want to understand openings like the Dragon can start with our guide to [chess opening principles](/blog/chess-opening-principles-for-beginners), and try their own sacrifices in our [online chess tournaments for students](/blog/online-chess-tournaments-for-students).",
    },
    { type: "h2", id: "game-7", text: "What's next: Game 7" },
    {
      type: "p",
      text: "Tuesday, 1 December is a rest day. Game 7 is on **Wednesday, 2 December**, at **7:30 pm IST** (3:00 pm in Geneva), and **Sindarov has White**. For the full schedule and format, see our [guide to the FIDE World Chess Championship 2026](/blog/fide-world-chess-championship-2026). Read our [Game 7 review](/blog/world-chess-championship-2026-game-7) to see how Gukesh answered.",
    },
    {
      type: "cta",
      heading: "Want your child to play brave chess like this?",
      text: "Book a free demo class and our coaches will find the right level and batch for your child, from first moves to tournament play.",
      href: "/book-free-demo-class",
      label: "Book a Chess Assessment",
    },
  ],
  faqs: [
    {
      q: "Who won Game 6 of the World Chess Championship 2026?",
      a: "Javokhir Sindarov won Game 6 with the black pieces on 30 November 2026, beating D. Gukesh in 25 moves. He leads the match 4–2.",
    },
    {
      q: "What is the Hyper-Accelerated Dragon?",
      a: "It is a line of the Sicilian Defence that starts 1.e4 c5 2.Nf3 g6. Black fianchettoes the bishop on g7 at once, before ...Nc6 or ...d6. Sindarov used it in Game 6 to surprise Gukesh.",
    },
    {
      q: "What was the exchange sacrifice in Game 6?",
      a: "On move 13 Sindarov played 13...Rxf3, giving up a rook for White's knight on f3. The knight was controlling d4 and e5 and blocking Black's bishop on g7, so removing it made Black's pieces much more active.",
    },
    {
      q: "Has anyone come back from 4–2 down in a World Championship?",
      a: "Coming back from two points down is rare. FIDE noted that the last player to do it and win the title was Bobby Fischer against Boris Spassky in 1972.",
    },
    {
      q: "When is Game 7 of the World Chess Championship 2026?",
      a: "Game 7 is on Wednesday, 2 December 2026, at 7:30 pm IST (3:00 pm in Geneva), after the rest day on 1 December. Sindarov plays White.",
    },
  ],
};

export default post;

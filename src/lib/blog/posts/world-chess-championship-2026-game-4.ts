import type { BlogPost } from "@/lib/blog/types";
import { FIDE_PHOTO_CREDIT, WCC_2026_PLAYERS } from "@/lib/blog/wcc2026";

/**
 * Round 4 review of the 2026 title match, written after Game 5 (the user asked
 * for Round 5 first, then this one).
 *
 * Facts checked on 2026-11-30 against FIDE's Game 4 report (Yannick
 * Pelletier), Chess.com's report (GM Dejan Bojkov's annotations), ChessBase
 * India's report and the ANI report syndicated by The Tribune. No source
 * printed the full score in text, so the post quotes only moves the reports
 * name. Both diagrams are read off FIDE's own diagrams (DG01: after 5.Be2,
 * arrows for ...Nc6 and ...a6; DG02: after 9.Qb1, arrows for the Nxd5 / c4
 * idea). The trap line 9...0-0? 10.Nxd5! Bxd5 11.c4! is Chess.com's.
 *
 * Sindarov's move-5 think: 18 minutes (Chess.com, ChessBase, Tribune), "almost
 * 20" (FIDE). The perpetual check is from FIDE and Tribune; Gukesh's draw claim
 * from Chess.com and Tribune. No source gives the final clock times.
 *
 * Priority 98.5 sorts it between the Game 3 (98) and Game 5 (99) reviews.
 *
 * Photos are FIDE's (Y.E. Nisenbaum and Michal Walusza) from its Game 4
 * report, resized to WebP in public/blog/world-chess-championship-2026-game-4/.
 */
const GUKESH = "[D. Gukesh](https://ratings.fide.com/profile/46616543)";
const SINDAROV = "[Javokhir Sindarov](https://ratings.fide.com/profile/14205483)";
const IMG = "/blog/world-chess-championship-2026-game-4";

const post: BlogPost = {
  slug: "world-chess-championship-2026-game-4",
  title: "World Chess Championship 2026 Game 4 Review | Envision",
  h1: "World Chess Championship 2026 Game 4: Gukesh's 9.Qb1 Trap and a Petroff Draw",
  description:
    "Round 4 review of the World Chess Championship 2026: Gukesh's rare 5.Be2 in the Petroff, the 9.Qb1 trap, Sindarov's defence and a 34-move perpetual check.",
  keyword: "world chess championship 2026 game 4",
  keywords: [
    "world chess championship 2026 game 4",
    "gukesh sindarov game 4",
    "world chess championship 2026 round 4",
    "petroff defence",
    "gukesh vs sindarov game 4 analysis",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "Gukesh surprised Sindarov again, this time with a rare 5.Be2 in the Petroff and a lovely trap on move 9. Sindarov saw it, defended well, and the game ended in perpetual check on move 34. The score: 2–2.",
  publishedAt: "2026-11-30",
  updatedAt: "2026-11-30",
  relatedCourses: ["beginner-chess-course", "intermediate-chess-course"],
  relatedPosts: [
    "world-chess-championship-2026-game-5",
    "world-chess-championship-2026-game-3",
    "fide-world-chess-championship-2026",
    "chess-tactics-forks-pins-skewers",
  ],
  priority: 98.5,
  featuredImage: {
    src: "/blog/world-chess-championship-2026-game-4/featured.jpg",
    width: 1200,
    height: 630,
    alt: "D. Gukesh studies the board while Javokhir Sindarov looks up in Game 4 of the World Chess Championship 2026.",
    credit: FIDE_PHOTO_CREDIT,
  },
  people: WCC_2026_PLAYERS,
  body: [
    {
      type: "p",
      text: `Game 4 of the World Chess Championship 2026 was the champion's second game with White, and ${GUKESH} used it to spring another opening surprise. Against ${SINDAROV}'s Petroff Defence he chose the rare **5.Be2**, then set a lovely trap with **9.Qb1**. Sindarov spotted the danger, defended accurately, and the game ended in a **perpetual check on move 34**. The match was level at **2–2** after four draws.`,
    },
    {
      type: "p",
      text: "This review explains the Petroff, Gukesh's surprise, the 9.Qb1 trap in a diagram you can study, and how Sindarov held. It ends with three lessons for students. The match then had its first decisive result the next day: read our [Game 5 review](/blog/world-chess-championship-2026-game-5) for what happened, and our [Game 3 review](/blog/world-chess-championship-2026-game-3) for the game before.",
    },
    {
      type: "callout",
      title: "Game 4 at a glance",
      text: "**White:** D. Gukesh (India). **Black:** Javokhir Sindarov (Uzbekistan). **Date:** Saturday, 28 November 2026, Geneva. **Opening:** Petroff Defence, 5.Be2. **Result:** draw by perpetual check, 34 moves. **Match score after the game:** 2–2. **Next:** Game 5 on Sunday, 29 November, which Sindarov won to lead 3–2.",
    },
    {
      type: "image",
      src: `${IMG}/game-4-at-the-board.webp`,
      width: 1200,
      height: 800,
      caption: "Gukesh (left) studies the board while Sindarov looks up in thought during Game 4. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Gukesh, in a maroon jacket, leans over the board on the left. Sindarov, in a dark suit, sits back on the right with his hand on his head, looking upward. The Indian and Uzbek flags stand behind the clock.",
    },
    { type: "h2", id: "first-move", text: "Before the game: 1.c4 for the camera, 1.e4 for real" },
    {
      type: "p",
      text: "The ceremonial first move was made by **André Vögtlin**, President of the Swiss Chess Federation, according to FIDE's report. He played 1.c4 for Gukesh, but once the clock started the champion chose **1.e4**. After the London System in Game 2, it was a clear change of plan.",
    },
    {
      type: "image",
      src: `${IMG}/game-4-first-move.webp`,
      width: 1200,
      height: 795,
      caption: "The ceremonial first move of Game 4. Gukesh (left) then played 1.e4. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "A man in glasses and a blue jacket with an accreditation badge reaches over the board to move a white pawn. Gukesh, in a maroon jacket, sits on the left with his arms crossed, and Sindarov sits on the right with his chin on his hand.",
    },
    { type: "h2", id: "petroff", text: "The opening: the Petroff and a rare 5.Be2" },
    {
      type: "p",
      text: "Sindarov answered with the **Petroff Defence** (also called the Russian Defence): **1.e4 e5 2.Nf3 Nf6**. Instead of defending his e5 pawn, Black counter-attacks White's e4 pawn. It is one of the most solid openings in chess, a favourite of players who want a sound position with Black. The game continued **3.d4 Nxe4 4.dxe5 d5**, and then Gukesh played the surprise: **5.Be2**.",
    },
    {
      type: "diagram",
      fen: "rnbqkb1r/ppp2ppp/8/3pP3/4n3/5N2/PPP1BPPP/RNBQK2R b KQkq - 1 5",
      highlight: ["e2", "e4"],
      arrows: ["b8c6", "a7a6"],
      caption: "After 5.Be2: White simply develops instead of chasing the knight on e4. Sindarov thought for 18 minutes before choosing 5...Nc6.",
      alt: "Position after 1.e4 e5 2.Nf3 Nf6 3.d4 Nxe4 4.dxe5 d5 5.Be2, Black to move. White: king e1, queen d1, rooks a1 and h1, bishops c1 and e2, knights b1 and f3, pawns a2, b2, c2, e5, f2, g2, h2. Black: king e8, queen d8, rooks a8 and h8, bishops c8 and f8, knights b8 and e4, pawns a7, b7, c7, d5, f7, g7, h7. Arrows show the knight from b8 to c6 and the pawn from a7 to a6.",
    },
    {
      type: "p",
      text: "5.Be2 is so rare that ChessBase India found it in only 26 games in its database, and Chess.com called it a near novelty. It neither attacks the knight on e4 nor trades it, it just develops a piece and prepares to castle. FIDE's report says the move is objectively neither better nor worse than the usual choices; its purpose was to take Sindarov out of his preparation. It worked: Sindarov spent **18 minutes** on his reply (FIDE says almost 20), by far his longest think so early in a game all year, according to Chess.com.",
    },
    {
      type: "p",
      text: "He chose **5...Nc6**, and after **6.0-0** played **6...a6**. Chess.com thought this was Sindarov's own attempt to leave Gukesh's preparation, and FIDE suggested he also wanted to avoid a repeat of Game 3, where Gukesh played his first 15 moves almost instantly.",
    },
    { type: "h2", id: "qb1", text: "The trap: 9.Qb1!" },
    {
      type: "p",
      text: "A few moves later Gukesh played **9.Qb1!** in about seven seconds, ChessBase India reported. It looks strange to put the queen in the corner, but it is a clever idea.",
    },
    {
      type: "diagram",
      fen: "r2qk2r/1pp1bppp/p1n1b3/3pP3/4n3/2N1BN2/PPP1BPPP/RQ3RK1 b kq - 3 9",
      highlight: ["b1", "e4", "d5"],
      arrows: ["d1b1", "c3d5", "c2c4", "b1e4"],
      caption: "After 9.Qb1!: the queen lines up against the e4 knight. If Black castles, 10.Nxd5! Bxd5 11.c4! wins the knight.",
      alt: "Position after 9.Qb1, Black to move. White: king g1, queen b1, rooks a1 and f1, bishops e2 and e3, knights c3 and f3, pawns a2, b2, c2, e5, f2, g2, h2. Black: king e8, queen d8, rooks a8 and h8, bishops e6 and e7, knights c6 and e4, pawns a6, b7, c7, d5, f7, g7, h7. Arrows show the queen moving from d1 to b1 and aiming at e4, the knight from c3 to d5, and the pawn from c2 to c4.",
    },
    {
      type: "p",
      text: "Here is the idea. Black's knight on **e4** is defended only by the **d5 pawn**. The queen on b1 now attacks it through the diagonal b1-e4. If Black plays the natural **9...0-0?**, White strikes with **10.Nxd5! Bxd5 11.c4!**: the c-pawn attacks the bishop on d5, the bishop has to move away, and then the queen takes the knight on e4. White wins a piece. Chess.com's annotator gave this line, and Judit Polgar called 9.Qb1 a very modern move.",
    },
    {
      type: "p",
      text: "Sindarov admitted afterwards that 9.Qb1 was a big surprise, but he saw the danger, spent about eight minutes, and removed the problem by **exchanging his knight on c3**. He said that once you think about it, the idea is not hard to see. Gukesh explained why he played it with one of the best lines of the match: \"It was just too beautiful!\" (via Chess.com).",
    },
    {
      type: "callout",
      title: "The lesson of 9.Qb1",
      text: "Count the defenders of every piece. Black's knight on e4 had only one defender, the d5 pawn, and White's plan was to remove it with Nxd5 and c4. Whenever one of your pieces depends on a single defender, check whether your opponent can take that defender away. Our guide to [forks, pins and skewers](/blog/chess-tactics-forks-pins-skewers) shows more tactics built on overloaded defenders.",
    },
    { type: "h2", id: "middlegame", text: "Gukesh presses, Sindarov finds 13...f6" },
    {
      type: "p",
      text: "Gukesh came out of the opening with a small edge and, according to ChessBase India, about a **30-minute lead** on the clock. He then spent about 25 minutes on his 11th move, the Tribune's ANI report said, and admitted later that he ended up slightly more comfortable. Sindarov's answer was **13...f6**, a pawn break against White's e5 pawn. He explained that it had to come at the first chance, before White could organise his pieces to stop it. FIDE's report credits this move with freeing Black's pieces and bringing equality.",
    },
    {
      type: "p",
      text: "Gukesh kept trying. After **17.a5** and **18.Qb4**, Polgar described White's position as extremely pleasant: Black's a6 pawn was a permanent weakness, and the c5 square belonged to White. But Sindarov solved his problems concretely with **18...Bf5!** and **20...Rae8!**, bringing every piece into play. From there the challenger also took over on the clock, while Gukesh needed another long think of about 15 minutes, Chess.com reported.",
    },
    {
      type: "image",
      src: `${IMG}/game-4-sindarov-standing.webp`,
      width: 1200,
      height: 777,
      caption: "Sindarov stands and watches while Gukesh thinks. Commentators noted the challenger pacing the hall during Gukesh's long thinks. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Sindarov, in a dark suit, stands beside his chair on the right looking at the board, while Gukesh, in a maroon jacket, sits at the board on the left with his head on his hand. Several pieces have already been captured and stand beside the board.",
    },
    { type: "h2", id: "perpetual", text: "The ending: perpetual check" },
    {
      type: "p",
      text: "Pieces came off steadily, and the game reached a **queen ending**. With neither side able to make progress safely, the queens began giving checks, and the game ended in **perpetual check** on move 34, according to FIDE and ANI. Gukesh called the arbiter and claimed a draw by **threefold repetition**. Claims like this have to follow the rules exactly, as Sindarov found out in [Game 1](/blog/world-chess-championship-2026-game-1), when a wrong claim cost him two minutes.",
    },
    {
      type: "p",
      text: "**Perpetual check** means one side can keep checking the king forever, and the other side cannot escape the checks. It is not a separate rule in the FIDE Laws: the game is drawn because the same position repeats, and either player can claim the draw by threefold repetition. It is a useful saving resource. When you are worse, look for a way to keep checking your opponent's king. Our [chess rules for beginners](/blog/chess-rules-for-beginners) guide covers all the ways a game can be drawn.",
    },
    { type: "h2", id: "what-they-said", text: "What the players and experts said" },
    {
      type: "ul",
      items: [
        "**Gukesh** said that when two strong players play well, a draw is the most likely result, and that there were plenty of games left. He also compared the match with his 2024 title match: the same 2–2 score, but a more solid and accurate contest this time. He said he had almost recovered from a mild cough.",
        "**Sindarov** said both players played well and a draw was a normal result. He admitted he had lost the opening battle, but said his position was solid and hard to beat.",
        "**Wesley So** praised Sindarov's defence and said Gukesh keeps finding interesting opening ideas (Chess.com). **Peter Heine Nielsen** noted that the game had transposed into Gukesh's preparation (ChessBase India).",
      ],
    },
    {
      type: "image",
      src: `${IMG}/game-4-gukesh-fans.webp`,
      width: 1200,
      height: 789,
      caption: "Gukesh poses for selfies and signs autographs for fans on his way to the press conference after Game 4. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Gukesh, wearing his accreditation badge and holding a jacket and a pen, walks between rows of fans behind barriers. A man beside him takes a selfie, and other fans hold up phones and autograph cards.",
    },
    { type: "h2", id: "analysis", text: "Our analysis: preparation wins time, not points" },
    {
      type: "p",
      text: "Game 4 confirmed the pattern from Game 3. When Gukesh surprises Sindarov in the opening, he gains time on the clock and gets the more comfortable position. But both times, Sindarov found accurate defensive moves and held. The champion's team clearly has fresh ideas ready; the question was whether they could turn them into a win before the challenger found his feet.",
    },
    {
      type: "p",
      text: "The next day's Game 5 answered that question the other way: Sindarov won with White to lead 3–2, after Gukesh got into time trouble. Before the match our view was that it is **anybody's game**, as set out in our [World Chess Championship 2026 predictions](/blog/world-chess-championship-2026-predictions), and with nine games left after Game 5, it still is.",
    },
    { type: "h2", id: "lessons", text: "Three lessons for students from Game 4" },
    {
      type: "ol",
      items: [
        "**A quiet move can set a trap.** 9.Qb1 looks passive, but it lined up the queen against a piece with only one defender. Look for the hidden threat in your opponent's quiet moves too.",
        "**Strike before your opponent gets organised.** Sindarov's 13...f6 had to come at once, before White could stop it. Pawn breaks are often now-or-never.",
        "**Know the saving resources.** When you can't make progress, perpetual check can secure a draw. And claim a repetition correctly: before you make the move on the board.",
      ],
    },
    {
      type: "p",
      text: "If you are learning to play the Petroff or meet it with White, our guide to [chess opening principles](/blog/chess-opening-principles-for-beginners) explains the ideas behind both sides. And Envision students can try their own traps in our [online chess tournaments for students](/blog/online-chess-tournaments-for-students).",
    },
    {
      type: "cta",
      heading: "Want your child to spot traps like 9.Qb1?",
      text: "Book a free demo class and our coaches will find the right level and batch for your child, from first moves to tournament play.",
      href: "/book-free-demo-class",
      label: "Book a Chess Assessment",
    },
  ],
  faqs: [
    {
      q: "What was the result of Game 4 of the World Chess Championship 2026?",
      a: "Game 4 between D. Gukesh (White) and Javokhir Sindarov (Black) on 28 November 2026 was a draw by perpetual check after 34 moves. The match was level at 2–2 after four draws.",
    },
    {
      q: "What opening was played in Game 4?",
      a: "The Petroff Defence: 1.e4 e5 2.Nf3 Nf6 3.d4 Nxe4 4.dxe5 d5, after which Gukesh surprised Sindarov with the rare 5.Be2.",
    },
    {
      q: "What was the trap behind 9.Qb1?",
      a: "The queen on b1 attacked Black's knight on e4, which was defended only by the d5 pawn. If Black had castled, 10.Nxd5! Bxd5 11.c4! would have driven the bishop away and won the knight. Sindarov saw it and exchanged his knight on c3.",
    },
    {
      q: "What is a perpetual check?",
      a: "It is when one player can keep checking the opposing king forever and the king cannot escape. The game is drawn because the position repeats, and either player can claim a draw by threefold repetition, as Gukesh did in Game 4.",
    },
    {
      q: "What happened after Game 4?",
      a: "Sindarov won Game 5 on 29 November with the white pieces, the first decisive game of the match, to lead 3–2.",
    },
  ],
};

export default post;

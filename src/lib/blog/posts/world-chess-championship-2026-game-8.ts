import type { BlogPost } from "@/lib/blog/types";
import { FIDE_PHOTO_CREDIT, WCC_2026_PLAYERS } from "@/lib/blog/wcc2026";

/**
 * Round 8 review of the 2026 title match.
 *
 * Facts checked on 2026-12-05 against FIDE's Game 8 report (Yannick
 * Pelletier), Chess.com's report, ChessBase's report and ChessBase India's
 * report. No source printed the full score in text, so the post quotes only
 * moves the reports name. Both diagrams are read off FIDE's own diagrams
 * (DG01: Black to play move 5, arrows ...Bxf3 and exf3; DG02: after 20.Bf3,
 * arrows ...Bd2 and ...e6).
 *
 * ChessBase India printed 4...Nc6, but FIDE's diagram has the knight on f6
 * and b8 untouched, so the copy uses 4...Nf6 5.g3. FIDE says both players
 * missed 20...Bd2; ChessBase India says Sindarov did. The pawn sacrifice to
 * trade rooks is FIDE's only. Game 9 (4 Dec) had been played when this was
 * written, but its result is left to the Game 9 review.
 *
 * Photos are FIDE's (Y.E. Nisenbaum and Michal Walusza) from its Game 8
 * report, resized to WebP in public/blog/world-chess-championship-2026-game-8/.
 */
const GUKESH = "[D. Gukesh](https://ratings.fide.com/profile/46616543)";
const SINDAROV = "[Javokhir Sindarov](https://ratings.fide.com/profile/14205483)";
const IMG = "/blog/world-chess-championship-2026-game-8";

const post: BlogPost = {
  slug: "world-chess-championship-2026-game-8",
  title: "World Chess Championship 2026 Game 8 Review | Envision",
  h1: "World Chess Championship 2026 Game 8: Gukesh's 1.c4 and Sindarov's 5...Bxf3",
  description:
    "Round 8 review of the World Chess Championship 2026: Gukesh's English with 2.b3, Sindarov's 5...Bxf3, the missed 20...Bd2 and a 41-move draw. Score: 5–3.",
  keyword: "world chess championship 2026 game 8",
  keywords: [
    "world chess championship 2026 game 8",
    "gukesh sindarov game 8",
    "world chess championship 2026 round 8",
    "english opening",
    "gukesh vs sindarov game 8 analysis",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "Needing a win with White, Gukesh tried 1.c4 and 2.b3. Sindarov copied him, then gave up his bishop with 5...Bxf3 and was never in trouble. The 41-move draw leaves the challenger 5–3 ahead.",
  publishedAt: "2026-12-05",
  updatedAt: "2026-12-05",
  relatedCourses: ["intermediate-chess-course", "semi-pro-chess-course"],
  relatedPosts: [
    "world-chess-championship-2026-game-9",
    "world-chess-championship-2026-game-7",
    "world-chess-championship-2026-game-6",
    "fide-world-chess-championship-2026",
    "chess-opening-principles-for-beginners",
  ],
  priority: 102,
  featuredImage: {
    src: "/blog/world-chess-championship-2026-game-8/featured.jpg",
    width: 1200,
    height: 630,
    alt: "D. Gukesh, head in hand, and Javokhir Sindarov at the board in Game 8 of the World Chess Championship 2026.",
    credit: FIDE_PHOTO_CREDIT,
  },
  people: WCC_2026_PLAYERS,
  body: [
    {
      type: "p",
      text: `Two points behind, ${GUKESH} needed to make his White games count, and in Game 8 he tried something new: **1.c4**, the English Opening, followed by **2.b3**. But ${SINDAROV} had an answer ready. He copied White's moves, then gave up his bishop with **5...Bxf3**, and from there he was never in danger. The game was drawn after **41 moves**, and the challenger now leads **5–3** with six games left.`,
    },
    {
      type: "p",
      text: "This review explains the opening idea, why 5...Bxf3 worked so well, the one moment where the game could have turned (20.Bf3 and the missed 20...Bd2), and how it ended in a draw. For the game before, read our [Game 7 review](/blog/world-chess-championship-2026-game-7), where Gukesh pressed with Black.",
    },
    {
      type: "callout",
      title: "Game 8 at a glance",
      text: "**White:** D. Gukesh (India). **Black:** Javokhir Sindarov (Uzbekistan). **Date:** Thursday, 3 December 2026, Geneva. **Opening:** English Opening, 1.c4 c5 2.b3. **Result:** draw by agreement, 41 moves. **Match score:** Sindarov 5, Gukesh 3. **Next:** Game 9 on Friday, 4 December, with Sindarov playing White, then a rest day on 5 December.",
    },
    {
      type: "image",
      src: `${IMG}/game-8-at-the-board.webp`,
      width: 1200,
      height: 788,
      caption: "Gukesh (left), head in hand, while Sindarov looks up during Game 8. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Gukesh, in a maroon jacket, sits with his back half to the camera and his hand on his head, studying the board. Sindarov, in a grey jacket, sits on the right leaning back and looking upwards. Bookshelves and a FIDE flag stand behind him.",
    },
    { type: "h2", id: "first-move", text: "Before the game: a guest from the United Nations" },
    {
      type: "image",
      src: `${IMG}/game-8-first-move.webp`,
      width: 1200,
      height: 804,
      caption: "Tatiana Valovaya, Director-General of the United Nations Office at Geneva, makes the ceremonial first move for Gukesh before Game 8. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "A woman in a blue suit and patterned scarf leans over the board and moves a white pawn. Gukesh sits on the left with his arms folded, Sindarov sits on the right, and two men in suits stand watching, one holding a microphone.",
    },
    {
      type: "p",
      text: "The ceremonial first move was made by **Tatiana Valovaya**, Director-General of the United Nations Office at Geneva, and Michael Stoettinger, President of the Austrian Chess Federation, replied for Sindarov, according to FIDE. Their ceremonial moves were 1.e4 e5, but once the clocks started Gukesh played something he had not tried in the match: **1.c4**.",
    },
    { type: "h2", id: "opening", text: "The opening: 1.c4, 2.b3 and a copycat" },
    {
      type: "p",
      text: "After the London System in Game 2 and 1.e4 in Games 4 and 6, the **English Opening** was Gukesh's third different first move with White. Sindarov answered **1...c5**, and Gukesh played the unusual **2.b3**, preparing to put his bishop on b2. Chess.com noted that Sindarov then simply **mirrored** White's moves: both sides fianchettoed a bishop on the long diagonal and developed a knight to f3 and f6.",
    },
    {
      type: "diagram",
      fen: "rn1qkb1r/pb1ppppp/1p3n2/2p5/2P5/1P3NP1/PB1PPP1P/RN1QKB1R b KQkq - 0 5",
      highlight: ["b7", "f3"],
      arrows: ["b7f3", "e2f3"],
      caption: "Black to play move 5, after 1.c4 c5 2.b3 b6 3.Bb2 Bb7 4.Nf3 Nf6 5.g3. Sindarov stopped copying and played 5...Bxf3, and White has to take back with the e-pawn.",
      alt: "Position with Black to move on move 5. White: king e1, queen d1, rooks a1 and h1, bishops b2 and f1, knights b1 and f3, pawns a2, b3, c4, d2, e2, f2, g3, h2. Black: king e8, queen d8, rooks a8 and h8, bishops b7 and f8, knights b8 and f6, pawns a7, b6, c5, d7, e7, f7, g7, h7. Arrows show Black's bishop taking on f3 and White's e-pawn recapturing.",
    },
    {
      type: "p",
      text: "Then came the key decision. Instead of continuing to copy, Sindarov played **5...Bxf3**, giving up his light-squared bishop for White's knight. Look at the diagram: White cannot take back with the queen (the e2 pawn is in the way) or with the g-pawn (it is on g3, so it cannot reach f3). He has to recapture with the **e-pawn**, leaving doubled f-pawns and weakening his control of the centre, especially the **d4 square**. In return White gets the two bishops.",
    },
    {
      type: "p",
      text: "Chess.com called it the star move of the game and noted it was approved by the engines. Commentator Arturs Neiksans praised the choice, and Sindarov said afterwards he was very happy to have played it. ChessBase found only a handful of earlier games with the move, and White had scored well in them, so it was a brave decision as well as a good one.",
    },
    {
      type: "callout",
      title: "Bishop pair or pawn structure?",
      text: "Two bishops are usually a small advantage, because together they control squares of both colours. But giving up a bishop can be worth it if it damages your opponent's pawns for the rest of the game. Sindarov's 5...Bxf3 is a good example: White got the bishop pair, but also doubled pawns and less control of the centre. Our guide to [chess opening principles](/blog/chess-opening-principles-for-beginners) explains why central control matters from the first moves.",
    },
    { type: "h2", id: "middlegame", text: "The middlegame: 12...d5 and 14.0-0-0" },
    {
      type: "p",
      text: "White eventually pushed his d-pawn with **10.d4**, and Sindarov answered with the symmetrical break **12...d5**. After **13.cxd5 Qxd5**, Gukesh castled queenside with **14.0-0-0**, a move FIDE called somewhat risky and Chess.com gave a dubious mark. FIDE suggested he should have played his knight to c2 and pushed d4 a move earlier to keep some tension. ChessBase reported that the engines already preferred Black after castling.",
    },
    {
      type: "p",
      text: "After **14...Rac8+ 15.Kb1**, ChessBase pointed out that Black's best chance was **15...Qa8**, keeping the queens on the board. Sindarov said afterwards he had completely overlooked it, and played **15...Rfd8** instead. The queens soon came off, and the game reached an ending with **opposite-coloured bishops** and all four rooks still on the board.",
    },
    { type: "h2", id: "bf3", text: "The key moment: 20.Bf3 and the missed 20...Bd2" },
    {
      type: "diagram",
      fen: "1r1r2k1/p3pp1p/1p4p1/8/5P2/1Pb2BP1/P4P1P/1K1R3R b - - 0 20",
      highlight: ["c3", "d1", "f3"],
      arrows: ["c3d2", "e7e6"],
      caption: "After 20.Bf3, Black to play. 20...Bd2! would have frozen White's rooks; Sindarov played 20...e6, and the chance passed.",
      alt: "Position after 20.Bf3, Black to move. White: king b1, rooks d1 and h1, bishop f3, pawns a2, b3, f2, f4, g3, h2. Black: king g8, rooks b8 and d8, bishop c3, pawns a7, b6, e7, f7, g6, h7. Arrows show the bishop from c3 to d2 and the pawn from e7 to e6.",
    },
    {
      type: "p",
      text: "This was the only real chance in the game. On move 20, FIDE explained, White could have drawn easily with **20.Rxd8+ Rxd8 21.Kc2** and then Rd1, trading the rooks on the open d-file. Instead Gukesh played **20.Bf3**, which FIDE called inaccurate. Now Black had **20...Bd2!**: the bishop plants itself on d2, blocks the d-file so the rooks cannot be traded, and ties White's pieces down. White's pawns on dark squares, especially f2, would have become long-term targets for Black's bishop.",
    },
    {
      type: "p",
      text: "Both players admitted after the game that they had missed 20...Bd2, FIDE reported. Sindarov played **20...e6** instead. Chess.com noted that the engine marked it as a mistake, though Black still kept a small, risk-free edge.",
    },
    {
      type: "callout",
      title: "The lesson of 20...Bd2",
      text: "In endgames, the side that controls the open file usually controls the game. When your opponent wants to trade rooks on an open file, look for a way to block that file with a piece. A bishop on d2 did exactly that here, and it would have kept Black's winning chances alive.",
    },
    { type: "h2", id: "draw", text: "The ending: a pawn for the rook trade" },
    {
      type: "p",
      text: "From there Gukesh defended well. According to FIDE, he even **gave up a pawn** to force the exchange of the rooks, knowing that a pure opposite-coloured bishop ending is almost always a draw, even a pawn down. Chess.com reported that all four rooks were off the board by move 31. The players kept going until move 40, the earliest point the match rules allow a draw by agreement, and shook hands on **move 41**. The whole game lasted under three hours.",
    },
    {
      type: "p",
      text: "We met the same idea in our [Game 3 review](/blog/world-chess-championship-2026-game-3), where Gukesh, a pawn up in an opposite-coloured bishop ending, could not win. Each bishop controls only squares of its own colour, so the defender can stop the pawns on squares the attacker's bishop can never touch. Knowing which endgames are drawn tells you when it is safe to give up a pawn to reach them.",
    },
    { type: "h2", id: "what-they-said", text: "What the players and experts said" },
    {
      type: "image",
      src: `${IMG}/game-8-interview.webp`,
      width: 1200,
      height: 857,
      caption: "Gukesh (left) and Sindarov are interviewed in the Fan Zone after Game 8. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Gukesh, in a maroon jacket with an accreditation badge, answers a question from an interviewer in a white jacket holding a microphone. Sindarov, in a navy coat, stands beside him, with fans and a red banner reading Moments That Make History behind them.",
    },
    {
      type: "ul",
      items: [
        "**Gukesh** said he had wanted a real game and thought the structure suited him early on, but on reflection there was not much in it. He admitted he had miscalculated something in the opening and then found it hard to create chances. Asked about fans wanting a fight, he joked that he wanted to see one too.",
        "**Sindarov** said he had expected Gukesh to look for a game, and was happy with his own play, especially 5...Bxf3. He admitted he had overlooked 15...Qa8.",
        "**Peter Svidler**, on FIDE's broadcast, called it an uninspiring game in which Gukesh's idea did not work. **Robert Hess**, on Chess.com's broadcast, said the lack of a fight was the real disappointment.",
      ],
    },
    { type: "h2", id: "analysis", text: "Our analysis: time is running out for Gukesh" },
    {
      type: "p",
      text: "With White, needing a win, Gukesh got no advantage at all from the opening, and it was Black who had the only real winning chance. That is a worrying sign for the champion. Sindarov now needs **2½ points from the last six games** to reach 7½ and take the title, while Gukesh needs to win at least two games just to level the match.",
    },
    {
      type: "p",
      text: "Gukesh still has White in Games 10, 12 and 14, and in Game 7 he showed he can create pressure even with Black. But Sindarov has not lost a game in the match so far, and his preparation keeps finding answers. Our pre-match view, set out in our [World Chess Championship 2026 predictions](/blog/world-chess-championship-2026-predictions), was that it is **anybody's game**. After Game 8, Sindarov is a big favourite.",
    },
    { type: "h2", id: "lessons", text: "Three lessons for students from Game 8" },
    {
      type: "ol",
      items: [
        "**Copying moves only works up to a point.** Sindarov mirrored White's set-up, then broke the symmetry at the right moment with 5...Bxf3. Look for the move that changes the position in your favour.",
        "**Weigh bishops against pawn structure.** Giving up the bishop pair is fine if it leaves your opponent with lasting pawn weaknesses.",
        "**Know your drawn endgames.** Gukesh gave up a pawn to reach an opposite-coloured bishop ending he knew he could hold. Knowing that is as important as knowing how to win.",
      ],
    },
    {
      type: "p",
      text: "Envision students can try the English Opening, or the mirror set-up against it, in our [online chess tournaments for students](/blog/online-chess-tournaments-for-students), and bring the 20...Bd2 position to their next class.",
    },
    { type: "h2", id: "game-9", text: "What's next: Game 9" },
    {
      type: "p",
      text: "Game 9 was played on **Friday, 4 December**, with **Sindarov playing White**, and Saturday, 5 December is a rest day. Games 10, 11 and 12 follow from Sunday to Tuesday, with Gukesh playing White in Games 10 and 12. For the full schedule, see our [guide to the FIDE World Chess Championship 2026](/blog/fide-world-chess-championship-2026). Read our [Game 9 review](/blog/world-chess-championship-2026-game-9) for what happened.",
    },
    {
      type: "cta",
      heading: "Want your child to understand openings like the English?",
      text: "Book a free demo class and our coaches will find the right level and batch for your child, from first moves to tournament play.",
      href: "/book-free-demo-class",
      label: "Book a free demo class",
    },
  ],
  faqs: [
    {
      q: "What was the result of Game 8 of the World Chess Championship 2026?",
      a: "Game 8 between D. Gukesh (White) and Javokhir Sindarov (Black) on 3 December 2026 was drawn by agreement after 41 moves. Sindarov leads the match 5–3.",
    },
    {
      q: "What opening did Gukesh play in Game 8?",
      a: "The English Opening, 1.c4, followed by the unusual 2.b3. Sindarov copied White's set-up and then played 5...Bxf3, giving up his bishop to damage White's pawn structure.",
    },
    {
      q: "Why was 5...Bxf3 a good move?",
      a: "After 5...Bxf3 White had to take back with the e-pawn, leaving doubled f-pawns and weaker control of the d4 square. White got the bishop pair, but the engines and commentators judged that Black's gains were worth more.",
    },
    {
      q: "What was the missed chance in Game 8?",
      a: "After Gukesh's 20.Bf3, Black could have played 20...Bd2, blocking the d-file so the rooks could not be traded and tying White's pieces down. Both players said they missed it, and Sindarov played 20...e6 instead.",
    },
    {
      q: "How many points does Sindarov need to win the World Championship?",
      a: "After Game 8, Sindarov has 5 points and needs 7½ to win the match, so 2½ more points from the last six games.",
    },
  ],
};

export default post;

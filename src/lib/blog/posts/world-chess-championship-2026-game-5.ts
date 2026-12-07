import type { BlogPost } from "@/lib/blog/types";
import { FIDE_PHOTO_CREDIT, WCC_2026_PLAYERS } from "@/lib/blog/wcc2026";

/**
 * Round 5 review of the 2026 title match: the first decisive game.
 *
 * Facts checked on 2026-11-30 against FIDE's Game 5 report (Yannick
 * Pelletier), Chess.com's report (GM Dejan Bojkov's annotations) and ChessBase
 * India's report. No source printed the full score in text, so the post quotes
 * only moves the reports name. Both diagrams are read off FIDE's own diagrams
 * in its report (DG01: Black to play move 13, arrows ...bxc4 and ...Nd5;
 * DG02: Black to play move 31, arrows ...Qd2, ...Rd7 and ...bxa4). The queen
 * trade 32.Qxd2 Rxd2 33.axb5 axb5 34.Ra8+ and 35.Rh8 come from ChessBase only.
 *
 * Game 4 (28 Nov, draw) has its own review; the paragraph here links to it.
 *
 * Photos are FIDE's (Y.E. Nisenbaum and Michal Walusza) from its Game 5
 * report, resized to WebP in public/blog/world-chess-championship-2026-game-5/.
 */
const GUKESH = "[D. Gukesh](https://ratings.fide.com/profile/46616543)";
const SINDAROV = "[Javokhir Sindarov](https://ratings.fide.com/profile/14205483)";
const IMG = "/blog/world-chess-championship-2026-game-5";

const post: BlogPost = {
  slug: "world-chess-championship-2026-game-5",
  title: "World Chess Championship 2026 Game 5 Review | Envision",
  h1: "World Chess Championship 2026 Game 5: Sindarov Strikes First After 31...Qd2",
  description:
    "Round 5 review of the World Chess Championship 2026: Sindarov's 1.Nf3, Gukesh's long thinks, the 31...Qd2 queen trade and how the rook endgame was won.",
  keyword: "world chess championship 2026 game 5",
  keywords: [
    "world chess championship 2026 game 5",
    "gukesh sindarov game 5",
    "world chess championship 2026 round 5",
    "sindarov beats gukesh",
    "gukesh vs sindarov game 5 analysis",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "After four draws, the match has its first decisive game. Short of time, Gukesh offered a queen trade with 31...Qd2, and Sindarov converted the rook endgame to lead 3–2.",
  publishedAt: "2026-11-30",
  updatedAt: "2026-11-30",
  relatedCourses: ["intermediate-chess-course", "semi-pro-chess-course"],
  relatedPosts: [
    "world-chess-championship-2026-game-6",
    "world-chess-championship-2026-game-4",
    "world-chess-championship-2026-game-3",
    "world-chess-championship-2026-game-2",
    "fide-world-chess-championship-2026",
    "world-chess-championship-2026-predictions",
  ],
  priority: 99,
  featuredImage: {
    src: "/blog/world-chess-championship-2026-game-5/featured.jpg",
    width: 1200,
    height: 630,
    alt: "Javokhir Sindarov and D. Gukesh at the board in Game 5 of the World Chess Championship 2026.",
    credit: FIDE_PHOTO_CREDIT,
  },
  people: WCC_2026_PLAYERS,
  body: [
    {
      type: "p",
      text: `The World Chess Championship 2026 has its first decisive game, and it went the challenger's way. With White in Game 5 on Sunday, 29 November, ${SINDAROV} beat ${GUKESH} in **47 moves** and now leads the match **3–2**. The game was level for a long time, but Gukesh fell into deep time trouble, and on move 31 he chose **31...Qd2?**, a queen trade that turned an equal position into a lost rook endgame.`,
    },
    {
      type: "p",
      text: "This review covers Game 4 briefly, then walks through Game 5: Sindarov's quiet opening, Gukesh's two long thinks, the fatal decision on move 31 and the endgame technique that won the game. It ends with three lessons students can use straight away. For earlier rounds, read our [Game 1](/blog/world-chess-championship-2026-game-1), [Game 2](/blog/world-chess-championship-2026-game-2) and [Game 3](/blog/world-chess-championship-2026-game-3) reviews.",
    },
    {
      type: "callout",
      title: "Game 5 at a glance",
      text: "**White:** Javokhir Sindarov (Uzbekistan). **Black:** D. Gukesh (India). **Date:** Sunday, 29 November 2026, Geneva. **Opening:** 1.Nf3, a King's Indian Attack structure. **Result:** Sindarov won, 47 moves. **Match score:** Sindarov 3, Gukesh 2. **Next:** Game 6 on Monday, 30 November, 7:30 pm IST, with Gukesh playing White.",
    },
    {
      type: "image",
      src: `${IMG}/game-5-at-the-board.webp`,
      width: 1200,
      height: 800,
      caption: "Sindarov (left) and Gukesh in Game 5. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Sindarov, in a grey suit, leans over the board on the left, and Gukesh, in a navy blazer, rests his cheek on his hand on the right. The Uzbek and Indian flags stand behind the clock in the middle of the table.",
    },
    { type: "h2", id: "game-4", text: "Game 4 in brief: another draw" },
    {
      type: "p",
      text: "Game 4, on Saturday, 28 November, was drawn, so the score stood at **2–2** before Sunday. With White, Gukesh again surprised Sindarov early in the opening, as he had in Games 2 and 3, but the challenger held the balance. FIDE described it as a battle of nerves without a breakthrough. That made four draws in four games, and Game 5 started with everything still to play for. Our [Game 4 review](/blog/world-chess-championship-2026-game-4) covers it in full, including Gukesh's 9.Qb1 trap.",
    },
    { type: "h2", id: "opening", text: "Giri plays 1.e4, Sindarov plays 1.Nf3" },
    {
      type: "image",
      src: `${IMG}/game-5-first-move-giri.webp`,
      width: 1200,
      height: 794,
      caption: "Anish Giri makes the ceremonial first move, 1.e4, before Game 5. Sindarov then took it back and played 1.Nf3. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Anish Giri, in a light grey checked jacket and glasses, stands between the players and moves a white pawn forward. Sindarov sits on the left with his hand on his chin, and Gukesh sits on the right with his arms crossed.",
    },
    {
      type: "p",
      text: "The guest for the ceremonial first move was **Anish Giri**, who finished second to Sindarov in the Candidates Tournament. He played 1.e4, the move Sindarov had chosen in Games 1 and 3. But once the clock started, Sindarov changed course with **1.Nf3**, and the game went into a **King's Indian Attack** structure. According to Chess.com, by move 7 the players had reached a type of position that neither had played in any published game. Sindarov explained that he was not trying to win from the opening, only to get a fight.",
    },
    {
      type: "p",
      text: "This is a useful idea for students. The King's Indian Attack is a **system**: White sets up the same way against almost anything, with Nf3, g3, Bg2, castling, and then d3 and e4. Like the London System Gukesh used in Game 2, it is less about memorising lines and more about understanding plans, and that can take a well-prepared opponent out of their comfort zone.",
    },
    { type: "h2", id: "long-thinks", text: "Two long thinks from Gukesh" },
    {
      type: "p",
      text: "Gukesh spent a lot of time early. Chess.com timed his think on **10...Rd8** at about 26 minutes; FIDE's report suggests the simpler 10...e5 might have been the more practical choice. After **11.Nc4 b5**, a move Chess.com's annotator called sound and concrete but risky, came the second big decision, on move 13.",
    },
    {
      type: "diagram",
      fen: "r1br2k1/pq2ppbp/2n2np1/1pp1P3/2N2B2/2P2NP1/PP2QPBP/R4RK1 b - - 0 13",
      highlight: ["b5", "f6"],
      arrows: ["b5c4", "f6d5"],
      caption: "Black to play move 13. Gukesh thought for about half an hour and chose 13...Nd5; the computer prefers 13...bxc4.",
      alt: "Position with Black to move on move 13. White: king g1, queen e2, rooks a1 and f1, bishops f4 and g2, knights c4 and f3, pawns a2, b2, c3, e5, f2, g3, h2. Black: king g8, queen b7, rooks a8 and d8, bishops c8 and g7, knights c6 and f6, pawns a7, b5, c5, e7, f7, g6, h7. Arrows show b5 takes c4 and the knight from f6 to d5.",
    },
    {
      type: "p",
      text: "White's pawn on e5 attacks the knight on f6, and the knight on c4 is attacked by the b5 pawn. Black can take the knight with **13...bxc4**, allowing **14.exf6 exf6**, which is the computer's preferred line but leaves Black with broken pawns that FIDE called unpleasant for a human to play. Gukesh spent about **half an hour** (Chess.com says 32 minutes) and chose the calmer **13...Nd5**. It was a reasonable move, but after two long thinks he was already far behind on the clock.",
    },
    {
      type: "p",
      text: "Sindarov, meanwhile, said he missed the idea **15.h4** and played **15.Rfd1** instead. Later he looked at the sharp 17.f5!? and decided against it. His h-pawn eventually marched all the way to **h6**, a detail that would matter in the endgame.",
    },
    { type: "h2", id: "qd2", text: "The turning point: 31...Qd2?" },
    {
      type: "p",
      text: "By move 31, Gukesh had **about ten minutes for his last ten moves** before the time control at move 40, and the position was roughly equal. This was the moment FIDE highlighted in its report.",
    },
    {
      type: "diagram",
      fen: "3rk3/5p1p/p3p1pP/1p1qP1P1/P1p5/2P1QPK1/1P6/R7 b - - 0 31",
      highlight: ["d5", "h6"],
      arrows: ["d5d2", "d8d7", "b5a4"],
      caption: "Black to play move 31. Gukesh chose 31...Qd2?, offering a queen trade. Quieter moves such as ...Rd7 or ...bxa4 kept the balance.",
      alt: "Position with Black to move on move 31. White: king g3, queen e3, rook a1, pawns a4, b2, c3, e5, f3, g5, h6. Black: king e8, queen d5, rook d8, pawns a6, b5, c4, e6, f7, g6, h7. Arrows show the queen from d5 to d2, the rook from d8 to d7 and the pawn b5 taking a4. The black queen on d5 and the white pawn on h6 are highlighted.",
    },
    {
      type: "p",
      text: "Look at the position. Black's queen on **d5** is beautifully centralised, and White has no clear way into Black's position. As GM Peter Svidler explained on FIDE's broadcast, Black could simply wait, because White's pieces were covering the entry squares and had no breakthrough. Instead Gukesh played **31...Qd2?**, offering to trade queens. Sindarov needed only about two minutes to accept, and said afterwards he was completely sure the endgame was winning.",
    },
    {
      type: "p",
      text: "According to ChessBase India, the game went **32.Qxd2 Rxd2 33.axb5 axb5 34.Ra8+**. Why is this endgame so bad for Black? Look at the white pawn on **h6**. It fixes Black's h7 pawn as a permanent target, and White's rook can reach the back rank with check. If Black blocks with the rook, FIDE showed, White continues with Ra5 and brings his king forward with Kf4, winning the queenside pawns. Gukesh chose **34...Ke7**, which gave up the h7 pawn, and ChessBase reports White's rook went straight to h8 to take it.",
    },
    {
      type: "callout",
      title: "The lesson of 31...Qd2",
      text: "Before you trade queens, picture the endgame that is left. Count the weak pawns, ask whose king is more active and look for passed pawns. Here White's h6 pawn and active rook made the rook endgame lost, while with queens on, Black was safe. Under time pressure, the trade felt like it simplified things, but it handed White exactly the position he wanted.",
    },
    { type: "h2", id: "endgame", text: "How Sindarov won the rook endgame" },
    {
      type: "p",
      text: "With the h7 pawn gone, White had a **passed h-pawn**, and his rook was behind Black's lines. Gukesh reached move 40 with only **one second** on his clock, according to Chess.com, and got 30 more minutes, but by then the damage was done. Sindarov opened the kingside with **39.f5!**, a pawn break that created a second passed pawn. Facing two passed pawns and an active white rook, Gukesh resigned on **move 47**.",
    },
    {
      type: "p",
      text: "Rook endgames are the most common endgames in chess, and this one shows two of their most important rules. First, **active rooks win**: Sindarov's rook attacked from behind, while Black's rook was tied to defence. Second, **passed pawns must be pushed**: once White had two of them, Black's single rook could not stop both. Our [chess rules for beginners](/blog/chess-rules-for-beginners) guide covers pawn promotion, the idea behind every one of these endgames.",
    },
    {
      type: "image",
      src: `${IMG}/game-5-handshake.webp`,
      width: 1200,
      height: 786,
      caption: "Sindarov and Gukesh shake hands across the board in Game 5. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Sindarov, in a grey suit, reaches across the board to shake hands with Gukesh, who is seen from behind on the right, with the clock and the Uzbek flag beside the board.",
    },
    { type: "h2", id: "what-they-said", text: "What the players and experts said" },
    {
      type: "ul",
      items: [
        "**Gukesh** said the position after 31...Qd2 felt slightly unpleasant from the start, that he had other moves but was not confident in them, and that he thought the rook endgame was holdable. He took the loss calmly: \"It's surely unpleasant to lose a game, but it's part of the game,\" he told Chess.com, adding that it was not an emergency.",
        "**Sindarov** said nothing is decided with nine games left, that his only chance was to put pressure on Gukesh's clock, and called himself lucky. He added that winning a game in a World Championship is much harder than in an ordinary tournament.",
        "**Judit Polgar**, on Chess.com's broadcast, was surprised by 31...Qd2 and called it unnecessary. **Peter Svidler**, on FIDE's broadcast, said Black could simply have waited, because White had no way in.",
      ],
    },
    {
      type: "image",
      src: `${IMG}/game-5-gukesh-press-conference.webp`,
      width: 1200,
      height: 790,
      caption: "Gukesh at the press conference after Game 5. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Gukesh, in a navy blazer, sits behind a microphone at the press conference table with his chin resting on his hand, looking thoughtful. Sponsor logos are on the wall behind him.",
    },
    { type: "h2", id: "analysis", text: "Our analysis: what the first win means" },
    {
      type: "p",
      text: "For four games the story was close preparation and level scores. Game 5 showed where the match may be decided: **on the clock**. In Games 1, 2 and 5, Gukesh spent long periods thinking and reached the critical moments with little time left. In Game 3, when his preparation was deeper, it was Sindarov who ran short. Sindarov said himself that pressing Gukesh's clock was his plan, and on Sunday it worked.",
    },
    {
      type: "p",
      text: "A one-point lead with nine games left is far from decisive. Gukesh came back from a Game 1 loss against Ding Liren in 2024 to win the title, and he has White in Game 6, followed by a rest day. Before the match the bookmakers favoured Sindarov and our view was that it is **anybody's game**, as set out in our [World Chess Championship 2026 predictions](/blog/world-chess-championship-2026-predictions). Sindarov is now ahead, but there is a long way to go.",
    },
    { type: "h2", id: "lessons", text: "Three lessons for students from Game 5" },
    {
      type: "ol",
      items: [
        "**Don't trade queens just to simplify.** Look at the endgame that is left: weak pawns, passed pawns and active pieces decide it. Gukesh's 31...Qd2 is the warning.",
        "**Manage your clock early.** Two long thinks before move 15 meant Gukesh played the critical moments with seconds left. Know your opening plans so you can save time for the moves that matter.",
        "**In rook endgames, be active and push passed pawns.** Sindarov's rook attacked from behind, and two passed pawns were too much for one defending rook.",
      ],
    },
    {
      type: "p",
      text: "Envision students can test these ideas in our [online chess tournaments for students](/blog/online-chess-tournaments-for-students), and the 31...Qd2 position makes a great question for your next class: what would you have played?",
    },
    { type: "h2", id: "game-6", text: "What's next: Game 6" },
    {
      type: "p",
      text: "Game 6 is on **Monday, 30 November**, at **7:30 pm IST** (3:00 pm in Geneva), and **Gukesh has White**. After Game 6 comes the second rest day on 1 December. Gukesh needs a win to level the match, so expect the champion to look for a fight. Read our [Game 6 review](/blog/world-chess-championship-2026-game-6) to see what happened.",
    },
    {
      type: "cta",
      heading: "Want your child to master endgames like these?",
      text: "Book a free demo class and our coaches will find the right level and batch for your child, from first moves to tournament play.",
      href: "/book-free-demo-class",
      label: "Book a Chess Assessment",
    },
  ],
  faqs: [
    {
      q: "Who won Game 5 of the World Chess Championship 2026?",
      a: "Javokhir Sindarov won Game 5 with the white pieces on 29 November 2026, beating D. Gukesh in 47 moves. It was the first decisive game of the match, and Sindarov leads 3–2.",
    },
    {
      q: "What was Gukesh's mistake in Game 5?",
      a: "On move 31, short of time, Gukesh played 31...Qd2, offering a queen trade. The rook endgame that followed was lost because White's pawn on h6 and active rook won Black's h7 pawn. Keeping the queens on with a quiet move would have kept the position level.",
    },
    {
      q: "What opening did Sindarov play in Game 5?",
      a: "Sindarov opened with 1.Nf3 and set up a King's Indian Attack structure, after guest Anish Giri had made the ceremonial first move 1.e4.",
    },
    {
      q: "What was the result of Game 4?",
      a: "Game 4 on 28 November was a draw, leaving the score at 2–2 before Game 5. Gukesh had White and surprised Sindarov early in the opening, but the challenger held.",
    },
    {
      q: "When is Game 6 of the World Chess Championship 2026?",
      a: "Game 6 is on Monday, 30 November 2026, at 7:30 pm IST (3:00 pm in Geneva). Gukesh plays White, and 1 December is a rest day.",
    },
  ],
};

export default post;

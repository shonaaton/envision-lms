import type { BlogPost } from "@/lib/blog/types";
import { WCC_2026_PLAYERS } from "@/lib/blog/wcc2026";

/**
 * Round 11 review of the 2026 title match: Gukesh's first win.
 *
 * Facts checked on 2026-12-08 against Chess.com's report (Colin McGourty),
 * ChessBase India's report (Devansh Singh) and - added the same day once it was
 * up - FIDE's report (Yannick Pelletier, "Gukesh grinds out his first win in
 * the match"). No source printed the full score, so the post quotes only the
 * moves the reports name. Both diagrams are read off FIDE's own: DG01 after
 * 11...g5 (arrows b3, ...g5); DG02 after 41...Qb7 (arrows Qxb7 and Qe6).
 *
 * Where the sources differ: FIDE's fact sheet calls the opening a King's
 * Indian Attack, Chess.com the Réti; 41...Qb7 took 20 of Gukesh's 30 minutes
 * by FIDE's count, 26 by Chess.com's. The copy gives FIDE's figures. Game
 * length (68 moves) is FIDE's.
 *
 * Photos: FIDE's (Y.E. Nisenbaum and Michal Walusza), resized to WebP / a
 * 1200x630 featured JPEG in public/blog/world-chess-championship-2026-game-11/.
 * The Gukesh and Sindarov close-ups came via ChessBase India before FIDE posted.
 *
 * Headline wording requested by the owner (2026-12-08): "Gukesh defeats
 * Sindarov to revive his title defence".
 */
const GUKESH = "[D. Gukesh](https://ratings.fide.com/profile/46616543)";
const SINDAROV = "[Javokhir Sindarov](https://ratings.fide.com/profile/14205483)";
const IMG = "/blog/world-chess-championship-2026-game-11";
const CREDIT = "Photo: FIDE / Michal Walusza";

const post: BlogPost = {
  slug: "world-chess-championship-2026-game-11",
  title: "Game 11: Gukesh Defeats Sindarov, Revives Defence | Envision",
  h1: "FIDE World Chess Championship Game 11: Gukesh Defeats Sindarov to Revive His Title Defence",
  description:
    "World Chess Championship 2026 Game 11: Gukesh beats Sindarov with Black in a 68-move rook endgame to cut the lead to 6–5. The key moves, 41...Qb7! and what's next.",
  keyword: "world chess championship 2026 game 11",
  keywords: [
    "world chess championship 2026 game 11",
    "gukesh defeats sindarov",
    "gukesh beats sindarov",
    "gukesh sindarov game 11",
    "fide world chess championship game 11",
    "gukesh title defence",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "Gukesh is back in the match. With the black pieces he outplayed Sindarov in a long rook endgame for his first win in Geneva, cutting the challenger's lead to 6–5 with three games left.",
  publishedAt: "2026-12-08",
  updatedAt: "2026-12-08",
  relatedCourses: ["intermediate-chess-course", "semi-pro-chess-course"],
  relatedPosts: [
    "world-chess-championship-2026-game-12",
    "world-chess-championship-2026-game-10",
    "world-chess-championship-2026-game-5",
    "fide-world-chess-championship-2026",
    "world-chess-championship-2026-predictions",
  ],
  priority: 105,
  featuredImage: {
    src: "/blog/world-chess-championship-2026-game-11/featured.jpg",
    width: 1200,
    height: 630,
    alt: "Javokhir Sindarov and D. Gukesh shake hands across the board before Game 11 of the World Chess Championship 2026, with the arbiter standing between them.",
    credit: CREDIT,
  },
  people: WCC_2026_PLAYERS,
  body: [
    {
      type: "p",
      text: `The World Chess Championship 2026 is alive again. In Game 11 on Monday, 7 December, ${GUKESH} beat ${SINDAROV} **with the black pieces**, grinding him down in a long rook endgame until the challenger resigned on **move 68**. It was Gukesh's first win of the match and his first ever classical win against Sindarov. The score is now **6–5** to Sindarov, with three games left.`,
    },
    {
      type: "p",
      text: "Two days earlier the champion had let a winning position slip in our [Game 10 review](/blog/world-chess-championship-2026-game-10). This time he took his chance. This review explains how the game turned, the one move that changed it, why a rook endgame that should have been drawn was lost, and what the match looks like now.",
    },
    {
      type: "callout",
      title: "Game 11 at a glance",
      text: "**White:** Javokhir Sindarov (Uzbekistan). **Black:** D. Gukesh (India). **Date:** Monday, 7 December 2026, Geneva. **Opening:** 1.Nf3, King's Indian Attack. **Result:** Gukesh won with Black in 68 moves. **Match score:** Sindarov 6, Gukesh 5. **Next:** Game 12 on Tuesday, 8 December, 7:30 pm IST, with Gukesh playing White.",
    },
    { type: "h2", id: "opening", text: "The opening: 1.Nf3 again" },
    {
      type: "image",
      src: `${IMG}/game-11-handshake.webp`,
      width: 1200,
      height: 800,
      caption: "Sindarov (left) and Gukesh shake hands before Game 11. Photo: FIDE / Michal Walusza.",
      alt: "Javokhir Sindarov, in a grey suit, and D. Gukesh, in a navy suit, shake hands across the board before the game, with all the pieces on their starting squares. An arbiter in a checked jacket stands between them.",
    },
    {
      type: "image",
      src: `${IMG}/game-11-first-move.webp`,
      width: 1200,
      height: 792,
      caption: "Nicolas Ramseier of the Geneva Center for Neutrality makes the ceremonial first move, 1.Nf3, before Game 11. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "A guest in a dark suit leans over the board to move White's knight while Sindarov, in a grey suit, watches from the left and Gukesh, in a navy suit, looks down at the board on the right. A commentator holding a microphone smiles behind them.",
    },
    {
      type: "p",
      text: "The ceremonial first move, FIDE reported, was made by **Nicolas Ramseier**, president of the Geneva Center for Neutrality and a mathematician, who chose **1.Nf3** as a tribute to Leonhard Euler and his famous 1759 study of the knight's tour. It turned out to be the right guess.",
    },
    {
      type: "p",
      text: "Sindarov returned to **1.Nf3**, the opening he used to win Game 5 (read our [Game 5 review](/blog/world-chess-championship-2026-game-5)), instead of the 1.e4 he had played in most of his White games. Chess.com called it the Réti; FIDE's fact sheet lists a King's Indian Attack. Gukesh avoided a reversed King's Indian and chose a more solid set-up, changing his set-up with **3...c6** instead of the 3...c5 he played in that game. On move 7, Sindarov had the chance to sacrifice a pawn with the sharp **7.e4**, but he said afterwards he did not believe in the attack, and put his queen on **e1** instead.",
    },
    {
      type: "p",
      text: "The pawn structure was symmetrical after about ten moves, and the players moved quickly until **11.b3**. Then Gukesh spent about 15 minutes on **11...g5!?**.",
    },
    {
      type: "diagram",
      fen: "r2qkb1r/pp1n1p2/2p1b2p/4p1p1/4P3/1P3NP1/P1P2PBP/R1B1QRK1 w kq - 0 12",
      highlight: ["g5", "e1"],
      arrows: ["g7g5", "b2b3"],
      caption: "After 11...g5, White to play. Sindarov's queen is on e1, where it went on move 7; Gukesh's g-pawn push gains space rather than starting an attack.",
      alt: "Position after 11.b3 g5, White to move. White: king g1, queen e1, rooks a1 and f1, bishops c1 and g2, knight f3, pawns a2, b3, c2, e4, f2, g3, h2. Black: king e8, queen d8, rooks a8 and h8, bishops e6 and f8, knight d7, pawns a7, b7, c6, e5, f7, g5, h6. Arrows show the black pawn moving from g7 to g5 and the white pawn from b2 to b3.",
    },
    {
      type: "p",
      text: "It looks like the start of a kingside attack, but FIDE explained the real idea: gaining space and preparing to bring the dark-squared bishop round to b6 to exchange it. Chess.com noted it also kept queenside castling open, but after a long think Gukesh castled kingside. Sindarov then allowed his pawns to be doubled, first on the e-file and later the c-file, in return for active pieces, the open d-file and an outpost on d6. After **19.a4** Gukesh needed 30 minutes, a pair of rooks came off on d3, and for a long time it looked like another solid draw for the man in the lead. Had Sindarov kept the position as it was, FIDE wrote, Black would have had no obvious way to make progress.",
    },
    { type: "h2", id: "d5", text: "The turning point: 33.d5!?" },
    {
      type: "p",
      text: "On move 33 Sindarov went for more. He pushed **33.d5!?**, giving up a pawn to create a far-advanced passed pawn that later reached d6, trying to exploit Gukesh's shortage of time. It was an unnecessary risk in a match he was leading, and Sindarov admitted afterwards that it was his mistake. Judit Polgar, commentating for Chess.com, said the game was starting to slip out of his control.",
    },
    {
      type: "p",
      text: "Now it was Sindarov who was short of time. He spent ten of his remaining twelve minutes weighing up rook endings before **39.g4**, which kept the balance and which Chess.com called the best move, and both players reached the time control at move 40. Then came the second decision that cost him. He took 12 minutes over **41.Rh2**; he said afterwards that **41.Qe4!** would have forced an immediate draw.",
    },
    {
      type: "image",
      src: `${IMG}/game-11-middlegame.webp`,
      width: 1200,
      height: 779,
      caption: "Sindarov (left), hand on his head, as Gukesh moves in Game 11. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Javokhir Sindarov, in a grey suit, holds the back of his head as D. Gukesh, in a navy suit, reaches across the board to make a move. Captured pieces stand beside the board, with the Uzbek and Indian flags behind the clock.",
    },
    { type: "h2", id: "qb7", text: "The key move: 41...Qb7!" },
    {
      type: "image",
      src: `${IMG}/game-11-gukesh.webp`,
      width: 1200,
      height: 800,
      caption: "Gukesh at the board in Game 11. Winning with Black kept his title defence alive. Photo: FIDE / Michal Walusza.",
      alt: "D. Gukesh, in a navy suit, holds his head in both hands as he concentrates on the board, with a light blue FIDE flag behind him.",
    },
    {
      type: "p",
      text: "Gukesh spent **20 of his 30 minutes** (FIDE's count; Chess.com put it at 26) and found **41...Qb7!**, offering a queen trade. He said that until he saw the complications in this line he had basically resigned himself to a draw.",
    },
    {
      type: "diagram",
      fen: "8/pq1r2k1/3P1p2/P2Qp1p1/2p3P1/4P3/7R/6K1 w - - 0 42",
      highlight: ["b7", "d5", "d6"],
      arrows: ["d5b7", "d5e6"],
      caption: "After 41...Qb7, White to play. Sindarov traded queens with 42.Qxb7; 42.Qe6! would have held the draw.",
      alt: "Position after 41...Qb7, White to move. White: king g1, queen d5, rook h2, pawns a5, d6, e3, g4. Black: king g7, queen b7, rook d7, pawns a7, c4, e5, f6, g5. Arrows show White's queen taking on b7 and White's queen moving to e6. The two queens and White's passed pawn on d6 are highlighted.",
    },
    {
      type: "p",
      text: "Look at the diagram. Black is a pawn up, but White's passed pawn on **d6** is very strong while the queens stay on. Sindarov took about five minutes and traded with **42.Qxb7?!**. FIDE showed the line he missed: **42.Qe6! Qb1+ 43.Kg2 Rb7 44.d7 Qg1+ 45.Kf3**, and White holds, because taking his rook on h2 would let White force a perpetual check. Chess.com agreed that 42.Qe6! was the move Gukesh feared most.",
    },
    {
      type: "p",
      text: "Instead the game went into a **rook endgame** with Black a pawn up and his king more active. Sindarov judged it a draw, and objectively it was, but he had little time to prove it, and Gukesh, as he had against Ding Liren in 2024, kept setting problems move after move.",
    },
    {
      type: "callout",
      title: "Why the queen trade mattered",
      text: "Trading queens changes the kind of game you are playing. With queens on, Sindarov could have forced a draw by perpetual check after 42.Qe6!. Without them, the position became a long, technical rook endgame where one side has to defend accurately for many moves. Before you trade queens, ask: which kind of position suits me better? Our guide to [chess tactics like forks, pins and skewers](/blog/chess-tactics-forks-pins-skewers) shows how many draws by perpetual check come from active queens.",
    },
    { type: "h2", id: "endgame", text: "The rook endgame: 51.Ke1 and 54.Rc4?" },
    {
      type: "image",
      src: `${IMG}/game-11-sindarov.webp`,
      width: 1200,
      height: 798,
      caption: "Sindarov, hands over his face, during Game 11. Photo: FIDE / Michal Walusza.",
      alt: "Javokhir Sindarov, in a grey suit, covers his face with both hands at the board, with a large FIDE logo on the wall behind him.",
    },
    {
      type: "p",
      text: "Rook endgames are where many World Championship games are decided, because the defending side must be precise for a long time. Sindarov's king went the wrong way with **51.Ke1**, Chess.com noted, and then came the decisive mistake, **54.Rc4?**. FIDE pointed to **54.Ke2** as the move that would have held. After 54.Rc4 there was no way back: Gukesh converted the extra pawn, and Sindarov resigned on **move 68**.",
    },
    {
      type: "p",
      text: "There is a famous saying that all rook endgames are drawn. This game shows the other half of the truth: a drawn rook endgame still has to be defended, and under pressure, with the match on the line, even the world's best players can go wrong. Our [chess rules for beginners](/blog/chess-rules-for-beginners) guide explains how pawn promotion works, the idea at the heart of every rook endgame.",
    },
    { type: "h2", id: "what-they-said", text: "What the players and experts said" },
    {
      type: "ul",
      items: [
        "**Gukesh** told FIDE he was relieved and happy to win his first ever game against Sindarov at such an important moment, even though his own play was not what he wanted. \"I'm happy to finally break him!\" he told Chess.com. Staying alive in the match, he said, mattered more than anything else.",
        "**Sindarov** said his mistake was trying to play on Gukesh's time trouble; he should have kept the position simple. He told FIDE he had mishandled the key moments and must manage the final phase of games better.",
        "**Judit Polgar** and **Arturs Neiksans**, on Chess.com's broadcast, criticised Sindarov's risky decisions, while **Anish Giri** said Gukesh is still a big underdog in the match.",
      ],
    },
    {
      type: "image",
      src: `${IMG}/game-11-press-conference.webp`,
      width: 1200,
      height: 804,
      caption: "A smiling Gukesh at the press conference after Game 11, with moderator Maurice Ashley. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "D. Gukesh, in a navy blazer, smiles behind a microphone at the press conference table next to moderator Maurice Ashley. Name plates read Gukesh D, Reigning World Champion, and Maurice Ashley, Moderator.",
    },
    {
      type: "p",
      text: "Away from the board, the Fan Zone hosted a Fair Play seminar led by Andrew Howie, chairman of FIDE's Fair Play Commission. FIDE explained that spectators leave their phones in lockers and that only camera-only devices are allowed near the stage, precautions that protect every game in the match.",
    },
    { type: "h2", id: "analysis", text: "Our analysis: the title defence is back on" },
    {
      type: "p",
      text: "Before Game 11, Sindarov needed just 1½ points from four games and Gukesh's defence looked close to over. One win changes the picture. With three games left, Sindarov still needs **1½ points** to reach 7½ and become World Champion, but Gukesh now needs **2 points** to force tiebreaks at 7–7, and **2½** to win the match outright. Crucially, Gukesh has **White in two of the three remaining games**, Games 12 and 14.",
    },
    {
      type: "p",
      text: "The win also changes the psychology. Sindarov has been the steadier player for most of the match, but Game 11 showed that when he takes risks with the lead, Gukesh can punish him. Our pre-match view, set out in our [World Chess Championship 2026 predictions](/blog/world-chess-championship-2026-predictions), was that it is **anybody's game**. Sindarov is still the favourite, but the champion has given himself a real chance.",
    },
    { type: "h3", id: "pressure", text: "Our view: within one point, the pressure switches sides" },
    {
      type: "p",
      text: "The most important change after Game 11 is not on the scoreboard but in the players' heads. Two points down, Gukesh had to take risks: he chose sharp, objectively **slightly inferior openings**, like the Tiger Modern in [Game 9](/blog/world-chess-championship-2026-game-9), just to unbalance the game and create winning chances. Now that the lead is only **one point**, he no longer has to go all out from move one. He can play his best, soundest chess and let the match situation do some of the work.",
    },
    {
      type: "p",
      text: "Because now the pressure is on **Sindarov**. For most of the match he could play freely with a comfortable cushion. With a one-point lead and three games left, he knows that a single loss could take the match to tiebreaks. Every decision, especially the choice between playing for a win and settling for a draw, becomes heavier. Game 11 already showed what that pressure can do: a leading player took an unnecessary risk with 33.d5 and later slipped in an endgame he could have held. If Sindarov slips again under that weight, the champion is right back in it. In our view, Gukesh's first win has **totally opened up the match**.",
    },
    {
      type: "callout",
      title: "A lesson in match psychology",
      text: "The score is not the only thing that matters in a match; who feels the pressure matters too. When you are behind by a lot, you must take risks. When the gap closes, you can go back to playing good, solid moves, and the player in front starts to worry about losing what they had. Students feel the same in the last rounds of a tournament: the leader often finds it harder to play freely than the chaser.",
    },
    { type: "h2", id: "lessons", text: "Three lessons for students from Game 11" },
    {
      type: "ol",
      items: [
        "**When you are ahead, keep it simple.** Sindarov led the match and took an unnecessary risk with 33.d5. Leading players should reduce risk, not increase it.",
        "**Look for the move that changes the type of position.** 41...Qb7! offered a queen trade and turned a likely draw into an endgame where only Black could win.",
        "**Endgames are never automatic.** A drawn rook endgame still has to be played well. Practise them, because they decide more games than any opening.",
      ],
    },
    {
      type: "p",
      text: "Envision students can practise endgames like this in our [online chess tournaments for students](/blog/online-chess-tournaments-for-students), where every game goes to the end. Bring your own rook endgames to class: they are the best way to learn this part of chess.",
    },
    { type: "h2", id: "game-12", text: "What's next: Game 12" },
    {
      type: "p",
      text: "Game 12 is on **Tuesday, 8 December**, at **7:30 pm IST** (3:00 pm in Geneva), and **Gukesh has White**. It is also Sindarov's 21st birthday. Games 13 and 14 follow on 10 and 11 December, with tiebreaks, if needed, on 12 December. For the full schedule and tiebreak rules, see our [guide to the FIDE World Chess Championship 2026](/blog/fide-world-chess-championship-2026). Read our [Game 12 review](/blog/world-chess-championship-2026-game-12): Sindarov won it on his birthday to lead 7–5.",
    },
    {
      type: "cta",
      heading: "Want your child to fight back like a champion?",
      text: "Book a free demo class and our coaches will find the right level and batch for your child, from first moves to tournament play.",
      href: "/book-free-demo-class",
      label: "Book a free demo class",
    },
  ],
  faqs: [
    {
      q: "Who won Game 11 of the World Chess Championship 2026?",
      a: "D. Gukesh won Game 11 with the black pieces on 7 December 2026. Javokhir Sindarov resigned in a rook endgame on move 68, after the decisive mistake 54.Rc4. It was Gukesh's first win of the match.",
    },
    {
      q: "What is the score after Game 11?",
      a: "Sindarov leads 6–5 with three games left. Sindarov needs 1½ more points to win the title; Gukesh needs 2 points to force tiebreaks or 2½ to win outright.",
    },
    {
      q: "What was the key move in Game 11?",
      a: "41...Qb7!, found by Gukesh after a long think. It offered a queen trade, and after Sindarov's 42.Qxb7 the game went into a rook endgame that Gukesh went on to win. FIDE showed that 42.Qe6! Qb1+ 43.Kg2 Rb7 44.d7 Qg1+ 45.Kf3 would have held the draw for White.",
    },
    {
      q: "Can Gukesh still win the World Championship?",
      a: "Yes. He has White in Games 12 and 14. With 2 points from the last three games he forces tiebreaks on 12 December, and with 2½ he wins the match outright.",
    },
    {
      q: "When is Game 12 of the World Chess Championship 2026?",
      a: "Game 12 is on Tuesday, 8 December 2026, at 7:30 pm IST (3:00 pm in Geneva). Gukesh plays White.",
    },
  ],
};

export default post;

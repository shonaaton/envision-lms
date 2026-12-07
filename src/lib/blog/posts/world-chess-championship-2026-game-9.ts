import type { BlogPost } from "@/lib/blog/types";
import { FIDE_PHOTO_CREDIT, WCC_2026_PLAYERS } from "@/lib/blog/wcc2026";

/**
 * Round 9 review of the 2026 title match.
 *
 * First written on 2026-12-05 before FIDE had published; rewritten the same
 * day from FIDE's Game 9 report (Yannick Pelletier, "Roller-coaster game ends
 * in a draw"), Chess.com's full report and the ANI report. ChessBase's pages
 * were still 404. No source printed the full score in text, so the post
 * quotes only moves the reports name.
 *
 * All three diagrams are read off FIDE's own diagrams: DG01 Black to play
 * move 13 (arrows ...b4, ...a5); DG02 after 20.Rc1 (arrows ...Kd7, hxg6,
 * ...a4); DG03 White to play move 32 (arrows Qc4, e5, dxe5, Qb6 guarding g6).
 * DG01 confirms ANI's ...h6, ...Nb6, ...Qc7, Ng3 and Rh3.
 *
 * Kept out because the sources disagree or don't support them: the move
 * numbers of h4/g4 (Chess.com 7.h4 8.g4, FIDE 8.h4 9.g4) and ANI's "22
 * minutes on Rh3". Gukesh's clock at move 20 differs (Chess.com 15 minutes
 * for 20 moves, FIDE 20 minutes) - the copy uses neither. Who offered the
 * draw: Chess.com says Sindarov; FIDE says they agreed.
 *
 * Photos are FIDE's (Y.E. Nisenbaum and Michal Walusza) from its Game 9
 * report, resized to WebP in public/blog/world-chess-championship-2026-game-9/.
 */
const GUKESH = "[D. Gukesh](https://ratings.fide.com/profile/46616543)";
const SINDAROV = "[Javokhir Sindarov](https://ratings.fide.com/profile/14205483)";
const IMG = "/blog/world-chess-championship-2026-game-9";

const post: BlogPost = {
  slug: "world-chess-championship-2026-game-9",
  title: "World Chess Championship 2026 Game 9 Review | Envision",
  h1: "World Chess Championship 2026 Game 9: A Roller-Coaster Draw in the Tiger Modern",
  description:
    "Round 9 review of the World Chess Championship 2026: Gukesh's Tiger Modern, his attack, Sindarov's 20.Rc1 and 22.g5, the missed 32.Qc4 and a 41-move draw.",
  keyword: "world chess championship 2026 game 9",
  keywords: [
    "world chess championship 2026 game 9",
    "gukesh sindarov game 9",
    "world chess championship 2026 round 9",
    "tiger modern",
    "gukesh vs sindarov game 9 analysis",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "Gukesh chose the risky Tiger Modern and attacked, Sindarov turned the tables and was winning, then missed 32.Qc4 with four minutes left. The 41-move draw keeps Sindarov ahead 5½–3½.",
  publishedAt: "2026-12-05",
  updatedAt: "2026-12-05",
  relatedCourses: ["intermediate-chess-course", "semi-pro-chess-course"],
  relatedPosts: [
    "world-chess-championship-2026-game-10",
    "world-chess-championship-2026-game-8",
    "world-chess-championship-2026-game-7",
    "fide-world-chess-championship-2026",
    "chess-opening-principles-for-beginners",
  ],
  priority: 103,
  featuredImage: {
    src: "/blog/world-chess-championship-2026-game-9/featured.jpg",
    width: 1200,
    height: 630,
    alt: "Javokhir Sindarov and D. Gukesh shake hands across the board in Game 9 of the World Chess Championship 2026.",
    credit: FIDE_PHOTO_CREDIT,
  },
  people: WCC_2026_PLAYERS,
  body: [
    {
      type: "p",
      text: `FIDE called Game 9 the most exciting game of the match so far, and it is hard to disagree. Needing wins, ${GUKESH} chose the risky **Tiger Modern** with Black and built a strong attack. ${SINDAROV} defended, turned the tables and was winning, then missed the decisive **32.Qc4** with four minutes on his clock. After **41 moves** the game was drawn, and Sindarov still leads **5½–3½** with five games left.`,
    },
    {
      type: "p",
      text: "This review follows the game through three diagrams taken from FIDE's report: Gukesh's attack, the turning point on move 20, and the chance Sindarov missed on move 32. For the game before, read our [Game 8 review](/blog/world-chess-championship-2026-game-8); for Gukesh's last game with Black, see the [Game 7 review](/blog/world-chess-championship-2026-game-7).",
    },
    {
      type: "callout",
      title: "Game 9 at a glance",
      text: "**White:** Javokhir Sindarov (Uzbekistan). **Black:** D. Gukesh (India). **Date:** Friday, 4 December 2026, Geneva. **Opening:** Modern Defence (Tiger Modern). **Result:** draw, 41 moves. **Match score:** Sindarov 5½, Gukesh 3½. **Next:** rest day on 5 December, then Game 10 on Sunday, 6 December, 7:30 pm IST, with Gukesh playing White.",
    },
    {
      type: "image",
      src: `${IMG}/game-9-handshake.webp`,
      width: 1200,
      height: 766,
      caption: "Sindarov (left) and Gukesh shake hands across the board in Game 9. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Sindarov, in a navy suit, reaches across the board to shake hands with Gukesh, who sits on the right in a navy jacket. Captured pieces stand beside the board, and the Uzbek and Indian flags are behind the clock.",
    },
    { type: "h2", id: "opening", text: "The opening: the Tiger Modern" },
    {
      type: "image",
      src: `${IMG}/game-9-first-move.webp`,
      width: 1200,
      height: 787,
      caption: "A guest makes the ceremonial first move before Game 9. FIDE's report names Cedric Decrue of Salesforce Switzerland and Martin Kallen of UEFA Events as the guests. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "A man in glasses and a dark suit leans over the board to move a piece while Gukesh, seated on the right, waits with his arms folded. Sindarov sits on the left, and another guest in a blue suit stands behind the table smiling.",
    },
    {
      type: "p",
      text: "After **1.e4**, Gukesh played **1...g6**, the **Modern Defence**, in a version known as the **Tiger Modern**: early ...g6, ...Bg7, ...d6, ...a6 and ...b5. Chess.com noted it had never been played in a World Championship match before, and FIDE called the set-up rarely seen in classical chess at the top level. It is a risky choice. Black lets White take the centre and plans to hit back later, which is exactly what a player who needs to win wants: an unbalanced position.",
    },
    {
      type: "p",
      text: "Sindarov answered aggressively, pushing his h- and g-pawns up the board (the reports give slightly different move numbers), and put a rook on h3 with **11.Rh3!?**, a move Robert Hess on Chess.com's broadcast called a ridiculous find. Gukesh spent **26 minutes** on his knight move to f6 on move 10, the first really long think of the game, FIDE reported. Commentator Arturs Neiksans judged the opening a complete success for Black.",
    },
    { type: "h2", id: "attack", text: "Gukesh attacks: 13...b4!" },
    {
      type: "diagram",
      fen: "r3k2r/1bq1ppb1/pn1p1npp/1pp5/3PP1PP/P1N1BPNR/1PPQ4/2KR1B2 b kq - 1 13",
      highlight: ["c1", "b5", "a6"],
      arrows: ["b5b4", "a6a5"],
      caption: "Black to play move 13, after Sindarov castled queenside. Gukesh's queenside pawns are ready to roll towards White's king on c1.",
      alt: "Position with Black to move on move 13. White: king c1, queen d2, rooks d1 and h3, bishops e3 and f1, knights c3 and g3, pawns a3, b2, c2, d4, e4, f3, g4, h4. Black: king e8, queen c7, rooks a8 and h8, bishops b7 and g7, knights b6 and f6, pawns a6, b5, c5, d6, e7, f7, g6, h6. Arrows show the pawn from b5 to b4 and the pawn from a6 to a5.",
    },
    {
      type: "p",
      text: "On move 13 Sindarov castled **queenside**, and the diagram shows why that was dangerous. Black's pawns on a6, b5 and c5 are lined up against White's king on c1, with a knight on b6 and a bishop on b7 behind them. Gukesh struck at once with **13...b4**, and Sindarov said afterwards that this was when he started to worry. After **14.axb4 cxb4 15.Na2!** White held on, and then hit back on the other wing with **16.h5!**, which FIDE called his only chance for active play. Gukesh answered **16...Ba6**, aiming to trade the light-squared bishops and bring a knight to c4.",
    },
    {
      type: "p",
      text: "On move 19 Sindarov played **19.Kb1**, avoiding 19.hxg6, which he said would run into an \"insane\" reply, 19...b3!. FIDE thought this was perhaps the first big turning point: the engines show that Black could now have played 19...Nxe3 20.Qxe3 g5! with a very promising position. Gukesh said such moves were simply inhuman, the kind you either see or you don't.",
    },
    {
      type: "callout",
      title: "Opposite-side castling means a race",
      text: "When the kings castle on different wings, both players can throw their pawns at the enemy king without weakening their own. The game becomes a race, and the player whose attack arrives first usually wins. That is why every tempo mattered so much on moves 13 to 20.",
    },
    { type: "h2", id: "turn", text: "The turning point: 20.Rc1! and 20...Kd7" },
    {
      type: "image",
      src: `${IMG}/game-9-middlegame.webp`,
      width: 1200,
      height: 769,
      caption: "Sindarov (left) and Gukesh in the middlegame of Game 9. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Sindarov, in a navy suit, studies the board on the left, while Gukesh, on the right, raises one hand as he thinks. Several captured pieces stand beside the board, and the Uzbek and Indian flags are behind the clock.",
    },
    {
      type: "diagram",
      fen: "4k2r/2q1ppb1/r2p1npp/7P/ppnPP1P1/3QBPNR/NPP5/1KR5 b - - 0 20",
      highlight: ["c1", "e8", "h5"],
      arrows: ["e8d7", "h5g6"],
      caption: "After 20.Rc1!, Black to play. Gukesh chose 20...Kd7!?, and after White's 21.hxg6 the game swung towards Sindarov.",
      alt: "Position after 20.Rc1, Black to move. White: king b1, queen d3, rooks c1 and h3, bishop e3, knights a2 and g3, pawns b2, c2, d4, e4, f3, g4, h5. Black: king e8, queen c7, rooks a6 and h8, bishop g7, knights c4 and f6, pawns a4, b4, d6, e7, f7, g6, h6. Arrows show the king from e8 to d7 and White's pawn from h5 taking on g6.",
    },
    {
      type: "p",
      text: "After 19...a4, Sindarov found **20.Rc1!**, a quiet but strong defensive move that protects the c2 pawn and covers the c-file in front of his king. Both FIDE and Chess.com praised it. Gukesh then played **20...Kd7!?**, walking his king to the queenside. FIDE called the move objectively sound but based on a flawed idea; Chess.com said the position swung in Sindarov's favour from here.",
    },
    {
      type: "p",
      text: "The real problem came a move later. After **21.hxg6**, Gukesh recaptured **21...fxg6?!**, and FIDE showed that **21...Rc8!** would have kept the game wide open. Sindarov followed with **22.g5!**, the rooks on the h-file were traded, and Chess.com reported that the engine evaluation climbed above **+3** for White. Sindarov said Black's attack was completely dead. Gukesh admitted he thought he was losing, and decided it was time for tricks.",
    },
    { type: "h2", id: "missed", text: "The missed win: 32.e5? instead of 32.Qc4!" },
    {
      type: "p",
      text: "Sindarov was now short of time, and he did not take the b4 pawn when he could. Chess.com marked **24.Nf1** and **25.Bd2** as imprecise; Sindarov said he never believed taking on b4 with the knight was good. On move 26 he spent **13 of his remaining 20 minutes** before playing **26.Bxb4**, expecting an equal endgame, FIDE reported. Gukesh refused the quiet line with **26...Ra8** and later took on d2 with his knight, leaving his own king exposed in the centre with the queens still on.",
    },
    {
      type: "diagram",
      fen: "r6b/3k4/1q1p2p1/6Bn/1P1pP3/p1PQ1P2/N7/1KR5 w - - 0 32",
      highlight: ["d3", "e4", "g6"],
      arrows: ["d3c4", "e4e5", "d6e5", "b6g6"],
      caption: "White to play move 32. 32.Qc4! was very strong; Sindarov played 32.e5?, and after 32...dxe5 Black's queen on b6 still guards g6.",
      alt: "Position with White to move on move 32. White: king b1, queen d3, rook c1, bishop g5, knight a2, pawns b4, c3, e4, f3. Black: king d7, queen b6, rook a8, bishop h8, knight h5, pawns a3, d4, d6, g6. Arrows show the queen from d3 to c4, the pawn from e4 to e5, Black's pawn from d6 taking on e5, and Black's queen on b6 guarding g6 along the sixth rank.",
    },
    {
      type: "p",
      text: "Here is the moment that may decide how this match is remembered. Sindarov had **four minutes for eight moves**, according to Chess.com. He played **32.e5?**, hoping to open lines to the black king and win the g6 pawn, but overlooked that after **32...dxe5** Black's queen on b6 still protects g6 along the sixth rank. The pawn was simply lost. Both FIDE and Chess.com pointed to **32.Qc4!** instead, threatening the black king directly; Gukesh himself showed the line 32.Qc4 Rf8 33.cxd4 Bxd4 34.Nc3!, after which Black has no counterplay. FIDE said the move might have virtually decided the match.",
    },
    {
      type: "p",
      text: "After **33.Qc4**, a move too late, Gukesh found the only move to hold: **33...Qe6!**, offering a queen trade into an ending he could defend, even though he had avoided trading queens for the previous 20 moves. On **move 41**, with both players past the time control, the game was drawn; Chess.com reported that Sindarov offered it.",
    },
    {
      type: "callout",
      title: "The lesson of 32.e5",
      text: "Before you play a pawn break to win something, check every defender, including the long-range ones. Sindarov saw that 32.e5 opened lines, but missed that Black's queen on b6 was still guarding g6 from the other side of the board. Queens and rooks defend along whole ranks and files, so they are easy to overlook in time trouble.",
    },
    { type: "h2", id: "what-they-said", text: "What the players said" },
    {
      type: "ul",
      items: [
        "**Sindarov** said he was unhappy not to have found the winning move but glad not to lose. He called his play a series of mistakes, said he has to work on himself, and suggested that entering such a sharp position may have been his first mistake. He said Gukesh played very fast in the scramble and that with more time he would have found the defence.",
        "**Gukesh** said he had created good attacking chances in the first half and was relieved to avoid another defeat. \"I was burning a lot of bridges and happy not to lose!\" he told Chess.com, adding that he was a little sad to trade queens at the end and that having fun is part of his plan in Geneva.",
      ],
    },
    { type: "h2", id: "analysis", text: "Our analysis: Gukesh is fighting, Sindarov is surviving" },
    {
      type: "p",
      text: "Game 9 showed how both players are approaching the end of the match. Gukesh, two points behind, is choosing sharp, risky openings with Black, as in Game 7, and getting real attacking chances. Sindarov, ahead, does not need to win, and every draw takes him half a point closer to the title, but this time he came within one move of putting the match out of reach.",
    },
    {
      type: "p",
      text: "With five games left, Sindarov needs **2 more points** to reach 7½. Gukesh needs at least two wins to level the score, and he has White in Games 10, 12 and 14. Our pre-match view, set out in our [World Chess Championship 2026 predictions](/blog/world-chess-championship-2026-predictions), was that it is **anybody's game**. Sindarov is a big favourite, but if Gukesh keeps getting positions like this one, the match is not over.",
    },
    { type: "h2", id: "lessons", text: "Three lessons for students from Game 9" },
    {
      type: "ol",
      items: [
        "**Opposite-side castling is a race.** Count your attacking moves and your opponent's. A quiet defensive move like 20.Rc1 can be worth more than another attacking one.",
        "**Check long-range defenders.** 32.e5 failed because a queen on the other side of the board was guarding the target.",
        "**Keep fighting in bad positions.** Gukesh was objectively lost after 22.g5, set problems, and saved the game. Many games are decided by the last mistake, not the first.",
      ],
    },
    {
      type: "p",
      text: "Students who want to try the Modern Defence can start with our guide to [chess opening principles](/blog/chess-opening-principles-for-beginners), and test their nerves in our [online chess tournaments for students](/blog/online-chess-tournaments-for-students). The 32nd-move position makes a great puzzle for your next class.",
    },
    { type: "h2", id: "game-10", text: "What's next: Game 10" },
    {
      type: "p",
      text: "Saturday, 5 December is a rest day. Game 10 is on **Sunday, 6 December**, at **7:30 pm IST** (3:00 pm in Geneva), and **Gukesh has White**. Games 11 and 12 follow on Monday and Tuesday. For the full schedule, see our [guide to the FIDE World Chess Championship 2026](/blog/fide-world-chess-championship-2026). Read our [Game 10 review](/blog/world-chess-championship-2026-game-10) for how it went.",
    },
    {
      type: "cta",
      heading: "Want your child to play fighting chess like this?",
      text: "Book a free demo class and our coaches will find the right level and batch for your child, from first moves to tournament play.",
      href: "/book-free-demo-class",
      label: "Book a free demo class",
    },
  ],
  faqs: [
    {
      q: "What was the result of Game 9 of the World Chess Championship 2026?",
      a: "Game 9 between Javokhir Sindarov (White) and D. Gukesh (Black) on 4 December 2026 was drawn after 41 moves. Sindarov leads the match 5½–3½.",
    },
    {
      q: "What opening did Gukesh play in Game 9?",
      a: "The Modern Defence in its Tiger Modern form: 1.e4 g6 with early ...Bg7, ...d6, ...a6 and ...b5. It had never been played in a World Championship match before.",
    },
    {
      q: "Did Sindarov miss a win in Game 9?",
      a: "Yes. With four minutes for eight moves, he played 32.e5 instead of 32.Qc4, which FIDE said might have virtually decided the match. After 32.e5 dxe5, Black's queen still guarded g6 and Gukesh held the draw.",
    },
    {
      q: "How many points does Sindarov need to win the World Championship?",
      a: "After Game 9 Sindarov has 5½ points and needs 7½, so 2 more points from the last five games.",
    },
    {
      q: "When is Game 10 of the World Chess Championship 2026?",
      a: "Game 10 is on Sunday, 6 December 2026, at 7:30 pm IST (3:00 pm in Geneva), after the rest day on 5 December. Gukesh plays White.",
    },
  ],
};

export default post;

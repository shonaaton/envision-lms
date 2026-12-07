import type { BlogPost } from "@/lib/blog/types";
import { FIDE_PHOTO_CREDIT, WCC_2026_PLAYERS } from "@/lib/blog/wcc2026";

/**
 * Round 7 review of the 2026 title match.
 *
 * Facts checked on 2026-12-03 against FIDE's Game 7 report (Yannick
 * Pelletier), Chess.com's report and ChessBase India's report (Devansh Singh).
 * No source printed the full score in text, so the post quotes only moves the
 * reports name. Both diagrams are read off FIDE's own diagrams (DG01: after
 * 18.f4, arrows ...f5 and the knights heading for e5; DG02: after 27.dxc5,
 * arrows ...Rd5 and the 27.c3 alternative).
 *
 * Early search summaries said Gukesh "won a pawn" and "played the French as
 * White"; none of the three reports supports either. Gukesh had Black; the
 * passed pawn was White's e-pawn and the runner was Black's f-pawn. The exact
 * move of Sindarov's bishop sacrifice is not given, so the copy doesn't name
 * one. "First draw of the match without a repetition" is ChessBase India's.
 *
 * Photos are FIDE's (Y.E. Nisenbaum and Michal Walusza) from its Game 7
 * report, resized to WebP in public/blog/world-chess-championship-2026-game-7/.
 */
const GUKESH = "[D. Gukesh](https://ratings.fide.com/profile/46616543)";
const SINDAROV = "[Javokhir Sindarov](https://ratings.fide.com/profile/14205483)";
const IMG = "/blog/world-chess-championship-2026-game-7";

const post: BlogPost = {
  slug: "world-chess-championship-2026-game-7",
  title: "World Chess Championship 2026 Game 7 Review | Envision",
  h1: "World Chess Championship 2026 Game 7: Gukesh Presses, Sindarov Holds",
  description:
    "Round 7 review of the World Chess Championship 2026: Gukesh's French with Black, the 18...f5 and 27...Rd5 moments, Sindarov's defence and a 48-move draw.",
  keyword: "world chess championship 2026 game 7",
  keywords: [
    "world chess championship 2026 game 7",
    "gukesh sindarov game 7",
    "world chess championship 2026 round 7",
    "french defence exchange variation",
    "gukesh vs sindarov game 7 analysis",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "After two losses, Gukesh bounced back with Black, chose a sharp French Defence and pressed for most of the game. Sindarov defended without a mistake, and the 48-move draw leaves him ahead 4½–2½.",
  publishedAt: "2026-12-03",
  updatedAt: "2026-12-03",
  relatedCourses: ["intermediate-chess-course", "semi-pro-chess-course"],
  relatedPosts: [
    "world-chess-championship-2026-game-8",
    "world-chess-championship-2026-game-6",
    "world-chess-championship-2026-game-5",
    "fide-world-chess-championship-2026",
    "chess-opening-principles-for-beginners",
  ],
  priority: 101,
  featuredImage: {
    src: "/blog/world-chess-championship-2026-game-7/featured.jpg",
    width: 1200,
    height: 630,
    alt: "Javokhir Sindarov reaches across the board towards D. Gukesh in Game 7 of the World Chess Championship 2026.",
    credit: FIDE_PHOTO_CREDIT,
  },
  people: WCC_2026_PLAYERS,
  body: [
    {
      type: "p",
      text: `After losing Games 5 and 6, ${GUKESH} needed to show he was still in the fight, and in Game 7 he did. With the black pieces he chose a sharp **French Defence**, pressed ${SINDAROV} for most of the afternoon, and had the challenger short of time before move 40. But Sindarov defended accurately and the game was drawn after **48 moves**. The match score is **4½–2½** to Sindarov, with seven games left.`,
    },
    {
      type: "p",
      text: "This review explains Gukesh's opening choice, the two key positions in diagrams, how Sindarov held under clock pressure, and the end of the game, where a bishop was given up for pawns. For the games before, read our [Game 6 review](/blog/world-chess-championship-2026-game-6) and [Game 5 review](/blog/world-chess-championship-2026-game-5).",
    },
    {
      type: "callout",
      title: "Game 7 at a glance",
      text: "**White:** Javokhir Sindarov (Uzbekistan). **Black:** D. Gukesh (India). **Date:** Wednesday, 2 December 2026, Geneva. **Opening:** French Defence, Exchange Variation. **Result:** draw, 48 moves. **Match score:** Sindarov 4½, Gukesh 2½. **Next:** Game 8 on Thursday, 3 December, 7:30 pm IST, with Gukesh playing White.",
    },
    {
      type: "image",
      src: `${IMG}/game-7-at-the-board.webp`,
      width: 1200,
      height: 764,
      caption: "Sindarov (left) reaches across the board to Gukesh during Game 7. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Seen from above, Sindarov in a navy suit stretches his hand across the board towards the clock, while Gukesh, also in navy, sits on the right holding a pen. The Uzbek and Indian flags stand at the end of the table.",
    },
    { type: "h2", id: "first-move", text: "Before the game: a visit from the sponsor" },
    {
      type: "image",
      src: `${IMG}/game-7-first-move.webp`,
      width: 1200,
      height: 800,
      caption: "The ceremonial first move, 1.e4, for Sindarov before Game 7, made by a guest from title sponsor Salesforce. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "A man in a dark jacket stands between the players and moves White's e-pawn forward. Sindarov sits on the left watching, and Gukesh sits on the right with his arms folded.",
    },
    {
      type: "p",
      text: "The ceremonial first move was made by **Adam Forrest**, a senior vice president at Salesforce, the match's title sponsor, according to FIDE. He played 1.e4 for Sindarov, and the challenger kept it.",
    },
    { type: "h2", id: "opening", text: "The opening: a sharp take on the French" },
    {
      type: "p",
      text: "Gukesh answered with **1...e6**, the **French Defence**, an opening he used before he became champion. Sindarov chose the **Exchange Variation** with **3.exd5**, which usually leads to calm, symmetrical positions. According to Chess.com, there had been only one Exchange French in a World Championship match before: Gukesh against Ding Liren in Game 5 of 2024, also drawn.",
    },
    {
      type: "p",
      text: "But Gukesh did not play for a quiet game. He went for the sideline **4...Nc6** and **5...Nge7!?**, followed by ...Ng6, and after a trade of bishops on f5 both players castled queenside. Sindarov admitted afterwards that he was surprised by the choice, and ChessBase India noted he spent about 20 minutes on his seventh move alone. Gukesh also turned down Sindarov's offer to trade queens with 13.Qd3, keeping the pieces on to play for a win.",
    },
    {
      type: "callout",
      title: "A quiet opening can still be sharp",
      text: "The Exchange French is famous for being drawish, because the pawn structure is symmetrical. Gukesh showed that the position only becomes dull if both players let it. Developing the knight to e7 and then g6, and keeping the queens on, gave Black chances to play for more. Our guide to [chess opening principles](/blog/chess-opening-principles-for-beginners) explains why development and king safety come first even when you want to attack.",
    },
    { type: "h2", id: "middlegame", text: "The middlegame: 18.f4 f5!" },
    {
      type: "diagram",
      fen: "2kr1n1r/pppqbpp1/2n5/3p4/3P1PNp/P1NQB2P/1PP3P1/1K2R2R b - - 0 18",
      highlight: ["f4", "f7", "e5"],
      arrows: ["f7f5", "c6e5", "g4e5"],
      caption: "After 18.f4, Black to play. Gukesh answered 18...f5!, stopping White's f-pawn and fixing the e5 square that both knights were heading for.",
      alt: "Position after 18.f4, Black to move. White: king b1, queen d3, rooks e1 and h1, bishop e3, knights c3 and g4, pawns a3, b2, c2, d4, f4, g2, h3. Black: king c8, queen d7, rooks d8 and h8, bishop e7, knights c6 and f8, pawns a7, b7, c7, d5, f7, g7, h4. Arrows show the pawn from f7 to f5 and both knights, from c6 and g4, aiming at e5.",
    },
    {
      type: "p",
      text: "Gukesh first played **15...Bf6**, hoping to bring his knight around to a better square. Sindarov answered with the clever **16.Nh2!** and **17.Ng4**, attacking the bishop and gaining time, and then pushed **18.f4**. Gukesh replied with **18...f5!**. Now White's f-pawn cannot advance, the e5 square is fixed, and both sides' knights look at it.",
    },
    {
      type: "p",
      text: "The knights were later exchanged on e5, and FIDE's report explains the result: White got a **passed e-pawn**, while Gukesh planned to stop it with his knight on f8. This is a typical middlegame decision. A passed pawn is strong, but if the defender can put a piece directly in front of it (a **blockade**), it can be held. Sindarov later played **22.Reg1**, the same rook moving for the third time, and Gukesh's queen went active with **22...Qc4**.",
    },
    { type: "h2", id: "rd5", text: "The critical moment: 26...c5! and 27...Rd5!" },
    {
      type: "diagram",
      fen: "2kr1n2/pp2b3/6p1/2P1Pp2/2p4r/P3B1RP/1PP1N3/1K3R2 b - - 0 27",
      highlight: ["c5", "e5", "d8"],
      arrows: ["d8d5", "c2c3"],
      caption: "After 27.dxc5, Black to play. Gukesh's 27...Rd5! wins back the pawn with an active rook. FIDE thought 27.c3 would have been the safer choice for White.",
      alt: "Position after 27.dxc5, Black to move. White: king b1, rooks f1 and g3, bishop e3, knight e2, pawns a3, b2, c2, c5, e5, h3. Black: king c8, rooks d8 and h4, bishop e7, knight f8, pawns a7, b7, c4, f5, g6. Arrows show the rook from d8 to d5 and, as White's alternative, the pawn from c2 to c3.",
    },
    {
      type: "p",
      text: "This was the moment Gukesh came closest. He struck with **26...c5!**, and Sindarov took with **27.dxc5**, spending 19 of his remaining 33 minutes on the decision, FIDE reported. FIDE called the capture questionable and suggested **27.c3** as more solid. After **27...Rd5!**, Black's rook was ready to win back the c5 pawn while staying in the centre, and Sindarov was the one under pressure, both on the board and on the clock.",
    },
    {
      type: "p",
      text: "Sindarov's answer was to push his passed pawn with **28.e6 Re5**, turning the game into a race. Commentators on Chess.com laughed at a computer suggestion, **29.Nc3 a6 30.Ka2**, because it looked so slow, but the players soon followed it on the board.",
    },
    { type: "h2", id: "time-trouble", text: "Two minutes left: Sindarov's defence" },
    {
      type: "image",
      src: `${IMG}/game-7-after-the-game.webp`,
      width: 1200,
      height: 784,
      caption: "Sindarov (left) and Gukesh talk across the board in Game 7. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Sindarov, on the left, and Gukesh, on the right, lean towards each other and talk across the board, which still has pieces on it. Gukesh gestures with his hand, and the Uzbek and Indian flags stand behind the clock.",
    },
    {
      type: "p",
      text: "Before the time control at move 40, Sindarov's clock ran very low. According to Chess.com, he had about **two minutes** left when he found **35.Rg8+ Bf8 36.Rg2!**, while Gukesh had around ten. Black's f-pawn now started running with **36...f4**, and after **37.Nf6+ Kf7 38.Nd7** White's pieces were working again. Both players made it to move 40 and received an extra 30 minutes.",
    },
    {
      type: "p",
      text: "After **40.Rg4 f3 41.Rdd4**, Gukesh said he realised his real chances had gone. In the final phase Sindarov gave up his bishop to eliminate most of Black's pawns. Gukesh ended with an extra knight but not enough pawns to win, and in the final position White could answer with b4 and hold easily. The players **agreed a draw on move 48**. ChessBase India noted it was the first draw of the match that did not come from a repetition.",
    },
    {
      type: "callout",
      title: "Why an extra knight is not always enough",
      text: "A knight alone cannot checkmate a king. To win with an extra minor piece you usually need pawns left to promote. That is why Sindarov was happy to give up his bishop for Black's pawns: with the pawns gone, the extra knight was harmless. Trading pieces for pawns is a common way to save a worse endgame.",
    },
    { type: "h2", id: "what-they-said", text: "What the players and experts said" },
    {
      type: "ul",
      items: [
        "**Gukesh** told FIDE's interviewer that he created a lot of chances but nothing very concrete. At one point, he said, the position felt almost like zugzwang, but there was no clear win.",
        "**Sindarov** said he would not play for a draw in every remaining game, and would judge each position on its merits. He admitted he had been surprised in the opening.",
        "**Peter Leko**, on FIDE's broadcast, said the game showed some weakness from Sindarov and that there was still something for Gukesh to play for. **Arturs Neiksans**, on Chess.com's broadcast, noted that Sindarov had not made a single mistake. Chess.com called it, objectively, a near-perfect game from the challenger.",
      ],
    },
    { type: "h2", id: "analysis", text: "Our analysis: Gukesh is back in the fight" },
    {
      type: "p",
      text: "A draw keeps Sindarov two points ahead, so on the scoreboard Game 7 changed little. But the way it was drawn matters. After two painful losses, Gukesh came out with Black, chose a fighting opening, refused to trade queens, and was the one pressing for most of the game. That is exactly the mood a player needs before his White games, starting with Game 8 the very next day.",
    },
    {
      type: "p",
      text: "Sindarov, for his part, showed again that he defends very well under pressure, just as he did in Game 4. With seven games left he needs 3 more points to reach 7½, while Gukesh needs to win at least two games to catch up. Our pre-match view, set out in our [World Chess Championship 2026 predictions](/blog/world-chess-championship-2026-predictions), was that it is **anybody's game**. Sindarov is now the clear favourite, but Gukesh has White in four of the last seven games, starting with Game 8.",
    },
    { type: "h2", id: "lessons", text: "Three lessons for students from Game 7" },
    {
      type: "ol",
      items: [
        "**Play for a win even in a quiet opening.** Gukesh turned the drawish Exchange French into a real fight by keeping the pieces on and turning down a queen trade.",
        "**Blockade passed pawns.** When your opponent has a passed pawn, put a piece directly in front of it, as Gukesh planned with his knight on f8.",
        "**Pawns decide endgames.** An extra knight with no pawns cannot win. When you are losing material, trading your pieces for your opponent's last pawns can save the game.",
      ],
    },
    {
      type: "p",
      text: "Envision students can practise these endgame ideas in our [online chess tournaments for students](/blog/online-chess-tournaments-for-students). And if you want to see Gukesh's previous game with the French, look up his Game 5 against Ding Liren in 2024: comparing the two is a great exercise for your next class.",
    },
    { type: "h2", id: "game-8", text: "What's next: Game 8" },
    {
      type: "p",
      text: "Game 8 is on **Thursday, 3 December**, at **7:30 pm IST** (3:00 pm in Geneva), and **Gukesh has White**. Game 9 follows on Friday, then a rest day on 5 December. For the full schedule, see our [guide to the FIDE World Chess Championship 2026](/blog/fide-world-chess-championship-2026). Read our [Game 8 review](/blog/world-chess-championship-2026-game-8) to see how Gukesh's White game went.",
    },
    {
      type: "cta",
      heading: "Want your child to learn openings and endgames like these?",
      text: "Book a free demo class and our coaches will find the right level and batch for your child, from first moves to tournament play.",
      href: "/book-free-demo-class",
      label: "Book a free demo class",
    },
  ],
  faqs: [
    {
      q: "What was the result of Game 7 of the World Chess Championship 2026?",
      a: "Game 7 between Javokhir Sindarov (White) and D. Gukesh (Black) on 2 December 2026 was drawn by agreement after 48 moves. Sindarov leads the match 4½–2½.",
    },
    {
      q: "What opening was played in Game 7?",
      a: "The French Defence, Exchange Variation. After 3.exd5, Gukesh chose the sharp sideline 4...Nc6 and 5...Nge7 and kept the queens on to play for a win.",
    },
    {
      q: "Did Gukesh have winning chances in Game 7?",
      a: "Gukesh pressed for most of the game, especially after 26...c5 and 27...Rd5, and Sindarov was short of time before move 40. But the reports agree Sindarov defended accurately, and Chess.com said Black never had a clear objective advantage.",
    },
    {
      q: "Why was the game drawn when Gukesh had an extra knight?",
      a: "Sindarov gave up his bishop to remove most of Black's pawns. A knight on its own cannot force checkmate, so without enough pawns to promote, the extra piece could not win.",
    },
    {
      q: "When is Game 8 of the World Chess Championship 2026?",
      a: "Game 8 is on Thursday, 3 December 2026, at 7:30 pm IST (3:00 pm in Geneva). Gukesh plays White.",
    },
  ],
};

export default post;

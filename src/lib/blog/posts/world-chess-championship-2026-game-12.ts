import type { BlogPost } from "@/lib/blog/types";
import { FIDE_PHOTO_CREDIT, WCC_2026_PLAYERS } from "@/lib/blog/wcc2026";

/**
 * Round 12 review of the 2026 title match: Sindarov's birthday win.
 *
 * Facts checked on 2026-12-09 against FIDE's Game 12 report (Yannick
 * Pelletier, "Sindarov scores crucial birthday victory"), Chess.com's report
 * and ChessBase India's report. No source printed the full score in text, so
 * the post quotes only the moves the reports name. All three diagrams are read
 * off FIDE's own: DG01 after 22...Bd7, White to play (arrows Rg1, g5); DG02
 * after 26...Be5; DG03 the final queen sacrifice on e2.
 *
 * ChessBase India's printed move order ("6.dxc3", "7.Be3") contradicts FIDE and
 * Chess.com and is left out. Chess.com says the bishop went to f4, FIDE that it
 * went round to c6 - FIDE's diagrams show both, at different moments. The
 * exact 32nd moves are not spelled out by any source, so the copy describes the
 * finish (queen sacrifice on e2, resignation on move 33) without them.
 *
 * Photos are FIDE's (Y.E. Nisenbaum and Michal Walusza), resized to WebP / a
 * 1200x630 featured JPEG in public/blog/world-chess-championship-2026-game-12/.
 */
const GUKESH = "[D. Gukesh](https://ratings.fide.com/profile/46616543)";
const SINDAROV = "[Javokhir Sindarov](https://ratings.fide.com/profile/14205483)";
const IMG = "/blog/world-chess-championship-2026-game-12";

const post: BlogPost = {
  slug: "world-chess-championship-2026-game-12",
  title: "Game 12: Sindarov Wins on His Birthday, Leads 7–5 | Envision",
  h1: "FIDE World Chess Championship Game 12: Sindarov Wins on His 21st Birthday, One Draw From the Title",
  description:
    "World Chess Championship 2026 Game 12: Sindarov beats Gukesh with Black on his 21st birthday to lead 7–5. How 18.f3 and the king walk lost it, and what's next.",
  keyword: "world chess championship 2026 game 12",
  keywords: [
    "world chess championship 2026 game 12",
    "sindarov beats gukesh",
    "sindarov birthday win",
    "gukesh sindarov game 12",
    "fide world chess championship game 12",
    "petroff defence",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "On his 21st birthday, Sindarov beat Gukesh with the black pieces in 33 moves to lead 7–5. He now needs just one draw from the last two games to become World Champion.",
  publishedAt: "2026-12-09",
  updatedAt: "2026-12-09",
  relatedCourses: ["intermediate-chess-course", "semi-pro-chess-course"],
  relatedPosts: [
    "new-world-chess-champion-javokhir-sindarov",
    "world-chess-championship-2026-game-11",
    "world-chess-championship-2026-game-10",
    "fide-world-chess-championship-2026",
    "world-chess-championship-2026-predictions",
  ],
  priority: 106,
  featuredImage: {
    src: "/blog/world-chess-championship-2026-game-12/featured.jpg",
    width: 1200,
    height: 630,
    alt: "D. Gukesh, hand on his head, and Javokhir Sindarov, fingers at his lips, at the board in Game 12 of the World Chess Championship 2026.",
    credit: FIDE_PHOTO_CREDIT,
  },
  people: WCC_2026_PLAYERS,
  body: [
    {
      type: "p",
      text: `${SINDAROV} could hardly have asked for a better 21st birthday. In Game 12 on Tuesday, 8 December, he beat ${GUKESH} **with the black pieces** in just **33 moves**, finishing with a queen sacrifice, and now leads the match **7–5**. With two games left, the challenger needs only **one draw** to become World Champion, and Gukesh must win both remaining games just to force tiebreaks.`,
    },
    {
      type: "p",
      text: "A day after Gukesh's fighting win in our [Game 11 review](/blog/world-chess-championship-2026-game-11), the champion tried to press with White in a quiet position, and it backfired. This review follows the game through three diagrams from FIDE's report: the moment Gukesh lost his sense of danger, the king walk that decided it, and Sindarov's finish.",
    },
    {
      type: "callout",
      title: "Game 12 at a glance",
      text: "**White:** D. Gukesh (India). **Black:** Javokhir Sindarov (Uzbekistan). **Date:** Tuesday, 8 December 2026, Geneva. **Opening:** Petroff Defence, 5.Nc3. **Result:** Sindarov won with Black in 33 moves. **Match score:** Sindarov 7, Gukesh 5. **Next:** rest day on 9 December, then Game 13 on Thursday, 10 December, 7:30 pm IST, with Sindarov playing White.",
    },
    {
      type: "image",
      src: `${IMG}/game-12-at-the-board.webp`,
      width: 1195,
      height: 749,
      caption: "Gukesh (left), hand on his head, and Sindarov at the board in Game 12. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "D. Gukesh, in a maroon jacket, leans over the board with one hand on his head, while Javokhir Sindarov, in a navy suit, sits on the right with his fingers at his lips. The Indian and Uzbek flags stand behind the clock.",
    },
    { type: "h2", id: "opening", text: "The opening: the Petroff again, and 8.Qd5" },
    {
      type: "p",
      text: "For the third time in the match Sindarov answered **1.e4** with the **Petroff Defence**. Gukesh repeated the set-up from [Game 10](/blog/world-chess-championship-2026-game-10), where he had come so close to winning, with **5.Nc3**. Sindarov was the first to change, with **6...Nc6** and **7...Bf5**, and Gukesh replied with a new idea, **8.Qd5**, which both FIDE and Chess.com called a novelty.",
    },
    {
      type: "p",
      text: "After **8...Qd7 9.0-0-0**, Sindarov avoided a trap. Chess.com's annotator, GM Rafael Leitao, showed that castling queenside here loses for Black to **10.Bb5**, with threats against a7 and of Nd4. Sindarov chose **9...Be7** instead, and after **10.h4 a6** Gukesh spent about 20 minutes on his next move. The knights were exchanged soon after, and Chess.com described the middlegame as completely equal. The commentators expected a draw.",
    },
    { type: "h2", id: "danger", text: "Losing the sense of danger: 18.f3 and 23.Reg1" },
    {
      type: "diagram",
      fen: "1k1qr1r1/1ppb1p2/p2p1bp1/7p/2PB2PP/1P1B1P2/P1P2Q2/1K2R2R w - - 0 23",
      highlight: ["e1", "e8", "g4"],
      arrows: ["e1g1", "g4g5"],
      caption: "White to play move 23. Gukesh's 23.Reg1 gave up the e-file; FIDE said 23.g5 would have kept the balance.",
      alt: "Position with White to move on move 23. White: king b1, queen f2, rooks e1 and h1, bishops d3 and d4, pawns a2, b3, c2, c4, f3, g4, h4. Black: king b8, queen d8, rooks e8 and g8, bishops d7 and f6, pawns a6, b7, c7, d6, f7, g6, h5. Arrows show the rook moving from e1 to g1 and the pawn from g4 to g5.",
    },
    {
      type: "p",
      text: "Gukesh wanted more than a draw. He prepared a kingside push with **18.f3** and g4, and said afterwards that at this point he lost his sense of danger. FIDE agreed that this was where the game began to turn. Look at the diagram: both kings are on the queenside, and the **e-file** is open. Gukesh moved his rook away from it with **23.Reg1**, and FIDE pointed out that **23.g5** would have kept the balance. Sindarov's rooks and queen were now free to take over the e-file, and his bishop came round to c6 to support them.",
    },
    {
      type: "p",
      text: "After **24...Qe7**, Judit Polgar, on Chess.com's broadcast, said the practical chances were now with Black, who also had about half an hour more on the clock.",
    },
    { type: "h2", id: "king-walk", text: "The decisive mistake: the king walk 25.Kc1 and 26.Kd2" },
    {
      type: "diagram",
      fen: "1k2r1r1/1pp2p2/p1bpq1p1/4b2p/2PB2PP/1P1B1P1R/P1PK1Q2/6R1 w - - 0 27",
      highlight: ["d2", "e5", "e6"],
      arrows: ["f6e5"],
      caption: "After 26...Be5, White to play. Gukesh's king has walked to d2, right next to the e-file where Black's queen and rook are waiting.",
      alt: "Position after 26...Be5, White to move. White: king d2, queen f2, rooks g1 and h3, bishops d3 and d4, pawns a2, b3, c2, c4, f3, g4, h4. Black: king b8, queen e6, rooks e8 and g8, bishops c6 and e5, pawns a6, b7, c7, d6, f7, g6, h5. An arrow shows the black bishop arriving on e5. White's king on d2 and Black's queen and bishop are highlighted.",
    },
    {
      type: "p",
      text: "With about 30 minutes left, according to ChessBase India, Gukesh played **25.Kc1?!** and then **26.Kd2?**, walking his king towards the centre with queens and most of the pieces still on the board. Chess.com called 26.Kd2 the losing mistake. Sindarov answered with **26...Be5!**, the key move according to FIDE, and in the diagram you can see why: Black's queen, rook and bishops all point at the centre, where White's king is now standing. Hikaru Nakamura, streaming the game, said Gukesh would lose for sure.",
    },
    {
      type: "callout",
      title: "The lesson of 25.Kc1 and 26.Kd2",
      text: "Keep your king safe while the queens are on the board. King walks belong in the endgame, when the opponent has too few pieces to attack. Here Black had a queen, two rooks and two bishops, and every one of them could reach the centre.",
    },
    { type: "h2", id: "finish", text: "The finish: 31...Bd7! and a queen sacrifice" },
    {
      type: "image",
      src: `${IMG}/game-12-from-above.webp`,
      width: 1200,
      height: 764,
      caption: "Gukesh (left), head in hand, while Sindarov studies the board in Game 12. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Seen from above, D. Gukesh in a maroon jacket holds his head in his hand on the left while Javokhir Sindarov, in a navy suit, leans over the board on the right. Sponsor logos cover the wall behind them.",
    },
    {
      type: "p",
      text: "Sindarov's bishop went to f4 and his heavy pieces piled up on the e-file. Gukesh tried for counterplay on the g-file with **30.gxh5 gxh5 31.Rg1**, but he had overlooked **31...Bd7!**, which prepared ...c5 to win his bishop on d4. At the press conference Gukesh explained that even 32.c5 would have been met by 32...b6!, and White's position would have cracked.",
    },
    {
      type: "diagram",
      fen: "1k2r3/1p1br1R1/p2p4/2p4p/2P2b1P/1PPB1P2/P1K1qBQ1/7R w - - 0 33",
      highlight: ["e2", "e7", "e8"],
      arrows: ["e6e2"],
      caption: "The finish: Sindarov's queen sacrifice on e2. Gukesh resigned on move 33.",
      alt: "The final position after Black's queen lands on e2, White to move. White: king c2, queen g2, rooks g7 and h1, bishops d3 and f2, pawns a2, b3, c3, c4, f3, h4. Black: king b8, queen e2, rooks e7 and e8, bishops d7 and f4, pawns a6, b7, c5, d6, h5. An arrow shows the black queen moving down the e-file to e2, backed by both black rooks.",
    },
    {
      type: "p",
      text: "The end came with a flourish. Sindarov put his queen on **e2**, a queen sacrifice that Chess.com called a brilliant combination, with both rooks lined up behind it on the e-file. Gukesh resigned on **move 33**. Chess.com noted how rare it is for a World Championship match to see back-to-back wins with the black pieces, as Games 11 and 12 did.",
    },
    { type: "h2", id: "birthday", text: "A birthday to remember" },
    {
      type: "image",
      src: `${IMG}/game-12-sindarov-interview.webp`,
      width: 1200,
      height: 800,
      caption: "Sindarov is interviewed in the Fan Zone after winning Game 12 on his 21st birthday. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "Javokhir Sindarov, in a navy overcoat, answers questions from an interviewer holding a microphone, with fans around him and a red banner reading Moments That Make History behind them.",
    },
    {
      type: "p",
      text: "Sindarov turned 21 on the day of the game, and when he arrived in the Fan Zone afterwards the crowd sang Happy Birthday, FIDE reported. \"Today is the best day of my life,\" he said. FIDE recalled other birthdays in title matches: Magnus Carlsen won his 2016 match on his 26th birthday, while Tigran Petrosian lost his title on his 40th birthday in 1969.",
    },
    { type: "h2", id: "what-they-said", text: "What the players and experts said" },
    {
      type: "image",
      src: `${IMG}/game-12-press-conference.webp`,
      width: 1200,
      height: 770,
      caption: "Gukesh (left), moderator Maurice Ashley and Sindarov at the press conference after Game 12. Photo: FIDE / Michal Walusza and Y.E. Nisenbaum.",
      alt: "D. Gukesh in a maroon jacket, moderator Maurice Ashley in a beige suit and Javokhir Sindarov in a dark suit sit behind microphones at the press conference table.",
    },
    {
      type: "ul",
      items: [
        "**Gukesh** admitted he lost his sense of danger while trying for a kingside attack, and said he would come back and keep trying in the last two games.",
        "**Sindarov** said the position was equal and that Gukesh had pushed too hard, comparing it with his own over-ambitious play in Game 11. He credited his coach, Roman Vidonyak, with helping him reset after that loss.",
        "**Peter Leko**, on FIDE's broadcast, said a Gukesh comeback from here would be one of the biggest miracles in sport.",
      ],
    },
    { type: "h2", id: "analysis", text: "Our analysis: the pressure test, and who passed it" },
    {
      type: "p",
      text: "In our Game 11 review we argued that once the gap was down to one point, the pressure would switch to Sindarov. Game 12 was that test, and the challenger passed it. He played a calm, accurate game with Black, avoided the trap on move 9, and punished Gukesh the moment the champion over-pressed. It was Gukesh, needing to make the most of his White game, who took the risks, exactly the mirror image of Sindarov's mistake a day earlier.",
    },
    {
      type: "p",
      text: "Now the maths is simple. Sindarov needs **½ point from the last two games**. Gukesh needs to win **both**, Game 13 with Black and Game 14 with White, to reach 7–7 and force tiebreaks on 12 December. Our pre-match view, set out in our [World Chess Championship 2026 predictions](/blog/world-chess-championship-2026-predictions), was that it is anybody's game. After Game 12, Sindarov is on the brink of the title.",
    },
    { type: "h2", id: "lessons", text: "Three lessons for students from Game 12" },
    {
      type: "ol",
      items: [
        "**Don't over-press in an equal position.** Gukesh needed a win, but pushing for it in a quiet position gave Black the chances. Sometimes the best way to win is to keep the position balanced and wait.",
        "**Keep your king safe while the queens are on.** 25.Kc1 and 26.Kd2 walked into Black's pieces. Save the king walk for the endgame.",
        "**Control the open file.** Once Gukesh's rook left the e-file, Sindarov's rooks and queen took it over and decided the game.",
      ],
    },
    {
      type: "p",
      text: "Our guide to [chess tactics like forks, pins and skewers](/blog/chess-tactics-forks-pins-skewers) shows how pieces on an open file combine against a king, and Envision students can test their attacking and defending in our [online chess tournaments for students](/blog/online-chess-tournaments-for-students).",
    },
    { type: "h2", id: "game-13", text: "What's next: Game 13" },
    {
      type: "p",
      text: "Wednesday, 9 December is a rest day. Game 13 is on **Thursday, 10 December**, at **7:30 pm IST** (3:00 pm in Geneva), with **Sindarov playing White**. A draw there makes him World Champion. Game 14 follows on 11 December with Gukesh playing White, and tiebreaks, if needed, are on 12 December. For the full schedule and tiebreak rules, see our [guide to the FIDE World Chess Championship 2026](/blog/fide-world-chess-championship-2026). **Update:** Sindarov got the draw he needed. Read how he became the [new World Chess Champion](/blog/new-world-chess-champion-javokhir-sindarov).",
    },
    {
      type: "cta",
      heading: "Want your child to learn from games like this one?",
      text: "Book a free demo class and our coaches will find the right level and batch for your child, from first moves to tournament play.",
      href: "/book-free-demo-class",
      label: "Book a free demo class",
    },
  ],
  faqs: [
    {
      q: "Who won Game 12 of the World Chess Championship 2026?",
      a: "Javokhir Sindarov won Game 12 with the black pieces on 8 December 2026, his 21st birthday, beating D. Gukesh in 33 moves. He leads the match 7–5.",
    },
    {
      q: "What does Sindarov need to win the World Championship?",
      a: "After Game 12 Sindarov has 7 points and needs 7½, so a single draw in Game 13 or Game 14 makes him World Champion.",
    },
    {
      q: "Can Gukesh still keep his title?",
      a: "Only by winning both remaining games: Game 13 with Black and Game 14 with White. That would make the score 7–7 and send the match to tiebreaks on 12 December.",
    },
    {
      q: "What went wrong for Gukesh in Game 12?",
      a: "In an equal Petroff, Gukesh pushed for a kingside attack with 18.f3, gave up the e-file with 23.Reg1 (FIDE said 23.g5 kept the balance) and then walked his king to d2 with 25.Kc1 and 26.Kd2. Sindarov's 26...Be5! and later 31...Bd7! decided the game.",
    },
    {
      q: "When is Game 13 of the World Chess Championship 2026?",
      a: "Game 13 is on Thursday, 10 December 2026, at 7:30 pm IST (3:00 pm in Geneva), after the rest day on 9 December. Sindarov plays White.",
    },
  ],
};

export default post;

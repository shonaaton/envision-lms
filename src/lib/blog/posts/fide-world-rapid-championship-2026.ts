import type { BlogPost } from "@/lib/blog/types";

/**
 * Tournament report: FIDE World Rapid Championship 2026, Istanbul.
 *
 * Facts checked on 2026-12-31 against FIDE's three day reports (IM Michael
 * Rahal), Chess.com's and ChessBase India's final-day reports, and the
 * round-by-round crosstables. Diagrams are redrawn from FIDE's DG01/DG02 and
 * ChessBase India's two critical-moment boards; every line quoted was replayed
 * in chess.js.
 *
 * FIDE prints Sarana's last move as 37.Rh8#, which is impossible with the black
 * king on h8. The mating move is 37.Rg8#, and that is what the copy gives.
 */
const IMG = "/blog/fide-world-rapid-championship-2026";
const CREDIT = "Photo: FIDE / Michal Walusza and Rafal Oleksiewicz";

const post: BlogPost = {
  slug: "fide-world-rapid-championship-2026",
  title: "FIDE World Rapid Championship 2026: Pranav Wins | Envision",
  h1: "FIDE World Rapid Championship 2026: Pranav Venkatesh and Lei Tingjie Win in Istanbul",
  description:
    "FIDE World Rapid Championship 2026 report: how 45th seed Pranav Venkatesh beat Praggnanandhaa to finish ahead of Carlsen, and how Lei Tingjie won the women's title.",
  keyword: "fide world rapid championship 2026",
  keywords: [
    "fide world rapid championship 2026",
    "world rapid chess championship 2026",
    "pranav venkatesh world rapid champion",
    "world rapid championship 2026 winner",
    "lei tingjie world rapid champion",
    "world rapid championship 2026 results",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "India has a new World Rapid Champion. Pranav Venkatesh, 20, started as the 45th seed, never lost a game and finished half a point ahead of Magnus Carlsen. Lei Tingjie won the women's title when her rival ran out of time.",
  publishedAt: "2026-12-31",
  updatedAt: "2026-12-31",
  relatedCourses: ["beginner-chess-course", "intermediate-chess-course", "semi-pro-chess-course"],
  relatedPosts: [
    "fide-world-blitz-championship-2026",
    "why-chennai-is-the-chess-capital-of-india",
    "new-world-chess-champion-javokhir-sindarov",
    "how-to-get-fide-rating-india",
  ],
  priority: 112,
  featuredImage: {
    src: `${IMG}/featured.jpg`,
    width: 1200,
    height: 630,
    alt: "Pranav Venkatesh, the 2026 World Rapid Champion, smiles during an interview in Istanbul, wearing a dark jacket over a pink shirt.",
    credit: CREDIT,
    caption: "Pranav Venkatesh, World Rapid Champion 2026.",
  },
  people: [
    { name: "Pranav Venkatesh", alternateName: "Pranav V", sameAs: ["https://ratings.fide.com/profile/25060783", "https://en.wikipedia.org/wiki/Pranav_V"] },
    { name: "Lei Tingjie", sameAs: ["https://ratings.fide.com/profile/8605114", "https://en.wikipedia.org/wiki/Lei_Tingjie"] },
    { name: "Magnus Carlsen", sameAs: ["https://ratings.fide.com/profile/1503014", "https://en.wikipedia.org/wiki/Magnus_Carlsen"] },
  ],
  body: [
    {
      type: "p",
      text: "**Pranav Venkatesh of India won the FIDE World Rapid Championship 2026** in Istanbul on 28 December, scoring **10 out of 13** without losing a game. The 20-year-old from Chennai started as the 45th seed and finished half a point ahead of Magnus Carlsen. **Lei Tingjie** of China won the women's title with **9 out of 11**, beating the leader, Kateryna Lagno, in the last round.",
    },
    {
      type: "p",
      text: "Both winners came from behind: neither had held the sole lead at any point before the final round. This report covers all three days, the games that decided both titles, the final standings, how the Indian players did, and what young players can take from it.",
    },
    {
      type: "callout",
      title: "The championship at a glance",
      text: "**Where and when:** Istanbul, Türkiye, 26–28 December 2026. **Open:** 228 players, 13 rounds. **Women:** 150 players, 11 rounds. **Time control:** 15 minutes each, plus 10 seconds a move. **Open podium:** Pranav Venkatesh, Magnus Carlsen, Alexey Sarana. **Women's podium:** Lei Tingjie, Kateryna Lagno, Mariya Muzychuk. **First prizes:** €70,000 (open) and €40,000 (women).",
    },
    {
      type: "image",
      src: `${IMG}/playing-hall.webp`,
      width: 1200,
      height: 786,
      caption: `The playing hall in Istanbul on day one. ${CREDIT}.`,
      alt: "A wide view of a hotel ballroom filled with rows of chess tables, with chandeliers overhead and green FIDE World Rapid and Blitz banners along the far wall.",
    },
    { type: "h2", id: "how-it-works", text: "How the World Rapid Championship works" },
    {
      type: "p",
      text: "Both events are **Swiss tournaments**. Nobody is knocked out: in each round you play someone on the same score, or close to it, so the leaders keep meeting each other. A win is worth one point and a draw half. If players tie for first, they play blitz games for the title. This year neither section needed them.",
    },
    {
      type: "p",
      text: "With 15 minutes and a 10-second increment, there is time to calculate, but not to double-check everything. Add four or five games in one afternoon and stamina becomes part of the contest, as the last round showed.",
    },
    { type: "h2", id: "day-one", text: "Day 1: Sarana makes a perfect start" },
    {
      type: "p",
      text: "Serbia's **Alexey Sarana** won all five of his games, including wins against Arjun Erigaisi and Fabiano Caruana. Two outsiders followed half a point behind: Kazakhstan's Aldiyar Ansat, seeded 137th, and Croatia's Leon Livaic, seeded 101st. Carlsen had a quiet 4 out of 5. Pranav, on 3½, was hardly noticed.",
    },
    {
      type: "p",
      text: "In the women's event four players were on 4 out of 4: Tan Zhongyi, Song Yuxin, Nana Dzagnidze and the surprise of the day, **Mariam Mkrtchyan** of Armenia, the 98th seed, who beat Koneru Humpy. Lei Tingjie, the third seed, had lost her very first game, to Liya Kurmangaliyeva of Kazakhstan.",
    },
    { type: "h2", id: "day-two", text: "Day 2: a 15-year-old joins the leaders" },
    {
      type: "image",
      src: `${IMG}/khagan-ahmad.webp`,
      width: 1199,
      height: 842,
      caption: `Khagan Ahmad of Azerbaijan, aged 15, shared the lead after two days. ${CREDIT}.`,
      alt: "Khagan Ahmad, a teenager with dark curly hair and a grey hooded top, rests his chin on his hand and looks up from the chessboard.",
    },
    {
      type: "p",
      text: "Six players shared the lead on 7 out of 9 after day two: Carlsen, Praggnanandhaa, Arjun, Caruana, Marc'Andria Maurizzi and **Khagan Ahmad**. Ahmad is an International Master from Azerbaijan, seeded 160th, and he was still unbeaten. Carlsen had to escape from a difficult rook endgame against Praggnanandhaa to stay in the group.",
    },
    {
      type: "p",
      text: "The day's most useful lesson came from Livaic, who knocked Sarana out of the sole lead with a small, beautiful endgame trick.",
    },
    {
      type: "diagram",
      fen: "8/8/5k2/8/6pR/8/4KP1p/7r b - - 0 64",
      highlight: ["h2"],
      arrows: ["g4g3", "h1a1"],
      caption: "Sarana–Livaic, Black to play move 64. The black rook is stuck guarding h2, but 64...g3! breaks the deadlock.",
      alt: "Endgame with Black to move. White: king e2, rook h4, pawn f2. Black: king f6, rook h1, pawns g4 and h2. Arrows show the pawn moving from g4 to g3 and the rook from h1 to a1. The pawn on h2 is highlighted.",
    },
    {
      type: "p",
      text: "Black played **64...g3!**, giving up a pawn to open the second rank. If White takes with 65.fxg3, then **65...Ra1!** threatens to make a queen, and 66.Rxh2 loses the rook to the skewer **66...Ra2+**. Sarana tried 65.Kf3, but after **65...Rg1** the h-pawn could not be stopped and he resigned. If skewers are new to you, see our guide to [forks, pins and skewers](/blog/chess-tactics-forks-pins-skewers).",
    },
    {
      type: "image",
      src: `${IMG}/erdogmus-keymer.webp`,
      width: 1200,
      height: 787,
      caption: `Home favourite Yağız Kaan Erdoğmuş, 15, draws a crowd for his game against Vincent Keymer. ${CREDIT}.`,
      alt: "Yağız Kaan Erdoğmuş and Vincent Keymer play at board 34 while dozens of spectators stand three deep behind a red rope to watch.",
    },
    {
      type: "p",
      text: "In the women's event **Kateryna Lagno** celebrated her birthday by winning all four of her games. She took the sole lead on 7 out of 8, with Dzagnidze, Mariya Muzychuk, Humpy and Polina Shuvalova half a point behind.",
    },
    { type: "h2", id: "day-three", text: "Day 3: Pranav comes from behind" },
    {
      type: "image",
      src: `${IMG}/first-move.webp`,
      width: 1194,
      height: 758,
      caption: `Viswanathan Anand and Turkish football great Arda Turan make the ceremonial first moves in round 10. ${CREDIT}.`,
      alt: "Viswanathan Anand leans over to move a white pawn for Marc'Andria Maurizzi while Arda Turan shakes hands with a smiling Magnus Carlsen across the same table.",
    },
    {
      type: "p",
      text: "Pranav began the last day half a point behind the leaders and drew with Sarana in round 10. Then he won three in a row, the first two with the black pieces: against former FIDE World Champion **Ruslan Ponomariov**, then **Bu Xiangzhi**, then Praggnanandhaa.",
    },
    {
      type: "p",
      text: "Before the last round four players had 9 points, and they were paired together: **Carlsen against Abdusattorov** and **Pranav against Praggnanandhaa**. Two draws would have meant a crowded play-off. Instead, both games came alive.",
    },
    { type: "h3", id: "pranav-pragg", text: "The game that won the title" },
    {
      type: "image",
      src: `${IMG}/pranav-praggnanandhaa.webp`,
      width: 1200,
      height: 812,
      caption: `Pranav Venkatesh (left) and Praggnanandhaa, two players from Chennai, meet in the final round. ${CREDIT}.`,
      alt: "Pranav Venkatesh, in a dark jacket on the left, reaches out to move a piece against Praggnanandhaa, in a maroon jacket on the right, at board two.",
    },
    {
      type: "diagram",
      fen: "2r2r1k/pp1bbppp/q1n1p3/3NP3/3P2QP/5N2/PP3PP1/R1BR2K1 b - - 0 17",
      highlight: ["d5", "d7"],
      arrows: ["f7f5", "g4d7"],
      caption: "Pranav–Praggnanandhaa after 17.Nxd5. ChessBase India gives 17...f5 as the only move to keep the balance.",
      alt: "Position after White's knight captures on d5. White: king g1, queen g4, rooks a1 and d1, bishop c1, knights d5 and f3, pawns a2, b2, d4, e5, f2, g2, h4. Black: king h8, queen a6, rooks c8 and f8, bishops d7 and e7, knight c6, pawns a7, b7, e6, f7, g7, h7. Arrows show f7 to f5 and the white queen from g4 to d7.",
    },
    {
      type: "p",
      text: "Pranav's knight has just taken a pawn on d5, and it looks as if Black can simply take it back. But the e6 pawn was shielding the bishop on d7 from White's queen. After **17...exd5 18.Qxd7** White has won a clean pawn. Black's best was to hit the queen first with **17...f5**. Pranav went on to convert the extra pawn in a rook endgame.",
    },
    {
      type: "p",
      text: "There may have been a human reason for the slip. In round 12 Praggnanandhaa had pressed for **137 moves** in a queen endgame against Sarana and only drawn. Chess.com suggested tiredness played its part.",
    },
    { type: "h3", id: "carlsen-abdusattorov", text: "The win that got away from Carlsen" },
    {
      type: "image",
      src: `${IMG}/carlsen-abdusattorov.webp`,
      width: 1200,
      height: 800,
      caption: `Magnus Carlsen and Nodirbek Abdusattorov in the last round. ${CREDIT}.`,
      alt: "Magnus Carlsen, in a white shirt on the left, shakes hands with Nodirbek Abdusattorov, in a navy jacket on the right, as spectators look on.",
    },
    {
      type: "p",
      text: "Pranav finished first and had to wait. Carlsen was winning, and a win would have meant a play-off between the two.",
    },
    {
      type: "diagram",
      fen: "6Q1/4k3/5p2/4pp2/8/2q1PP1P/6PK/8 w - - 0 47",
      highlight: ["f5"],
      arrows: ["g8g6", "e3e4"],
      caption: "Carlsen–Abdusattorov, White to play move 47. ChessBase India shows 47.Qg6 was winning; Carlsen pushed 47.e4.",
      alt: "Queen endgame with White to move. White: king h2, queen g8, pawns e3, f3, g2, h3. Black: king e7, queen c3, pawns e5, f5, f6. Arrows show the white queen from g8 to g6 and the pawn from e3 to e4. The black pawn on f5 is highlighted.",
    },
    {
      type: "p",
      text: "According to ChessBase India, **47.Qg6** would have traded the e3 pawn for the one on f5 and kept a winning position. Carlsen chose **47.e4**, which let Black swap pawns. He was still a pawn up, but Abdusattorov could now hold the draw, and did. Pranav was champion without a play-off.",
    },
    {
      type: "p",
      text: "Pranav told the press conference that he would have been happy either way: he has never played Carlsen over the board, and a play-off would have given him the chance.",
    },
    { type: "h3", id: "mate-of-the-tournament", text: "The mate of the tournament" },
    {
      type: "p",
      text: "Sarana took bronze in style. FIDE called his last-round finish against Daniil Dubov arguably the mate of the tournament. Try to find White's first move before you read on.",
    },
    {
      type: "diagram",
      fen: "5r1k/1p1R2b1/6Pp/2p4P/pqP1B3/1r3P2/1P1Q2R1/1K6 w - - 0 32",
      caption: "Sarana–Dubov, White to play move 32. Can you find the first move of the combination?",
      alt: "White to move. White: king b1, queen d2, rooks d7 and g2, bishop e4, pawns b2, c4, f3, g6, h5. Black: king h8, queen b4, rooks b3 and f8, bishop g7, pawns a4, b7, c5, h6.",
    },
    {
      type: "p",
      text: "**32.Qxh6+!!** gives up the queen: 32...Bxh6 33.Rh7+ Kg8 34.Bd5+ Rf7 **35.gxf7+!!** Now a rook goes too. After 35...Kxh7 36.Be4+ Kh8 comes **37.Rg8#**, with the pawn on f7 protecting the rook. Dubov sportingly let him play it to mate on the board.",
    },
    { type: "h2", id: "final-standings", text: "Final standings: Open" },
    {
      type: "table",
      caption: "World Rapid Championship 2026, Open: top 13 after 13 rounds (ties split on tiebreak)",
      head: ["Place", "Player", "Country", "Points"],
      rows: [
        ["1", "Pranav Venkatesh", "India", "10"],
        ["2", "Magnus Carlsen", "Norway", "9½"],
        ["3", "Alexey Sarana", "Serbia", "9½"],
        ["4", "Nodirbek Abdusattorov", "Uzbekistan", "9½"],
        ["5", "Fabiano Caruana", "USA", "9½"],
        ["6", "Levon Aronian", "USA", "9½"],
        ["7", "Anish Giri", "Netherlands", "9½"],
        ["8", "R. Praggnanandhaa", "India", "9"],
        ["9", "Khagan Ahmad", "Azerbaijan", "9"],
        ["10", "Ian Nepomniachtchi", "FIDE", "9"],
        ["11", "Maxime Vachier-Lagrave", "France", "9"],
        ["12", "Arjun Erigaisi", "India", "8½"],
        ["13", "Pranesh M", "India", "8½"],
      ],
    },
    { type: "h2", id: "women", text: "Women's championship: Lei Tingjie wins on demand" },
    {
      type: "image",
      src: `${IMG}/lei-lagno.webp`,
      width: 1200,
      height: 771,
      caption: `Lei Tingjie (left) and Kateryna Lagno in the game that decided the women's title. ${CREDIT}.`,
      alt: "Lei Tingjie, dressed in black on the left, studies the board while Kateryna Lagno, on the right, holds her head. Three men stand behind them watching.",
    },
    {
      type: "p",
      text: "Lei answered her first-round loss with four wins in a row, but she was still a point behind Lagno with three rounds to go. On the last day she won all three games: against former Women's World Champion **Mariya Muzychuk**, against **Nana Dzagnidze**, and finally against **Lagno** herself.",
    },
    {
      type: "p",
      text: "Before that last game Lagno had 8½ and Lei 8. A draw would have given Lagno the title. She chose the sharp **King's Indian Defence** all the same, and gave up a piece with **22...Bxh3**. Lei later called the sacrifice too risky, although Chess.com notes that a computer can hold the draw. What followed was a long, wild defence, with Lagno a rook down but refusing to break.",
    },
    {
      type: "diagram",
      fen: "8/4qpk1/6p1/3Bb2p/8/5Q2/4R3/5K2 b - - 0 78",
      highlight: ["e2"],
      arrows: ["c2e2"],
      caption: "Lei–Lagno after 78.Re2, the move after which Lei said she felt in control. White has an extra rook, Black three pawns.",
      alt: "Position after White's rook moves to e2. White: king f1, queen f3, rook e2, bishop d5. Black: king g7, queen e7, bishop e5, pawns f7, g6, h5. An arrow shows the rook's move from c2 to e2.",
    },
    {
      type: "p",
      text: "The clock settled it. FIDE reported that Lei had made no real progress for about 25 moves when Lagno, deep in thought, noticed she had one second left. She hurried to move, but her time had run out. It is Lei's first individual world title, after several near misses.",
    },
    {
      type: "image",
      src: `${IMG}/lei-tingjie.webp`,
      width: 1200,
      height: 797,
      caption: `Lei Tingjie, Women's World Rapid Champion 2026. ${CREDIT}.`,
      alt: "Lei Tingjie looks down at the board in deep concentration with one hand on top of her head, in front of a green FIDE banner.",
    },
    {
      type: "table",
      caption: "World Rapid Championship 2026, Women: top 10 after 11 rounds (ties split on tiebreak)",
      head: ["Place", "Player", "Points"],
      rows: [
        ["1", "Lei Tingjie (China)", "9"],
        ["2", "Kateryna Lagno", "8½"],
        ["3", "Mariya Muzychuk (Ukraine)", "8"],
        ["4", "Song Yuxin (China)", "8"],
        ["5", "Koneru Humpy (India)", "8"],
        ["6", "Zhu Jiner (China)", "8"],
        ["7", "Alexandra Kosteniuk (Switzerland)", "8"],
        ["8", "Polina Shuvalova", "8"],
        ["9", "Nana Dzagnidze (Georgia)", "7½"],
        ["10", "Tan Zhongyi (China)", "7½"],
      ],
    },
    { type: "h2", id: "india", text: "What it means for Indian chess" },
    {
      type: "p",
      text: "Pranav is only the second Indian to win the open World Rapid title, after **Viswanathan Anand**, who last won it in 2017. Both are from Chennai, and so is Praggnanandhaa, the man he beat to do it. Our article on [why Chennai is the chess capital of India](/blog/why-chennai-is-the-chess-capital-of-india) explains how one city keeps producing champions.",
    },
    {
      type: "p",
      text: "The timing matters too. Earlier this month India lost the classical crown when [Javokhir Sindarov beat D. Gukesh](/blog/new-world-chess-champion-javokhir-sindarov). Before the year was out, another young Indian had won a world title. Four Indians finished in the top 13 of the open event, and Koneru Humpy tied for third on points among the women.",
    },
    { type: "h2", id: "lessons", text: "Five lessons for young players" },
    {
      type: "ol",
      items: [
        "**Your seeding is not your result.** Forty-four players were rated above Pranav at the start. None finished above him.",
        "**A bad start is only a start.** Lei lost in round one and still became World Champion.",
        "**Not losing is a skill.** Pranav drew six games. Those half points kept him close enough to strike at the end.",
        "**Look at your clock.** Lagno was half a point from the title and lost on time. Make checking the clock a habit after every move.",
        "**Before you recapture, look again.** 17...exd5 was the natural move and it cost a pawn. Ask what your pieces are guarding before you move them.",
      ],
    },
    {
      type: "p",
      text: "Rapid is also the best format for most children to begin with, because games are long enough to think and short enough to enjoy. Try our [online chess tournaments for students](/blog/online-chess-tournaments-for-students), and when your child is ready for rated events, read [how to get a FIDE rating in India](/blog/how-to-get-fide-rating-india). For the second half of the Istanbul festival, see our [FIDE World Blitz Championship 2026 report](/blog/fide-world-blitz-championship-2026).",
    },
    {
      type: "cta",
      heading: "Could your child be the next surprise champion?",
      text: "Start with a chess assessment: a coach checks your child's level and recommends the right batch, from first moves to tournament play.",
      href: "/book-free-demo-class",
      label: "Book a Chess Assessment",
    },
  ],
  faqs: [
    {
      q: "Who won the FIDE World Rapid Championship 2026?",
      a: "Pranav Venkatesh of India won the open title with 10 points out of 13, without losing a game. Lei Tingjie of China won the women's title with 9 out of 11.",
    },
    {
      q: "Who is Pranav Venkatesh?",
      a: "Pranav Venkatesh, also listed as Pranav V, is a 20-year-old grandmaster from Chennai and a former World Under-16 Champion. He was seeded 45th in Istanbul.",
    },
    {
      q: "Where did Magnus Carlsen finish in the World Rapid Championship 2026?",
      a: "Second, with 9½ out of 13. He had a winning position against Nodirbek Abdusattorov in the last round, but the game was drawn, so there was no play-off with Pranav.",
    },
    {
      q: "How many Indians have won the World Rapid Championship?",
      a: "Two players have won the open title: Viswanathan Anand, most recently in 2017, and Pranav Venkatesh in 2026. Koneru Humpy has won the women's title twice.",
    },
    {
      q: "What is the time control in the World Rapid Championship?",
      a: "Each player gets 15 minutes for the whole game, plus 10 seconds for every move, starting from move one.",
    },
    {
      q: "How much prize money did the winners get?",
      a: "Pranav Venkatesh earned €70,000 and Lei Tingjie €40,000, according to Chess.com.",
    },
  ],
};

export default post;

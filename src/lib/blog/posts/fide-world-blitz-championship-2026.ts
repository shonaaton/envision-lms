import type { BlogPost } from "@/lib/blog/types";

/**
 * Tournament report: FIDE World Blitz Championship 2026, Istanbul.
 *
 * Facts checked on 2026-12-31 against FIDE's day-one report, Chess.com's flash
 * report, World Chess and IANS on the finals, ChessBase India's day-one
 * reports, and the round-by-round crosstables with the knockout brackets.
 *
 * FIDE had not published its final-day report or photos when this was written,
 * so every blitz photo here is from day one and the Zhu-Song photo is from the
 * rapid; the captions say so. Swap in final-day pictures when FIDE posts them.
 *
 * FIDE numbers Niemann's reply "30...c4" - it is Black's 29th move, checked in
 * chess.js along with the other lines quoted.
 */
const IMG = "/blog/fide-world-blitz-championship-2026";
const CREDIT = "Photo: FIDE / Michal Walusza and Rafal Oleksiewicz";

const post: BlogPost = {
  slug: "fide-world-blitz-championship-2026",
  title: "FIDE World Blitz Championship 2026: Carlsen Wins | Envision",
  h1: "FIDE World Blitz Championship 2026: Carlsen Wins a Tenth Title, Zhu Jiner Her First",
  description:
    "FIDE World Blitz Championship 2026 report: Magnus Carlsen beats Ediz Gürel for a tenth title, and Zhu Jiner stops 11-year-old Bodhana Sivanandan in the final.",
  keyword: "fide world blitz championship 2026",
  keywords: [
    "fide world blitz championship 2026",
    "world blitz chess championship 2026",
    "world blitz championship 2026 winner",
    "magnus carlsen world blitz champion 2026",
    "zhu jiner world blitz champion",
    "bodhana sivanandan world blitz",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "Magnus Carlsen survived a sudden-death semi-final and then beat Türkiye's Ediz Gürel to win his tenth World Blitz title. Zhu Jiner won the women's crown against Bodhana Sivanandan, who is 11 years old.",
  publishedAt: "2026-12-31",
  updatedAt: "2026-12-31",
  relatedCourses: ["beginner-chess-course", "intermediate-chess-course", "semi-pro-chess-course"],
  relatedPosts: [
    "fide-world-rapid-championship-2026",
    "new-world-chess-champion-javokhir-sindarov",
    "best-age-to-start-chess",
    "online-chess-tournaments-for-students",
  ],
  priority: 113,
  featuredImage: {
    src: `${IMG}/featured.jpg`,
    width: 1200,
    height: 630,
    alt: "Magnus Carlsen, in a pale blue shirt, shakes hands across the board with Hans Niemann, in a black T-shirt, as a crowd of spectators watches.",
    credit: CREDIT,
    caption: "Magnus Carlsen, the eventual champion, and Hans Niemann on day one.",
  },
  people: [
    { name: "Magnus Carlsen", sameAs: ["https://ratings.fide.com/profile/1503014", "https://en.wikipedia.org/wiki/Magnus_Carlsen"] },
    { name: "Ediz Gürel", alternateName: "Ediz Gurel", sameAs: ["https://ratings.fide.com/profile/44507356"] },
    { name: "Zhu Jiner", sameAs: ["https://ratings.fide.com/profile/8608059", "https://en.wikipedia.org/wiki/Zhu_Jiner"] },
    { name: "Bodhana Sivanandan", sameAs: ["https://ratings.fide.com/profile/497592", "https://en.wikipedia.org/wiki/Bodhana_Sivanandan"] },
  ],
  body: [
    {
      type: "p",
      text: "**Magnus Carlsen won the FIDE World Blitz Championship 2026** in Istanbul on 30 December, beating 18-year-old **Ediz Gürel** of Türkiye **2½–½** in the final. It is his tenth World Blitz title, counting the one he shared in 2024. **Zhu Jiner** of China won the women's title, her first in blitz, by beating **Bodhana Sivanandan** of England **3–1**. Bodhana is 11 years old.",
    },
    {
      type: "p",
      text: "Carlsen's path was far from smooth. He lost twice in the Swiss stage, finished it behind Hans Niemann, and needed a sudden-death game to get through his semi-final. This report covers both days, the knockout results, the standings and how the Indian players did.",
    },
    {
      type: "callout",
      title: "The championship at a glance",
      text: "**Where and when:** Istanbul, Türkiye, 29–30 December 2026. **Time control:** 3 minutes each, plus 2 seconds a move. **Open:** 19-round Swiss, then semi-finals and a final for the top four. **Women:** 15-round Swiss, then the same knockout. **Open final:** Carlsen 2½, Gürel ½. **Women's final:** Zhu Jiner 3, Bodhana Sivanandan 1. **First prizes:** €70,000 (open) and €40,000 (women).",
    },
    { type: "h2", id: "how-it-works", text: "How the World Blitz Championship works" },
    {
      type: "p",
      text: "Three minutes is not long. A whole game is usually over in about ten minutes, and most moves are played on instinct and pattern recognition rather than long calculation. The two-second increment means that a player who moves quickly never quite runs out of time.",
    },
    {
      type: "p",
      text: "The event has two stages. First comes a long **Swiss**, where players on similar scores meet each other. Then the **top four** play semi-finals and a final, each a match of up to four games. If a match is level after four, a single sudden-death game decides it. Finishing first in the Swiss therefore wins you nothing except a place in the last four, as one player found out the hard way.",
    },
    { type: "h2", id: "day-one", text: "Day 1: Niemann leads, Carlsen stumbles" },
    {
      type: "image",
      src: `${IMG}/hans-niemann.webp`,
      width: 1200,
      height: 784,
      caption: `Hans Niemann led after day one and won the Swiss stage. ${CREDIT}.`,
      alt: "Hans Niemann, in a black jacket and T-shirt, speaks into a FIDE microphone during an interview in front of a green sponsor board.",
    },
    {
      type: "p",
      text: "**Hans Niemann** of the USA was the player of the day. He won eight of his first nine games and finished on **10½ out of 13**. Gürel and Jeffery Xiong were half a point behind. Carlsen and Arjun Erigaisi had 9½. Carlsen had lost two games, one of them to India's **Praggnanandhaa**, who was playing Black.",
    },
    {
      type: "p",
      text: "In the last game of the day Carlsen and Niemann met on board one, and the defending champion let a big chance go.",
    },
    {
      type: "diagram",
      fen: "r7/bb3Qpk/7p/q1p1N3/8/7P/PP3PP1/4R1K1 w - - 0 29",
      highlight: ["e1"],
      arrows: ["e1d1", "e1e3"],
      caption: "Carlsen–Niemann, round 13, White to play move 29. FIDE gives 29.Rd1! as winning. Carlsen played 29.Re3.",
      alt: "White to move. White: king g1, queen f7, rook e1, knight e5, pawns a2, b2, f2, g2, h3. Black: king h7, queen a5, rook a8, bishops a7 and b7, pawns c5, g7, h6. Arrows show the white rook going from e1 to d1 and from e1 to e3. The rook on e1 is highlighted.",
    },
    {
      type: "p",
      text: "Black's queen on a5 is attacking the rook on e1. The strongest answer, FIDE's report explains, was **29.Rd1!**, which steps out of the attack and prepares to invade on the seventh rank. If 29...Bc8, then **30.Qg6+ Kg8 31.Nc6!** hits the queen and threatens mate on d8.",
    },
    {
      type: "p",
      text: "Carlsen played **29.Re3** instead, and Niemann replied **29...c4!**, opening the diagonal for his bishop on a7. The planned 30.Rg3 now fails to **30...Qe1+** followed by 31...Qxe5, winning the knight. The game ended in a draw. Afterwards Niemann complained to the arbiters that Carlsen had sworn during play. According to World Chess, chief arbiter Ivan Syrovy told Norwegian television that feelings are part of chess.",
    },
    {
      type: "image",
      src: `${IMG}/ediz-gurel.webp`,
      width: 1200,
      height: 797,
      caption: `Ediz Gürel (facing the camera) had the home crowd behind him on day one. ${CREDIT}.`,
      alt: "Seen from above, Ediz Gürel leans over the board against an opponent with his back to the camera, while a long line of spectators watches from behind a rope.",
    },
    {
      type: "p",
      text: "The home fans had their own hero. **Ediz Gürel**, the 45th seed, won his last four games of the day, against Aydin Suleymanli, Daniil Dubov, Alexander Grischuk and Baadur Jobava.",
    },
    {
      type: "image",
      src: `${IMG}/sindarov.webp`,
      width: 1200,
      height: 773,
      caption: `The new classical World Champion, Javokhir Sindarov (left), came to greet the fans on day one. ${CREDIT}.`,
      alt: "Javokhir Sindarov, in a cream jumper, puts his hand on his heart while the man next to him holds up a phone to take a selfie with the audience.",
    },
    {
      type: "p",
      text: "There was a special guest as well. Javokhir Sindarov, who [became World Chess Champion](/blog/new-world-chess-champion-javokhir-sindarov) less than three weeks earlier, did not play but visited the venue to meet fans.",
    },
    { type: "h2", id: "swiss-standings", text: "Final Swiss standings: Open" },
    {
      type: "p",
      text: "Niemann finished on top of the Swiss with **15 out of 19**, losing only one game, to Yu Yangyi. Carlsen won when it mattered, beating Yu in round 17, and came second on 14. Yu and Gürel took the last two places.",
    },
    {
      type: "table",
      caption: "World Blitz Championship 2026, Open: top 12 after 19 rounds (the first four qualified)",
      head: ["Place", "Player", "Country", "Points"],
      rows: [
        ["1", "Hans Niemann", "USA", "15"],
        ["2", "Magnus Carlsen", "Norway", "14"],
        ["3", "Yu Yangyi", "China", "13½"],
        ["4", "Ediz Gürel", "Türkiye", "13½"],
        ["5", "Baadur Jobava", "Georgia", "13"],
        ["6", "Arjun Erigaisi", "India", "13"],
        ["7", "Jeffery Xiong", "USA", "13"],
        ["8", "Sina Movahed", "Iran", "13"],
        ["9", "R. Praggnanandhaa", "India", "12½"],
        ["10", "Jan-Krzysztof Duda", "Poland", "12½"],
        ["11", "Alexey Sarana", "Serbia", "12½"],
        ["12", "Pranav Venkatesh", "India", "12½"],
      ],
    },
    { type: "h2", id: "knockout", text: "The knockout: Carlsen survives, Gürel shocks Niemann" },
    {
      type: "table",
      caption: "World Blitz Championship 2026: all knockout results",
      head: ["Match", "Winner", "Score", "Loser"],
      rows: [
        ["Open semi-final 1", "Ediz Gürel", "2½–½", "Hans Niemann"],
        ["Open semi-final 2", "Magnus Carlsen", "3–2", "Yu Yangyi"],
        ["**Open final**", "**Magnus Carlsen**", "**2½–½**", "Ediz Gürel"],
        ["Women's semi-final 1", "Zhu Jiner", "2½–1½", "Tan Zhongyi"],
        ["Women's semi-final 2", "Bodhana Sivanandan", "2½–½", "Lu Miaoyi"],
        ["**Women's final**", "**Zhu Jiner**", "**3–1**", "Bodhana Sivanandan"],
      ],
    },
    { type: "h3", id: "semi-finals", text: "The semi-finals" },
    {
      type: "p",
      text: "Niemann had beaten Gürel in round 14 that same day, and had finished a point and a half ahead of him. It counted for nothing. Gürel won the first game, drew the second and won the third to knock out the Swiss winner.",
    },
    {
      type: "p",
      text: "Carlsen and Yu Yangyi drew all four of their games, so it came down to **armageddon**: one game in which White has more time, but a draw counts as a win for Black. World Chess reports that there was an argument about how the clock times should be set, and that Carlsen told an arbiter the organisers needed a babysitter. When play began Yu had four minutes with White and Carlsen about two and a half with Black. A draw would have been enough for Carlsen. He won.",
    },
    { type: "h3", id: "open-final", text: "The final" },
    {
      type: "p",
      text: "The final was more one-sided. According to the news agency IANS, Carlsen won the first game with White, took the second after a blunder by Gürel, and drew the third. The fourth game was not needed. Gürel, rated 2599 against Carlsen's 2867, had still played the tournament of his life in front of his own crowd.",
    },
    {
      type: "p",
      text: "For Carlsen it was a quick answer to the disappointment of two days before, when a winning endgame slipped away and [Pranav Venkatesh won the World Rapid title](/blog/fide-world-rapid-championship-2026). Chess.com counts this as his **22nd world title** across all formats. He won the blitz crown in 2009, 2014, 2017, 2018, 2019, 2022 and 2023, shared it in 2024, and won it again in 2025 and 2026.",
    },
    { type: "h2", id: "women", text: "Women's championship: Zhu Jiner's perfect timing" },
    {
      type: "image",
      src: `${IMG}/song-yuxin.webp`,
      width: 1200,
      height: 850,
      caption: `Song Yuxin of China led the women's event after day one with 9 out of 10. ${CREDIT}.`,
      alt: "Song Yuxin, wearing round glasses and a pink cardigan with a green FIDE lanyard, looks towards an interviewer in front of a sponsor board.",
    },
    {
      type: "p",
      text: "Day one belonged to **Song Yuxin**, 21, who scored a remarkable 9 out of 10. She told FIDE that her approach is to find a reasonable move while staying ahead on the clock. But day two was cruel: she took only 1½ points from her last five games and missed the semi-finals by half a point.",
    },
    {
      type: "p",
      text: "**Zhu Jiner** did the opposite. She lost in round two and was eighth overnight. Then everything clicked. From round 8 to round 14 she won **seven games in a row**, beating Song, Lu Miaoyi and Bodhana one after another, and finished first with **12 out of 15**.",
    },
    {
      type: "image",
      src: `${IMG}/song-zhu.webp`,
      width: 1200,
      height: 788,
      caption: `Song Yuxin and Zhu Jiner facing each other earlier in the week, in the World Rapid Championship. ${CREDIT}.`,
      alt: "Two young women with dark hair tied back and glasses, one in a pink jumper and one in a dark jacket, lean over a chessboard as one of them makes a move.",
    },
    {
      type: "table",
      caption: "World Blitz Championship 2026, Women: top 10 after 15 rounds (the first four qualified)",
      head: ["Place", "Player", "Points"],
      rows: [
        ["1", "Zhu Jiner (China)", "12"],
        ["2", "Bodhana Sivanandan (England)", "11½"],
        ["3", "Lu Miaoyi (China)", "11½"],
        ["4", "Tan Zhongyi (China)", "11"],
        ["5", "Stavroula Tsolakidou (Greece)", "11"],
        ["6", "Song Yuxin (China)", "10½"],
        ["7", "Koneru Humpy (India)", "10½"],
        ["8", "Kateryna Lagno", "10½"],
        ["9", "Vaishali Rameshbabu (India)", "10"],
        ["10", "Vantika Agrawal (India)", "10"],
      ],
    },
    {
      type: "image",
      src: `${IMG}/lu-miaoyi.webp`,
      width: 1200,
      height: 779,
      caption: `Lu Miaoyi, 16, reached the semi-finals as the 88th seed. ${CREDIT}.`,
      alt: "Lu Miaoyi, a teenager with long dark hair and glasses, leans her cheek on her hand and studies the chessboard.",
    },
    {
      type: "p",
      text: "Zhu trailed her semi-final against former Women's World Champion **Tan Zhongyi** after two games, then won the next two. In the final she won the second and fourth games and drew the others. She had twice won bronze in this event before, Chess.com notes. This time she went home with the title.",
    },
    { type: "h2", id: "bodhana", text: "Bodhana Sivanandan: a world finalist at 11" },
    {
      type: "image",
      src: `${IMG}/bodhana-sivanandan.webp`,
      width: 1200,
      height: 787,
      caption: `Bodhana Sivanandan of England, world finalist at the age of 11. ${CREDIT}.`,
      alt: "Bodhana Sivanandan, wearing glasses, a pink headband and a white English Chess Federation top, concentrates on the board during a game.",
    },
    {
      type: "p",
      text: "The story of the championship was a girl who still sits on a booster seat to reach the board. **Bodhana Sivanandan** went unbeaten through all ten rounds of day one with seven wins and three draws. She beat **Bibisara Assaubayeva**, the defending champion, **Mariya Muzychuk** and **Koneru Humpy** in the same afternoon.",
    },
    {
      type: "p",
      text: "She lost only two of her fifteen Swiss games, to Lu Miaoyi and Zhu Jiner, and then took her revenge on Lu in the semi-final. ChessBase India reports that Bodhana started playing at five, during the pandemic, after finding a chess set at home. In October this year she became the youngest female International Master in history.",
    },
    {
      type: "p",
      text: "Parents often ask us when a child should begin. Bodhana's rise is exceptional, and nobody should expect it, but it does show how much a curious five-year-old can enjoy the game. Our guide to the [best age to start chess](/blog/best-age-to-start-chess) gives a realistic answer for most families.",
    },
    { type: "h2", id: "india", text: "How the Indian players did" },
    {
      type: "p",
      text: "No Indian reached the last four, but several came close. **Arjun Erigaisi** finished sixth on 13 points, half a point short of a semi-final place. **Praggnanandhaa** was ninth and beat Carlsen along the way. **Pranav Venkatesh**, two days after winning the rapid title, was twelfth, and **Nihal Sarin** sixteenth. In the women's event **Humpy**, **Vaishali** and **Vantika Agrawal** all finished in the top ten.",
    },
    { type: "h2", id: "lessons", text: "Five lessons for young players" },
    {
      type: "ol",
      items: [
        "**Finish strongly.** Song led on day one and Zhu won on day two. A tournament is decided at the end.",
        "**Shake off a loss.** Carlsen lost twice and Zhu once in the Swiss, and both became World Champion.",
        "**Good moves beat perfect moves in blitz.** Song's rule works at every level: find something sensible and keep your clock healthy.",
        "**When your piece is attacked, look for the active square.** 29.Rd1 escaped and attacked at the same time.",
        "**Play the board, not the name.** Bodhana beat three former world champions in one day, each with far more experience than her.",
      ],
    },
    {
      type: "callout",
      title: "Should children play a lot of blitz?",
      text: "Blitz is fun and it sharpens pattern recognition, but it rewards habits as much as thinking. We suggest slower games as the main diet for beginners, with blitz as a treat. The quick instincts that win blitz games are built in slow ones.",
    },
    {
      type: "p",
      text: "If this has made your child want to play, our [online chess tournaments for students](/blog/online-chess-tournaments-for-students) are a friendly first step, and our [chess tactics guide](/blog/chess-tactics-forks-pins-skewers) covers the patterns that decide most fast games. To read how the first half of the Istanbul festival unfolded, see our [FIDE World Rapid Championship 2026 report](/blog/fide-world-rapid-championship-2026).",
    },
    {
      type: "cta",
      heading: "Is your child quick at the board?",
      text: "Start with a chess assessment: a coach checks your child's level and recommends the right batch, from first moves to tournament play.",
      href: "/book-free-demo-class",
      label: "Book a Chess Assessment",
    },
  ],
  faqs: [
    {
      q: "Who won the FIDE World Blitz Championship 2026?",
      a: "Magnus Carlsen of Norway won the open title, beating Ediz Gürel of Türkiye 2½–½ in the final. Zhu Jiner of China won the women's title, beating Bodhana Sivanandan of England 3–1.",
    },
    {
      q: "How many World Blitz titles has Magnus Carlsen won?",
      a: "Ten, including the 2024 title he shared. Chess.com counts 22 world titles for him across all formats.",
    },
    {
      q: "How old is Bodhana Sivanandan?",
      a: "She was 11 when she reached the final of the Women's World Blitz Championship in December 2026. She plays for England.",
    },
    {
      q: "What is the time control in the World Blitz Championship?",
      a: "Each player gets 3 minutes for the game, plus 2 seconds for every move, starting from move one.",
    },
    {
      q: "What is an armageddon game in chess?",
      a: "It is a single deciding game in which White gets more time, but a draw counts as a win for Black. Carlsen won one against Yu Yangyi to reach the 2026 final.",
    },
    {
      q: "Who won the Swiss stage of the World Blitz Championship 2026?",
      a: "Hans Niemann of the USA, with 15 points from 19 games. He then lost his semi-final to Ediz Gürel, because the title is decided by a knockout between the top four.",
    },
  ],
};

export default post;

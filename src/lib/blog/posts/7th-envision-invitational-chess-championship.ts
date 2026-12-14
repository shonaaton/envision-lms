import type { BlogPost } from "@/lib/blog/types";
import { ENVISION_INVITATIONAL_7_ROUNDS } from "@/lib/blog/envisionInvitational7Rounds";

/**
 * Report on the 7th Envision Invitational (FIDE-rated players only) at the
 * Haridevpur centre, December 2026.
 *
 * Standings, ratings, titles and Buchholz come from the owner's Swiss-Manager
 * "Final ranking" screenshot (2026-12-14); every board of all six rounds from
 * the result screens (envisionInvitational7Rounds.ts). Accelerated pairings
 * confirmed by the owner. The owner described the field (an IM playing, Anustoop
 * Biswas the only IM-norm holder, senior players K.K. Chatterjee, Hrishikesh Kumar Banik and Ambarish
 * Sharma). Classical (standard) ratings were looked up on ratings.fide.com on
 * 2026-12-14 - the sheet's Elo column is FIDE rapid, which badly understates
 * classical players (IM Aayush Bhattacherjee: rapid 1756, classical 2434).
 * Strength and upsets in the copy use classical. Podium photos (owner-sent, 2026-12-14) identify the top three; the cover is
 * cropped from the champion's. Game photos are the academy's own, one per board - near-duplicate
 * shots in the folder were left out. Captions describe the scene and do not
 * name players, because the photos were not labelled.
 */
const IMG = "/blog/7th-envision-invitational-chess-championship";
const CREDIT_NOTE = "Photo: Envision Chess Academy";

const post: BlogPost = {
  slug: "7th-envision-invitational-chess-championship",
  title: "7th Envision Invitational Chess Championship Results | Envision",
  h1: "7th Envision Invitational Chess Championship: Abir Mitra Wins a Rated-Only Field at Haridevpur",
  description:
    "Abir Mitra won the 7th Envision Invitational Chess Championship with 5/6, beating an IM rated 2434 in the last round of a 33-player FIDE-rated-only field.",
  keyword: "envision invitational chess championship",
  keywords: [
    "envision invitational chess championship",
    "7th envision invitational",
    "fide rated chess tournament kolkata",
    "rated chess tournament haridevpur",
    "abir mitra chess",
    "anustoop biswas",
    "kolkata chess tournament december 2026",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "Only FIDE-rated players were invited, and 33 of them came: an IM, a FM, a CM and six players rated over 2100 in classical chess. Abir Mitra (1830) beat four of them and took the title with 5 points from 6 rounds.",
  publishedAt: "2026-12-14",
  updatedAt: "2026-12-14",
  relatedCourses: ["semi-pro-chess-course", "pro-chess-course"],
  relatedPosts: [
    "how-to-get-fide-rating-india",
    "top-chess-academies-in-kolkata",
    "online-chess-tournaments-for-students",
    "how-to-choose-a-chess-coach",
  ],
  priority: 111,
  featuredImage: {
    src: `${IMG}/featured.jpg`,
    width: 1200,
    height: 630,
    alt: "Champion Abir Mitra holds the 7th Envision Invitational trophy and his prize envelope at the door of the Envision Chess Academy Haridevpur branch, with NI Saikat Mullick and FI Sayan Bose.",
    credit: CREDIT_NOTE,
    caption:
      "Champion of the 7th Envision Invitational: Abir Mitra (FIDE 1830 classical) with the winner's trophy, presented by NI Saikat Mullick and FI Sayan Bose, co-founder and chief mentor, after scoring 5 out of 6.",
  },
  body: [
    {
      type: "p",
      text: "The **7th Envision Invitational Chess Championship** was played at our [Haridevpur centre](/chess-academy-in-kolkata/haridevpur) in December 2026, and it was the strongest edition so far. Entry was by invitation and **only FIDE-rated players were allowed**, so every one of the **33 players** in the hall carried an international rating. When the six rounds were over, **Abir Mitra** stood alone at the top with **5 points**, half a point clear of three players, **FM Anustoop Biswas** among them - and he got there by beating four players rated 120 to 600 points above him in classical chess, the last of them an International Master.",
    },
    {
      type: "callout",
      title: "The tournament at a glance",
      text: "**Event:** 7th Envision (ECA) Invitational, FIDE-rated players only. **Venue:** Envision Chess Academy, Haridevpur Branch, Kolkata. **Players:** 33, classical ratings from 1411 to 2434, average about 1811 (30 players with a classical rating). **Format:** Swiss, six rounds, accelerated pairings, ties split by Buchholz. **Champion:** Abir Mitra (1830), 5 points. **Runner-up:** FM Anustoop Biswas (2213), 4½. **Third:** Shuvam Roy (1856), 4½. Ratings are FIDE classical.",
    },
    {
      type: "image",
      src: `${IMG}/tournament-hall.webp`,
      width: 1040,
      height: 780,
      caption: "The Haridevpur playing hall during a round: every table full, every game with a clock.",
      alt: "A wide view of the Haridevpur centre with about a dozen players at green-and-white boards on red and orange tables, under an air conditioner and a wall chessboard.",
    },
    { type: "h2", id: "a-rated-only-field", text: "A rated-only field, and why that matters" },
    {
      type: "p",
      text: "Most local open tournaments mix rated and unrated players, which means the early rounds often pair a strong player with a complete newcomer. The Envision Invitational does the opposite. By inviting **only FIDE-rated players**, every pairing from round one was a real game between two players who already compete in rated events. There were no easy points on offer, and it showed in the final table: the winner dropped a point, and eight players finished on 4 out of 6.",
    },
    {
      type: "p",
      text: "By FIDE classical rating, **15 of the players were rated 1800 or above, 11 were over 1900 and six were over 2100**. The strongest of them was an International Master, **IM Aayush Bhattacherjee** (2434), followed by a FIDE Master and IM-norm holder, **FM Anustoop Biswas** (2213), and long-time names of Kolkata chess such as **Hrishikesh Kumar Banik** (2148), **Soham Dey** (2144), **Ambarish Sharma** (2131), **Arpan Das** (2101) and Candidate Master **CM K.K. Chatterjee** (1951). Alongside them sat the younger generation, several of them still in school, playing seniors they would normally only meet in the later rounds of a big open.",
    },
    {
      type: "image",
      src: `${IMG}/senior-players-at-the-board.webp`,
      width: 1040,
      height: 780,
      caption: "Two experienced players weigh up a quiet middlegame, the clock between them.",
      alt: "Two adult players in sweaters lean over a green-and-white board with a digital clock in front of it, one with his hand at his chin, the other studying the position.",
    },
    {
      type: "p",
      text: "If you are a parent wondering what it takes to play in an event like this, our guide on [how to get a FIDE rating in India](/blog/how-to-get-fide-rating-india) explains the first rated tournament, the registration with AICF and how a first rating is earned.",
    },
    { type: "h3", id: "rapid-or-classical-rating", text: "Rapid or classical: which rating shows who is stronger?" },
    {
      type: "p",
      text: "The tournament sheet lists each player's **FIDE rapid rating**, and that is what the pairing program used to seed the field. But many strong players play mostly classical chess, so their rapid rating can sit far below their real strength. The clearest example is **IM Aayush Bhattacherjee**: rated **1756 in rapid** but **2434 in classical** - an International Master who was 14th on the pairing list. Hrishikesh Kumar Banik (rapid 1918, classical 2148) and Soham Dey (1906, 2144) are the same story.",
    },
    {
      type: "p",
      text: "So in this report we judge **who was the stronger player by FIDE classical (standard) rating**, checked on the FIDE rating site on 14 December 2026. Three players have no classical rating yet (Suvom Maji, Daibik Saha and Dhanshiri Sinha); for their games we compare rapid ratings instead. The final table below shows both.",
    },
    { type: "h2", id: "accelerated-pairings", text: "Accelerated pairings: tough games from round one" },
    {
      type: "p",
      text: "The tournament was paired with **accelerated pairings**, and that is a big part of why it was so hard to win.",
    },
    {
      type: "p",
      text: "In an ordinary Swiss, round one splits the field into a top half and a bottom half by rating and pairs them against each other: seed 1 plays seed 17, seed 2 plays seed 18, and so on. The strongest players usually win those games, and the real battles between them only start in the middle rounds. In a short, six-round event that can leave several players on a perfect score who have hardly met each other.",
    },
    {
      type: "p",
      text: "**Accelerated pairings** fix that. For the first rounds only, the higher-rated group is given a **virtual point** for pairing purposes, so the pairing program treats them as if they had already won a game. The strong players are therefore paired with each other straight away, and the rest of the field plays each other too. The virtual point is **never added to anyone's real score** - it is removed once it has done its job, and the final table counts only the points won at the board.",
    },
    {
      type: "p",
      text: "You can see it in the round-one pairings below: seeds 1 to 16 on the pairing list played each other (1 against 9, 2 against 10, 3 against 11 and so on), while seeds 17 to 33 met in their own group. So on day one, FM Anustoop Biswas faced Sayan Barua, Abir Mitra faced CM K.K. Chatterjee - a game he won - and Hrishikesh Kumar Banik beat IM Aayush Bhattacherjee. For players, this means **strong opposition in every round**; for the tournament, it means a clearer, fairer final order after only six rounds.",
    },
    { type: "h2", id: "the-podium", text: "The podium" },
    { type: "h3", id: "champion-abir-mitra", text: "Champion: Abir Mitra, 5 points" },
    {
      type: "p",
      text: "**Abir Mitra** came into the event rated **1830 in classical** - 15th of the 33 players by classical rating - and left it as the only player on **5 out of 6**. That score was built almost entirely against stronger players: **CM K.K. Chatterjee** (1951) in round 1, **Hrishikesh Kumar Banik** (2148) in round 2, **Soham Dey** (2144) in round 3 and **Saptarshi Talukdar** (1886) in round 4 took him to 4 out of 4. His only loss came in round 5 against FM Anustoop Biswas, and he answered it in the best possible way: in the last round he beat **IM Aayush Bhattacherjee**, the strongest player in the field at **2434 classical**, to finish alone in first place. Four wins over players rated 120 to 604 points above him is a performance far above his rating. He received the championship trophy at the centre after the final round.",
    },
    {
      type: "image",
      src: `${IMG}/champion-abir-mitra.webp`,
      width: 900,
      height: 1200,
      caption: "Champion Abir Mitra receives the trophy from our coach, National Instructor Saikat Mullick, and FIDE Instructor Sayan Bose, co-founder and chief mentor of Envision Chess Academy, outside the Haridevpur branch.",
      alt: "Abir Mitra, a boy in a black jacket, holds the champion's trophy and a prize envelope at the entrance of Envision Chess Academy's Haridevpur branch, with NI Saikat Mullick in a patterned shirt and FI Sayan Bose in a grey T-shirt beside him.",
    },
    { type: "h3", id: "runner-up-anustoop-biswas", text: "Runner-up: FM Anustoop Biswas, 4½ points" },
    {
      type: "p",
      text: "**FM Anustoop Biswas** (2213 classical), an IM-norm holder and the top seed on the pairing list, finished on **4½ points** and took second place. He beat Sayan Barua, Sanjib Mali and, in round 5, the leader Abir Mitra, and drew with Soham Dey, Hrishikesh Kumar Banik and Shuvam Roy. He tied on points with two other players and on Buchholz (22.5) with one of them, which shows just how close the race at the top was. For a favourite, a rated-only Swiss is the hardest kind of event to win outright: every opponent is rated, and every opponent is trying to beat the favourite.",
    },
    {
      type: "image",
      src: `${IMG}/runner-up-anustoop-biswas.webp`,
      width: 900,
      height: 1200,
      caption: "Runner-up FM Anustoop Biswas receives his prize from our coach, National Instructor Saikat Mullick.",
      alt: "FM Anustoop Biswas, in a striped shirt, receives a prize envelope from NI Saikat Mullick, in a patterned shirt, at the entrance of the Haridevpur branch, under the Envision Chess Academy sign.",
    },
    { type: "h3", id: "third-place-shuvam-roy", text: "Third place: Shuvam Roy, 4½ points" },
    {
      type: "p",
      text: "The surprise of the podium was **Shuvam Roy**. Rated **1856 in classical** (and 19th on the rapid pairing list), he had a bye in round 1, then drew with CM K.K. Chatterjee, beat Sayan Barua (1982) and Supratim Ghosh (1877), drew with Sayan Bhattacharjee and, in the final round, **held FM Anustoop Biswas (2213) to a draw**, 357 classical points above him. He scored **4½ points**, matched Anustoop's Buchholz of 22.5 and finished third. A performance like that, against a field of rated players, is exactly what moves a rating upward.",
    },
    {
      type: "image",
      src: `${IMG}/third-place-shuvam-roy.webp`,
      width: 900,
      height: 1200,
      caption: "Third-placed Shuvam Roy receives his prize from our coach, National Instructor Saikat Mullick.",
      alt: "Shuvam Roy, in a checked shirt and jeans, shakes hands with NI Saikat Mullick and receives a prize envelope at the entrance of the Haridevpur branch.",
    },
    {
      type: "p",
      text: "Just off the podium, **Ambarish Sharma** (2131) also made 4½ but finished fourth on tiebreak, and **Hrishikesh Kumar Banik** (2148) was fifth with 4 points and the highest Buchholz in the whole event, 25 - a sign of how tough his pairings were.",
    },
    {
      type: "image",
      src: `${IMG}/wooden-board-game.webp`,
      width: 1200,
      height: 900,
      caption: "A senior player and a young challenger on a wooden board.",
      alt: "A bearded adult in a striped shirt plays a boy in a black jacket on a wooden chessboard, a red digital clock at the side of the board.",
    },
    { type: "h2", id: "final-standings", text: "Final standings" },
    {
      type: "p",
      text: "The full final ranking, as printed by the tournament software. **Classical** is the player's FIDE classical (standard) rating and **Rapid** the FIDE rapid rating the tournament was seeded on (- means no rating in that list); **Pts** is points from six rounds and **BH** is the Buchholz tiebreak (the sum of your opponents' scores). Players on equal points and equal Buchholz share a rank, shown with **=**.",
    },
    {
      type: "table",
      caption: "7th Envision Invitational Chess Championship - final ranking",
      head: ["Rank", "Player", "Title", "Classical", "Rapid", "Pts", "BH"],
      rows: [
        ["1", "**Abir Mitra**", "", "1830", "1822", "5", "22"],
        ["2=", "**Anustoop Biswas**", "FM", "2213", "2201", "4½", "22.5"],
        ["2=", "**Shuvam Roy**", "", "1856", "1712", "4½", "22.5"],
        ["4", "Ambarish Sharma", "", "2131", "1951", "4½", "20.5"],
        ["5", "Hrishikesh Kumar Banik", "", "2148", "1918", "4", "25"],
        ["6=", "Supratim Ghosh", "", "1877", "1813", "4", "21.5"],
        ["6=", "Sayan Bhattacharjee", "", "1755", "1742", "4", "21.5"],
        ["8", "Aayush Bhattacherjee", "IM", "2434", "1756", "4", "20"],
        ["9", "Rounaq Biswas", "", "1795", "1745", "4", "18"],
        ["10", "Soumalya Mondal", "", "1974", "1930", "4", "17"],
        ["11", "Saptarshi Talukdar", "", "1886", "1800", "3½", "23.5"],
        ["12", "Soham Dey", "", "2144", "1906", "3½", "22.5"],
        ["13", "Ayush Nath", "", "1985", "1912", "3½", "21.5"],
        ["14", "Debapriyo Saha", "", "1959", "1721", "3½", "18"],
        ["15=", "Sayan Barua", "", "1982", "1836", "3", "19.5"],
        ["15=", "Spandan Roy", "", "1753", "1749", "3", "19.5"],
        ["17", "Asmit Samanta", "", "1538", "1440", "3", "19"],
        ["18", "Subhandri Maity", "", "1601", "1521", "3", "18"],
        ["19", "Aarth Dutta", "", "1430", "1705", "3", "17.5"],
        ["20", "Anuraj Singha", "", "1613", "-", "3", "17"],
        ["21", "Riton Bhattacharya", "", "1536", "1526", "3", "16.5"],
        ["22=", "K.K. Chatterjee", "CM", "1951", "1997", "2½", "21"],
        ["22=", "Sanjib Mali", "", "1777", "1820", "2½", "21"],
        ["24=", "Arpan Das", "", "2101", "1991", "2½", "15"],
        ["24=", "Debajit Pal", "", "1524", "1479", "2½", "15"],
        ["26", "Sharnav Roy", "", "1449", "1551", "2½", "14"],
        ["27", "Eishaanav Chakraborty", "", "1554", "1569", "2", "17.5"],
        ["28", "Ayush Goswami", "", "1629", "1457", "2", "17"],
        ["29", "Daibik Saha", "", "-", "1549", "2", "15.5"],
        ["30", "Ankita Sahu", "", "1411", "1540", "2", "13"],
        ["31", "Navonil Chakraborty", "", "1502", "1489", "2", "12.5"],
        ["32", "Suvom Maji", "", "-", "1590", "1", "14.5"],
        ["33", "Dhanshiri Sinha", "", "-", "1507", "1", "13"],
      ],
    },
    {
      type: "image",
      src: `${IMG}/two-young-players.webp`,
      width: 1200,
      height: 900,
      caption: "Two of the youngest players in the hall, both FIDE-rated, at the start of a game.",
      alt: "Two young girls with glasses sit across a green-and-white board in the opening, a red digital clock on the table beside the black pieces.",
    },
    { type: "h2", id: "round-by-round", text: "Round-by-round results" },
    {
      type: "p",
      text: "Every board of all six rounds. Swipe left and right on a phone, or use the arrows and round buttons on a computer. Boards highlighted in yellow are upsets: a win over a player rated 100 or more points higher, or a draw against someone rated 150 or more points higher.",
    },
    { type: "rounds", heading: "Results, round by round", rounds: ENVISION_INVITATIONAL_7_ROUNDS },
    { type: "h2", id: "biggest-upsets", text: "The biggest upsets" },
    {
      type: "p",
      text: "Judged by FIDE classical rating, these were the biggest wins against stronger opposition:",
    },
    {
      type: "ol",
      items: [
        "**Round 6: Abir Mitra (1830) beat IM Aayush Bhattacherjee (2434)** - a 604-point gap, in the last round, for the title.",
        "**Round 6: Aarth Dutta (1430) beat CM K.K. Chatterjee (1951)** - 521 points, the second-biggest upset of the event.",
        "**Round 4: Asmit Samanta (1538) beat Debapriyo Saha (1959)** - 421 points, from the last seed on the pairing list.",
        "**Round 2: Abir Mitra (1830) beat Hrishikesh Kumar Banik (2148)** - 318 points.",
        "**Round 3: Abir Mitra (1830) beat Soham Dey (2144)** - 314 points, for 3 out of 3.",
        "**Round 1: Hrishikesh Kumar Banik (2148) beat IM Aayush Bhattacherjee (2434)** - 286 points, on the very first day.",
        "**Round 2: Saptarshi Talukdar (1886) beat Arpan Das (2101)** - 215 points, part of Saptarshi's 3 out of 3 start.",
        "**Round 2: Aarth Dutta (1430) beat Ayush Goswami (1629)** and **Sanjib Mali (1777) beat Soumalya Mondal (1974)** - both close to 200 points.",
        "**Round 6: Rounaq Biswas (1795) beat Sayan Barua (1982)** - 187 points, which lifted Rounaq to 4 points.",
      ],
    },
    {
      type: "p",
      text: "Some of the best results were draws. **Sayan Bhattacharjee (1755)** held both **Hrishikesh Kumar Banik (2148)** and **Ambarish Sharma (2131)**, close to 400 points above him each time. **Shuvam Roy (1856) held FM Anustoop Biswas (2213)** in the final round to secure his podium place, and **Sanjib Mali (1777)** drew with **Arpan Das (2101)** in round 1.",
    },
    {
      type: "p",
      text: "Why classical, not the rapid ratings on the sheet? On rapid ratings, IM Aayush Bhattacherjee (1756) beating CM K.K. Chatterjee (1997) would look like an upset - but in classical chess he is rated 483 points higher, and that is the truer picture of who was the stronger player.",
    },
    { type: "h2", id: "stories-from-the-boards", text: "Stories from the boards" },
    {
      type: "p",
      text: "A Swiss tournament is never only about the top three. A few results stood out from the table:",
    },
    {
      type: "ul",
      items: [
        "**The last seed punched well above his rating.** Asmit Samanta started 33rd on the pairing list and finished 17th with 3 points, including a 421-point upset, a 50% score against a rated-only field.",
        "**Rating did not decide the order.** Of the six players rated over 2100 in classical, only Anustoop Biswas reached the podium, while the champion (1830) and the third-placed player (1856) were both rated under 1900.",
        "**The runner-up beat the champion.** Anustoop Biswas inflicted Abir Mitra's only defeat in round 5, but three draws kept him half a point behind.",
        "**Eight players on 4 points.** From fifth to tenth place, the gaps were decided entirely by tiebreak - one more half-point in the last round would have changed half the top ten.",
        "**Experience still counts.** Senior players such as Ambarish Sharma and Hrishikesh Kumar Banik stayed in the race to the final round, and the young players who faced them came away with games worth studying for months.",
      ],
    },
    {
      type: "image",
      src: `${IMG}/young-players-against-adults.webp`,
      width: 1040,
      height: 780,
      caption: "Juniors and seniors at neighbouring boards - in a rated-only event, age is no guide to strength.",
      alt: "A boy in a hooded sweater and a girl behind him sit at a board facing a bearded adult player, with a second board and a digital clock in the background.",
    },
    {
      type: "image",
      src: `${IMG}/girl-and-boy-at-the-board.webp`,
      width: 1040,
      height: 780,
      caption: "In the opening, with the clock running.",
      alt: "In the opening, a girl in a pink sweater reaches to move a piece while a boy in an orange shirt watches the board, a digital clock on the far side.",
    },
    {
      type: "image",
      src: `${IMG}/deep-in-thought.webp`,
      width: 1200,
      height: 900,
      caption: "Head in hand: the concentration a six-round rated event demands.",
      alt: "Two boys, one resting his head on his hand and one in an orange shirt, study a crowded board beside a red digital clock.",
    },
    { type: "h2", id: "why-we-run-the-invitational", text: "Why we run the Envision Invitational" },
    {
      type: "p",
      text: "The invitational exists for one reason: to give players **excellent, serious practice**. It is deliberately a **closed tournament, not an open**. In a big open, the first rounds are often lopsided, with strong players collecting easy points against beginners and the real games only starting halfway through. Here, every player is FIDE-rated and invited, so **every single game is a real fight** from the first round to the last.",
    },
    {
      type: "ul",
      items: [
        "**Stronger players get no easy rounds.** Rated players meet opponents of equal strength back to back, round after round, which is exactly the kind of pressure that sharpens preparation, calculation and nerves before bigger events.",
        "**Lower-rated players get a rare chance.** A player rated 1500 or 1600 gets to sit across from an IM, a FM, a CM and seasoned club players, and test their game against much stronger opponents - the fastest way to find out what to improve next.",
        "**Every game counts.** With no mismatched pairings to pad the score, the final table is an honest picture of how each player handled a full event against rated opposition.",
      ],
    },
    {
      type: "p",
      text: "Seven editions in, the invitational has become a meeting point for Kolkata's rated players: students from our batches play in the same hall as titled players and seniors who have been playing in the city for decades. For a young player, one round against an FM or an IM teaches more than a week of easy games.",
    },
    {
      type: "p",
      text: "It also fits the way we coach. Our students learn to prepare for an opponent, keep a scoresheet, manage the clock and, most importantly, go back over their games afterwards with a coach. Players in the [semi-pro chess course](/semi-pro-chess-course) and the [pro chess course](/pro-chess-course) bring their tournament games to class, where the mistakes from a weekend event become the next week's lesson.",
    },
    {
      type: "image",
      src: `${IMG}/long-table-of-games.webp`,
      width: 1040,
      height: 780,
      caption: "Several games side by side along one table.",
      alt: "Players of different ages at a long table with several chessboards and digital clocks, a boy in a red T-shirt in the foreground moving a white piece.",
    },
    {
      type: "image",
      src: `${IMG}/juniors-and-seniors.webp`,
      width: 1040,
      height: 780,
      caption: "Every seat taken, from school students to experienced club players.",
      alt: "Two boards in play: a boy in a black tracksuit faces a young player, and a man in a white T-shirt plays a boy in a blue sweater beside a red clock.",
    },
    {
      type: "image",
      src: `${IMG}/top-boards.webp`,
      width: 1040,
      height: 780,
      caption: "Three games side by side, players of every age deep in thought.",
      alt: "A row of three boards on red tables, with adult players in the foreground studying their positions and more players further down the row.",
    },
    {
      type: "image",
      src: `${IMG}/middle-boards.webp`,
      width: 1040,
      height: 780,
      caption: "The top boards, where the race for first place was decided.",
      alt: "The top boards: a young man in a striped shirt plays a player in a yellow shirt in the foreground, with the other leading games behind them.",
    },
    {
      type: "image",
      src: `${IMG}/rows-of-boards.webp`,
      width: 1040,
      height: 780,
      caption: "Rows of boards, rows of clocks: every player in the event was FIDE-rated.",
      alt: "Several boys and young men at two rows of chessboards with digital clocks, one boy in a green sweater leaning over his position.",
    },
    {
      type: "image",
      src: `${IMG}/watching-the-games.webp`,
      width: 1040,
      height: 780,
      caption: "National Instructor Sayantan Chandra, co-founder of Envision Chess Academy and head of our Bowbazar branch, watches the games during a round.",
      alt: "National Instructor Sayantan Chandra, in a teal kurta, stands among the tables watching the games, while players of all ages sit at boards around him.",
    },
    { type: "h2", id: "play-at-haridevpur", text: "Play and train at Haridevpur" },
    {
      type: "p",
      text: "The Haridevpur centre runs the academy's largest offline schedule under FIDE Instructor Sayan Bose, with batches on weekday evenings and through the weekend and regular tournament preparation for students who are ready to play rated events. Families who prefer to learn from home can join the same coaches online. Read more about the [chess academy in Haridevpur](/chess-academy-in-kolkata/haridevpur) or see all of our [centres across Kolkata](/chess-academy-in-kolkata).",
    },
    {
      type: "cta",
      heading: "Want to play events like this one?",
      text: "Start with a chess assessment: a coach checks your child's level and tells you which batch, and which tournaments, are the right next step.",
      href: "/book-free-demo-class",
      label: "Book a Chess Assessment",
    },
  ],
  faqs: [
    {
      q: "What are accelerated pairings in a chess tournament?",
      a: "In the first rounds of a Swiss, the higher-rated group is given a virtual point for pairing only, so strong players meet each other from round one instead of playing much lower-rated opponents. The virtual point is removed later and never counts in the final score.",
    },
    {
      q: "Who won the 7th Envision Invitational Chess Championship?",
      a: "Abir Mitra (FIDE 1830 classical) won with 5 points from 6 rounds, beating IM Aayush Bhattacherjee (2434) in the last round. FM Anustoop Biswas (2213) was second and Shuvam Roy (1856) third, both on 4½ points.",
    },
    {
      q: "Where was the 7th Envision Invitational played?",
      a: "At the Haridevpur branch of Envision Chess Academy in Kolkata, in December 2026.",
    },
    {
      q: "Who could play in the Envision Invitational?",
      a: "Only FIDE-rated players, by invitation. 33 players took part, with classical ratings from 1411 to 2434, including an IM, a FM and a CM.",
    },
    {
      q: "How were ties broken?",
      a: "By Buchholz, the sum of each player's opponents' scores. Players level on both points and Buchholz share a rank in the final table.",
    },
    {
      q: "How can my child start playing rated tournaments?",
      a: "A child needs an AICF registration and a FIDE ID, then plays rated events to earn a first rating. Our coaches help students choose their first rated tournaments once they are ready.",
    },
  ],
};

export default post;

import type { BlogPost } from "@/lib/blog/types";

const post: BlogPost = {
  slug: "how-to-get-fide-rating-india",
  title: "How to Get a FIDE Rating in India: Step by Step | Envision",
  h1: "How to Get a FIDE Rating in India: A Step-by-Step Guide",
  description:
    "How a child gets a first FIDE rating in India: AICF registration and FIDE ID, choosing rated tournaments, the minimum games, the 1400 floor and how to prepare.",
  keyword: "how to get FIDE rating in India",
  keywords: [
    "how to get FIDE rating in India",
    "FIDE rating for kids",
    "how to get FIDE ID in India",
    "AICF registration",
    "FIDE rated tournaments in India",
    "minimum FIDE rating",
    "FIDE rating calculation",
  ],
  category: "tournaments-and-ratings",
  excerpt:
    "A FIDE rating is the international measure of a chess player's strength, and in India the route to one runs through AICF registration and rated tournaments. Here is the process, what the rules require and how to prepare a child for it.",
  publishedAt: "2026-10-05",
  updatedAt: "2026-10-05",
  relatedCourses: ["semi-pro-chess-course", "pro-chess-course", "intermediate-chess-course"],
  relatedPosts: ["7th-envision-invitational-chess-championship", "chess-tactics-forks-pins-skewers", "how-to-choose-a-chess-coach", "how-online-chess-classes-work", "why-chennai-is-the-chess-capital-of-india"],
  priority: 60,
  body: [
    {
      type: "p",
      text: "To get a FIDE rating in India, a player **registers with the All India Chess Federation (AICF)**, which gives them a **FIDE ID**, then plays in **FIDE-rated tournaments** against rated opponents. Once they have enough rated games and a qualifying result, FIDE publishes their first rating on its monthly rating list. Under the current regulations the lowest published rating is **1400**.",
    },
    {
      type: "p",
      text: "For parents the process can feel opaque - which tournaments count, why a child played a whole event and still has no rating, what a \"good\" first rating is. This guide walks through it in order. Rules are set by FIDE and the AICF and do change, so always check the current regulations on the [FIDE ratings site](https://ratings.fide.com) and the [AICF website](https://aicf.in) before entering an event.",
    },
    { type: "h2", id: "what-is-fide-rating", text: "What is a FIDE rating?" },
    {
      type: "p",
      text: "FIDE is the international chess federation. A FIDE rating is a number that estimates a player's strength from their results against other rated players: beat a higher-rated player and your rating rises more; lose to a lower-rated one and it falls more. Because every rated game in the world feeds the same system, a 1600 in Kolkata means the same as a 1600 in London or Kuala Lumpur.",
    },
    {
      type: "p",
      text: "There are **three separate FIDE ratings**: standard (classical), rapid and blitz. Each comes only from games played at that time control, so a child can be rated in rapid but unrated in standard. Rating lists are published monthly.",
    },
    { type: "h2", id: "steps", text: "How to get a FIDE rating, step by step" },
    { type: "h3", id: "step-aicf", text: "1. Register with the AICF and get a FIDE ID" },
    {
      type: "p",
      text: "Indian players must hold a current AICF player registration to play in FIDE-rated events in India. Registration is done online on the AICF portal (often with help from your state or district chess association), renewed annually, and requires proof of identity and age. On registration, a player who does not already have one is issued a FIDE ID - the number that links every rated game they play to their record.",
    },
    { type: "h3", id: "step-tournaments", text: "2. Choose FIDE-rated tournaments" },
    {
      type: "p",
      text: "Not every tournament is rated. Look for events advertised as **FIDE rated** in the time control you want - most first ratings are standard or rapid. Your state association and the AICF calendar list upcoming events. For a first rated tournament, many families pick:",
    },
    {
      type: "ul",
      items: [
        "**Rating-restricted events** (for example \"below 1800\" or \"below 1600\"), where opponents are closer to your child's level.",
        "**Events with plenty of rated players,** because only games against rated opponents count towards a first rating.",
        "**Events close to home** for the first time, so travel does not add to the nerves.",
      ],
    },
    { type: "h3", id: "step-games", text: "3. Play enough rated games, and score" },
    {
      type: "p",
      text: "Under FIDE's current rating regulations, a first rating is published once a player has played **at least five games against FIDE-rated opponents** (these can be spread across more than one tournament) and has a result good enough for the calculated rating to reach the **1400 floor**. If an unrated player scores zero in their first event, those games are not counted - so a child who loses every game simply stays unrated, rather than starting with a low number.",
    },
    { type: "h3", id: "step-published", text: "4. Wait for the monthly list" },
    {
      type: "p",
      text: "Arbiters submit tournament results to FIDE after the event. Ratings are calculated for each monthly rating period and published at the start of the following month, so a first rating appears a few weeks after the qualifying tournament ends. You can look a player up by name or FIDE ID on the FIDE ratings site.",
    },
    {
      type: "table",
      caption: "The route to a first FIDE rating in India",
      head: ["Step", "What happens", "Who handles it"],
      rows: [
        ["Register", "AICF player registration; FIDE ID issued", "Parent, via the AICF portal or state association"],
        ["Enter", "Sign up for a FIDE-rated event", "Parent and player"],
        ["Play", "At least five games against rated opponents, with a qualifying score", "Player"],
        ["Report", "Results submitted to FIDE", "Tournament arbiter"],
        ["Publish", "Rating appears on the next monthly list", "FIDE"],
      ],
    },
    { type: "h2", id: "ready", text: "When is a child ready for rated chess?" },
    {
      type: "p",
      text: "Being ready for a rated tournament is less about a number and more about habits. A child is ready when they:",
    },
    {
      type: "ul",
      items: [
        "Know every rule, including castling, en passant, the fifty-move rule and what happens when the clock runs out - see [chess rules for beginners](/blog/chess-rules-for-beginners).",
        "Can **write their moves down** (notation) throughout a game, which is compulsory in standard-play events.",
        "Can play a long game without rushing - **using their time** is a skill of its own.",
        "Reliably spot one-move threats and basic [tactics like forks and pins](/blog/chess-tactics-forks-pins-skewers).",
        "Have played plenty of games against a clock, for example in academy tournaments.",
      ],
    },
    {
      type: "callout",
      title: "Do not rush the first rating",
      text: "A first rating is calculated from a handful of games, and a child who enters before they are ready usually stays unrated or has to climb from the floor. Waiting a few extra months for a solid tactical base tends to produce a stronger start.",
    },
    { type: "h2", id: "first-ratings", text: "What is a good first FIDE rating for a child?" },
    {
      type: "p",
      text: "Since the floor is 1400, every new rating starts there or above. For a young player, anything from the 1400s into the 1600s is a solid first rating, and the trend over the next year matters far more than the starting number. A few results from our own students give a sense of what steady coaching produces: Ahilaan Baishya reached **1602 at age 8**, Ywun Poe Mel (Sarah) **1657 at age 9** and Rudra Tiwary **1463 at age 9**. You can see these and more on our [student success stories](/success-stories) page.",
    },
    { type: "h2", id: "improve", text: "How to improve a FIDE rating" },
    {
      type: "ol",
      items: [
        "**Analyse every rated game** with a coach afterwards - especially the losses.",
        "**Train tactics daily.** Most rating points at the 1400-1800 level are won and lost to tactics.",
        "**Learn endgame technique,** so won positions are actually won. This is the heart of our [Semi-Pro Chess Course](/semi-pro-chess-course).",
        "**Build a small, sound opening repertoire** rather than memorising long lines.",
        "**Play regularly** in rated events, but leave time between them to work on what the last one showed.",
      ],
    },
    {
      type: "p",
      text: "For players who already have a rating and want to push it further, our [Pro Chess Course](/pro-chess-course) concentrates on calculation and combinations at tournament standard.",
    },
    {
      type: "cta",
      heading: "Preparing for a first rated tournament?",
      text: "Our coaches prepare students for rated events every season, from the first registration to game analysis afterwards. Book a free assessment to see where your child stands.",
      href: "/book-free-demo-class",
      label: "Book a Free Assessment",
    },
  ],
  faqs: [
    {
      q: "What is the minimum FIDE rating?",
      a: "Under the FIDE rating regulations in force since March 2024, the lowest rating FIDE publishes is 1400. A player whose calculated rating would fall below that is not published until their results improve. Always check the current regulations, as FIDE updates them periodically.",
    },
    {
      q: "How many games do you need to get a FIDE rating?",
      a: "Under the current regulations a first rating needs at least five games against FIDE-rated opponents, which can come from more than one tournament. Games against unrated players do not count towards a first rating.",
    },
    {
      q: "Do online chess games count for a FIDE rating?",
      a: "Ordinary online games on chess websites do not count towards the standard, rapid or blitz FIDE ratings, which come from over-the-board rated tournaments. FIDE runs separate online titles and events, such as the FIDE Online Arena, which are not the same as an official FIDE rating.",
    },
    {
      q: "What is the difference between an AICF ID and a FIDE ID?",
      a: "AICF registration is the Indian federation's annual player registration, required to play rated events in India. The FIDE ID is the international player number that every FIDE-rated game is recorded against. Indian players typically receive their FIDE ID through AICF registration.",
    },
    {
      q: "What age can a child get a FIDE rating?",
      a: "There is no minimum age. Children as young as six or seven get FIDE ratings, as long as they are registered and play the required games in rated events.",
    },
  ],
};

export default post;

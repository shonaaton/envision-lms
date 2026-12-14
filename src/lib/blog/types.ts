/**
 * The shape of a blog post.
 *
 * Posts are data, not free-form markup, for the same reason the course and
 * centre pages are: the page component decides the heading levels, the schema
 * and the internal links, so a post cannot ship with two H1s, an H3 with no
 * H2 above it, a diagram without alt text or a link to a page that does not
 * exist. `content.test.ts` checks every one of those against every post.
 *
 * Inline text supports exactly two marks - `[anchor](/path)` and `**bold**` -
 * which covers every contextual link and emphasis a guide needs without
 * pulling a markdown parser into the bundle.
 */

export type BlogCategory = "learn-chess" | "for-parents" | "tournaments-and-ratings" | "city-guides";

/** A square name, a1..h8. */
export type Square = string;

export type DiagramBlock = {
  type: "diagram";
  /** Piece placement, or a full FEN. Only the placement field is read. */
  fen: string;
  /** Squares tinted to show where a piece can go or what is attacked. */
  highlight?: Square[];
  /** Squares marked with a dot - targets, escape squares, empty destinations. */
  dots?: Square[];
  /** Arrows as "e2e4" pairs. */
  arrows?: string[];
  /** Board seen from black's side. */
  flipped?: boolean;
  /** The visible caption under the board. */
  caption: string;
  /**
   * What the board shows, in words, for screen readers and image search. Not a
   * repeat of the caption: it lists the pieces and squares that matter.
   */
  alt: string;
};

/** A real screenshot of the portal, served from `public/blog/<post slug>/`. */
export type ScreenshotImage = {
  src: string;
  width: number;
  height: number;
  /** Computer shots run the full column; phone shots sit side by side. */
  device: "computer" | "phone";
  caption: string;
  /** What the screen shows, for screen readers and image search. */
  alt: string;
};

export type ScreenshotBlock = { type: "screenshots"; images: ScreenshotImage[] };

/** An illustration or chart, served from `public/blog/<post slug>/`. */
export type ImageBlock = {
  type: "image";
  src: string;
  width: number;
  height: number;
  caption: string;
  /** What the picture shows, in words - the numbers, not just "a chart". */
  alt: string;
};

/**
 * An interactive match calculator: readers set each player's chance of
 * winning a single game and see the chance of winning the whole match.
 * Players are [A, B]; preset chances are percentages per game.
 */
export type MatchPredictorBlock = {
  type: "matchPredictor";
  heading: string;
  players: [string, string];
  games: number;
  presets: { label: string; aWin: number; bWin: number; note: string }[];
};

/** A multiple-choice quiz; the reader picks an answer and sees why. */
export type QuizBlock = {
  type: "quiz";
  heading: string;
  questions: { q: string; options: string[]; answer: number; explain: string }[];
};

/** One round of a tournament: every board, in pairing order. */
export type RoundResults = {
  round: number;
  /** One line on what happened, shown above the boards. */
  note: string;
  /** Who sat out with a bye, if anyone. */
  bye?: string;
  games: {
    board: number;
    white: string;
    whiteRating: string;
    result: "1-0" | "0-1" | "½-½";
    black: string;
    blackRating: string;
    /** A win over a much higher-rated player, or a big-gap draw. Highlighted. */
    upset?: boolean;
  }[];
};

/** A swipeable slideshow of round-by-round results, one slide per round. */
export type RoundsBlock = { type: "rounds"; heading: string; rounds: RoundResults[] };

export type Block =
  | { type: "h2"; id: string; text: string }
  | { type: "h3"; id: string; text: string }
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "callout"; title: string; text: string }
  | { type: "table"; caption: string; head: string[]; rows: string[][] }
  /** A call to action box. `href` is usually the demo form. */
  | { type: "cta"; heading: string; text: string; href: string; label: string }
  | DiagramBlock
  | ScreenshotBlock
  | ImageBlock
  | MatchPredictorBlock
  | QuizBlock
  | RoundsBlock;

/**
 * The post's lead photo: shown under the headline, on its blog card, as its
 * social card and as the article's schema image. 1200x630 JPEG in
 * `public/blog/<slug>/` - the social-card shape, and a format every share
 * preview (WhatsApp included) reads.
 */
export type FeaturedImage = {
  src: string;
  width: number;
  height: number;
  /** Who is in the photo and what they are doing. */
  alt: string;
  /** The visible credit line, e.g. "Photo: FIDE / Michal Walusza". */
  credit: string;
  /** Optional visible caption shown above the credit, e.g. who won. */
  caption?: string;
};

/** A real person the post is about, for schema.org `mentions`. */
export type PostPerson = { name: string; alternateName?: string; sameAs: string[] };

export type BlogPost = {
  slug: string;
  /** The `<title>`. Ends in "| Envision" and stays within about 60 characters. */
  title: string;
  h1: string;
  /** Meta description, 120-160 characters. */
  description: string;
  /** The one phrase this post is written to rank for. */
  keyword: string;
  keywords: string[];
  category: BlogCategory;
  /** Shown under the H1 as a standfirst, and on the blog index card. */
  excerpt: string;
  publishedAt: string;
  updatedAt: string;
  /** Course pages this post sends readers to, and that list this post back. */
  relatedCourses: string[];
  /**
   * City pages (`cityPages` slugs) this post supports. The city page lists the
   * post back. A post here answers a question families in that city ask - it
   * never targets the city page's own "best chess coaching / online chess
   * classes in <city>" phrases, which `content.test.ts` enforces.
   */
  relatedCities?: string[];
  /** Sibling posts for the "keep reading" block. */
  relatedPosts: string[];
  /** Higher sorts first on the blog index, the footer and the home strip. */
  priority: number;
  /** Lead photo; posts without one keep the drawn card and board thumbnail. */
  featuredImage?: FeaturedImage;
  /** People the post is about (schema.org `mentions`). */
  people?: PostPerson[];
  body: Block[];
  faqs: { q: string; a: string }[];
};

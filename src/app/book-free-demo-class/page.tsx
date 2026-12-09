import Image from "next/image";
import Link from "next/link";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import CoachesSection from "@/components/marketing/CoachesSection";
import GoogleReviews from "@/components/marketing/GoogleReviews";
import { getPublicGoogleReviews } from "@/lib/googleReviews";
import { StudentRatingsStrip } from "@/components/marketing/StudentRatingsMarquee";
import { academyLogoUrl } from "@/lib/branding";
import { coursePages, courseSessionTotal } from "@/lib/coursePages";
import { curriculumLevels } from "@/lib/demoCurriculum";
import { LEGAL_LINKS } from "@/lib/publicLinks";
import { faqSchema, publicMetadata } from "@/lib/seo";
import { studentRatingsByHonour } from "@/lib/studentRatings";
import DemoFormModal from "./DemoFormModal";
import CurriculumJourney, { type JourneyStage } from "./CurriculumJourney";
import LandingMotion from "./LandingMotion";
import ScreenTimePlanner from "./ScreenTimePlanner";
import "./landing.css";

/**
 * The "replace screen time with chess" campaign page, at the URL the old Wix
 * site used for its demo-booking page. It used to 301 to /register; now it is a
 * page of its own that ends in that same form.
 *
 * It deliberately has its own slim header (logo + one button) rather than the
 * site nav: it is where ad traffic lands, and every exit that is not the demo
 * form is a lost booking. The styles live in landing.css under `.bfd`, so
 * nothing here leaks into the rest of the site after a client-side navigation.
 *
 * Every animation is progressive: the hero animates with CSS alone, and the
 * scroll reveals only hide content once LandingMotion has run, so a crawler or
 * a visitor without JavaScript sees the whole page.
 */

const PATH = "/book-free-demo-class";
const demoHref = "/book-free-demo-class/form";

export const metadata = publicMetadata({
  path: PATH,
  title: "Replace Screen Time With Chess | Book a Free Demo | Envision Chess Academy",
  description:
    "Too much scrolling? Replace passive screen time with structured live chess coaching at Envision Chess Academy. Book a free demo class with a coach.",
  keywords: [
    "book free demo chess class",
    "free chess demo class",
    "free trial chess class for kids",
    "replace screen time with chess",
    "screen time alternatives for kids",
  ],
  imageAlt: "Envision Chess Academy student concentrating on a chess tournament game",
});

const features = [
  { icon: "◎", title: "Stay focused in class", detail: "Practise giving one problem their attention, noticing details and staying with a task before moving on." },
  { icon: "⌖", title: "Work through difficult questions", detail: "Break a challenge into smaller steps, examine the information and consider different ways to solve it." },
  { icon: "♟\uFE0E", title: "Think before answering", detail: "Pause, weigh the options and choose a response instead of rushing into the first answer." },
  { icon: "↗", title: "Plan homework and tasks", detail: "Think about what needs to happen first, what comes next and how each step affects the result." },
  { icon: "↻", title: "Learn from mistakes", detail: "Review an incorrect answer, understand where the thinking went off track and try a better approach." },
  { icon: "✦", title: "Build independent thinking", detail: "Practise explaining why a choice makes sense and taking responsibility for the next move." },
];

// Screen-time section: three costs, each a glance, not a paragraph.
const screenCosts = [
  {
    title: "Disrupted sleep",
    detail: "Screens late in the day can push back bedtime and break up rest.",
    icon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />,
  },
  {
    title: "Less active play",
    detail: "Hours of sitting build sedentary habits associated with weight gain.",
    icon: (
      <>
        <path d="M4 18v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5" />
        <path d="M6 11V8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3" />
        <path d="M3 18h18M5 18v2M19 18v2" />
      </>
    ),
  },
  {
    title: "A developing brain",
    detail: "Research links heavy use to changes in the prefrontal cortex.",
    icon: (
      <>
        <path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V6a2 2 0 0 0-3-2Z" />
        <path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1" />
      </>
    ),
  },
];

const prefrontalSkills = ["Attention", "Impulse control", "Decision-making"];

/** Side view of a brain, facing left, with the prefrontal cortex lit. Decorative. */
function BrainIllustration() {
  const outline =
    "M62 150C34 140 24 104 40 76C52 46 88 26 124 30C150 14 192 14 218 30C254 34 284 60 288 96C294 126 276 150 250 158C244 176 222 186 202 180C190 196 166 198 152 188C136 196 112 192 102 178C86 180 68 168 62 150Z";
  return (
    <svg className="brain-svg" viewBox="0 0 320 250" role="presentation">
      <defs>
        <clipPath id="bfd-brain-clip">
          <path d={outline} />
        </clipPath>
        <radialGradient id="bfd-pfc-glow" cx="0.2" cy="0.4" r="0.34">
          <stop offset="0" stopColor="#ffe66b" stopOpacity="1" />
          <stop offset="0.6" stopColor="#ffe66b" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffe66b" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* cerebellum and brain stem sit behind the cerebrum */}
      <path d="M196 176C204 200 208 214 212 236" className="brain-stem" />
      <ellipse cx="236" cy="166" rx="34" ry="22" className="brain-cerebellum" />
      <path d={outline} className="brain-body" />
      <g clipPath="url(#bfd-brain-clip)">
        <rect className="pfc" x="0" y="0" width="320" height="250" fill="url(#bfd-pfc-glow)" />
        <g className="brain-folds">
          <path d="M132 32C124 64 136 92 122 120C112 142 118 164 104 180" />
          <path d="M84 52C98 66 92 86 106 98" />
          <path d="M52 100C70 96 82 108 98 104" />
          <path d="M60 136C78 130 88 142 104 136" />
          <path d="M164 26C170 52 158 70 172 92C182 108 176 126 186 146" />
          <path d="M210 32C204 54 222 66 214 88" />
          <path d="M150 120C170 116 186 128 206 120C226 112 244 124 262 116" />
          <path d="M242 54C248 76 266 80 274 104" />
          <path d="M196 150C212 140 230 150 248 144" />
        </g>
      </g>
      <path d={outline} className="brain-edge" />
      {/* callout to the lit region */}
      <circle cx="74" cy="92" r="5" className="pfc-dot" />
      <path d="M74 92L30 30H8" className="pfc-line" />
    </svg>
  );
}

type PriceRow = [duration: string, listPrice: string, offerPrice: string, classes: string];

const plans = {
  group: {
    title: "Group Classes",
    rows: [
      ["1 month", "₹4,000", "₹3,000", "8"],
      ["3 months", "₹12,000", "₹8,000", "24"],
      ["6 months", "₹24,000", "₹14,000", "48"],
    ] as PriceRow[],
  },
  individual: {
    title: "Individual Classes",
    rows: [
      ["1 month", "₹5,500", "₹4,000", "4"],
      ["3 months", "₹16,500", "₹11,000", "12"],
      ["6 months", "₹33,000", "₹20,500", "24"],
    ] as PriceRow[],
  },
};

/** "What's included": feature, then Group and Individual (true = tick, false = dash, text = a short note). */
const included: [feature: string, group: string | boolean, individual: string | boolean][] = [
  ["Live online classes", "Small batch", "One-to-one"],
  ["Classes per week", "2", "1"],
  ["Class length", "60 min", "45 min"],
  ["Structured curriculum", true, "Customised plan"],
  ["Practice tournaments", "4 a week", "4 a week"],
  ["Worksheets", true, "Personalised"],
  ["Class recordings*", true, true],
  ["Flexible timings*", false, true],
  ["Mentor support", false, true],
  ["Certificate", true, true],
];

/** The three promises under the hero headline. */
const heroPoints = [
  {
    label: "Live online classes",
    icon: (
      <>
        <rect x="4" y="5" width="16" height="11" rx="1.5" />
        <path d="M2 19h20" />
      </>
    ),
  },
  {
    label: "Structured curriculum",
    icon: (
      <>
        <path d="M12 3 2 8l10 5 10-5-10-5Z" />
        <path d="m2 12 10 5 10-5" />
        <path d="m2 16 10 5 10-5" />
      </>
    ),
  },
  {
    label: "Weekly practice tournaments",
    icon: (
      <>
        <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
        <path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" />
        <path d="M12 14v3M8 21h8M9 17h6v4H9z" />
      </>
    ),
  },
];

/** The hero's fee strip: the same `plans` the fees section shows, so the two never disagree. */
/**
 * The section under the hero: the five programme deliverables, then the portal
 * tools a family uses between classes. Only tools that exist in the student
 * portal today are listed (Chess Openings stays off until it goes on sale).
 */
const deliverables = [
  {
    title: "Live instructor-led sessions",
    detail: "Real-time classes with an Envision coach who watches your child think, move by move.",
    icon: (
      <>
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <circle cx="12" cy="9" r="2.4" />
        <path d="M8.5 14a3.5 3.5 0 0 1 7 0M8 20h8M12 16v4" />
      </>
    ),
  },
  {
    title: "Structured chess curriculum",
    detail: "Five stages and fifteen levels, each class building on the one before it.",
    icon: (
      <>
        <path d="M12 3 2 8l10 5 10-5-10-5Z" />
        <path d="m2 12 10 5 10-5" />
        <path d="m2 16 10 5 10-5" />
      </>
    ),
  },
  {
    title: "Individual performance assessment",
    detail: "A level check at the demo, level exams in the Exam Center and written coach feedback every month.",
    icon: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M9 3h6v3H9zM8.5 12l2 2 4-4.5M8.5 17.5h7" />
      </>
    ),
  },
  {
    title: "Practice assignments",
    detail: "Homework after each class, checked by the coach, so learning keeps going between sessions.",
    icon: (
      <>
        <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
        <path d="M14 3v6h6M8 13h8M8 17h5" />
      </>
    ),
  },
  {
    title: "Progress tracking",
    detail: "Attendance, homework scores, exam results and tournament games, all in the parent portal.",
    icon: (
      <>
        <path d="M3 3v18h18" />
        <path d="m7 15 4-4 3 3 6-7" />
        <path d="M16 7h4v4" />
      </>
    ),
  },
];

/** Portal tools, as [name, what it does]. */
const practiceTools: [string, string][] = [
  ["Tactics Trainer", "Puzzles matched to their level"],
  ["Learn Chess lessons", "Interactive step-by-step lessons"],
  ["Play vs Computer", "Practice games at any strength"],
  ["Analysis Board", "Replay and study their games"],
  ["King Hunt", "Checkmate drills"],
  ["Square Trainer", "Board vision and coordinates"],
];
const parentTools: [string, string][] = [
  ["Weekly tournaments", "Rated games, standings and results"],
  ["Ask the Coach", "Send a position or question any time"],
  ["Monthly coach feedback", "A written report on how they are doing"],
  ["Exam Center", "Level exams with certificates"],
  ["Parent-teacher meetings", "Talk through progress with the coach"],
  ["Chess profile", "Ratings, games and progress in one place"],
];

const heroFormats = [
  {
    kind: "group",
    plan: plans.group,
    facts: "8 classes/month · 60 min each · 2 per week",
    icon: (
      <>
        <circle cx="12" cy="8" r="3" />
        <circle cx="5" cy="10" r="2.2" />
        <circle cx="19" cy="10" r="2.2" />
        <path d="M6.5 19a5.5 5.5 0 0 1 11 0Z" />
        <path d="M1.5 18.5a3.8 3.8 0 0 1 4.6-3.7M22.5 18.5a3.8 3.8 0 0 0-4.6-3.7" />
      </>
    ),
  },
  {
    kind: "individual",
    plan: plans.individual,
    facts: "4 classes/month · 45 min each · 1 per week",
    icon: (
      <>
        <circle cx="12" cy="8" r="3.6" />
        <path d="M5 20a7 7 0 0 1 14 0Z" />
      </>
    ),
  },
];


/**
 * The road from first move to a FIDE rating. The goals are the academy's own
 * framing of each stage; the levels and topics underneath are read from the
 * taught syllabus, so the page cannot advertise a session nobody teaches.
 * (U+FE0E keeps the pawn a text glyph; iOS otherwise draws it as an emoji.)
 */
const journeyCopy = [
  {
    tier: "beginner",
    icon: "♟︎",
    goal: "Learn the game the right way",
    square: "e2",
    milestone: "For starters",
    outcome: "Plays a complete game by every rule, and checkmates with queen and rooks.",
  },
  {
    tier: "intermediate",
    icon: "♞",
    goal: "Sharpen tactics and calculation",
    square: "e4",
    milestone: "For starters",
    outcome: "Spots forks, pins and skewers, and finds mates in two and three.",
  },
  {
    tier: "semi_pro",
    icon: "♝",
    goal: "Start playing tournaments",
    square: "e5",
    milestone: "Tournament debut",
    outcome: "Tournament-ready: sound endgame technique and an opening repertoire.",
  },
  {
    tier: "pro",
    icon: "♜",
    goal: "Push for a FIDE rating",
    square: "e6",
    milestone: "FIDE rating push",
    outcome: "Calculates deep combinations and sacrifices that win rated games.",
  },
  {
    tier: "masters",
    icon: "♛",
    goal: "Achieve a FIDE rating and fight to improve it",
    square: "e7",
    milestone: "FIDE rated & climbing",
    outcome: "Plays positional, strategic chess built to keep the rating climbing.",
  },
];

const TOPIC_LIMIT = 6;

/** The first distinct teaching topics of a level, without revision days or difficulty tiers. */
function keyTopics(topics: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of topics) {
    if (/revision|practice|model game/i.test(raw)) continue;
    const short = raw
      .split(",")[0]
      .replace(/\s(Easy|Medium|Hard|Mixed)\b/g, "")
      .replace(/\s(Day|Part) \d+$/i, "")
      .trim();
    if (seen.has(short.toLowerCase())) continue;
    seen.add(short.toLowerCase());
    out.push(short);
  }
  return { topics: out.slice(0, TOPIC_LIMIT), more: Math.max(0, out.length - TOPIC_LIMIT) };
}

const journeyStages: JourneyStage[] = journeyCopy.flatMap((copy) => {
  const page = coursePages.find((course) => course.tier === copy.tier);
  if (!page) return [];
  return [
    {
      id: copy.tier,
      icon: copy.icon,
      name: page.navLabel.replace(/ Course$/, ""),
      goal: copy.goal,
      square: copy.square,
      milestone: copy.milestone,
      outcome: copy.outcome,
      levels: curriculumLevels(copy.tier).map((level) => ({
        name: level.name,
        sessions: level.sessions.length,
        ...keyTopics(level.sessions.map((session) => session.topic)),
      })),
    },
  ];
});

const totalSessions = coursePages.reduce((total, page) => total + courseSessionTotal(page.tier), 0);
const totalLevels = coursePages.reduce((total, page) => total + curriculumLevels(page.tier).length, 0);

const steps = [
  { title: "Book a free demo", detail: "Book a free online demo and meet an Envision coach." },
  { title: "Meet the coach", detail: "The coach explores a few positions and understands what your child knows." },
  { title: "Get the right level", detail: "Receive a recommendation for the stage that fits your child." },
  { title: "Learn and practise", detail: "Attend live classes, complete assignments and take part in tournaments." },
  { title: "Follow their progress", detail: "Use the parent portal to see attendance, feedback, results and milestones." },
];

const faqs = [
  {
    q: "Does my child need to know chess already?",
    a: "No. Complete beginners are welcome. The coach assesses the child's current understanding and recommends the right starting session.",
  },
  { q: "Are classes online or offline?", a: "Both. Live online classes are available across India and internationally." },
  {
    q: "How often do students attend classes?",
    a: "The standard learning rhythm is two live classes per week. Each level contains 16 sessions and takes approximately two months.",
  },
  {
    q: "Can parents track their child's progress?",
    a: "Yes. The academy portal gives parents access to attendance, assignment scores, tournament results, progress reports and other learning updates.",
  },
  {
    q: "Is the assessment free?",
    a: "Yes. The demo is a no-obligation assessment with a coach. Your child gets to experience the class and you receive a level recommendation.",
  },
  {
    q: "Will chess automatically improve school marks or memory?",
    a: "No academy should promise that. Chess gives children structured practice in planning, calculation, evaluating options and reviewing mistakes. Whether those skills transfer to school performance varies, and research does not justify guaranteed academic outcomes.",
  },
];

/** Whole-percent saving of a fee row's offer price against its list price. */
function savePercent([, listPrice, offerPrice]: PriceRow) {
  const amount = (price: string) => Number(price.replace(/[^\d]/g, ""));
  return Math.round((1 - amount(offerPrice) / amount(listPrice)) * 100);
}

/** Poppins draws an unfamiliar ₹ and fallback fonts draw it small, so the sign is drawn to the digits' height. */
function Rupees({ value }: { value: string }) {
  return value.startsWith("₹") ? (
    <>
      <svg className="rs" viewBox="0 0 12 18" role="img" aria-label="₹">
        <path d="M1 1.5h10M1 6h10M3 1.5h2.2a4.3 4.3 0 0 1 0 8.6H1.5L9 17" />
      </svg>
      {value.slice(1)}
    </>
  ) : (
    <>{value}</>
  );
}

/** One word per mask, so the headline rises in word by word. `start` offsets the stagger across fragments. */
function Words({ text, start = 0 }: { text: string; start?: number }) {
  return (
    <>
      {text.split(" ").map((word, index) => (
        // The space sits outside the mask: trailing whitespace inside an inline-block collapses.
        <Fragment key={index}>
          <span className="wm">
            <span className="w" style={{ "--i": start + index } as CSSProperties}>
              {word}
            </span>
          </span>{" "}
        </Fragment>
      ))}
    </>
  );
}

function SectionHead({ eyebrow, title, children, id }: { eyebrow: string; title?: ReactNode; children?: ReactNode; id?: string }) {
  return (
    <div className="section-head" data-reveal>
      <div className="eyebrow">{eyebrow}</div>
      {title ? <h2 id={id}>{title}</h2> : null}
      {children ? <p>{children}</p> : null}
    </div>
  );
}

/**
 * The booking button that closes every second section. It replaced a sticky
 * bottom bar: the button sits in the page, so it never covers the content.
 */
function SectionCta() {
  return (
    <div className="section-cta" data-reveal>
      <Link className="btn shine" href={demoHref}>
        Book a Chess Assessment
      </Link>
    </div>
  );
}

/** A tick, a dash or a short note in the "What's included" table. */
function IncludedCell({ value }: { value: string | boolean }) {
  if (value === true) {
    return (
      <span role="cell" className="inc-yes">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
        <span className="sr-only">Included</span>
      </span>
    );
  }
  if (value === false) {
    return (
      <span role="cell" className="inc-no">
        <span aria-hidden="true">–</span>
        <span className="sr-only">Not included</span>
      </span>
    );
  }
  return (
    <span role="cell" className="inc-text">
      {value}
    </span>
  );
}

/** Regenerated every 30 minutes so newly synced Google reviews appear. */
export const revalidate = 1800;

export default async function BookFreeDemoClassPage() {
  const googleReviews = await getPublicGoogleReviews();
  return (
    <>
    <div className="bfd" id="top">
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      {/* eslint-disable-next-line @next/next/no-page-custom-font -- this campaign page alone uses these faces; next/font/google fetches at build time, which has failed the VPS deploy before. */}
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@600;700;800&family=Poppins:wght@500;600;700;800&display=swap"
      />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema(faqs)) }} />

      <header className="bfd-top" data-topbar>
        <div className="wrap bfd-nav">
          <div className="bfd-logo">
            <Image src={academyLogoUrl()} alt="Envision Chess Academy" width={190} height={64} priority unoptimized />
          </div>
          <nav className="navlinks" aria-label="Page sections">
            <a href="#programme">Programme</a>
            <a href="#curriculum">Curriculum</a>
            <a href="#fees">Fees</a>
            <a href="#students">Student achievements</a>
            <Link className="btn small" href={demoHref}>
              Book a Chess Assessment
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="hero">
          {/* Banner decor: soft purple shapes in the corners, a faint knight and rook. */}
          <div className="hero-decor" aria-hidden="true">
            <span className="hd-blob hd-blob-a" />
            <span className="hd-blob hd-blob-b" />
            <span className="hd-arc" />
            <span className="hd-piece hd-knight">♞</span>
            <span className="hd-piece hd-rook">♜</span>
          </div>
          <div className="wrap hero-inner">
            <div className="hero-grid">
              <div className="hero-copy">
                <div className="eyebrow hero-in" style={{ "--d": 0 } as CSSProperties}>
                  A smarter use of screen time starts here
                </div>
                <h1>
                  <Words text="Too much scrolling?" />
                  <em>
                    <Words text="Replace screen time" start={3} />
                  </em>
                  <Words text="with" start={6} />
                  <em className="inline">
                    <Words text="chess." start={7} />
                  </em>
                </h1>
                <p className="hero-sub hero-in" style={{ "--d": 6 } as CSSProperties}>
                  Live, coach-led chess classes with a clear learning pathway for your child.
                </p>
                <ul className="hero-points hero-in" style={{ "--d": 7 } as CSSProperties}>
                  {heroPoints.map((point) => (
                    <li key={point.label}>
                      <span className="hp-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24">{point.icon}</svg>
                      </span>
                      {point.label}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="hero-photo">
                <span className="hp-dot hp-dot-a" aria-hidden="true" />
                <span className="hp-dot hp-dot-b" aria-hidden="true" />
                <span className="hp-dot hp-dot-c" aria-hidden="true" />
                <span className="hp-dot hp-dot-d" aria-hidden="true" />
                <div className="hp-frame">
                  <Image
                    src="/images/students/student-at-the-board-portrait.webp"
                    alt="Envision Chess Academy student seated at a chessboard before a tournament game"
                    fill
                    priority
                    sizes="(max-width: 600px) 270px, (max-width: 900px) 330px, 400px"
                  />
                </div>
              </div>
            </div>

            <div className="hero-formats hero-in" id="fees" style={{ "--d": 8 } as CSSProperties}>
              <div className="formats-head">
                <span className="formats-title">Choose your learning format</span>
                <span className="formats-tag">Beginner &amp; Intermediate levels</span>
              </div>
              <div className="formats-grid">
                {heroFormats.map((format) => (
                  <article className="format-card" key={format.kind}>
                    <span className="format-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24">{format.icon}</svg>
                    </span>
                    <div className="format-main">
                      <h3>{format.plan.title}</h3>
                      <div className="format-was">
                        <del aria-label={`Was ${format.plan.rows[0][1]}`}>
                          <Rupees value={format.plan.rows[0][1]} />
                        </del>
                        <span className="format-save">Save {savePercent(format.plan.rows[0])}%</span>
                      </div>
                      <div className="format-price">
                        <strong><Rupees value={format.plan.rows[0][2]} /></strong>
                        <span>/ month</span>
                      </div>
                    </div>
                    <ul className="format-terms" aria-label={`${format.plan.title} longer plans`}>
                      {format.plan.rows.slice(1).map(([duration, listPrice, offer]) => (
                        <li key={duration}>
                          <span>
                            {duration}
                            <del aria-label={`Was ${listPrice}`}>
                              <Rupees value={listPrice} />
                            </del>
                          </span>
                          <b><Rupees value={offer} /></b>
                        </li>
                      ))}
                    </ul>
                    <div className="format-facts">{format.facts}</div>
                  </article>
                ))}
              </div>
            </div>

            <div className="hero-actions hero-in" style={{ "--d": 9 } as CSSProperties}>
              <Link className="btn shine" href={demoHref}>
                Book a Chess Assessment
                <svg className="btn-arrow" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 12h15M13 6l6 6-6 6" />
                </svg>
              </Link>
            </div>
            <ul className="bfd-proof hero-in" style={{ "--d": 10 } as CSSProperties}>
              <li>Free demo</li>
              <li>Level recommendation</li>
              <li>No obligation</li>
            </ul>
          </div>
        </section>

        <section className="section deliver-section" id="programme">
          <div className="wrap">
            <SectionHead eyebrow="Inside every Envision programme" title="Classes, practice and progress, all in one place.">
              Every enrolment comes with live coaching, a clear curriculum, regular assessment and a learning portal your
              child uses between classes.
            </SectionHead>
            <ol className="deliver-grid">
              {deliverables.map((item, index) => (
                <li key={item.title} data-reveal style={{ "--d": index } as CSSProperties}>
                  <span className="deliver-no">{String(index + 1).padStart(2, "0")}</span>
                  <span className="deliver-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24">{item.icon}</svg>
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.detail}</p>
                </li>
              ))}
            </ol>

            <div className="portal-panel" data-reveal>
              <div className="portal-head">
                <span className="portal-tag">Learning portal</span>
                <h3>The learning carries on after class.</h3>
                <p>Every student gets a login to the Envision portal, with practice tools and a view for parents.</p>
              </div>
              <div className="portal-cols">
                <div>
                  <h4>After-class practice</h4>
                  <ul className="portal-list">
                    {practiceTools.map(([name, detail]) => (
                      <li key={name}>
                        <b>{name}</b>
                        <span>{detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4>Coach support and progress</h4>
                  <ul className="portal-list">
                    {parentTools.map(([name, detail]) => (
                      <li key={name}>
                        <b>{name}</b>
                        <span>{detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
            <SectionCta />
          </div>
        </section>

        <section className="student-section" id="students">
          <div className="wrap">
            <SectionHead eyebrow="Real students. Real achievements." title="This could be your child's next move.">
              Every achievement begins with a first move. Meet Envision students who started their own chess journey and went
              on to earn recognition on bigger stages. Your child&apos;s journey could start here.
            </SectionHead>
          </div>
          {/* The homepage's student cards, as a row swiped by hand, international results first. */}
          <StudentRatingsStrip students={studentRatingsByHonour()} photoSize={116} swipe />
        </section>

        <section className="section soft">
          <div className="wrap">
            <SectionHead eyebrow="What excessive screen time can cost" />
            <div className="concern-card" data-reveal>
              <div className="concern-grid">
                <figure className="concern-visual">
                  <span className="pfc-label">Prefrontal cortex</span>
                  <BrainIllustration />
                  <figcaption>
                    <span className="pfc-caption">The part of the brain behind</span>
                    <ul className="pfc-skills">
                      {prefrontalSkills.map((skill) => (
                        <li key={skill}>{skill}</li>
                      ))}
                    </ul>
                  </figcaption>
                </figure>
                <div className="concern-copy">
                  <div className="concern-title">
                    Too much screen time can cost a <span className="mark">developing brain.</span>
                  </div>
                  <ul className="concern-costs">
                    {screenCosts.map((cost, index) => (
                      <li key={cost.title} style={{ "--i": index } as CSSProperties}>
                        <span className="cost-icon" aria-hidden="true">
                          <svg viewBox="0 0 24 24">{cost.icon}</svg>
                        </span>
                        <span>
                          <strong>{cost.title}</strong>
                          <span>{cost.detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="concern-turn">
                <strong>The good news:</strong> every chess move works those same three skills.
              </div>
              <div className="stat-source">
                Based on longitudinal and neuroimaging research on screen use and brain development.{" "}
                <a href="https://pubmed.ncbi.nlm.nih.gov/41173869/" target="_blank" rel="noopener noreferrer">
                  Read the study
                </a>
              </div>
            </div>
            <SectionCta />
          </div>
        </section>

        <section className="section" id="included">
          <div className="wrap">
            <SectionHead eyebrow="What's included" title="Two ways to learn. Everything a learner needs.">
              The same structured curriculum in both formats. Fees are shown at the top of the page.
            </SectionHead>
            <div className="included" data-reveal role="table" aria-label="What each class format includes">
              <div className="inc-row inc-head" role="row">
                <span role="columnheader">
                  <span className="sr-only">Feature</span>
                </span>
                <span role="columnheader">
                  <svg viewBox="0 0 24 24" aria-hidden="true">{heroFormats[0].icon}</svg>
                  Group
                </span>
                <span role="columnheader" className="inc-ind">
                  <svg viewBox="0 0 24 24" aria-hidden="true">{heroFormats[1].icon}</svg>
                  Individual
                </span>
              </div>
              {included.map(([feature, group, individual]) => (
                <div className="inc-row" role="row" key={feature}>
                  <span role="rowheader">{feature}</span>
                  <IncludedCell value={group} />
                  <IncludedCell value={individual} />
                </div>
              ))}
            </div>
            <p className="inc-note" data-reveal>
              * Subject to availability. Semi-Pro, Pro and Masters fees are shared during your free demo, once the coach
              has seen your child play.
            </p>
            <SectionCta />
          </div>
        </section>

        {/* The homepage's coaching team, as an endless sideways strip. */}
        <CoachesSection scrolling className="bfd-coaches" />

        <section className="section">
          <div className="wrap">
            <SectionHead eyebrow="Skills they use every school day" title="Help them become more thoughtful learners, one move at a time.">
              From understanding a maths problem to preparing for a test, children are constantly asked to pay attention, think
              clearly and work through challenges. Chess gives them a structured way to practise these habits.
            </SectionHead>
            <div className="feature-grid">
              {features.map((feature, index) => (
                <article className="feature" key={feature.title} data-reveal style={{ "--d": index % 3 } as CSSProperties}>
                  <div className="feature-icon" aria-hidden="true">
                    {feature.icon}
                  </div>
                  <div>
                    <h3>{feature.title}</h3>
                    <p>{feature.detail}</p>
                  </div>
                </article>
              ))}
            </div>
            <SectionCta />
          </div>
        </section>

        <section className="section soft">
          <div className="wrap">
            <SectionHead eyebrow="Make the time intentional" title="See what a small weekly commitment can look like.">
              Choose a daily time block and see how it adds up over a week. This is a family planning tool, not a claim that all
              screen time should be replaced.
            </SectionHead>
            <div data-reveal>
              <ScreenTimePlanner />
            </div>
            <SectionCta />
          </div>
        </section>

        <section className="section journey-section" id="curriculum">
          <div className="wrap">
            <SectionHead eyebrow="The Envision pathway" title={<>Every champion starts as a <span className="pawn-word">pawn.</span></>}>
              Five stages walk your child up the board, from the very first move to a FIDE rating. Reach the last rank and
              the pawn becomes a queen.
            </SectionHead>
            <div data-reveal>
              <CurriculumJourney stages={journeyStages} demoHref={demoHref} />
            </div>
            <div className="structure-line" data-reveal>
              <strong data-count={coursePages.length}>{coursePages.length}</strong> stages ·{" "}
              <strong data-count={totalLevels}>{totalLevels}</strong> levels ·{" "}
              <strong data-count={totalSessions}>{totalSessions}</strong> taught sessions · 2 live classes each week
            </div>
          </div>
        </section>

        <section className="section soft">
          <div className="wrap">
            <SectionHead eyebrow="Simple to get started" title="Five steps from curiosity to a clear learning plan." />
            <ol className="how-grid" data-reveal data-steps>
              {steps.map((step, index) => (
                <li className="step" key={step.title} style={{ "--d": index } as CSSProperties}>
                  <div className="step-no">{String(index + 1).padStart(2, "0")}</div>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="section reviews-section" id="reviews" aria-label="Google reviews">
          <div className="wrap">
            <div className="reviews-widget">
              <GoogleReviews data={googleReviews} />
            </div>
            <SectionCta />
          </div>
        </section>

        <section className="section">
          <div className="wrap">
            <SectionHead eyebrow="Questions parents ask" title="A few things worth knowing before you begin." />
            <div className="faq" data-reveal>
              {faqs.map((faq, index) => (
                <details className="faq-item" key={faq.q} open={index === 0}>
                  <summary className="faq-q">
                    <span>{faq.q}</span>
                    <span className="faq-icon" aria-hidden="true" />
                  </summary>
                  <div className="faq-a">{faq.a}</div>
                </details>
              ))}
            </div>
            <SectionCta />
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="wrap footer-row">
          <span>© Envision Chess Academy · Live online chess coaching for growing minds.</span>
          <span>Across India and internationally</span>
          <nav className="footer-links" aria-label="Legal">
            <Link href={LEGAL_LINKS.privacy}>Privacy</Link>
            <Link href={LEGAL_LINKS.terms}>Terms</Link>
            <Link href={LEGAL_LINKS.refund}>Refund policy</Link>
          </nav>
        </div>
      </footer>

      <LandingMotion />
    </div>
    {/* Outside .bfd, so the landing page's own styles cannot reach into the form. */}
    <DemoFormModal formHref={demoHref} />
    </>
  );
}

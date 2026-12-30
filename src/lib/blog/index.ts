import type { Block, BlogCategory, BlogPost } from "@/lib/blog/types";
import { plainText } from "@/lib/blog/inline";
import bestAgeToStartChess from "@/lib/blog/posts/best-age-to-start-chess";
import chessOpeningPrinciples from "@/lib/blog/posts/chess-opening-principles-for-beginners";
import chessRulesForBeginners from "@/lib/blog/posts/chess-rules-for-beginners";
import chessTactics from "@/lib/blog/posts/chess-tactics-forks-pins-skewers";
import howChessPiecesMove from "@/lib/blog/posts/how-chess-pieces-move";
import howToCheckmate from "@/lib/blog/posts/how-to-checkmate-basic-mates";
import howToChooseACoach from "@/lib/blog/posts/how-to-choose-a-chess-coach";
import howToGetFideRating from "@/lib/blog/posts/how-to-get-fide-rating-india";
import onlineClassesAbroad from "@/lib/blog/posts/online-chess-classes-abroad-time-zones";
import howOnlineClassesWork from "@/lib/blog/posts/how-online-chess-classes-work";
import afterSchoolBangalore from "@/lib/blog/posts/after-school-activities-for-kids-bangalore";
import balanceChessStudies from "@/lib/blog/posts/how-to-balance-chess-and-studies";
import indoorDelhi from "@/lib/blog/posts/indoor-activities-for-kids-delhi-pollution";
import monsoonMumbai from "@/lib/blog/posts/monsoon-indoor-activities-for-kids-mumbai";
import onlineVsOffline from "@/lib/blog/posts/online-vs-offline-chess-classes";
import schoolClubVsCoaching from "@/lib/blog/posts/school-chess-club-vs-chess-coaching";
import whyChennai from "@/lib/blog/posts/why-chennai-is-the-chess-capital-of-india";
import topKolkataAcademies from "@/lib/blog/posts/top-chess-academies-in-kolkata";
import topAcademiesMumbai from "@/lib/blog/posts/top-chess-academies-in-mumbai";
import topAcademiesDelhi from "@/lib/blog/posts/top-chess-academies-in-delhi";
import topAcademiesBangalore from "@/lib/blog/posts/top-chess-academies-in-bangalore";
import topAcademiesHyderabad from "@/lib/blog/posts/top-chess-academies-in-hyderabad";
import topAcademiesChennai from "@/lib/blog/posts/top-chess-academies-in-chennai";
import topAcademiesPune from "@/lib/blog/posts/top-chess-academies-in-pune";
import topAcademiesAhmedabad from "@/lib/blog/posts/top-chess-academies-in-ahmedabad";
import levelExamGuide from "@/lib/blog/posts/how-to-take-the-online-chess-level-exam";
import homeworkGuide from "@/lib/blog/posts/how-to-do-chess-homework-online";
import practiceToolsGuide from "@/lib/blog/posts/online-chess-practice-tools-for-kids";
import ptmGuide from "@/lib/blog/posts/how-to-book-a-parent-teacher-meeting";
import joinClassGuide from "@/lib/blog/posts/how-to-join-an-online-chess-class";
import joinDemoGuide from "@/lib/blog/posts/how-to-join-a-free-demo-chess-class";
import tournamentsGuide from "@/lib/blog/posts/online-chess-tournaments-for-students";
import progressGuide from "@/lib/blog/posts/track-your-chess-progress-and-fees";
import worldChampionship2026 from "@/lib/blog/posts/fide-world-chess-championship-2026";
import worldChampionshipPredictions from "@/lib/blog/posts/world-chess-championship-2026-predictions";
import worldChampionshipGame1 from "@/lib/blog/posts/world-chess-championship-2026-game-1";
import worldChampionshipGame2 from "@/lib/blog/posts/world-chess-championship-2026-game-2";
import worldChampionshipGame3 from "@/lib/blog/posts/world-chess-championship-2026-game-3";
import worldChampionshipGame4 from "@/lib/blog/posts/world-chess-championship-2026-game-4";
import worldChampionshipGame5 from "@/lib/blog/posts/world-chess-championship-2026-game-5";
import worldChampionshipGame6 from "@/lib/blog/posts/world-chess-championship-2026-game-6";
import worldChampionshipGame7 from "@/lib/blog/posts/world-chess-championship-2026-game-7";
import worldChampionshipGame8 from "@/lib/blog/posts/world-chess-championship-2026-game-8";
import worldChampionshipGame9 from "@/lib/blog/posts/world-chess-championship-2026-game-9";
import worldChampionshipGame10 from "@/lib/blog/posts/world-chess-championship-2026-game-10";
import worldChampionshipGame11 from "@/lib/blog/posts/world-chess-championship-2026-game-11";
import worldChampionshipGame12 from "@/lib/blog/posts/world-chess-championship-2026-game-12";
import newWorldChampion from "@/lib/blog/posts/new-world-chess-champion-javokhir-sindarov";
import envisionInvitational7 from "@/lib/blog/posts/7th-envision-invitational-chess-championship";
import worldRapid2026 from "@/lib/blog/posts/fide-world-rapid-championship-2026";
import worldBlitz2026 from "@/lib/blog/posts/fide-world-blitz-championship-2026";

/**
 * Every published post. A post exists on the site, in the sitemap, on the blog
 * index and in the "guides" blocks on the course pages the moment it is listed
 * here - and not before, so a half-written file is never published by accident.
 */
const ALL_POSTS: BlogPost[] = [
  howOnlineClassesWork,
  howChessPiecesMove,
  chessRulesForBeginners,
  howToCheckmate,
  chessOpeningPrinciples,
  chessTactics,
  bestAgeToStartChess,
  howToGetFideRating,
  onlineClassesAbroad,
  howToChooseACoach,
  // Student portal guides: one per part of the portal, with real screenshots.
  levelExamGuide,
  joinDemoGuide,
  joinClassGuide,
  homeworkGuide,
  practiceToolsGuide,
  ptmGuide,
  tournamentsGuide,
  progressGuide,
  // News: the 2026 title match.
  worldChampionship2026,
  worldChampionshipPredictions,
  worldChampionshipGame1,
  worldChampionshipGame2,
  worldChampionshipGame3,
  worldChampionshipGame4,
  worldChampionshipGame5,
  worldChampionshipGame6,
  worldChampionshipGame7,
  worldChampionshipGame8,
  worldChampionshipGame9,
  worldChampionshipGame10,
  worldChampionshipGame11,
  worldChampionshipGame12,
  newWorldChampion,
  // Academy events.
  envisionInvitational7,
  worldRapid2026,
  worldBlitz2026,
  // City guides: each supports one city page (or, for online vs offline, all
  // of them) without targeting that page's own phrases.
  onlineVsOffline,
  topKolkataAcademies,
  topAcademiesMumbai,
  topAcademiesDelhi,
  topAcademiesBangalore,
  topAcademiesHyderabad,
  topAcademiesChennai,
  topAcademiesPune,
  topAcademiesAhmedabad,
  whyChennai,
  indoorDelhi,
  monsoonMumbai,
  afterSchoolBangalore,
  schoolClubVsCoaching,
  balanceChessStudies,
];

export const blogPosts: BlogPost[] = [...ALL_POSTS].sort(
  (a, b) => b.priority - a.priority || b.publishedAt.localeCompare(a.publishedAt),
);

export const BLOG_PATH = "/blog";
export const blogHref = (slug: string) => `${BLOG_PATH}/${slug}`;

export const blogCategories: { id: BlogCategory; label: string; heading: string; intro: string }[] = [
  {
    id: "learn-chess",
    label: "Learn Chess",
    heading: "Learn chess: rules, checkmates, openings and tactics",
    intro: "Step-by-step guides with board diagrams, written the way our coaches teach the beginner and intermediate stages.",
  },
  {
    id: "for-parents",
    label: "For Parents",
    heading: "For parents: choosing chess classes for your child",
    intro: "Honest answers to the questions parents ask before they book a first chess class, online or abroad.",
  },
  {
    id: "city-guides",
    label: "City Guides",
    heading: "City guides: chess for families across India",
    intro: "Practical guides for parents in India's big cities - smog days, monsoons, after-school schedules, exams and local chess history.",
  },
  {
    id: "tournaments-and-ratings",
    label: "Tournaments & Ratings",
    heading: "Tournaments and FIDE ratings",
    intro: "How rated chess works in India, and what it takes to move from academy games to rated events.",
  },
];

export function categoryLabel(id: BlogCategory) {
  return blogCategories.find((category) => category.id === id)?.label ?? id;
}

export function getBlogPost(slug: string) {
  return blogPosts.find((post) => post.slug === slug);
}

export function postsByCategory(category: BlogCategory) {
  return blogPosts.filter((post) => post.category === category);
}

/** Posts that support this city page - the city page lists them back. */
export function postsForCity(citySlug: string) {
  return blogPosts.filter((post) => post.relatedCities?.includes(citySlug));
}

/** Posts that name this course page as related - the course page lists them back. */
export function postsForCourse(courseSlug: string) {
  return blogPosts.filter((post) => post.relatedCourses.includes(courseSlug));
}

function blockText(block: Block): string {
  switch (block.type) {
    case "ul":
    case "ol":
      return block.items.map(plainText).join(" ");
    case "table":
      return [...block.head, ...block.rows.flat()].join(" ");
    case "callout":
      return `${block.title} ${plainText(block.text)}`;
    case "cta":
      return `${block.heading} ${block.text}`;
    case "diagram":
      return block.caption;
    case "screenshots":
      return block.images.map((image) => image.caption).join(" ");
    case "image":
      return block.caption;
    case "matchPredictor":
      return [block.heading, ...block.presets.map((preset) => `${preset.label} ${preset.note}`)].join(" ");
    case "quiz":
      return [block.heading, ...block.questions.flatMap((question) => [question.q, ...question.options, plainText(question.explain)])].join(" ");
    case "rounds":
      return [block.heading, ...block.rounds.map((round) => round.note)].join(" ");
    default:
      return plainText(block.text);
  }
}

export function postWordCount(post: BlogPost) {
  const text = [...post.body.map(blockText), ...post.faqs.flatMap((faq) => [faq.q, faq.a])].join(" ");
  return text.split(/\s+/).filter(Boolean).length;
}

/** At the 200 words a minute an unhurried reader manages. */
export function readingMinutes(post: BlogPost) {
  return Math.max(1, Math.round(postWordCount(post) / 200));
}

export function postHeadings(post: BlogPost) {
  return post.body.flatMap((block) => (block.type === "h2" || block.type === "h3" ? [block] : []));
}

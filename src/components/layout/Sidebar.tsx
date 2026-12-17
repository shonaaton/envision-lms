"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ASK_COACH_READ_EVENT } from "@/components/ask-coach/events";
import {
  ActivitySquare,
  Award,
  Archive,
  BadgeIndianRupee,
  Banknote,
  BarChart3,
  Bell,
  BookOpen,
  BookOpenCheck,
  Briefcase,
  CalendarDays,
  CalendarOff,
  CalendarX,
  Sparkles,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Cpu,
  Crosshair,
  Crown,
  Swords,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Library,
  ListChecks,
  Megaphone,
  MessageSquare,
  MessageCircle,
  MessageSquareHeart,
  Receipt,
  Send,
  Settings,
  ShieldCheck,
  Trophy,
  Users,
  Gavel,
  Hourglass,
  Inbox,
  Languages,
  Layers,
  Repeat,
  WalletCards,
  UserCog,
  UserPlus,
  UserRound,
  Target,
  Contact,
  Handshake,
  LayoutGrid,
  Link2,
  TrendingUp,
  PanelLeftClose,
  PanelLeftOpen,
  PauseCircle,
  LogOut,
  X,
  HeartHandshake,
  Landmark,
  FilePlus2,
  MonitorCheck,
  FileSpreadsheet,
  Globe2,
  Video,
} from "lucide-react";
import Logo from "./Logo";
import { cn } from "@/lib/utils";
import { bookingFeatureNameForAccount } from "@/lib/bookingLabels";
import { isInactiveRestrictedPath } from "@/lib/inactiveAccess";

type Role = "student" | "instructor" | "admin" | "sub-admin";
type AccountStatus = "demo" | "enrolled" | "coach_applicant" | "approved" | "rejected";
type FeatureStatus = "enabled" | "disabled" | "testing" | "coming_soon";
type FeatureState = Record<string, { visible: boolean; status: FeatureStatus; permissions: string[] }>;
function visiblePtm(role: Role, state?: FeatureState) { return role !== "student" && state?.ptm?.visible !== false; }
type NavItem = { href: string; label: string; icon: any; featureKey?: string; permission?: string; roles?: Role[]; demoOnly?: boolean; hideForDemo?: boolean; superAdminOnly?: boolean };
type NavSection = { id: string; title: string; items: NavItem[]; roles?: Role[]; superAdminOnly?: boolean };
type NotificationItem = {
  _id: string;
  type: string;
  title: string;
  message: string;
  readAt?: string;
  createdAt: string;
  metadata?: { href?: string; conversation?: string; message?: string; editedAt?: string };
};

const sections: NavSection[] = [
  {
    id: "academy",
    title: "Academy",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, featureKey: "dashboard" },
      { href: "/tasks", label: "Tasks", icon: ListChecks, featureKey: "taskManager", roles: ["instructor", "admin", "sub-admin"] },
      { href: "/feedback", label: "Monthly Feedback", icon: MessageSquareHeart, featureKey: "monthlyFeedback", roles: ["student", "instructor", "admin", "sub-admin"] },
      { href: "/ptm", label: "PTM", icon: MessageSquareHeart, featureKey: "ptm", roles: ["student", "instructor", "admin", "sub-admin"] },
      { href: "/leave", label: "Leave", icon: CalendarOff, featureKey: "leaveManagement", roles: ["instructor", "admin", "sub-admin"] },
    ],
  },
  {
    id: "class-tools",
    title: "Class Tools",
    items: [
      { href: "/classrooms", label: "Classrooms", icon: BookOpen, featureKey: "classrooms" },
      { href: "/classrooms/closed", label: "Closed Batches", icon: Archive, featureKey: "classrooms", roles: ["instructor", "admin", "sub-admin"] },
      { href: "/availability", label: "Available Times", icon: CalendarDays, featureKey: "availableTimes", roles: ["instructor", "admin", "sub-admin"] },
      { href: "/booking", label: "Booking", icon: CalendarDays, featureKey: "booking", roles: ["student"] },
      { href: "/ask-coach", label: "Ask Coach", icon: MessageSquare, featureKey: "askCoach" },
      { href: "/homework", label: "Homework", icon: FileText, featureKey: "homework" },
      { href: "/exams", label: "Exam Center", icon: ClipboardCheck, featureKey: "exams", roles: ["student", "instructor"] },
      { href: "/certificates", label: "Certificates", icon: Award, featureKey: "certificates", roles: ["student", "instructor", "admin", "sub-admin"] },
      { href: "/attendance", label: "Attendance", icon: ClipboardList, featureKey: "attendance" },
      { href: "/calendar", label: "Calendar", icon: CalendarDays, featureKey: "calendar" },
      { href: "/tournaments", label: "Tournaments", icon: Trophy, featureKey: "tournaments" },
      { href: "/leaderboard", label: "Leaderboards", icon: Trophy, featureKey: "leaderboards" },
    ],
  },
  {
    id: "chess-tools",
    title: "Chess Tools",
    items: [
      { href: "/pgn", label: "PGN Library", icon: Library, featureKey: "pgnLibrary", roles: ["instructor", "admin", "sub-admin"] },
      { href: "/analysis", label: "Analysis Board", icon: ListChecks, featureKey: "analysisBoard", roles: ["student", "instructor", "admin", "sub-admin"] },
      { href: "/chess-profile", label: "My Chess Profile", icon: BarChart3, featureKey: "playerAnalytics", roles: ["student"] },
      { href: "/instructor/students", label: "My Students", icon: Users, featureKey: "playerAnalytics", permission: "view_assigned", roles: ["instructor"] },
      { href: "/admin/player-analytics", label: "Player Analytics", icon: BarChart3, featureKey: "playerAnalytics", permission: "view_all", roles: ["admin", "sub-admin"] },
      { href: "/play/tactics-trainer", label: "Tactics Trainer", icon: Target, featureKey: "tacticsTrainer", roles: ["student", "admin", "sub-admin"] },
      { href: "/play/king-hunt", label: "King Hunt", icon: Crown, featureKey: "kingHunt", roles: ["student", "admin", "sub-admin"] },
      { href: "/play/square-trainer", label: "Square Trainer", icon: Crosshair, featureKey: "squareTrainer", roles: ["student", "admin", "sub-admin"] },
      { href: "/play/computer", label: "Play vs Computer", icon: Cpu, featureKey: "playVsComputer", roles: ["student", "admin", "sub-admin"] },
      { href: "/learn", label: "Learn Chess", icon: BookOpenCheck, featureKey: "learnChess", permission: "practice", roles: ["student", "admin", "sub-admin"] },
      { href: "/openings", label: "Chess Openings", icon: Swords, featureKey: "chessOpenings", roles: ["student", "instructor", "admin", "sub-admin"] },
      { href: "/admin/learn", label: "Learn Chess Content", icon: BookOpenCheck, featureKey: "learnChess", permission: "edit", roles: ["instructor", "admin", "sub-admin"] },
      { href: "/admin/learn/analytics", label: "Learn Chess Analytics", icon: BarChart3, featureKey: "learnChess", permission: "manage", roles: ["admin", "sub-admin"] },
    ],
  },
  {
    id: "fees-management",
    title: "Fees Management",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/fees", label: "Fee Dashboard", icon: Banknote, featureKey: "feeDashboard" },
      { href: "/fees/fee-plans", label: "Fee Plans", icon: FileText, featureKey: "feePlans" },
      { href: "/fees/student-fees", label: "Student Fees", icon: Users, featureKey: "studentFees" },
      { href: "/fees/credit-monitoring", label: "Credit Monitoring", icon: WalletCards, featureKey: "creditMonitoring" },
      { href: "/fees/reminders", label: "Fee Reminders", icon: Send, featureKey: "fees", permission: "view" },
      { href: "/fees/invoices", label: "Invoices", icon: Receipt, featureKey: "invoices" },
      { href: "/fees/invoices/new", label: "Create Invoice", icon: FilePlus2, featureKey: "invoices", permission: "invoice" },
      { href: "/fees/reports", label: "Fee Reports", icon: BarChart3, featureKey: "feeReports" },
      { href: "/fees/export-invoices", label: "Export (LUT) Invoices", icon: Globe2, featureKey: "feeReports" },
    ],
  },
  {
    // The academy's books. Admins only, and deliberately not a feature key:
    // anything in the feature registry can be granted to sub-admins.
    id: "accounts",
    title: "Accounts",
    roles: ["admin"],
    items: [{ href: "/admin/accounts", label: "Accounts", icon: Landmark, roles: ["admin"] }],
  },
  {
    // A person's own pay. Kept out of the admin "Coach Pay" section, which is
    // the academy's wage bill, and out of "Chess Tools", where coaches never
    // looked for it.
    id: "my-pay",
    title: "My Pay",
    roles: ["instructor", "sub-admin"],
    items: [
      { href: "/coach-pay", label: "My Earnings", icon: BadgeIndianRupee, featureKey: "coachPay", roles: ["instructor"] },
      { href: "/coach-pay/rates", label: "My Pay Rates", icon: Layers, featureKey: "coachPay", roles: ["instructor"] },
      { href: "/coach-pay/substitutions", label: "My Substitutions", icon: Repeat, featureKey: "coachPay", roles: ["instructor"] },
      { href: "/staff-invoices", label: "My Invoices", icon: Receipt, featureKey: "staffInvoices", permission: "view" },
    ],
  },
  {
    id: "coach-pay",
    title: "Coach Pay",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/coach-pay", label: "All Coach Payments", icon: BadgeIndianRupee, featureKey: "coachPay", permission: "view_all" },
      { href: "/staff-invoices/register", label: "Staff Invoices", icon: Receipt, featureKey: "staffInvoices", permission: "view_all" },
      { href: "/coach-pay/rates", label: "Set Coach Pay", icon: Layers, featureKey: "coachPay", permission: "manage_rates" },
      { href: "/coach-pay/substitutions", label: "Substitutions", icon: Repeat, featureKey: "coachPay", permission: "view_all" },
      { href: "/coach-pay/profile", label: "Coach Profiles", icon: Languages, featureKey: "coachPay", permission: "view_all" },
      { href: "/coach-pay/proposals", label: "Coach Submissions", icon: Inbox, featureKey: "coachPay", permission: "manage_rates" },
      { href: "/coach-pay/reviews", label: "No-Show Rulings", icon: Gavel, featureKey: "coachPay", permission: "rule" },
      { href: "/coach-pay/coach-no-shows", label: "Coach No-Shows", icon: Gavel, featureKey: "coachPay", permission: "view" },
    ],
  },
  {
    id: "student-billing",
    title: "Billing",
    roles: ["student"],
    items: [
      { href: "/fees", label: "Credits & Payments", icon: WalletCards, featureKey: "feeDashboard" },
      { href: "/fees/credit-monitoring", label: "Credit Monitoring", icon: WalletCards, featureKey: "creditMonitoring" },
      { href: "/fees/credit-history", label: "Credit History", icon: WalletCards, featureKey: "studentFees" },
      { href: "/fees/invoices", label: "My Invoices", icon: Receipt, featureKey: "invoices" },
    ],
  },
  {
    // Shown only to admins, the class monitor and the reviewers: the layout
    // switches the feature off for every other sub-admin (salespeople included).
    id: "class-monitor",
    title: "Class Monitor",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/class-monitor", label: "Class Monitor", icon: MonitorCheck, featureKey: "classMonitor" },
      { href: "/class-monitor/reports", label: "Reports", icon: FileSpreadsheet, featureKey: "classMonitor" },
    ],
  },
  {
    id: "user-management",
    title: "User Management",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/admin/users", label: "Users", icon: Users, featureKey: "userManagement" },
      { href: "/admin/paused-students", label: "Paused Students", icon: PauseCircle, featureKey: "studentPause" },
    ],
  },
  {
    // In-venue events, separate from the online Tournaments (2026-12-17).
    id: "offline-tournaments",
    title: "Offline Tournaments",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/admin/offline-tournaments", label: "Offline Tournaments", icon: Trophy, featureKey: "offlineTournaments" },
      { href: "/admin/offline-tournaments/new", label: "Create Tournament", icon: ClipboardList, featureKey: "offlineTournaments", permission: "create" },
    ],
  },
  {
    // Admins and the careers reviewers (Sayan Bose, Dhritabrata Kundu) only:
    // the layout switches the feature off for every other sub-admin.
    id: "careers",
    title: "Careers",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/admin/careers", label: "Job Openings", icon: Briefcase, featureKey: "careers" },
      { href: "/admin/careers/applications", label: "Applications", icon: ClipboardList, featureKey: "careers" },
    ],
  },
  {
    // What the person calling families needs, all on the one Retention grant:
    // Contact Directory and Coach Profiles elsewhere sit behind Sales and Coach
    // Pay access, and Coach Pay would also show them every coach's earnings.
    id: "retention",
    title: "Retention",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/admin/retention", label: "Retention Center", icon: HeartHandshake, featureKey: "retention" },
      { href: "/admin/retention/directory", label: "Contact Directory", icon: Contact, featureKey: "retention" },
      { href: "/admin/retention/coach-profiles", label: "Coach Profiles", icon: Languages, featureKey: "retention" },
      { href: "/admin/retention/batches", label: "Batch Vacancy", icon: LayoutGrid, featureKey: "retention" },
    ],
  },
  {
    id: "sales",
    title: "Sales & Relationship",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/sales/enquiries", label: "Contact Enquiries", icon: Inbox, featureKey: "contactEnquiries", roles: ["admin", "sub-admin"] },
      { href: "/sales/leads", label: "Demo Leads CRM", icon: Handshake, featureKey: "contactEnquiries", roles: ["admin", "sub-admin"] },
      { href: "/sales/batches", label: "Batch Vacancy", icon: LayoutGrid, featureKey: "batchVacancy", roles: ["admin", "sub-admin"] },
      { href: "/sales/payment-links", label: "Payment Links", icon: Link2, featureKey: "salesPaymentLinks", roles: ["admin", "sub-admin"] },
      { href: "/sales/directory", label: "Contact Directory", icon: Contact, featureKey: "salesDirectory", roles: ["admin", "sub-admin"] },
      { href: "/sales/performance", label: "Sales Performance", icon: TrendingUp, featureKey: "salesPerformance", roles: ["admin", "sub-admin"] },
      { href: "/admin/crm", label: "CRM Sync", icon: Repeat, featureKey: "crmAdmin", roles: ["admin", "sub-admin"] },
    ],
  },
  {
    id: "demo-center",
    title: "Demo Center",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/admin/demo-center", label: "Demo Management", icon: GraduationCap, featureKey: "demoCenter" },
    ],
  },
  {
    id: "academic-setup",
    title: "Academic Setup",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/admin/courses", label: "Courses", icon: BookOpenCheck, featureKey: "courseManagement" },
      { href: "/admin/homework-templates", label: "HW Templates", icon: FileText, featureKey: "homeworkTemplates" },
      { href: "/admin/exams", label: "Exams", icon: ClipboardCheck, featureKey: "examsAdmin" },
    ],
  },
  {
    id: "engagement",
    title: "Engagement",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/admin/achievements", label: "Achievements", icon: Trophy, featureKey: "achievements" },
      { href: "/admin/activity-tracker", label: "Activity Tracker", icon: ActivitySquare, featureKey: "activityTracker" },
    ],
  },
  {
    id: "communications",
    title: "Communications",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/admin/announcements", label: "Announcements", icon: Megaphone, featureKey: "announcements" },
      { href: "/admin/holidays", label: "Holidays", icon: CalendarX, featureKey: "academyHolidays" },
      { href: "/admin/popups", label: "Pop-ups & Engagement", icon: Sparkles, featureKey: "engagement" },
      { href: "/admin/notifications", label: "Notifications", icon: Bell, featureKey: "notifications", permission: "manage" },
      { href: "/admin/whatsapp", label: "WhatsApp", icon: MessageCircle, featureKey: "whatsapp" },
    ],
  },
  {
    id: "assigned-whatsapp",
    title: "Communications",
    roles: ["instructor"],
    items: [{ href: "/admin/whatsapp", label: "Assigned WhatsApp Chats", icon: MessageCircle, featureKey: "whatsapp" }],
  },
  {
    id: "analytics",
    title: "Analytics",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/admin/reports", label: "Reports Center", icon: BarChart3, featureKey: "reportsCenter" },
    ],
  },
  {
    id: "marketing",
    title: "Marketing",
    roles: ["admin", "sub-admin"],
    items: [
      { href: "/admin/marketing-analytics", label: "Internal Analytics", icon: BarChart3, featureKey: "marketingAnalytics", permission: "view" },
      { href: "/admin/google-analytics", label: "Google Analytics", icon: BarChart3, featureKey: "marketingAnalytics", permission: "view" },
    ],
  },
  {
    id: "settings",
    title: "Settings",
    items: [
      { href: "/profile", label: "Account Settings", icon: UserRound, featureKey: "accountSettings" },
      { href: "/admin/settings", label: "Academy Setup", icon: Settings, featureKey: "academySettings", roles: ["admin", "sub-admin"] },
      { href: "/admin/feature-access", label: "Feature Access", icon: ShieldCheck, featureKey: "featureAccess", roles: ["admin"], superAdminOnly: true },
      { href: "/admin/roles", label: "Roles & Access", icon: ShieldCheck, featureKey: "roleManagement", roles: ["admin"], superAdminOnly: true },
    ],
  },
];

/**
 * An offline-branch account sees its own short menu and nothing from the
 * online academy (lib/branch/paths.ts closes the rest anyway).
 */
function branchSections(role: Role, branchCan: string[]): NavSection[] {
  if (role === "student") {
    return [{
      id: "bowbazar",
      title: "Bowbazar",
      items: [
        { href: "/bowbazar/me", label: "My Class", icon: LayoutDashboard },
        { href: "/homework", label: "Homework", icon: BookOpenCheck },
        { href: "/tournaments", label: "Tournaments", icon: Trophy },
        { href: "/learn", label: "Learn Chess", icon: BookOpenCheck },
        { href: "/exams", label: "Exams", icon: GraduationCap },
        { href: "/tactics-trainer", label: "Tactics Trainer", icon: Target },
        { href: "/king-hunt", label: "King Hunt", icon: Crown },
        { href: "/square-trainer", label: "Square Trainer", icon: Crosshair },
        { href: "/play/computer", label: "Play vs Computer", icon: Cpu },
        { href: "/chess-profile", label: "My Chess Profile", icon: BarChart3 },
        { href: "/profile", label: "Account Settings", icon: UserRound },
      ],
    }];
  }
  // Each item opens only for staff who hold its capability (Feature Access).
  // Grouped like the online menu; a group with nothing open is left out.
  type BranchItem = NavItem & { need: string };
  const groups: { id: string; title: string; items: BranchItem[] }[] = [
    {
      id: "bowbazar-classes",
      title: "Bowbazar Classes",
      items: [
        { href: "/bowbazar", label: "Overview", icon: LayoutDashboard, need: "view" },
        { href: "/bowbazar/attendance", label: "Attendance", icon: ClipboardCheck, need: "attendance" },
        { href: "/bowbazar/online", label: "Online Classes", icon: Video, need: "attendance" },
        { href: "/bowbazar/one-to-one", label: "1-to-1 Classes", icon: UserRound, need: "attendance" },
        { href: "/bowbazar/slots", label: "Slots", icon: CalendarDays, need: "view" },
        { href: "/bowbazar/changes", label: "Time Changes", icon: Repeat, need: "students" },
      ],
    },
    {
      id: "bowbazar-students",
      title: "Students & Admissions",
      items: [
        { href: "/bowbazar/students", label: "Students", icon: Users, need: "view" },
        { href: "/bowbazar/leads", label: "Lead Center", icon: Inbox, need: "students" },
        { href: "/bowbazar/admissions", label: "Admissions", icon: UserPlus, need: "students" },
        { href: "/bowbazar/waitlist", label: "Waitlist", icon: Hourglass, need: "view" },
      ],
    },
    {
      id: "bowbazar-teaching",
      title: "Teaching",
      items: [
        { href: "/bowbazar/homework", label: "Homework", icon: BookOpenCheck, need: "attendance" },
        { href: "/bowbazar/exams", label: "Exams", icon: GraduationCap, need: "exams" },
        { href: "/bowbazar/achievements", label: "Achievements", icon: Trophy, need: "achievements" },
        { href: "/tournaments", label: "Tournaments", icon: Trophy, need: "view" },
      ],
    },
    {
      // The tools for teaching the branch's online class over a screen share.
      id: "bowbazar-chess-tools",
      title: "Chess Tools",
      items: [
        { href: "/pgn", label: "PGN Library", icon: Library, need: "view" },
        { href: "/analysis", label: "Analysis Board", icon: ListChecks, need: "view" },
      ],
    },
    {
      id: "bowbazar-fees",
      title: "Fees & Accounts",
      items: [
        { href: "/bowbazar/fees", label: "Fees", icon: BadgeIndianRupee, need: "fees" },
        { href: "/bowbazar/accounts", label: "Accounts", icon: Landmark, need: "fees" },
      ],
    },
    {
      id: "bowbazar-comms",
      title: "Communications",
      items: [
        { href: "/bowbazar/messages", label: "Messages & Holidays", icon: Megaphone, need: "messages" },
        { href: "/bowbazar/whatsapp", label: "WhatsApp", icon: MessageSquare, need: "whatsapp" },
      ],
    },
    {
      id: "bowbazar-admin",
      title: "Branch Admin",
      items: [
        { href: "/bowbazar/users", label: "Users", icon: UserCog, need: "staff" },
        { href: "/bowbazar/access", label: "Feature Access", icon: ShieldCheck, need: "staff" },
        { href: "/bowbazar/activity", label: "Activity Tracker", icon: ActivitySquare, need: "activity" },
        { href: "/bowbazar/settings", label: "Branch Settings", icon: Settings, need: "fees" },
        { href: "/profile", label: "Account Settings", icon: UserRound, need: "view" },
      ],
    },
  ];
  return groups
    .map((group) => ({
      id: group.id,
      title: group.title,
      items: group.items.filter((item) => branchCan.includes(item.need)).map(({ need: _need, ...item }) => item),
    }))
    .filter((group) => group.items.length);
}

function canSee(role: Role, accountStatus: AccountStatus | undefined, isActive: boolean | undefined, isPaused: boolean | undefined, isSuperAdmin: boolean | undefined, featureState: FeatureState | undefined, item: { href?: string; roles?: Role[]; demoOnly?: boolean; hideForDemo?: boolean; featureKey?: string; permission?: string; superAdminOnly?: boolean }, hasScheduledClassroom = false) {
  const isDemo = accountStatus === "demo";
  // A paused student keeps their account but not their classes, so the same
  // links are hidden as for a deactivated account.
  if ((isActive === false || isPaused === true) && item.href && isInactiveRestrictedPath(item.href)) return false;
  if (item.superAdminOnly && !isSuperAdmin) return false;
  if (item.featureKey && featureState?.[item.featureKey] && !featureState[item.featureKey].visible) return false;
  if (item.featureKey && item.permission && featureState?.[item.featureKey] && !featureState[item.featureKey].permissions.includes(item.permission)) return false;
  if (item.demoOnly && !isDemo) return false;
  if (item.hideForDemo && isDemo) return false;
  if (isDemo) {
    // Chess Profile is on the demo list because linking a Chess.com or Lichess
    // account is the one part of the portal a prospect can experience with their
    // own data before enrolling - the analytics are built from their real games.
    const demoAllowed = ["/dashboard", "/profile", "/booking", "/chess-profile", "/play/square-trainer", "/play/tactics-trainer", "/play/king-hunt", "/play/computer"];
    // An approved demo gets a real classroom, and the student needs a way into
    // it - so Classrooms joins the demo list once one exists. The demo classroom
    // also carries a real starter assignment, so Homework comes with it.
    if (hasScheduledClassroom) demoAllowed.push("/classrooms", "/homework");
    if ("href" in item && typeof (item as any).href === "string" && !demoAllowed.includes((item as any).href)) return false;
  }
  return !item.roles || item.roles.includes(role);
}

function matchesPath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

// A nested link (Create Invoice under Invoices) owns its page, so only the
// longest matching link is highlighted.
function isActive(pathname: string, item: NavItem) {
  if (!matchesPath(pathname, item.href)) return false;
  // The branch Overview is the parent path of every branch page: only its own page lights it.
  if (item.href === "/bowbazar") return pathname === "/bowbazar";
  return !sections.some((section) => section.items.some((other) => other.href.length > item.href.length && other.href.startsWith(`${item.href}/`) && matchesPath(pathname, other.href)));
}

function notificationHref(item: NotificationItem) {
  if (item.metadata?.href) return item.metadata.href;
  if (item.metadata?.conversation) {
    const message = item.metadata.message ? `&message=${encodeURIComponent(String(item.metadata.message))}` : "";
    return `/ask-coach?conversation=${encodeURIComponent(String(item.metadata.conversation))}${message}`;
  }
  return "/admin/notifications";
}

export default function Sidebar({
  role,
  accountStatus,
  isSuperAdmin,
  featureState,
  hasCreditPlan = true,
  hasScheduledClassroom = false,
  canLearnChess = true,
  branch,
  branchRole,
  branchCan,
  user,
  mobileOpen = false,
  desktopCollapsed = false,
  onToggleDesktop,
  onCloseMobile,
}: {
  role: Role;
  accountStatus?: AccountStatus;
  isSuperAdmin?: boolean;
  featureState?: FeatureState;
  hasCreditPlan?: boolean;
  hasScheduledClassroom?: boolean;
  canLearnChess?: boolean;
  branch?: string;
  branchRole?: string;
  branchCan?: string[];
  user: { name?: string | null; role: string; isActive?: boolean; isPaused?: boolean };
  mobileOpen?: boolean;
  desktopCollapsed?: boolean;
  onToggleDesktop?: () => void;
  onCloseMobile?: () => void;
}) {
  const pathname = usePathname() || "";
  const [askCoachUnreadCount, setAskCoachUnreadCount] = useState(0);
  const [pendingTaskCount, setPendingTaskCount] = useState(0);
  const [pendingPtmCount, setPendingPtmCount] = useState(0);
  const [pendingLeaveCount, setPendingLeaveCount] = useState(0);
  const ptmVisible = !branch && visiblePtm(role, featureState);
  const leaveVisible = !branch && role !== "student" && featureState?.leaveManagement?.visible !== false;
  const tasksVisible = !branch && role !== "student" && featureState?.taskManager?.visible !== false;
  const [openNotifications, setOpenNotifications] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const visibleSections = useMemo(
    () =>
      (branch ? branchSections(role, branchCan || []) : sections)
        .filter((section) => canSee(role, accountStatus, user.isActive, user.isPaused, isSuperAdmin, featureState, section, hasScheduledClassroom))
        .map((section) => ({
          ...section,
          items: section.items.filter((item) => {
            if (role === "student" && item.href === "/fees/credit-history" && !hasCreditPlan) return false;
            if (role === "student" && item.href === "/learn" && !canLearnChess) return false;
            return canSee(role, accountStatus, user.isActive, user.isPaused, isSuperAdmin, featureState, item, hasScheduledClassroom);
          }),
        }))
        .filter((section) => section.items.length > 0),
    [role, accountStatus, user.isActive, user.isPaused, isSuperAdmin, featureState, hasCreditPlan, hasScheduledClassroom, canLearnChess, branch, branchCan]
  );
  const activeSection = visibleSections.find((section) => section.items.some((item) => isActive(pathname, item)))?.id || "academy";
  const [openSection, setOpenSection] = useState(activeSection);

  async function loadNotifications() {
    const response = await fetch("/api/notifications", { cache: "no-store" }).catch(() => null);
    if (!response?.ok) return 0;
    const data = await response.json().catch(() => ({}));
    setNotifications(data.notifications || []);
    const nextUnreadCount = Number(data.unreadCount || 0);
    setUnreadCount(nextUnreadCount);
    return nextUnreadCount;
  }

  useEffect(() => {
    if (!ptmVisible) return;
    let mounted = true;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      const response = await fetch("/api/ptm?summary=1", { cache: "no-store" }).catch(() => null);
      if (!response?.ok) return;
      const data = await response.json().catch(() => ({}));
      if (mounted) setPendingPtmCount(Number(data.pendingCount || 0));
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("ptm-updated", refresh);
    return () => { mounted = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); window.removeEventListener("ptm-updated", refresh); };
  }, [ptmVisible, pathname]);

  // Leave requests waiting for this approver (always 0 for everyone else).
  useEffect(() => {
    if (!leaveVisible) return;
    let mounted = true;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      const response = await fetch("/api/leave?summary=1", { cache: "no-store" }).catch(() => null);
      if (!response?.ok) return;
      const data = await response.json().catch(() => ({}));
      if (mounted) setPendingLeaveCount(Number(data.pendingCount || 0));
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("leave-updated", refresh);
    return () => { mounted = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); window.removeEventListener("leave-updated", refresh); };
  }, [leaveVisible, pathname]);

  async function openBell() {
    const nextOpen = !openNotifications;
    setOpenNotifications(nextOpen);
    if (!nextOpen) return;
    const nextUnreadCount = await loadNotifications();
    if (nextUnreadCount > 0) {
      await fetch("/api/notifications", { method: "PATCH" }).catch(() => undefined);
      setUnreadCount(0);
    }
  }

  useEffect(() => {
    if (branch) return;
    let mounted = true;
    async function loadAskCoachUnreadCount() {
      const res = await fetch("/api/ask-coach?summary=1", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const data = await res.json().catch(() => ({}));
      if (mounted) setAskCoachUnreadCount(Number(data.unreadCount || 0));
    }
    // Every 30s while the tab is on screen, and at once when it comes back or
    // messages are read. A tab in the background asks for nothing: every open
    // portal tab used to ask every 10s, all day.
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void loadAskCoachUnreadCount();
    };
    void loadAskCoachUnreadCount();
    const timer = window.setInterval(refreshIfVisible, 30_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener(ASK_COACH_READ_EVENT, refreshIfVisible);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener(ASK_COACH_READ_EVENT, refreshIfVisible);
    };
  }, [branch]);

  useEffect(() => {
    void loadNotifications();
  }, []);

  useEffect(() => {
    if (!tasksVisible) return;
    let mounted = true;
    async function loadPendingTaskCount() {
      const res = await fetch("/api/tasks?summary=1", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const data = await res.json().catch(() => ({}));
      if (mounted) setPendingTaskCount(Number(data.pendingCount || 0));
    }
    // Once a minute while the tab is on screen, and at once when it comes back.
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void loadPendingTaskCount();
    };
    void loadPendingTaskCount();
    const timer = window.setInterval(refreshIfVisible, 60_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [tasksVisible, pathname]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("sidebar-open-section");
      if (saved && visibleSections.some((section) => section.id === saved)) return setOpenSection(activeSection || saved);
    } catch {
      // Remembering sidebar state is optional.
    }
    setOpenSection(activeSection);
  }, [activeSection, visibleSections]);

  useEffect(() => {
    window.localStorage.setItem("sidebar-open-section", openSection);
  }, [openSection]);

  function toggleSection(id: string) {
    setOpenSection((current) => (current === id ? "" : id));
  }

  return (
    <>
      <button
        type="button"
        aria-label="Close navigation"
        onClick={onCloseMobile}
        className={cn("fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm transition-opacity duration-300 md:hidden", mobileOpen ? "opacity-100" : "pointer-events-none opacity-0")}
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(86vw,13rem)] flex-shrink-0 flex-col border-r border-brand-900/20 bg-[linear-gradient(180deg,#5a1372_0%,#3a0c4a_62%,#1a0622_100%)] px-2 py-3 shadow-2xl shadow-brand-900/25 transition-[width,transform] duration-300 ease-out will-change-transform md:sticky md:top-0 md:z-20 md:h-dvh md:translate-x-0",
          desktopCollapsed ? "md:w-[4.75rem]" : "md:w-[12rem]",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
      <div className={cn("mb-3 flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.08] px-2 py-2 shadow-lg shadow-black/10 backdrop-blur", desktopCollapsed ? "md:justify-center md:px-1" : "")}>
        <div className={cn("min-w-0 flex-1", desktopCollapsed ? "md:hidden" : "")}><Logo /></div>
        <button
          type="button"
          onClick={onToggleDesktop}
          className="hidden h-8 w-8 flex-none place-items-center rounded-md bg-white/10 text-white transition hover:bg-accent hover:text-brand md:grid"
          aria-label={desktopCollapsed ? "Expand navigation" : "Collapse navigation"}
          title={desktopCollapsed ? "Expand navigation" : "Collapse navigation"}
        >
          {desktopCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="grid h-8 w-8 flex-none place-items-center rounded-md bg-white/10 text-white transition hover:bg-accent hover:text-brand md:hidden"
          aria-label="Close navigation"
        >
          <X size={16} />
        </button>
      </div>
      <nav className="flex-1 space-y-1.5 overflow-y-auto pr-1" aria-label="Dashboard navigation">
        {visibleSections.map((section) => {
          const expanded = openSection === section.id;
          const sectionActive = section.items.some((item) => isActive(pathname, item));
          return (
            <div key={section.id} className={cn("rounded-lg border transition", sectionActive ? "border-accent/30 bg-white/[0.11]" : "border-transparent")}>
              <button
                type="button"
                onClick={() => toggleSection(section.id)}
                aria-expanded={expanded}
                title={desktopCollapsed ? section.title : undefined}
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[9px] font-bold uppercase tracking-[0.12em] transition",
                  desktopCollapsed ? "md:justify-center md:px-2" : "",
                  sectionActive ? "text-accent" : "text-accent/70 hover:bg-white/10 hover:text-accent"
                )}
              >
                <span className={cn(desktopCollapsed ? "md:hidden" : "")}>{section.title}</span>
                <ChevronDown size={13} className={cn("transition", expanded ? "rotate-180" : "", desktopCollapsed ? "md:hidden" : "")} />
              </button>
              {expanded && (
                <ul className="space-y-1 px-1 pb-1.5">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(pathname, item);
                    const comingSoon = item.featureKey ? featureState?.[item.featureKey]?.status === "coming_soon" : false;
                    return (
                      <li key={item.href}>
                        <Link
                          href={comingSoon ? "#" : item.href}
                          onClick={onCloseMobile}
                          title={desktopCollapsed ? (item.href === "/booking" ? bookingFeatureNameForAccount(accountStatus) : item.label) : undefined}
                          className={cn(
                            "group relative flex min-h-8 items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] font-semibold transition",
                            desktopCollapsed ? "md:justify-center md:px-2" : "",
                            active ? "bg-white text-brand shadow-sm" : comingSoon ? "cursor-not-allowed text-white/60" : "text-white/92 hover:bg-white/12 hover:text-white"
                          )}
                          aria-disabled={comingSoon}
                        >
                          <span className={cn("flex h-6 w-6 flex-none items-center justify-center rounded-md transition", active ? "bg-accent text-brand" : comingSoon ? "bg-white/10 text-accent/70" : "bg-white/14 text-accent group-hover:bg-accent group-hover:text-brand")}>
                            <Icon size={15} />
                          </span>
                          <span className={cn("min-w-0 flex-1 truncate leading-5", active ? "text-brand" : comingSoon ? "text-white/60" : "text-white", desktopCollapsed ? "md:hidden" : "")}>
                            {item.href === "/booking" ? bookingFeatureNameForAccount(accountStatus) : item.label}
                          </span>
                          {comingSoon && <span className={cn("ml-auto inline-flex h-5 w-11 flex-none items-center justify-center rounded bg-accent px-1 text-[9px] font-black uppercase text-brand shadow-sm", desktopCollapsed ? "md:hidden" : "")}>Soon</span>}
                          {item.href === "/tasks" && pendingTaskCount > 0 && (
                            <span className={cn(
                              "ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[10px] font-black text-brand shadow-sm",
                              desktopCollapsed ? "md:absolute md:right-1.5 md:top-1.5 md:h-4 md:min-w-4 md:px-1 md:text-[9px]" : ""
                            )}>
                              {pendingTaskCount > 99 ? "99+" : pendingTaskCount}
                            </span>
                          )}
                          {item.href === "/leave" && pendingLeaveCount > 0 && <span className={cn("ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[10px] font-black text-brand", desktopCollapsed ? "md:absolute md:right-1.5 md:top-1.5" : "")}>{pendingLeaveCount > 99 ? "99+" : pendingLeaveCount}</span>}
                          {item.href === "/ptm" && pendingPtmCount > 0 && <span className={cn("ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[10px] font-black text-brand", desktopCollapsed ? "md:absolute md:right-1.5 md:top-1.5" : "")}>{pendingPtmCount > 99 ? "99+" : pendingPtmCount}</span>}
                          {item.href === "/ask-coach" && askCoachUnreadCount > 0 && (
                            <span className={cn(
                              "ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[10px] font-black text-brand shadow-sm",
                              desktopCollapsed ? "md:absolute md:right-1.5 md:top-1.5 md:h-4 md:min-w-4 md:px-1 md:text-[9px]" : ""
                            )}>
                              {askCoachUnreadCount > 9 ? "9+" : askCoachUnreadCount}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>
      <div className="relative mt-4">
        <div className={cn("rounded-lg border border-white/10 bg-white/[0.08] p-2 text-sm text-white shadow-lg shadow-black/10 backdrop-blur", desktopCollapsed ? "md:p-1.5" : "")}>
          <div className={cn("flex items-center gap-2", desktopCollapsed ? "md:flex-col md:items-center" : "")}>
            <div className={cn("min-w-0 flex-1 rounded-md bg-white/10 px-2 py-1.5", desktopCollapsed ? "md:hidden" : "")}>
              <div className="truncate text-xs font-bold text-white">{user.name || "Player"}</div>
              <div className="truncate text-[10px] text-white/70" title={user.role}>{user.role}</div>
            </div>
            <div className={cn("flex flex-none items-center gap-2", desktopCollapsed ? "md:flex-col" : "")}>
              <button
                type="button"
                onClick={openBell}
                className="relative inline-flex h-8 w-8 items-center justify-center rounded-md bg-accent text-brand shadow-sm transition hover:bg-accent-300"
                aria-label="Notifications"
                aria-expanded={openNotifications}
                title="Notifications"
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-black text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                className={cn("inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/10 bg-white/10 text-white shadow-sm transition hover:bg-white/20", desktopCollapsed ? "md:inline-flex" : "md:hidden")}
                onClick={() => signOut({ callbackUrl: "/" })}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut size={15} />
              </button>
            </div>
          </div>
          <button
            type="button"
            className={cn("mt-2 hidden h-9 w-full items-center justify-center gap-2 rounded-lg bg-rose-600 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700", desktopCollapsed ? "" : "sm:inline-flex")}
            onClick={() => signOut({ callbackUrl: "/" })}
          >
            <LogOut size={16} /> Sign out
          </button>
        </div>
        {openNotifications && (
          <div className={cn("absolute bottom-[calc(100%+0.75rem)] left-0 z-50 w-[min(360px,calc(100vw-1.5rem))] rounded-lg border border-brand/10 bg-white p-3 text-slate-950 shadow-2xl shadow-brand/20", desktopCollapsed ? "md:left-full md:bottom-0 md:ml-3" : "")}>
            <div className="mb-2 flex items-center justify-between gap-3 px-1">
              <div className="font-black text-brand">Notifications</div>
              <button type="button" onClick={loadNotifications} className="rounded-md px-2 py-1 text-xs font-bold text-brand/70 hover:bg-brand-50 hover:text-brand">Refresh</button>
            </div>
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {notifications.length === 0 && <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No notifications yet.</div>}
              {notifications.map((item) => (
                <a key={item._id} href={notificationHref(item)} className="block rounded-lg border border-slate-200 bg-white p-3 shadow-sm transition hover:border-brand/20 hover:bg-slate-50">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-slate-950">{item.title}</div>
                    {!item.readAt && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand" />}
                  </div>
                  <div className="mt-1 text-sm leading-relaxed text-slate-600">{item.message}</div>
                  <div className="mt-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    {item.metadata?.editedAt ? `Edited ${new Date(item.metadata.editedAt).toLocaleString()}` : new Date(item.createdAt).toLocaleString()}
                  </div>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
    </>
  );
}

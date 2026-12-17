export type PortalRole = "student" | "instructor" | "admin" | "sub-admin";
export type FeatureStatus = "enabled" | "disabled" | "testing" | "coming_soon";

export type FeaturePermission = {
  id: string;
  label: string;
  critical?: boolean;
};

export type FeatureDefinition = {
  key: string;
  label: string;
  category: string;
  description: string;
  routes: string[];
  apiPrefixes?: string[];
  permissions: FeaturePermission[];
  defaultStatus?: FeatureStatus;
  defaultRolePermissions?: Partial<Record<PortalRole, string[]>>;
};

export const PORTAL_ROLES: PortalRole[] = ["student", "instructor", "admin", "sub-admin"];

const view = { id: "view", label: "View" };
const create = { id: "create", label: "Create" };
const edit = { id: "edit", label: "Edit" };
const del = { id: "delete", label: "Delete", critical: true };
const manage = { id: "manage", label: "Manage", critical: true };
const approve = { id: "approve", label: "Approve", critical: true };
const assign = { id: "assign", label: "Assign" };
const exportRecords = { id: "export", label: "Export" };
const share = { id: "share", label: "Share" };
const full = { id: "full", label: "Full Access", critical: true };

const all = (...items: FeaturePermission[]) => items.map((item) => item.id);

export const FEATURE_DEFINITIONS: FeatureDefinition[] = [
  {
    key: "roleManagement", label: "Role Management", category: "Administration",
    description: "Create named roles and choose their permissions. Reserved for Super Admins.",
    routes: ["/admin/roles"], apiPrefixes: ["/api/admin/roles"],
    permissions: [view, create, edit, del, manage], defaultStatus: "enabled",
    defaultRolePermissions: { admin: all(view, create, edit, del, manage) },
  },
  {
    key: "dashboard",
    label: "Dashboard",
    category: "Learning",
    description: "Home dashboard, summaries, shortcuts, and portal entry points.",
    routes: ["/dashboard"],
    permissions: [view],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view"], instructor: ["view"], admin: ["view"] },
  },
  {
    key: "classrooms",
    label: "Classrooms",
    category: "Classroom",
    description: "Classes, classroom details, live sessions, summaries, and scheduling records.",
    routes: ["/classrooms", "/instructor/classrooms"],
    apiPrefixes: ["/api/classrooms"],
    permissions: [view, { id: "join", label: "Join Classes" }, create, edit, { id: "cancel", label: "Cancel Classes", critical: true }, assign, { id: "attendance", label: "Manage Attendance" }],
    defaultStatus: "enabled",
    defaultRolePermissions: {
      student: ["view", "join"],
      instructor: ["view", "join", "create", "edit", "attendance"],
      admin: ["view", "join", "create", "edit", "cancel", "assign", "attendance"],
    },
  },
  {
    key: "calendar",
    label: "Calendar",
    category: "Classroom",
    description: "Student, coach, and academy calendar views.",
    routes: ["/calendar"],
    permissions: [view, create, edit, approve],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view", "create"], instructor: ["view", "edit", "approve"], admin: all(view, create, edit, approve) },
  },
  {
    key: "availableTimes",
    label: "Available Times",
    category: "Classroom",
    description: "Coach availability setup and available time management.",
    routes: ["/availability"],
    apiPrefixes: ["/api/availability"],
    permissions: [view, create, edit, approve],
    defaultStatus: "enabled",
    defaultRolePermissions: { instructor: ["view", "edit", "approve"], admin: all(view, create, edit, approve) },
  },
  {
    key: "booking",
    label: "Booking",
    category: "Classroom",
    description: "Student booking flow and booking requests.",
    routes: ["/booking"],
    apiPrefixes: ["/api/bookings"],
    permissions: [view, create, approve],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view", "create"], instructor: ["view", "approve"], admin: all(view, create, approve) },
  },
  {
    key: "homework",
    label: "Homework",
    category: "Learning",
    description: "Homework lists, assignment creation, submissions, and review workflows.",
    routes: ["/homework", "/instructor/homework"],
    apiPrefixes: ["/api/homework"],
    permissions: [view, create, edit, del, assign],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view"], instructor: ["view", "create", "edit", "assign"], admin: all(view, create, edit, del, assign) },
  },
  {
    key: "homeworkTemplates",
    label: "Homework Templates",
    category: "Administration",
    description: "Homework template library, template upload, PGN-to-template generation, and template assignment.",
    routes: ["/admin/homework-templates"],
    apiPrefixes: ["/api/admin/assignment-templates"],
    permissions: [view, create, edit, del, assign],
    defaultStatus: "enabled",
    defaultRolePermissions: { instructor: ["view", "create", "edit", "assign"], admin: all(view, create, edit, del, assign) },
  },
  {
    key: "attendance",
    label: "Attendance",
    category: "Reports",
    description: "Attendance workspace and attendance updates.",
    routes: ["/attendance"],
    apiPrefixes: ["/api/attendance"],
    permissions: [view, edit, exportRecords],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view"], instructor: ["view"], admin: all(view, edit, exportRecords), "sub-admin": ["view", "edit"] },
  },
  {
    key: "askCoach",
    label: "Ask Coach",
    category: "Communication",
    description: "Student questions, coach replies, moderation, and batch messages.",
    routes: ["/ask-coach"],
    apiPrefixes: ["/api/ask-coach"],
    permissions: [view, create, { id: "moderate", label: "Moderate", critical: true }, share],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view", "create"], instructor: ["view", "create", "share"], admin: all(view, create, share, { id: "moderate", label: "Moderate" }) },
  },
  {
    key: "tournaments",
    label: "Tournaments",
    category: "Tournaments",
    description: "Tournament lists, creation, game play, pairings, results, and reports.",
    routes: ["/tournaments"],
    apiPrefixes: ["/api/tournaments"],
    permissions: [
      view,
      { id: "join", label: "Join Tournament" },
      create,
      edit,
      { id: "cancel", label: "Cancel Tournament", critical: true },
      { id: "participants", label: "Manage Participants" },
      { id: "pairings", label: "Generate Pairings" },
      { id: "results", label: "Correct Results" },
      exportRecords,
    ],
    defaultStatus: "enabled",
    defaultRolePermissions: {
      student: ["view", "join"],
      instructor: ["view"],
      admin: ["view", "join", "create", "edit", "cancel", "participants", "pairings", "results", "export"],
    },
  },
  {
    key: "leaderboards",
    label: "Leaderboards",
    category: "Tournaments",
    description: "Ranking, tournament standings, and student leaderboard views.",
    routes: ["/leaderboard"],
    permissions: [view, exportRecords],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view"], instructor: ["view"], admin: ["view", "export"] },
  },
  {
    key: "pgnLibrary",
    label: "PGN Library",
    category: "Training Tools",
    description: "PGN library, folders, viewers, sharing, and imports.",
    routes: ["/pgn"],
    apiPrefixes: ["/api/pgn"],
    permissions: [view, create, edit, del, share],
    defaultStatus: "enabled",
    defaultRolePermissions: { instructor: ["view", "create", "edit", "share"], admin: all(view, create, edit, del, share) },
  },
  {
    key: "analysisBoard",
    label: "Analysis Board",
    category: "Training Tools",
    description: "Chess analysis board and lesson analysis tools.",
    routes: ["/analysis"],
    permissions: [view, share],
    defaultStatus: "enabled",
    defaultRolePermissions: {
      student: ["view", "share"],
      instructor: ["view", "share"],
      admin: ["view", "share"],
      "sub-admin": ["view", "share"],
    },
  },
  {
    key: "marketingAnalytics",
    label: "Marketing Analytics",
    category: "Administration",
    description:
      "First-party website analytics: traffic, landing pages, referrers, UTM campaign attribution and demo conversions. Consent-gated collection, no personal data stored.",
    routes: [
      "/admin/marketing-analytics",
      "/admin/marketing-analytics/realtime",
      "/admin/marketing-analytics/traffic",
      "/admin/marketing-analytics/behaviour",
      "/admin/google-analytics",
    ],
    apiPrefixes: ["/api/analytics"],
    permissions: [view],
    defaultStatus: "enabled",
    defaultRolePermissions: {
      student: [],
      instructor: [],
      admin: ["view"],
      "sub-admin": [],
    },
  },
  {
    key: "playerAnalytics",
    label: "Player Analytics",
    category: "Training Tools",
    description: "Chess.com and Lichess account linking, game sync, player progress dashboards, and coach-scoped analytics.",
    routes: ["/chess-profile", "/instructor/students", "/admin/player-analytics"],
    apiPrefixes: ["/api/chess"],
    permissions: [
      view,
      { id: "view_assigned", label: "View Assigned Students" },
      { id: "view_all", label: "View All Students", critical: true },
      { id: "manage_accounts", label: "Manage Chess Accounts" },
      { id: "sync", label: "Trigger Sync" },
      { id: "games", label: "View Games" },
    ],
    defaultStatus: "enabled",
    defaultRolePermissions: {
      student: ["view", "manage_accounts", "sync", "games"],
      instructor: ["view", "view_assigned", "sync", "games"],
      admin: ["view", "view_all", "manage_accounts", "sync", "games"],
      "sub-admin": ["view", "view_all", "sync", "games"],
    },
  },
  {
    key: "tacticsTrainer",
    label: "Tactics Trainer",
    category: "Training Tools",
    description: "Tactics trainer and puzzle practice.",
    routes: ["/play/tactics-trainer", "/tactics-trainer"],
    apiPrefixes: ["/api/tactics-trainer"],
    permissions: [view, { id: "practice", label: "Practice" }],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view", "practice"], admin: ["view", "practice"] },
  },
  {
    key: "kingHunt",
    label: "King Hunt",
    category: "Training Tools",
    description: "King Hunt practice mode.",
    routes: ["/play/king-hunt", "/king-hunt"],
    permissions: [view, { id: "practice", label: "Practice" }],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view", "practice"], admin: ["view", "practice"] },
  },
  {
    key: "squareTrainer",
    label: "Square Trainer",
    category: "Training Tools",
    description: "Square trainer practice mode.",
    routes: ["/play/square-trainer", "/square-trainer"],
    apiPrefixes: ["/api/square-trainer"],
    permissions: [view, { id: "practice", label: "Practice" }],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view", "practice"], admin: ["view", "practice"] },
  },
  {
    key: "playVsComputer",
    label: "Play vs Computer",
    category: "Training Tools",
    description: "Computer opponent practice and rewards.",
    routes: ["/play/computer"],
    apiPrefixes: ["/api/play/computer"],
    permissions: [view, { id: "play", label: "Play" }],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view", "play"], admin: ["view", "play"] },
  },
  {
    key: "learnChess",
    label: "Learn Chess",
    category: "Training Tools",
    description: "Structured learn-to-play curriculum, lesson progress, and guided chess practice.",
    routes: ["/learn", "/admin/learn"],
    apiPrefixes: ["/api/learn", "/api/admin/learn"],
    permissions: [view, { id: "practice", label: "Practice" }, create, edit, assign, manage],
    defaultStatus: "enabled",
    defaultRolePermissions: {
      student: ["view", "practice"],
      instructor: ["view", "practice", "create", "edit", "assign"],
      admin: ["view", "practice", "create", "edit", "assign", "manage"],
      "sub-admin": ["view", "practice", "edit", "manage"],
    },
  },
  {
    key: "chessOpenings",
    label: "Chess Openings",
    category: "Training Tools",
    description: "Paid opening courses: history, ideas and move-by-move walkthroughs. The first chapter of each opening is free.",
    routes: ["/openings"],
    apiPrefixes: ["/api/openings"],
    permissions: [view, manage],
    // Testing until buying and the students' free picks are built: only super
    // admins (and pilots added on the Feature Access page) see it until then.
    defaultStatus: "testing",
    defaultRolePermissions: {
      student: ["view"],
      instructor: ["view"],
      admin: ["view", "manage"],
      "sub-admin": ["view", "manage"],
    },
  },
  {
    key: "fees",
    label: "Fees Management",
    category: "Payments",
    description: "Parent access for fee APIs, payment webhooks, and shared billing operations.",
    routes: ["/fees/reminders"],
    apiPrefixes: ["/api/fees", "/api/payments"],
    permissions: [view, { id: "invoice", label: "Create Invoice" }, edit, { id: "payment", label: "Record Payment" }, { id: "credit", label: "Issue Credit", critical: true }, exportRecords],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view"], admin: ["view", "invoice", "edit", "payment", "credit", "export"] },
  },
  {
    key: "feeDashboard",
    label: "Fee Dashboard",
    category: "Payments",
    description: "Main fee dashboard and billing overview.",
    routes: ["/fees"],
    // `view` is what a student needs for their own credits and invoices page;
    // `export` is the separate grant that unlocks CSV download of the academy-wide
    // drill-down tables, so a read-only manager can be given one without the other.
    permissions: [view, exportRecords],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view"], admin: ["view", "export"] },
  },
  {
    key: "feePlans",
    label: "Fee Plans",
    category: "Payments",
    description: "Fee plan setup, pricing rules, and plan edits.",
    routes: ["/fees/fee-plans"],
    permissions: [view, create, edit, del],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: all(view, create, edit, del) },
  },
  {
    key: "studentFees",
    label: "Student Fees",
    category: "Payments",
    description: "Student fee records, manual credits, payments, and account balances.",
    routes: ["/fees/student-fees", "/fees/credit-history"],
    permissions: [view, edit, { id: "payment", label: "Record Payment" }, { id: "credit", label: "Issue Credit", critical: true }],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view"], admin: ["view", "edit", "payment", "credit"] },
  },
  {
    key: "creditMonitoring",
    label: "Credit Monitoring",
    category: "Payments",
    description: "Credit usage monitoring and low-credit operational views.",
    routes: ["/fees/credit-monitoring"],
    permissions: [view, { id: "credit", label: "Issue Credit", critical: true }, exportRecords],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view"], admin: ["view", "credit", "export"] },
  },
  {
    key: "invoices",
    label: "Invoices",
    category: "Payments",
    description: "Student and admin invoice lists, invoice review, and invoice PDF access.",
    routes: ["/fees/invoices", "/fees/deleted-invoices", "/invoices"],
    permissions: [view, { id: "invoice", label: "Create Invoice" }, edit, { id: "payment", label: "Record Payment" }, { id: "credit", label: "Issue Credit", critical: true }, exportRecords],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view"], admin: ["view", "invoice", "edit", "payment", "credit", "export"] },
  },
  {
    key: "feeReports",
    label: "Fee Reports",
    category: "Payments",
    description: "Fee reports, exports, and finance summaries.",
    routes: ["/fees/reports", "/fees/export-invoices"],
    permissions: [view, exportRecords],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: ["view", "export"] },
  },
  {
    key: "coachPay",
    label: "Coach Pay",
    category: "Payments",
    description: "Coach rate cards, teaching cost dashboard, no-show rulings, and each coach's own earnings.",
    routes: ["/coach-pay", "/coach-pay/profitability", "/coach-pay/rates", "/coach-pay/reviews", "/coach-pay/coach-no-shows", "/coach-pay/substitutions", "/coach-pay/proposals", "/coach-pay/profile"],
    apiPrefixes: ["/api/coach-pay"],
    // `view` only opens the area - for a coach that means their own lines and
    // nothing else. `view_all` is the separate grant that turns it into the
    // academy-wide wage bill, so widening one permission can never hand a coach
    // everybody's pay.
    permissions: [
      view,
      { id: "view_all", label: "View All Coaches' Pay", critical: true },
      { id: "manage_rates", label: "Manage Rate Cards", critical: true },
      { id: "rule", label: "Rule On No-Shows", critical: true },
      exportRecords,
    ],
    defaultStatus: "enabled",
    defaultRolePermissions: {
      instructor: ["view"],
      admin: ["view", "view_all", "manage_rates", "rule", "export"],
      // Sub-admins read the cost report by default; changing what a coach is
      // owed stays with admins until it is granted explicitly. Sub-admins never
      // export (isBlockedForSubAdmin in accessRolePolicy.ts).
      "sub-admin": ["view", "view_all"],
    },
  },
  {
    key: "staffInvoices",
    label: "Staff Invoices",
    category: "Payments",
    description: "Monthly invoices staff raise to the academy for the classes they taught and other agreed work, and the admin register of them.",
    routes: ["/staff-invoices", "/staff-invoices/register"],
    apiPrefixes: ["/api/staff-invoices"],
    // `view` is "raise my own invoice". Reading everyone's - which carries their
    // PAN and bank details - is the separate `view_all` grant.
    permissions: [
      { id: "view", label: "Raise Own Invoice" },
      { id: "view_all", label: "View All Staff Invoices", critical: true },
      { id: "manage", label: "Mark Paid / Reopen", critical: true },
    ],
    defaultStatus: "enabled",
    defaultRolePermissions: {
      instructor: ["view"],
      admin: ["view", "view_all", "manage"],
      "sub-admin": ["view"],
    },
  },
  {
    key: "notifications",
    label: "Notifications",
    category: "Communication",
    description: "Portal notifications and notification management.",
    routes: ["/admin/notifications"],
    apiPrefixes: ["/api/notifications"],
    permissions: [view, create, manage],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view"], instructor: ["view"], admin: all(view, create, manage) },
  },
  {
    key: "taskManager",
    label: "Tasks",
    category: "Communication",
    description: "Staff task manager: tasks raised automatically by app events plus tasks assigned between admins, sub-admins and sales (coaches can assign to admins and sub-admins), with daily reminders.",
    routes: ["/tasks"],
    apiPrefixes: ["/api/tasks"],
    permissions: [view, create, edit],
    defaultStatus: "enabled",
    defaultRolePermissions: { instructor: ["view", "create", "edit"], admin: all(view, create, edit), "sub-admin": all(view, create, edit) },
  },
  {
    key: "ptm",
    label: "PTM",
    category: "Communication",
    description: "Parent–teacher meetings, yearly credits, scheduling, and private feedback.",
    routes: ["/ptm"], apiPrefixes: ["/api/ptm"], permissions: [view, create, approve, edit], defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view", "create"], instructor: ["view", "approve"], "sub-admin": ["view", "approve", "edit"], admin: all(view, create, approve, edit) },
  },
  {
    key: "leaveManagement",
    label: "Leave",
    category: "Communication",
    description: "Staff leave: coaches and sub-admins apply for full or half days, approvers decide, admins arrange substitutes and give leave credits. Marketing staff are outside it.",
    routes: ["/leave"], apiPrefixes: ["/api/leave"], permissions: [view, create, edit], defaultStatus: "enabled",
    // Who approves and who manages credits is decided by identity (admins and
    // LEAVE_APPROVER_EMAILS) in lib/leave/leaveAccess.ts, not by these grants.
    defaultRolePermissions: { instructor: ["view", "create", "edit"], "sub-admin": ["view", "create", "edit"], admin: all(view, create, edit) },
  },
  {
    key: "classMonitor",
    label: "Class Monitor",
    category: "Communication",
    description: "A form for every class (video on, right lesson, finished on time, join times), filled by the class monitor through a task per class, emailed to the reviewers, with daily and monthly downloads.",
    routes: ["/class-monitor"], apiPrefixes: ["/api/class-monitor"], permissions: [view, edit, exportRecords], defaultStatus: "enabled",
    // Who sees it is also decided by identity (admins, CLASS_MONITOR_EMAILS and
    // CLASS_MONITOR_REVIEWER_EMAILS) in lib/classMonitor/classMonitorAccess.ts:
    // salespeople are sub-admins too. Sub-admins never hold `export`, so the
    // named monitor and reviewers download by identity there as well.
    defaultRolePermissions: { "sub-admin": all(view, edit), admin: all(view, edit, exportRecords) },
  },
  {
    key: "monthlyFeedback",
    label: "Monthly Feedback",
    category: "Communication",
    description: "Monthly progress reports: coaches rate each student on level-specific skills, admins approve, and the report is emailed to the family.",
    routes: ["/feedback"],
    apiPrefixes: ["/api/feedback"],
    permissions: [view, edit, approve],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view"], instructor: ["view", "edit"], admin: all(view, edit, approve), "sub-admin": ["view", "approve"] },
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    category: "Communication",
    description: "WhatsApp Business API inbox, active 24-hour conversations, template sends, replies, and Meta webhooks.",
    routes: ["/admin/whatsapp"],
    apiPrefixes: ["/api/admin/whatsapp"],
    permissions: [view, create, manage],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: all(view, create, manage), "sub-admin": ["view", "create"] },
  },
  {
    key: "userManagement",
    label: "Student, Coach, and Admin Management",
    category: "Administration",
    description: "User directory, account creation, role changes, activation, and password resets.",
    routes: ["/admin/users"],
    apiPrefixes: ["/api/admin/users"],
    // "credentials" lets a non-Super-Admin see and copy the temporary password of
    // student and coach accounts. Staff accounts' stay Super Admin only.
    permissions: [view, create, edit, del, manage, exportRecords, { id: "credentials", label: "View Temporary Passwords", critical: true }],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: [...all(view, create, edit, del, manage, exportRecords), "credentials"] },
  },
  {
    key: "studentPause",
    label: "Paused Students",
    category: "Administration",
    description: "Pausing a student from a batch, the paused list, and reinstating them with a fresh billing date.",
    routes: ["/admin/paused-students"],
    apiPrefixes: ["/api/admin/student-pauses"],
    permissions: [view, { id: "manage", label: "Pause and Reinstate", critical: true }],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: ["view", "manage"], "sub-admin": ["view", "manage"] },
  },
  {
    key: "retention",
    label: "Retention Center",
    category: "Administration",
    description: "Monthly calls to every family, students who may be about to leave, renewals, win-back calls, the call log and why families leave or pause. Also opens the contact directory (student, parent, coach and demo phone numbers), coach profiles and batch vacancy in the Retention section.",
    routes: ["/admin/retention"],
    apiPrefixes: ["/api/admin/retention"],
    permissions: [view, { id: "manage", label: "Log Calls and Settle Flags" }],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: ["view", "manage"], "sub-admin": ["view", "manage"] },
  },
  {
    key: "careers",
    label: "Careers & Hiring",
    category: "Administration",
    description: "Job openings on the public /careers page, their application questions, and the applications pipeline (shortlist, interview, hire). Admins only.",
    routes: ["/admin/careers"],
    apiPrefixes: ["/api/admin/careers"],
    permissions: [view, create, edit, del, approve, exportRecords],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: all(view, create, edit, del, approve, exportRecords) },
  },
  {
    key: "offlineTournaments",
    label: "Offline Tournaments",
    category: "Administration",
    description: "In-venue tournaments (separate from online Tournaments): seats, entry fee with a UPI QR, the public registration link, payment screenshots, participant Excel and the confirmation email/WhatsApp.",
    routes: ["/admin/offline-tournaments"],
    apiPrefixes: ["/api/admin/offline-tournaments"],
    permissions: [view, create, edit, del, approve, exportRecords],
    defaultStatus: "enabled",
    defaultRolePermissions: {
      admin: all(view, create, edit, del, approve, exportRecords),
      "sub-admin": all(view, create, edit, approve, exportRecords),
    },
  },
  {
    key: "demoCenter",
    label: "Demo Center",
    category: "Sales",
    description: "Demo requests, scheduling, follow-up, and demo account management.",
    routes: ["/admin/demo-center"],
    // "export" is the full demo leads Excel. Admins and the demo sub-admin get it
    // regardless (see canExportDemoAssessments); plain sub-admins do not, since
    // salespeople are sub-admins and the sheet holds every lead's contacts.
    permissions: [view, approve, edit, { id: "convert", label: "Convert Demo Students", critical: true }, { id: "export", label: "Download Demo Leads Report", critical: true }],
    defaultStatus: "enabled",
    // Demo follow-up has always been sub-admin work; conversion stays with an
    // admin, matching the Marketing role.
    defaultRolePermissions: { admin: all(view, approve, edit, { id: "convert", label: "Convert Demo Students", critical: true }, exportRecords), "sub-admin": ["view", "edit", "approve"] },
  },
  {
    key: "courseManagement",
    label: "Course Management",
    category: "Administration",
    description: "Courses, batches, levels, branches, and enrolment structure.",
    routes: ["/admin/courses"],
    apiPrefixes: ["/api/admin/courses", "/api/admin/batches"],
    permissions: [view, create, edit, del, assign],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: all(view, create, edit, del, assign) },
  },
  {
    key: "achievements",
    label: "Achievement Management",
    category: "Administration",
    description: "Student achievement records, images, featured homepage placement, public visibility, and ordering.",
    routes: ["/admin/achievements"],
    apiPrefixes: ["/api/admin/achievements"],
    permissions: [view, create, edit, del, manage],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: all(view, create, edit, del, manage) },
  },
  {
    key: "reports",
    label: "Reports and Progress",
    category: "Reports",
    description: "Parent access for reports and operational history.",
    routes: [],
    apiPrefixes: ["/api/admin/reports", "/api/admin/activity-tracker"],
    permissions: [view, exportRecords, manage],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: all(view, exportRecords, manage) },
  },
  {
    key: "activityTracker",
    label: "Activity Tracker",
    category: "Reports",
    description: "Admin activity tracker, audit history, and activity exports.",
    routes: ["/admin/activity-tracker"],
    permissions: [view, exportRecords],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: ["view", "export"] },
  },
  {
    key: "reportsCenter",
    label: "Reports Center",
    category: "Reports",
    description: "Admin reports center and academy operational reports.",
    routes: ["/admin/reports"],
    permissions: [view, exportRecords, manage],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: all(view, exportRecords, manage) },
  },
  {
    key: "announcements",
    label: "Announcements",
    category: "Communication",
    description: "Academy announcements and targeted communication.",
    routes: ["/admin/announcements"],
    apiPrefixes: ["/api/admin/announcements"],
    permissions: [view, create, edit, del, share],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: all(view, create, edit, del, share) },
  },
  {
    key: "academyHolidays",
    label: "Academy Holidays",
    category: "Communication",
    description: "Close the whole academy for a holiday: classes on those days move to each batch's next class with their topics, and everyone is told.",
    routes: ["/admin/holidays"],
    apiPrefixes: ["/api/admin/holidays"],
    permissions: [view, create, edit],
    defaultStatus: "enabled",
    // Named roles (sales, marketing) never reach it: requireAdminApiAccess only
    // lets them through to features their role maps to.
    defaultRolePermissions: { "sub-admin": ["view", "create", "edit"], admin: all(view, create, edit) },
  },
  {
    key: "engagement",
    label: "Pop-ups & Engagement",
    category: "Communication",
    description: "Pop-ups students see when they open the portal, and the weekly progress WhatsApp to families (sent, nudged, opted out).",
    routes: ["/admin/popups"],
    apiPrefixes: ["/api/admin/popups"],
    permissions: [view, create, edit],
    defaultStatus: "enabled",
    defaultRolePermissions: { "sub-admin": ["view", "create", "edit"], admin: all(view, create, edit) },
  },
  {
    key: "academySettings",
    label: "Academy Setup",
    category: "Settings",
    description: "Branding, invoice identity, GST settings, and academy defaults.",
    routes: ["/admin/settings"],
    apiPrefixes: ["/api/branding", "/api/admin/google-business", "/api/admin/google-reviews"],
    permissions: [view, edit, manage],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: all(view, edit, manage) },
  },
  {
    key: "accountSettings",
    label: "Account Settings",
    category: "Settings",
    description: "Personal profile image, limited profile details, password changes, and password reset requests.",
    routes: ["/profile"],
    apiPrefixes: ["/api/profile"],
    permissions: [view, edit, { id: "security", label: "Password & Security" }],
    defaultStatus: "enabled",
    defaultRolePermissions: {
      student: ["view", "edit", "security"],
      instructor: ["view", "edit", "security"],
      admin: ["view", "edit", "security"],
      "sub-admin": ["view", "edit", "security"],
    },
  },
  {
    key: "featureAccess",
    label: "Feature Access & Permissions",
    category: "Settings",
    description: "Central controls for feature flags, role permissions, pilot access, templates, and audit history.",
    routes: ["/admin/feature-access"],
    apiPrefixes: ["/api/admin/feature-access"],
    permissions: [view, edit, manage, full],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: all(view, edit, manage, full) },
  },
  {
    key: "exams",
    label: "Exam Center",
    category: "Learning",
    description: "Level exams (Levels 1 to 3 of every course tier): students sit them, coaches see their students' results, and every completed exam gets a certificate.",
    routes: ["/exams"],
    apiPrefixes: ["/api/exams"],
    permissions: [view],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view"], instructor: ["view"], admin: ["view"], "sub-admin": ["view"] },
  },
  {
    key: "examsAdmin",
    label: "Exams (admin)",
    category: "Learning",
    description: "Build each level's exam paper from its homework, replace questions, publish, assign exams and follow every sitting and certificate.",
    routes: ["/admin/exams"],
    apiPrefixes: ["/api/admin/exams"],
    permissions: [view, edit, assign],
    defaultStatus: "enabled",
    defaultRolePermissions: { "sub-admin": ["view", "edit", "assign"], admin: all(view, edit, assign) },
  },
  {
    key: "certificates",
    label: "Certificates",
    category: "Learning",
    description: "Certificates Center: every certificate in one list (level exams and ones issued by hand), printable certificates, issue and revoke (create), and email one to the family (share).",
    routes: ["/certificates"],
    apiPrefixes: ["/api/certificates"],
    permissions: [view, create, share],
    defaultStatus: "enabled",
    defaultRolePermissions: { student: ["view"], instructor: ["view"], admin: all(view, create, share), "sub-admin": ["view", "create", "share"] },
  },
  {
    key: "activityCentre",
    label: "Activity Centre",
    category: "Learning",
    description: "Student activity centre and practice challenges.",
    routes: ["/activity-centre"],
    permissions: [view, create, edit],
  },
  /* ------------------------------------------------------------------ Sales
   * The sales and relationship team runs on `sub-admin` accounts carrying the
   * "Sales & Relationship" template, so these keys are the whole definition of
   * what that team can reach. None of them grants `export`: the workspace is
   * deliberately read-only and non-extractable.
   */
  {
    key: "salesPerformance",
    label: "Sales Performance",
    category: "Sales",
    description: "Growth, churn, demo conversion, retention, and student operations - without collections or revenue projections.",
    routes: ["/sales/performance"],
    apiPrefixes: ["/api/sales/analytics"],
    permissions: [view],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: ["view"] },
  },
  {
    key: "salesDirectory",
    label: "Contact Directory",
    category: "Sales",
    description: "Student, parent, coach, and demo-account contact details for calling.",
    routes: ["/sales/directory"],
    apiPrefixes: ["/api/sales/directory"],
    permissions: [view],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: ["view"] },
  },
  {
    key: "batchVacancy",
    label: "Batch Vacancy",
    category: "Sales",
    description: "Free slots, schedule, coach, course, level, and classes remaining for every group batch.",
    routes: ["/sales/batches"],
    apiPrefixes: ["/api/sales/batches"],
    permissions: [view],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: ["view"] },
  },
  {
    key: "salesCrm",
    label: "Lead CRM",
    category: "Sales",
    description: "Retired screen (2026-11-10): /sales/crm now opens the Demo Leads CRM. The CRM mirror and its API still run behind it.",
    routes: [],
    apiPrefixes: ["/api/sales/crm"],
    permissions: [view, { id: "stage", label: "Change Lead Stage" }, { id: "note", label: "Log Calls & Notes" }],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: ["view", "stage", "note"] },
  },
  {
    key: "contactEnquiries",
    label: "Contact Enquiries & Demo Leads CRM",
    category: "Sales",
    description: "Submissions from the public contact form, and the Demo Leads CRM: free demo form leads shared out between the salespeople, each seeing only their own.",
    routes: ["/sales/enquiries", "/sales/leads", "/sales/crm"],
    apiPrefixes: ["/api/sales/enquiries"],
    // `manage` covers moving an enquiry between new, contacted and closed. It is
    // not critical: marking a message as answered is ordinary daily work, and
    // locking it behind an approval would leave the inbox permanently unread.
    permissions: [view, { id: "manage", label: "Update Enquiry Status" }],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: ["view", "manage"] },
  },
  {
    key: "salesPaymentLinks",
    label: "Payment Links",
    category: "Sales",
    description: "Razorpay payment links for new families, sent on the academy WhatsApp. Salespeople see the links they sent; attaching a paid link to a student raises their paid invoice.",
    routes: ["/sales/payment-links"],
    // Deliberately NOT under /api/payments: named roles need `payment` there
    // (lib/accessRoleRequests.ts), which is the fees team's permission.
    apiPrefixes: ["/api/sales/payment-links"],
    permissions: [
      view,
      create,
      { id: "cancel", label: "Cancel Links" },
      { id: "attach", label: "Attach Payments to Students", critical: true },
    ],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: ["view", "create", "cancel", "attach"] },
  },
  {
    key: "crmAdmin",
    label: "CRM Sync & Settings",
    category: "Sales",
    description: "CRM sync health, observed pipeline stages, stage mapping, and lead import.",
    routes: ["/admin/crm"],
    apiPrefixes: ["/api/admin/crm"],
    // Deliberately NOT "/api/crm": the Kraya webhook authenticates with a shared
    // secret and no session, so it must stay outside the session-based feature gate.
    permissions: [view, manage],
    defaultStatus: "enabled",
    defaultRolePermissions: { admin: all(view, manage) },
  },
];

export const FEATURE_CATEGORIES = Array.from(new Set(FEATURE_DEFINITIONS.map((feature) => feature.category)));

export function findFeatureByPath(pathname: string) {
  const normalized = pathname === "/" ? "/" : pathname.replace(/\/$/, "");
  return FEATURE_DEFINITIONS
    .flatMap((feature) => feature.routes.map((route) => ({ feature, route })))
    .sort((a, b) => b.route.length - a.route.length)
    .find(({ route }) => normalized === route || normalized.startsWith(`${route}/`))?.feature;
}

export function findFeatureByApiPath(pathname: string) {
  const normalized = pathname === "/" ? "/" : pathname.replace(/\/$/, "");
  return FEATURE_DEFINITIONS
    .flatMap((feature) => (feature.apiPrefixes || []).map((route) => ({ feature, route })))
    .sort((a, b) => b.route.length - a.route.length)
    .find(({ route }) => normalized === route || normalized.startsWith(`${route}/`))?.feature;
}

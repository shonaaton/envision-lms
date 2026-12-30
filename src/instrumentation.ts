/**
 * Background job registration.
 *
 * Everything scheduled in-process is declared here and run by
 * `lib/scheduler.ts`, which owns the timers, the overlap guard, the
 * cold-start handling, logging and failure alerts. To add a job, add a row.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { startScheduler } = await import("@/lib/scheduler");
  const { installRuntimeProcessLogging, installRuntimeStderrCapture } = await import("@/lib/runtimeLogger");
  const { processDueAskCoachEmailReminders } = await import("@/lib/askCoachEmailReminders");
  const { processDueHomeworkEmailReminders } = await import("@/lib/homeworkEmailReminders");
  const { processDueAskCoachWhatsAppReminders, processAskCoachNightlyDigest } = await import("@/lib/askCoachWhatsAppReminders");
  const { processDueClassSessionReminders } = await import("@/lib/classSessionNotifications");
  const { processCoachNoShowSweep } = await import("@/lib/coachNoShowAutoClose");
  const { processDueAttendanceNudges, sendMonthlyAttendanceSummaries } = await import("@/lib/attendanceNotifications");
  const { processDuePauseExpiryNotices } = await import("@/lib/studentLifecycleNotifications");
  const { academyDateKey } = await import("@/lib/academyTime");
  const { runTournamentTick } = await import("@/lib/tournamentLifecycle");
  const { processDueCourseCompletions } = await import("@/lib/courseCompletionSweep");
  const { processDailyTaskReminders } = await import("@/lib/tasks/taskReminders");
  const { processMonthlyFeedbackCycle } = await import("@/lib/feedback/feedbackService");
  const { processPtmSweep } = await import("@/lib/ptm/ptmService");
  const { processLeaveSweep } = await import("@/lib/leave/leaveService");
  const { processClassMonitorSweep } = await import("@/lib/classMonitor/classMonitorService");
  const { processHolidayAnnouncements } = await import("@/lib/holidays/holidayNotifications");
  const { processNewBlogPostEmails } = await import("@/lib/blog/newPostMailJob");
  const { sealLegacyTempPasswords } = await import("@/lib/tempPasswordMigration");
  const { processRetentionSweep } = await import("@/lib/retention/retentionSweep");
  const { processTournamentDetailsMonth } = await import("@/lib/retention/tournamentDetailsService");
  const { processCrmDemoStageReconcile } = await import("@/lib/crm/reconcile");
  const { processWeeklyEngagement } = await import("@/lib/engagement/weeklyEngagementJob");
  const { processExamSweep } = await import("@/lib/exams/examService");
  const { processCertificateSweep } = await import("@/lib/certificates/certificateService");
  const { processWhatsAppCampaigns, processWhatsAppFollowUps } = await import("@/lib/whatsappCampaigns");
  const { processBranchFeeJobs } = await import("@/lib/branch/feeJobs");
  const { processBranchMonthlyReports } = await import("@/lib/branch/reports");
  const { processAnnouncementWhatsApp } = await import("@/lib/branch/announcementWhatsApp");
  const { canAccessFeature } = await import("@/lib/featureAccess");
  const { processDueDemoLeadReminders } = await import("@/lib/demoLeadReminders");
  const { processDueDemoLeadWhatsApp } = await import("@/lib/demoLeadWhatsApp");
  const { processDueDemoNurture } = await import("@/lib/demoNurture");
  const { processDueOfflineLeadReminders } = await import("@/lib/offlineLeads");
  const { processInviteReminders } = await import("@/lib/careers/inviteService");
  const { processDueTournamentSeries } = await import("@/lib/tournament/series");
  const { processScheduleEndingSweep } = await import("@/lib/classroomScheduleEndingService");
  const { processDueTournamentMessagePings } = await import("@/lib/tasks/taskTriggers");
  const { processGoogleReviewSync } = await import("@/lib/googleReviews");

  installRuntimeProcessLogging();
  installRuntimeStderrCapture();

  startScheduler([
    { name: "whatsapp_broadcasts", intervalMs: 30_000, run: () => processWhatsAppCampaigns((actor) => canAccessFeature("whatsapp", actor, "manage")) },
    { name: "whatsapp_follow_ups", intervalMs: 60_000, run: processWhatsAppFollowUps },
    {
      /**
       * Copies the academy's Google reviews into GoogleReview for the homepage
       * and /book-free-demo-class (Business Profile when connected, else the
       * 5-review Places listing). Does nothing until one of them is set up.
       */
      name: "google_reviews_sync",
      intervalMs: 12 * 60 * 60_000,
      run: processGoogleReviewSync,
      silentFailure: true,
    },
    {
      /**
       * A student joined, the coach never did, and the student left before the
       * grace ran out: nobody is left in the room to trigger the live room's
       * own close, so this records the class as a coach no-show on a timer.
       */
      name: "coach_no_show_close",
      intervalMs: 5 * 60_000,
      run: () => processCoachNoShowSweep(),
    },
    { name: "ptm_sweep", intervalMs: 60 * 60_000, run: () => processPtmSweep() },
    {
      /**
       * Offline branch fees: the late fee once a month's set day has passed,
       * and fee reminders from 10am on the chosen days. Both off until the
       * branch switches them on; reminders are claimed per student per day.
       */
      name: "branch_fee_jobs",
      intervalMs: 60 * 60_000,
      run: () => processBranchFeeJobs(),
    },
    {
      /**
       * Offline branch "Send on WhatsApp" announcements: checks Meta for the
       * template's approval (the status webhook usually gets there first) and
       * then sends it to each family the announcement reaches at that moment.
       * Every send is claimed per student, so a re-run never sends twice.
       */
      name: "branch_announcement_whatsapp",
      intervalMs: 5 * 60_000,
      run: () => processAnnouncementWhatsApp(),
    },
    {
      /**
       * Offline branch: last month's report to each family, from 10am on the
       * 1st (swept to the 3rd so a restart can't miss it). Off until the
       * branch switches it on; each report is claimed before it is sent.
       */
      name: "branch_monthly_reports",
      intervalMs: 60 * 60_000,
      run: () => processBranchMonthlyReports(),
    },
    {
      /**
       * Staff leave: closes requests nobody decided on before their day ended,
       * and re-checks substitute cover on approved leaves (settling or repairing
       * the "arrange substitutes" task). Every step is a guarded status change.
       */
      name: "leave_sweep",
      intervalMs: 60 * 60_000,
      run: () => processLeaveSweep(),
    },
    {
      /**
       * Class Monitor: a report for every class from CLASS_MONITOR_START on,
       * kept in step with cancellations and moves; the monitor's task 15
       * minutes before each class; yesterday's summary to the reviewers after
       * 09:00 IST (claimed per day). Every write is idempotent.
       */
      name: "class_monitor_sweep",
      intervalMs: 5 * 60_000,
      run: () => processClassMonitorSweep(),
    },
    {
      /**
       * Academy holiday announcements and cancellations. Normally sent the
       * moment the holiday is saved; this picks up any send a restart cut short,
       * resuming from the last recipient it finished.
       */
      name: "academy_holiday_announcements",
      intervalMs: 2 * 60_000,
      run: () => processHolidayAnnouncements(),
    },
    {
      /**
       * Records blog posts a deploy added, so the admin dashboard can offer to
       * announce them, and resumes a send that a restart interrupted. It never
       * starts one: an admin does. BLOG_NEW_POST_EMAILS=off pauses sending.
       */
      name: "blog_new_post_emails",
      intervalMs: 10 * 60_000,
      run: () => processNewBlogPostEmails(),
    },
    {
      /**
       * Exam Center: closes exam windows that ran out, submits sittings past
       * their 90 minutes or silent for 3 (app closed without a goodbye), sends
       * the 08:00 IST reminders, assigns exams for newly completed courses
       * (only when EXAMS_AUTO_ASSIGN_FROM is set) and works the certificate
       * webhook queue. Every step is a claimed status change.
       */
      name: "exam_sweeps",
      intervalMs: 5 * 60_000,
      run: () => processExamSweep(),
    },
    {
      /**
       * Certificates Center: asks n8n for the PDF of every hand-issued
       * certificate still without one (Google Slides template), with backoff,
       * and re-asks for any n8n never answered.
       */
      name: "certificate_pdfs",
      intervalMs: 5 * 60_000,
      run: () => processCertificateSweep(),
    },
    {
      name: "ask_coach_email_reminders",
      intervalMs: 60_000,
      run: processDueAskCoachEmailReminders,
    },
    {
      name: "ask_coach_whatsapp_reminders",
      intervalMs: 60_000,
      run: async () => {
        await processDueAskCoachWhatsAppReminders();
        await processAskCoachNightlyDigest();
      },
    },
    {
      /**
       * Demo Leads CRM call-backs: at the time a salesperson chose, a task,
       * a bell notice and an email. Every minute, so "remind me at 4:30" is
       * not a reminder at 4:44. Each reminder is claimed before it is sent.
       */
      name: "demo_lead_call_reminders",
      intervalMs: 60_000,
      run: () => processDueDemoLeadReminders(),
    },
    {
      /**
       * New-lead WhatsApp (src/lib/demoLeadWhatsApp.ts): welcomes whose wait for
       * a demo slot is over, and fee PDFs a restart interrupted.
       */
      name: "demo_lead_whatsapp",
      intervalMs: 60_000,
      run: () => processDueDemoLeadWhatsApp(),
    },
    {
      /** WhatsApp nurture sequence (src/lib/demoNurture.ts): due steps, while the campaign switch is on. */
      name: "demo_nurture_whatsapp",
      intervalMs: 60_000,
      run: () => processDueDemoNurture(),
    },
    {
      /** Day-5 and day-10 WhatsApp follow-ups for unresolved offline leads. */
      name: "offline_lead_follow_ups",
      intervalMs: 60 * 60_000,
      run: () => processDueOfflineLeadReminders(),
    },
    {
      name: "homework_email_reminders",
      intervalMs: 60_000,
      run: processDueHomeworkEmailReminders,
    },
    {
      /**
       * Class-starting reminders and the coach-not-joined alert. Runs every
       * minute because a T-10 reminder that arrives at T-4 is not a reminder.
       */
      name: "class_session_reminders",
      intervalMs: 60_000,
      run: processDueClassSessionReminders,
    },
    {
      /** Chases coaches whose register is still empty an hour after class. */
      name: "attendance_coach_nudges",
      intervalMs: 15 * 60_000,
      run: processDueAttendanceNudges,
    },
    {
      /**
       * Swept hourly rather than scheduled for a date, so a restart cannot make
       * it miss its window. The job claims the month before sending, so the
       * extra sweeps cost a single indexed query each.
       */
      name: "monthly_attendance_summaries",
      intervalMs: 60 * 60_000,
      run: () => sendMonthlyAttendanceSummaries(),
    },
    {
      /**
       * Closes courses an admin armed with "close after the last scheduled
       * class". Hourly is ample: the trigger is the last register being marked,
       * and nothing downstream needs the status within the hour.
       */
      name: "course_completions",
      intervalMs: 60 * 60_000,
      run: () => processDueCourseCompletions(),
    },
    {
      /**
       * Staff task digest (once a day after TASK_REMINDER_HOUR, academy time)
       * plus a one-off notice when a task passes its due date. Swept hourly and
       * claimed per person per day, like the monthly attendance summaries.
       */
      name: "task_daily_reminders",
      intervalMs: 60 * 60_000,
      run: () => processDailyTaskReminders(),
    },
    {
      /**
       * Opens each month's coach feedback on the 25th: one empty report and one
       * task per student. Swept hourly until the due date (the 5th) so a
       * restart cannot miss it and late joiners still get a report; the unique
       * {month, student, coach} index makes every re-run a no-op.
       */
      name: "monthly_feedback_cycle",
      intervalMs: 60 * 60_000,
      run: () => processMonthlyFeedbackCycle(),
    },
    {
      /**
       * Seals temporary passwords stored in plain text before they were
       * encrypted. After the first run on a new deploy there is nothing left
       * to do; the daily sweep costs one scan of the users collection.
       */
      name: "seal_legacy_temp_passwords",
      intervalMs: 24 * 60 * 60_000,
      run: () => sealLegacyTempPasswords(),
    },
    {
      /** Warns families a week before a paused enrolment restarts billing. */
      name: "pause_expiry_notices",
      intervalMs: 6 * 60 * 60_000,
      run: () => processDuePauseExpiryNotices(),
    },
    {
      /**
       * Flags students who look like they are about to leave and puts a "call
       * this family" task in front of the admins. Hourly, but claimed once per
       * academy day from RETENTION_SWEEP_HOUR (08:00 IST), so the tasks are
       * there when the 09:00 digest goes out.
       */
      name: "retention_risk_sweep",
      intervalMs: 60 * 60_000,
      run: () => processRetentionSweep(),
    },
    {
      /**
       * A series classroom down to its last 3 classes with nothing booked after
       * it for the batch: "Create next classroom" lands in Muktara's tasks
       * (NEXT_CLASSROOM_TASK_OWNER), and settles once a next classroom exists.
       */
      name: "classroom_schedule_ending",
      intervalMs: 60 * 60_000,
      run: () => processScheduleEndingSweep(),
    },
    {
      /**
       * From the 1st of each month, "Send tournament details" lands in
       * Muktara's tasks (once per month; ticking every student off settles it).
       */
      name: "tournament_details_month",
      intervalMs: 60 * 60_000,
      run: () => processTournamentDetailsMonth(),
    },
    {
      /**
       * The Sunday-evening WhatsApp to each family: a progress digest, or a
       * practice nudge for a child who has gone quiet - one per student per
       * week, claimed per student. Off unless ENGAGEMENT_WHATSAPP_ENABLED=true.
       */
      name: "weekly_engagement_messages",
      intervalMs: 60 * 60_000,
      run: () => processWeeklyEngagement(),
    },
    {
      /**
       * Careers invites: one automatic reminder 3 days after the invite to
       * anyone who has not applied (10:00-19:00 IST, claimed per invite).
       */
      name: "careers_invite_reminders",
      intervalMs: 60 * 60_000,
      run: () => processInviteReminders(),
    },
    {
      /**
       * Keeps the Demo Center in step with Kraya: closes open demos whose lead
       * is already in a closed CRM stage (Dead, No Response...) but whose
       * webhook was missed or arrived before that stage counted as closed.
       */
      name: "crm_demo_stage_reconcile",
      intervalMs: 60 * 60_000,
      run: () => processCrmDemoStageReconcile(),
    },
    {
      /**
       * Recurring tournaments: each next event is created 3 days before it
       * starts, copying the latest one (lib/tournament/series.ts).
       */
      name: "tournament_series",
      intervalMs: 30 * 60_000,
      run: () => processDueTournamentSeries(),
    },
    {
      /**
       * Pings Saptarshi when a tournament's 30- or 5-minute reminder task
       * falls due; the hourly overdue sweep is too slow for those.
       */
      name: "tournament_message_pings",
      intervalMs: 60_000,
      run: () => processDueTournamentMessagePings(),
    },
    {
      /**
       * The tournament heartbeat. Without it, tournaments only advanced as a
       * side effect of somebody loading a page: an event with nobody watching
       * would never start, never pair, never flag a clock and never finish.
       * Arena pairing latency is bounded by this interval, so it is short — and
       * it starts immediately rather than waiting out the startup delay.
       */
      name: "tournament_lifecycle",
      intervalMs: 5_000,
      run: runTournamentTick,
      runImmediately: true,
      silentFailure: true,
    },
  ]);
}

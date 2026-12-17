export type WhatsAppTemplateVariable = {
  position: number;
  key: string;
  sample: string;
};

export type WhatsAppTemplateDefinition = {
  name: string;
  language: string;
  sourceAutomation: string;
  body: string;
  variables: WhatsAppTemplateVariable[];
  /**
   * Meta's template category. Omit for UTILITY, which is right for anything
   * arising from a transaction the family already has with the academy — a
   * class reminder, an invoice, a password change.
   *
   * Anything that promotes the academy rather than servicing an existing
   * booking must be MARKETING. Submitting one of those as UTILITY gets it
   * rejected, or approved and later re-categorised by Meta.
   *
   * AUTHENTICATION is for verification codes only. Meta writes that body itself
   * and refuses free text, so its submission goes through
   * `whatsappOtpTemplateComponents` and `body` here only mirrors Meta's wording.
   */
  category?: "UTILITY" | "MARKETING" | "AUTHENTICATION";
  /**
   * A media header. Meta needs a sample file's upload handle to create one, so
   * the template bridge cannot submit these: see whatsappTemplateCreateComponents.
   */
  header?: { format: "DOCUMENT" | "IMAGE" };
  /** Buttons as Meta's template API spells them. A URL button's {{1}} is filled per message. */
  buttons?: ReadonlyArray<
    | { type: "URL"; text: string; url: string; example: readonly string[] }
    | { type: "QUICK_REPLY"; text: string }
  >;
};

/**
 * The components Meta's create-template call needs for an ordinary (non-OTP)
 * template: body with its samples, plus any header and buttons. A DOCUMENT
 * header needs `headerHandle`, from Meta's resumable upload of a sample file.
 */
export function whatsappTemplateCreateComponents(template: WhatsAppTemplateDefinition, headerHandle?: string) {
  const components: Array<Record<string, any>> = [];
  if (template.header) {
    components.push({ type: "HEADER", format: template.header.format, ...(headerHandle ? { example: { header_handle: [headerHandle] } } : {}) });
  }
  const samples = template.variables
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((variable) => variable.sample)
    .filter(Boolean);
  components.push({ type: "BODY", text: template.body, ...(samples.length ? { example: { body_text: [samples] } } : {}) });
  if (template.buttons?.length) {
    components.push({
      type: "BUTTONS",
      buttons: template.buttons.map((button) => (button.type === "URL" ? { ...button, example: [...button.example] } : { ...button })),
    });
  }
  return components;
}

export const WHATSAPP_OTP_TEMPLATE_NAME = "whatsapp_verification_code";
/** Printed in the template's footer, so changing it means a new template version on Meta. */
export const WHATSAPP_OTP_VALIDITY_MINUTES = 10;

/** The components Meta requires for a copy-code authentication template. */
export function whatsappOtpTemplateComponents() {
  return [
    { type: "BODY", add_security_recommendation: true },
    { type: "FOOTER", code_expiration_minutes: WHATSAPP_OTP_VALIDITY_MINUTES },
    { type: "BUTTONS", buttons: [{ type: "OTP", otp_type: "COPY_CODE", text: "Copy code" }] },
  ] as Array<Record<string, any>>;
}

export const WHATSAPP_TEMPLATE_DEFINITIONS = [
  {
    "name": "hello_world_2",
    "language": "en",
    "sourceAutomation": "Manual test template",
    "body": "Hello! This is a test WhatsApp message from Envision Chess Academy.",
    "variables": []
  },
  {
    "name": "account_welcome",
    "language": "en",
    "sourceAutomation": "Welcome Email",
    "body": "Hello {{1}}, your Envision Chess Academy {{2}} account is ready. Your username is {{3}}. Use the button below to sign in and set your password. If you were not expecting this account, please contact academy support.",
    "variables": [
      {
        "position": 1,
        "key": "name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "role",
        "sample": "Student"
      },
      {
        "position": 3,
        "key": "username",
        "sample": "aarav@example.com"
      }
    ]
  },
  {
    "name": "password_reset_link",
    "language": "en",
    "sourceAutomation": "Password Reset",
    "body": "Hello {{1}}, a password reset was requested for your Envision Chess Academy account. Use the secure button below within {{2}} minutes. If you did not request this, you can ignore this message.",
    "variables": [
      {
        "position": 1,
        "key": "name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "validity_minutes",
        "sample": "30"
      }
    ]
  },
  {
    "name": "homework_assigned",
    "language": "en",
    "sourceAutomation": "New Homework Assignment",
    "body": "Hello {{1}}, a new homework assignment, \u201c{{2}}\u201d, has been added to {{3}}. The submission deadline is {{4}}. Open the academy portal to view and complete it.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "homework_title",
        "sample": "Knight Fork Practice"
      },
      {
        "position": 3,
        "key": "classroom_title",
        "sample": "I2-100"
      },
      {
        "position": 4,
        "key": "deadline",
        "sample": "28 Aug 2026, 8:00 PM IST"
      }
    ]
  },
  {
    "name": "homework_due_reminder",
    "language": "en",
    "sourceAutomation": "Homework Reminder",
    "body": "Hello {{1}}, your homework \u201c{{2}}\u201d is still pending. The submission deadline is {{3}}. Please complete it from the Envision Chess Academy portal.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "homework_title",
        "sample": "Knight Fork Practice"
      },
      {
        "position": 3,
        "key": "deadline",
        "sample": "28 Aug 2026, 8:00 PM IST"
      }
    ]
  },
  {
    "name": "homework_overdue_reminder",
    "language": "en",
    "sourceAutomation": "Homework Reminder",
    "body": "Hello {{1}}, your homework \u201c{{2}}\u201d is overdue. The deadline was {{3}}. Please open the academy portal to complete the pending assignment.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "homework_title",
        "sample": "Knight Fork Practice"
      },
      {
        "position": 3,
        "key": "deadline",
        "sample": "28 Aug 2026, 8:00 PM IST"
      }
    ]
  },
  {
    "name": "ask_coach_unread",
    "language": "en",
    "sourceAutomation": "Unread Ask Coach Message",
    "body": "Hello {{1}}, you have an unread Ask Coach message from {{2}}. Open the academy portal to read the conversation and reply.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "sender_name",
        "sample": "Coach Sanjib"
      }
    ]
  },
  {
    "name": "ask_coach_action_required",
    "language": "en",
    "sourceAutomation": "Ask Coach Notification",
    "body": "Hello {{1}}, {{2}} sent an Ask Coach message that needs your attention. Open the academy portal to review and reply.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Admin"
      },
      {
        "position": 2,
        "key": "sender_name",
        "sample": "Aarav"
      }
    ]
  },
  {
    // Coaches and staff: who wrote and what they said. Replaces ask_coach_action_required once switched on.
    "name": "ask_coach_message_coach",
    "language": "en",
    "sourceAutomation": "Ask Coach Message - Coach",
    "body": "Hello {{1}},\n\nYou have a new Ask Coach message from *{{2}}*:\n\nMessage: {{3}}\n\nPlease reply from the academy portal: https://envisionchessacademy.com/ask-coach\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Coach Sanjib" },
      { "position": 2, "key": "sender_name", "sample": "Aarav Sharma" },
      { "position": 3, "key": "message", "sample": "Sir, I could not solve puzzle 4 in the homework. Can you help me?" }
    ]
  },
  {
    // Students: which coach wrote and what they said. Replaces ask_coach_unread once switched on.
    "name": "ask_coach_message_student",
    "language": "en",
    "sourceAutomation": "Ask Coach Message - Student",
    "body": "Hello {{1}},\n\nYou have a new message from *{{2}}* on Ask Coach:\n\nMessage: {{3}}\n\nOpen the academy portal to reply: https://envisionchessacademy.com/ask-coach\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "student_name", "sample": "Aarav" },
      { "position": 2, "key": "sender_name", "sample": "Coach Sanjib" },
      { "position": 3, "key": "message", "sample": "Please complete the fork puzzles before our class on Saturday." }
    ]
  },
  {
    "name": "demo_class_approved_student",
    "language": "en",
    "sourceAutomation": "Demo Class Approved - Student",
    "body": "Hello {{1}}, your Envision Chess Academy demo class is confirmed for {{2}}. Please join from your academy dashboard at the scheduled time.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "class_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "demo_class_approved_staff_alert",
    "language": "en",
    "sourceAutomation": "Demo Class Approved - Staff",
    "body": "Hello {{1}}, demo class for {{2}} has been approved and scheduled for {{3}}. Coach: {{4}}. Please review the demo workflow in the academy portal.",
    "variables": [
      {
        "position": 1,
        "key": "staff_name",
        "sample": "Sayandeb"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "class_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      },
      {
        "position": 4,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      }
    ]
  },
  {
    "name": "demo_class_reminder_student",
    "language": "en",
    "sourceAutomation": "Demo Class Reminder - Student",
    "body": "Hello {{1}}, reminder: your Envision Chess Academy demo class is {{2}}, scheduled for {{3}}. Please join from your academy dashboard at the scheduled time.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "reminder_window",
        "sample": "in 1 hour"
      },
      {
        "position": 3,
        "key": "class_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "demo_class_reminder_coach",
    "language": "en",
    "sourceAutomation": "Demo Class Reminder - Coach",
    "body": "Hello {{1}}, reminder: your demo class with {{2}} is {{3}}, scheduled for {{4}}. Please open the academy portal and be ready for the session.",
    "variables": [
      {
        "position": 1,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "reminder_window",
        "sample": "in 30 minutes"
      },
      {
        "position": 4,
        "key": "class_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "demo_class_reminder_staff_alert",
    "language": "en",
    "sourceAutomation": "Demo Class Reminder - Staff",
    "body": "Hello {{1}}, reminder: {{2}}'s demo class is {{3}}, scheduled for {{4}}. Please monitor the demo workflow in the academy portal.",
    "variables": [
      {
        "position": 1,
        "key": "staff_name",
        "sample": "Mohammed"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "reminder_window",
        "sample": "in 1 hour"
      },
      {
        "position": 4,
        "key": "class_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "demo_no_show_reschedule_admin",
    "language": "en",
    "sourceAutomation": "Demo No-Show - Admin",
    "body": "Hello {{1}}, {{2}} missed the assigned demo class scheduled for {{3}}. If this is the first missed demo, please reschedule it from the Demo Center.",
    "variables": [
      {
        "position": 1,
        "key": "admin_name",
        "sample": "Saptarshi"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "class_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "demo_reopened_admin",
    "language": "en",
    "sourceAutomation": "Demo Reopened - Sub-Admin",
    "body": "Hello {{1}}, the demo for {{2}} ({{3}}) has been reopened because the lead was revived in the CRM. The original slot has passed - please assign a coach and confirm a new class time with the parent from the Demo Center.",
    "variables": [
      {
        "position": 1,
        "key": "admin_name",
        "sample": "Saptarshi"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "contact_number",
        "sample": "+91 9433923040"
      }
    ]
  },
  {
    "name": "demo_no_show_sales_alert",
    "language": "en",
    "sourceAutomation": "Demo No-Show - Sales",
    "body": "Hello {{1}}, {{2}} missed the demo class scheduled for {{3}}. Please coordinate with Saptarshi to set a new timing and restart follow-up.",
    "variables": [
      {
        "position": 1,
        "key": "sales_name",
        "sample": "Sayandeb"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "class_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "demo_converted_staff_alert",
    "language": "en",
    "sourceAutomation": "Demo Converted - Staff",
    "body": "Hello {{1}}, {{2}} has been converted from demo to enrolled student. Course: {{3}}. Batch: {{4}}. Please review the student setup in the academy portal.",
    "variables": [
      {
        "position": 1,
        "key": "staff_name",
        "sample": "Sayantan"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "course_name",
        "sample": "Intermediate Chess"
      },
      {
        "position": 4,
        "key": "batch_name",
        "sample": "I2-100"
      }
    ]
  },
  {
    "name": "demo_class_assigned_coach",
    "language": "en",
    "sourceAutomation": "Demo Class Assigned - Coach",
    "body": "Hello {{1}}, a demo class with {{2}} has been assigned to you for {{3}}. Please open the academy portal to review the class details.",
    "variables": [
      {
        "position": 1,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "class_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "demo_booking_received_student",
    "language": "en",
    "sourceAutomation": "Booking Created - Student",
    "body": "Hello {{1}}, we received your demo class booking request for {{2}}. It is awaiting academy approval. We will update you once the booking is confirmed.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "booking_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "demo_booking_received_sales_alert",
    "language": "en",
    "sourceAutomation": "Booking Created - Sales",
    "body": "Hello {{1}}, {{2}} submitted a demo class booking request for {{3}}. Please review and follow up from the academy portal.",
    "variables": [
      {
        "position": 1,
        "key": "sales_name",
        "sample": "Sayandeb"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "booking_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "class_booking_confirmed_student",
    "language": "en",
    "sourceAutomation": "Booking Created - Student",
    "body": "Hello {{1}}, your class booking is confirmed for {{2}}. Open the academy portal to view the class details.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "booking_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "class_booking_pending_coach_student",
    "language": "en",
    "sourceAutomation": "Booking Created - Student",
    "body": "Hello {{1}}, your class booking request for {{2}} has been sent to the coach for approval. We will update you when the coach responds.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "booking_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "demo_booking_pending_approval_coach",
    "language": "en",
    "sourceAutomation": "Booking Created - Coach",
    "body": "Hello {{1}}, a demo booking for {{2}} is awaiting academy approval for {{3}}. Open the portal to review the booking.",
    "variables": [
      {
        "position": 1,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "booking_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "class_booking_confirmed_coach",
    "language": "en",
    "sourceAutomation": "Booking Created - Coach",
    "body": "Hello {{1}}, a class with {{2}} is confirmed for {{3}}. Open the academy portal to view the booking details.",
    "variables": [
      {
        "position": 1,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "booking_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "class_booking_response_required_coach",
    "language": "en",
    "sourceAutomation": "Booking Created - Coach",
    "body": "Hello {{1}}, {{2}} requested a class for {{3}}. Your response is required. Open the academy portal to approve the request or suggest another time.",
    "variables": [
      {
        "position": 1,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "booking_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "demo_booking_approval_required_admin",
    "language": "en",
    "sourceAutomation": "Booking Created - Admin",
    "body": "Hello {{1}}, a demo booking for {{2}} with {{3}} requires academy approval. The requested time is {{4}}. Open the admin portal to review it.",
    "variables": [
      {
        "position": 1,
        "key": "admin_name",
        "sample": "Admin"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      },
      {
        "position": 4,
        "key": "booking_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "class_booking_created_admin",
    "language": "en",
    "sourceAutomation": "Booking Created - Admin",
    "body": "Hello {{1}}, a class booking for {{2}} with {{3}} has been created for {{4}}. Open the admin portal to review the booking details.",
    "variables": [
      {
        "position": 1,
        "key": "admin_name",
        "sample": "Admin"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      },
      {
        "position": 4,
        "key": "booking_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "booking_approved",
    "language": "en",
    "sourceAutomation": "Booking Updated",
    "body": "Hello {{1}}, the {{2}} booking for {{3}} at {{4}} has been approved. The classroom is now scheduled on the academy platform.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "booking_type",
        "sample": "class"
      },
      {
        "position": 3,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 4,
        "key": "booking_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "booking_cancelled",
    "language": "en",
    "sourceAutomation": "Booking Updated",
    "body": "Hello {{1}}, the {{2}} booking for {{3}} at {{4}} has been cancelled. Open the academy portal if you need to review the booking details.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "booking_type",
        "sample": "class"
      },
      {
        "position": 3,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 4,
        "key": "booking_datetime",
        "sample": "27 Aug 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "booking_new_time_suggested",
    "language": "en",
    "sourceAutomation": "Booking Updated",
    "body": "Hello {{1}}, a new time has been suggested for {{2}}\u2019s {{3}} booking: {{4}}. Open the academy portal to review the proposed time.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "booking_type",
        "sample": "class"
      },
      {
        "position": 4,
        "key": "new_datetime",
        "sample": "28 Aug 2026, 7:00 PM IST"
      }
    ]
  },
  {
    "name": "class_series_cancelled",
    "language": "en",
    "sourceAutomation": "Classroom Schedule Change",
    "body": "Hello {{1}}, the class series \u201c{{2}}\u201d has been cancelled. All unfinished sessions in this series are cancelled on the academy platform.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "class_title",
        "sample": "I2-100"
      }
    ]
  },
  {
    "name": "class_session_cancelled",
    "language": "en",
    "sourceAutomation": "Classroom Schedule Change",
    "body": "Hello {{1}}, the session for \u201c{{2}}\u201d scheduled on {{3}} has been cancelled. Open the academy portal to view the updated classroom schedule.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "class_title",
        "sample": "I2-100"
      },
      {
        "position": 3,
        "key": "old_datetime",
        "sample": "29 Aug 2026, 12:30 PM IST"
      }
    ]
  },
  {
    "name": "class_rescheduled",
    "language": "en",
    "sourceAutomation": "Classroom Schedule Change",
    "body": "Hello {{1}}, the session for \u201c{{2}}\u201d has been rescheduled from {{3}} to {{4}}. The updated timing is now available on the academy portal.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "class_title",
        "sample": "I2-100"
      },
      {
        "position": 3,
        "key": "old_datetime",
        "sample": "29 Aug 2026, 12:30 PM IST"
      },
      {
        "position": 4,
        "key": "new_datetime",
        "sample": "29 Aug 2026, 1:30 PM IST"
      }
    ]
  },
  {
    "name": "class_schedule_updated",
    "language": "en",
    "sourceAutomation": "Classroom Schedule Change",
    "body": "Hello {{1}}, the schedule for \u201c{{2}}\u201d has been updated. Your next scheduled class is {{3}}. Please check the academy portal for the latest schedule.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "class_title",
        "sample": "I2-100"
      },
      {
        "position": 3,
        "key": "next_datetime",
        "sample": "30 Aug 2026, 12:30 PM IST"
      }
    ]
  },
  {
    "name": "class_permanent_timing_updated",
    "language": "en",
    "sourceAutomation": "Classroom Schedule Change",
    "body": "Hello {{1}}, the regular timing for \u201c{{2}}\u201d has been changed to {{3}} from {{4}} onward. The updated schedule is available on the academy portal.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "class_title",
        "sample": "I2-100"
      },
      {
        "position": 3,
        "key": "new_regular_time",
        "sample": "Saturdays 12:30 PM IST"
      },
      {
        "position": 4,
        "key": "effective_date",
        "sample": "29 Aug 2026"
      }
    ]
  },
  {
    "name": "substitute_coach_parent_notice",
    "language": "en",
    "sourceAutomation": "Substitute Coach Assigned - Parent",
    "body": "Dear Parents,\n\nWe would like to inform you that for {{1}} class on {{2}}, substitute coach {{3}} will be stepping in for Coach {{4}}, who is unavailable. Rest assured, the curriculum remains well-coordinated, ensuring a smooth learning experience for your child.\n\nThe class will be conducted through our user-friendly portal, providing a seamless and interactive session.\n\nRegards,\nTeam Envision Chess Academy",
    "variables": [
      {
        "position": 1,
        "key": "class_title",
        "sample": "I2-100"
      },
      {
        "position": 2,
        "key": "class_datetime",
        "sample": "today at 6:00 PM"
      },
      {
        "position": 3,
        "key": "substitute_coach_name",
        "sample": "Sanjib"
      },
      {
        "position": 4,
        "key": "original_coach_name",
        "sample": "Anirban"
      }
    ]
  },
  {
    "name": "substitute_class_assigned_coach",
    "language": "en",
    "sourceAutomation": "Substitute Coach Assigned - Coach",
    "body": "Hello Coach, you have been assigned to conduct a substitute class for {{1}}.\n\nPlease review the class details below before joining the session through the academy portal.\n\nBatch No: {{2}}\nTime: {{3}}\nDay: {{4}}\nDate: {{5}}\nTopic: {{6}}\nLevel: {{7}}\n\nKindly keep the session aligned with the ongoing curriculum so the student experience remains smooth.\n\nRegards,\nTeam Envision",
    "variables": [
      {
        "position": 1,
        "key": "date_label",
        "sample": "Today"
      },
      {
        "position": 2,
        "key": "batch_no",
        "sample": "I2-100"
      },
      {
        "position": 3,
        "key": "time",
        "sample": "6:00 PM"
      },
      {
        "position": 4,
        "key": "day",
        "sample": "Saturday"
      },
      {
        "position": 5,
        "key": "date",
        "sample": "5 Sep 2026"
      },
      {
        "position": 6,
        "key": "topic",
        "sample": "Knight Forks"
      },
      {
        "position": 7,
        "key": "level",
        "sample": "Intermediate"
      }
    ]
  },
  {
    "name": "batch_permanent_coach_changed_student",
    "language": "en",
    "sourceAutomation": "Batch Permanent Coach Change - Student/Parent",
    "body": "Hello {{1}}, Coach {{3}} will now be the permanent coach for {{2}}.\n\nCourse: {{4}}\nCourse Level: {{5}}\nTimings:\n{{6}}\n\nThe curriculum remains well-coordinated and classes will continue through the academy portal.\n\nRegards,\nTeam Envision Chess Academy",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Mr. Sharma"
      },
      {
        "position": 2,
        "key": "batch_code",
        "sample": "I2-100"
      },
      {
        "position": 3,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      },
      {
        "position": 4,
        "key": "course_name",
        "sample": "Intermediate Chess"
      },
      {
        "position": 5,
        "key": "course_level",
        "sample": "I2"
      },
      {
        "position": 6,
        "key": "timings",
        "sample": "Saturday at 18:00 (60 min)"
      }
    ]
  },
  {
    "name": "batch_permanent_coach_assigned_coach",
    "language": "en",
    "sourceAutomation": "Batch Permanent Coach Change - Coach",
    "body": "Hello {{1}}, an ongoing batch has been permanently assigned to you.\n\nBatch Code: {{2}}\nCourse: {{3}}\nCourse Level: {{4}}\nTimings:\n{{5}}\nFirst Class Date: {{6}}\n\nPlease review the batch and classroom details in the academy portal.",
    "variables": [
      {
        "position": 1,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      },
      {
        "position": 2,
        "key": "batch_code",
        "sample": "I2-100"
      },
      {
        "position": 3,
        "key": "course_name",
        "sample": "Intermediate Chess"
      },
      {
        "position": 4,
        "key": "course_level",
        "sample": "I2"
      },
      {
        "position": 5,
        "key": "timings",
        "sample": "Saturday at 18:00 (60 min)"
      },
      {
        "position": 6,
        "key": "first_class_date",
        "sample": "5 Sep 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "batch_new_assigned_coach",
    "language": "en",
    "sourceAutomation": "New Batch Assigned - Coach",
    "body": "Hello {{1}}, a new batch has been assigned to you.\n\nBatch Code: {{2}}\nCourse: {{3}}\nCourse Level: {{4}}\nTimings:\n{{5}}\nFirst Class Date: {{6}}\n\nPlease review the batch and classroom details in the academy portal.",
    "variables": [
      {
        "position": 1,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      },
      {
        "position": 2,
        "key": "batch_code",
        "sample": "I2-100"
      },
      {
        "position": 3,
        "key": "course_name",
        "sample": "Intermediate Chess"
      },
      {
        "position": 4,
        "key": "course_level",
        "sample": "I2"
      },
      {
        "position": 5,
        "key": "timings",
        "sample": "Saturday at 18:00 (60 min)"
      },
      {
        "position": 6,
        "key": "first_class_date",
        "sample": "5 Sep 2026, 6:00 PM IST"
      }
    ]
  },
  {
    "name": "class_assigned_coach",
    "language": "en",
    "sourceAutomation": "Class Assigned - Coach",
    "body": "Hello {{1}}, a new class has been assigned to you.\n\nBatch: {{2}}\nClass: {{3}}\nCourse: {{4}}\nCourse Level: {{5}}\nTopic: {{6}}\nSchedule:\n{{7}}\nFirst Class Date: {{8}}\nStudents: {{9}}\n\nPlease review the class details in the academy portal.",
    "variables": [
      {
        "position": 1,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      },
      {
        "position": 2,
        "key": "batch_code",
        "sample": "I2-100"
      },
      {
        "position": 3,
        "key": "class_title",
        "sample": "Intermediate Chess I2"
      },
      {
        "position": 4,
        "key": "course_name",
        "sample": "Intermediate Chess"
      },
      {
        "position": 5,
        "key": "course_level",
        "sample": "I2"
      },
      {
        "position": 6,
        "key": "topic",
        "sample": "Knight Forks"
      },
      {
        "position": 7,
        "key": "schedule",
        "sample": "Saturday at 18:00 (60 min)"
      },
      {
        "position": 8,
        "key": "first_class_date",
        "sample": "5 Sep 2026, 6:00 PM IST"
      },
      {
        "position": 9,
        "key": "students",
        "sample": "Aarav Sharma, Diya Patel (2 total)"
      }
    ]
  },
  {
    "name": "batch_assigned_coach",
    "language": "en",
    "sourceAutomation": "Batch Assigned - Coach",
    "body": "Hello {{1}}, {{2}}\n\nBatch Code: {{3}}\nCourse: {{4}}\nCourse Level: {{5}}\nTimings:\n{{6}}\nFirst Class Date: {{7}}\nStudents: {{8}}\n\nPlease review the batch and classroom details in the academy portal.",
    "variables": [
      {
        "position": 1,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      },
      {
        "position": 2,
        "key": "assignment_line",
        "sample": "a new batch has been assigned to you."
      },
      {
        "position": 3,
        "key": "batch_code",
        "sample": "I2-100"
      },
      {
        "position": 4,
        "key": "course_name",
        "sample": "Intermediate Chess"
      },
      {
        "position": 5,
        "key": "course_level",
        "sample": "I2"
      },
      {
        "position": 6,
        "key": "timings",
        "sample": "Saturday at 18:00 (60 min)"
      },
      {
        "position": 7,
        "key": "first_class_date",
        "sample": "5 Sep 2026, 6:00 PM IST"
      },
      {
        "position": 8,
        "key": "students",
        "sample": "Aarav Sharma, Diya Patel (2 total)"
      }
    ]
  },
  {
    "name": "attendance_pending_coach",
    "language": "en",
    "sourceAutomation": "Attendance Reminder",
    "body": "Hello {{1}}, attendance is still pending for \u201c{{2}}\u201d, held on {{3}}. Please open the academy portal and complete the attendance record.",
    "variables": [
      {
        "position": 1,
        "key": "coach_name",
        "sample": "Coach Sanjib"
      },
      {
        "position": 2,
        "key": "class_title",
        "sample": "I2-100"
      },
      {
        "position": 3,
        "key": "session_datetime",
        "sample": "25 Aug 2026, 12:30 PM IST"
      }
    ]
  },
  {
    "name": "invoice_available_student",
    "language": "en",
    "sourceAutomation": "Invoice Sent - Student",
    "body": "Hello {{1}}, invoice {{2}} for {{3}} is now available. The amount due is {{4}}, with a due date of {{5}}. Use the button below to view the invoice.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "invoice_number",
        "sample": "ECA-2026-1042"
      },
      {
        "position": 3,
        "key": "invoice_title",
        "sample": "August Group Classes"
      },
      {
        "position": 4,
        "key": "amount",
        "sample": "\u20b92,500"
      },
      {
        "position": 5,
        "key": "due_date",
        "sample": "31 Aug 2026"
      }
    ]
  },
  {
    "name": "invoice_available_parent",
    "language": "en",
    "sourceAutomation": "Invoice Sent - Parent",
    "body": "Hello {{1}}, invoice {{2}} for {{3}} is now available. The amount due is {{4}}, with a due date of {{5}}. Use the button below to view the invoice.",
    "variables": [
      {
        "position": 1,
        "key": "parent_name",
        "sample": "Mr. Sharma"
      },
      {
        "position": 2,
        "key": "invoice_number",
        "sample": "ECA-2026-1042"
      },
      {
        "position": 3,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 4,
        "key": "amount",
        "sample": "\u20b92,500"
      },
      {
        "position": 5,
        "key": "due_date",
        "sample": "31 Aug 2026"
      }
    ]
  },
  {
    "name": "payment_recorded_student",
    "language": "en",
    "sourceAutomation": "Payment Recorded",
    "body": "Hello {{1}}, we have recorded your payment of {{2}} for invoice {{3}}. The payment reference is {{4}}. Thank you for completing the payment.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "amount",
        "sample": "\u20b92,500"
      },
      {
        "position": 3,
        "key": "invoice_number",
        "sample": "ECA-2026-1042"
      },
      {
        "position": 4,
        "key": "payment_reference",
        "sample": "UPI-82374"
      }
    ]
  },
  {
    "name": "payment_recorded_parent",
    "language": "en",
    "sourceAutomation": "Payment Recorded",
    "body": "Hello {{1}}, we have recorded a payment of {{2}} for {{3}} against invoice {{4}}. The payment reference is {{5}}. Thank you.",
    "variables": [
      {
        "position": 1,
        "key": "parent_name",
        "sample": "Mr. Sharma"
      },
      {
        "position": 2,
        "key": "amount",
        "sample": "\u20b92,500"
      },
      {
        "position": 3,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 4,
        "key": "invoice_number",
        "sample": "ECA-2026-1042"
      },
      {
        "position": 5,
        "key": "payment_reference",
        "sample": "UPI-82374"
      }
    ]
  },
  {
    "name": "invoice_pending_reminder",
    "language": "en",
    "sourceAutomation": "Invoice Reminder",
    "body": "Hello {{1}}, this is a reminder that invoice {{2}} for {{3}} remains unpaid. The amount due is {{4}} and the due date is {{5}}. Please use the button below to review the invoice.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "invoice_number",
        "sample": "ECA-2026-1042"
      },
      {
        "position": 3,
        "key": "invoice_title",
        "sample": "August Group Classes"
      },
      {
        "position": 4,
        "key": "amount",
        "sample": "\u20b92,500"
      },
      {
        "position": 5,
        "key": "due_date",
        "sample": "31 Aug 2026"
      }
    ]
  },
  {
    "name": "invoice_due_soon",
    "language": "en",
    "sourceAutomation": "Monthly Invoice Reminder",
    // Matches the body as edited and approved in WhatsApp Manager: amount, then date.
    "body": "Hello *{{1}},*\n\nThis is a reminder that invoice *{{2}}* for *{{3}}* is due soon.\nThe amount due is *{{4}}* and the due date is *{{5}}*. Please clear you fees before due date.\n\n*Team Envision Chess Academy*",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "invoice_number",
        "sample": "ECA-2026-1042"
      },
      {
        "position": 3,
        "key": "student_or_invoice_title",
        "sample": "August Group Classes"
      },
      {
        "position": 4,
        "key": "amount",
        "sample": "\u20b92,500"
      },
      {
        "position": 5,
        "key": "due_date",
        "sample": "31 Aug 2026"
      }
    ]
  },
  {
    "name": "invoice_due_today",
    "language": "en",
    "sourceAutomation": "Monthly Invoice Reminder",
    // Matches the body as edited and approved in WhatsApp Manager: no date, four values.
    "body": "Hello *{{1}}*,\n\nThis is a reminder that invoice *{{2}}* for *{{3}}* is due today.\nThe amount due is {{4}}. Kindly pay your fees at the earliest.\n\n*Team Envision Chess Academy*",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "invoice_number",
        "sample": "ECA-2026-1042"
      },
      {
        "position": 3,
        "key": "student_or_invoice_title",
        "sample": "August Group Classes"
      },
      {
        "position": 4,
        "key": "amount",
        "sample": "\u20b92,500"
      }
    ]
  },
  {
    "name": "invoice_overdue_reminder",
    "language": "en",
    "sourceAutomation": "Monthly Invoice Reminder",
    "body": "Hello {{1}}, invoice {{2}} for {{3}} is overdue. The amount due is {{4}} and the original due date was {{5}}. Please review the pending invoice.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "invoice_number",
        "sample": "ECA-2026-1042"
      },
      {
        "position": 3,
        "key": "student_or_invoice_title",
        "sample": "August Group Classes"
      },
      {
        "position": 4,
        "key": "amount",
        "sample": "\u20b92,500"
      },
      {
        "position": 5,
        "key": "due_date",
        "sample": "31 Aug 2026"
      }
    ]
  },
  {
    "name": "invoice_due_admin_alert",
    "language": "en",
    "sourceAutomation": "Monthly Invoice Reminder",
    "body": "Hello {{1}},\n\nInvoice of {{2}} for {{3}} is {{4}}.\nThe amount due is {{5}}. Please open the admin portal to review the invoice and follow up with the student.\n\n*Team Envision Chess Academy*",
    "variables": [
      {
        "position": 1,
        "key": "admin_name",
        "sample": "Admin"
      },
      {
        "position": 2,
        "key": "invoice_number",
        "sample": "ECA-2026-1042"
      },
      {
        "position": 3,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 4,
        "key": "timing_status",
        "sample": "due today"
      },
      {
        "position": 5,
        "key": "amount",
        "sample": "\u20b92,500"
      }
    ]
  },
  {
    "name": "fee_credit_low_reminder",
    "language": "en",
    "sourceAutomation": "Fee Reminders",
    "body": "Hello {{1}}, {{2}} has {{3}} Envision Chess Academy class credit(s) remaining. Recharge is recommended before the balance is exhausted.",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Mr. Sharma" },
      { "position": 2, "key": "student_name", "sample": "Aarav" },
      { "position": 3, "key": "credit_balance", "sample": "2" }
    ]
  },
  {
    "name": "fee_credit_zero_final_class",
    "language": "en",
    "sourceAutomation": "Fee Reminders",
    "body": "Hello {{1}}, {{2}} has 0 normal class credits remaining. One final grace class is still available. Please recharge immediately to avoid interruption after that class.",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Mr. Sharma" },
      { "position": 2, "key": "student_name", "sample": "Aarav" }
    ]
  },
  {
    "name": "fee_credit_blocked",
    "language": "en",
    "sourceAutomation": "Fee Reminders",
    "body": "Hello {{1}}, {{2}} has used the final class allowance. Classroom access is paused until the class credit plan is recharged.",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Mr. Sharma" },
      { "position": 2, "key": "student_name", "sample": "Aarav" }
    ]
  },
  {
    "name": "fee_invoice_upcoming_reminder",
    "language": "en",
    "sourceAutomation": "Fee Reminders",
    "body": "Hello {{1}}, invoice {{3}} for {{2}} has an outstanding amount of {{4}} and is due on {{5}}. View invoice and payment details: {{6}}. Please complete payment by the due date.",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Mr. Sharma" },
      { "position": 2, "key": "student_name", "sample": "Aarav" },
      { "position": 3, "key": "invoice_number", "sample": "ENV-1042" },
      { "position": 4, "key": "amount", "sample": "₹2,500" },
      { "position": 5, "key": "due_date", "sample": "12 Sep 2026" },
      { "position": 6, "key": "invoice_url", "sample": "https://envisionchessacademy.com/invoice" }
    ]
  },
  {
    "name": "fee_invoice_overdue_reminder",
    "language": "en",
    "sourceAutomation": "Fee Reminders",
    "body": "Hello {{1}}, invoice {{3}} for {{2}} is overdue. The outstanding amount is {{4}} and the due date was {{5}}. View invoice and payment details: {{6}}. Please complete the outstanding payment promptly.",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Mr. Sharma" },
      { "position": 2, "key": "student_name", "sample": "Aarav" },
      { "position": 3, "key": "invoice_number", "sample": "ENV-1042" },
      { "position": 4, "key": "amount", "sample": "₹2,500" },
      { "position": 5, "key": "due_date", "sample": "31 Aug 2026" },
      { "position": 6, "key": "invoice_url", "sample": "https://envisionchessacademy.com/invoice" }
    ]
  },
  // The monthly reminders with a pay link for the exact amount: Razorpay for a
  // GST invoice, the UPI pay page for a non-GST one, so the wording fits both. They
  // replace invoice_due_soon / invoice_due_today / invoice_overdue_reminder
  // unless switched off (lib/whatsappAutomationSettings.ts).
  {
    "name": "invoice_due_soon_pay",
    "language": "en",
    "sourceAutomation": "Monthly Invoice Reminder",
    "body": "Hello {{1}}, invoice {{2}} for {{3}} is due on {{4}}. The amount due is {{5}}. You can pay online here: {{6}} and the link shows the exact amount due.",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "invoice_number", "sample": "ECA-2026-1042" },
      { "position": 3, "key": "student_or_invoice_title", "sample": "August Group Classes" },
      { "position": 4, "key": "due_date", "sample": "31 Aug 2026" },
      { "position": 5, "key": "amount", "sample": "₹2,500" },
      { "position": 6, "key": "pay_url", "sample": "https://rzp.io/rzp/abc123" }
    ]
  },
  {
    "name": "invoice_due_today_pay",
    "language": "en",
    "sourceAutomation": "Monthly Invoice Reminder",
    "body": "Hello {{1}}, invoice {{2}} for {{3}} is due today, {{4}}. The amount due is {{5}}. You can pay online here: {{6}} and the link shows the exact amount due.",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "invoice_number", "sample": "ECA-2026-1042" },
      { "position": 3, "key": "student_or_invoice_title", "sample": "August Group Classes" },
      { "position": 4, "key": "due_date", "sample": "31 Aug 2026" },
      { "position": 5, "key": "amount", "sample": "₹2,500" },
      { "position": 6, "key": "pay_url", "sample": "https://rzp.io/rzp/abc123" }
    ]
  },
  {
    "name": "invoice_overdue_pay",
    "language": "en",
    "sourceAutomation": "Monthly Invoice Reminder",
    "body": "Hello {{1}}, invoice {{2}} for {{3}} was due on {{4}} and is now overdue. The amount due is {{5}}. Please pay online here: {{6}} and the link shows the exact amount due.",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "invoice_number", "sample": "ECA-2026-1042" },
      { "position": 3, "key": "student_or_invoice_title", "sample": "August Group Classes" },
      { "position": 4, "key": "due_date", "sample": "31 Aug 2026" },
      { "position": 5, "key": "amount", "sample": "₹2,500" },
      { "position": 6, "key": "pay_url", "sample": "https://rzp.io/rzp/abc123" }
    ]
  },
  {
    // Sales sends this to a new family from Sales > Payment Links.
    "name": "sales_payment_link",
    "language": "en",
    "sourceAutomation": "Sales Payment Links",
    "body": "Hello {{1}}, thank you for choosing Envision Chess Academy. Your payment link for {{2}} is ready and the amount is {{3}}. Please pay securely online here: {{4}} and reply to this message if you have any questions.",
    "variables": [
      { "position": 1, "key": "customer_name", "sample": "Mr. Sharma" },
      { "position": 2, "key": "description", "sample": "Group classes, 8 sessions" },
      { "position": 3, "key": "amount", "sample": "₹2,500" },
      { "position": 4, "key": "pay_url", "sample": "https://rzp.io/rzp/abc123" }
    ]
  },
  {
    "name": "class_credit_low",
    "language": "en",
    "sourceAutomation": "Credit Balance Reminder",
    "body": "Hello {{1}}, your Envision Chess Academy class credit balance is {{2}}. Please review your account before booking or attending additional credit-based classes.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "credit_balance",
        "sample": "1"
      }
    ]
  },
  {
    "name": "class_credit_empty",
    "language": "en",
    "sourceAutomation": "Credit Balance Reminder",
    "body": "Hello {{1}}, your Envision Chess Academy class credit balance is now 0. Please update your credits before booking or attending additional credit-based classes.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      }
    ]
  },
  {
    "name": "class_credit_empty_staff_alert",
    "language": "en",
    "sourceAutomation": "Credit Balance Reminder - Staff",
    "body": "Hello {{1}}, {{2}}'s class credit balance has reached zero. Please review the account and follow up for recharge before the next class.",
    "variables": [
      {
        "position": 1,
        "key": "staff_name",
        "sample": "Saptarshi"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      }
    ]
  },
  {
    "name": "tournament_registration_confirmed",
    "language": "en",
    "sourceAutomation": "Tournament External Registration",
    "body": "Hello {{1}}, your registration for \u201c{{2}}\u201d is confirmed. The tournament is scheduled for {{3}}. Use the button below to view the tournament details.",
    "variables": [
      {
        "position": 1,
        "key": "participant_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "tournament_name",
        "sample": "ECA Rapid Arena"
      },
      {
        "position": 3,
        "key": "tournament_datetime",
        "sample": "30 Aug 2026, 5:00 PM IST"
      }
    ]
  },
  {
    "name": "tournament_starting_soon",
    "language": "en",
    "sourceAutomation": "Tournament Lifecycle",
    "body": "Hello {{1}}, \u201c{{2}}\u201d starts soon at {{3}}. Please open the tournament page and be ready before the start time.",
    "variables": [
      {
        "position": 1,
        "key": "participant_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "tournament_name",
        "sample": "ECA Rapid Arena"
      },
      {
        "position": 3,
        "key": "start_time",
        "sample": "5:00 PM IST"
      }
    ]
  },
  {
    "name": "tournament_started",
    "language": "en",
    "sourceAutomation": "Tournament Lifecycle",
    "body": "Hello {{1}}, \u201c{{2}}\u201d has started. Open the tournament page to join or follow the event.",
    "variables": [
      {
        "position": 1,
        "key": "participant_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "tournament_name",
        "sample": "ECA Rapid Arena"
      }
    ]
  },
  {
    "name": "tournament_completed",
    "language": "en",
    "sourceAutomation": "Tournament Lifecycle",
    "body": "Hello {{1}}, \u201c{{2}}\u201d has been completed. Results are now available on the tournament page.",
    "variables": [
      {
        "position": 1,
        "key": "participant_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "tournament_name",
        "sample": "ECA Rapid Arena"
      }
    ]
  },
  {
    "name": "tournament_final_result",
    "language": "en",
    "sourceAutomation": "Tournament Lifecycle",
    "body": "Hello {{1}}, the final result for \u201c{{2}}\u201d is available. Your final rank is {{3}}. Open the tournament page to view the standings.",
    "variables": [
      {
        "position": 1,
        "key": "participant_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "tournament_name",
        "sample": "ECA Rapid Arena"
      },
      {
        "position": 3,
        "key": "rank",
        "sample": "8"
      }
    ]
  },
  {
    "name": "tournament_registered",
    "language": "en",
    "sourceAutomation": "tournamentReminders.sendTournamentRegistrationConfirmation",
    "body": "Hello {{1}}, you are registered for the chess tournament “{{2}}”.\n\nStarts: {{3}}\nFormat: {{4}}\n\nThe rules and your tournament room are on this page: {{5}}\n\nWe will remind you 30 minutes and 10 minutes before the start.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "participant_name", "sample": "Aarav" },
      { "position": 2, "key": "tournament_name", "sample": "ECA Wednesday Rapid" },
      { "position": 3, "key": "start_time", "sample": "18 Nov 2026, 8:00 pm IST" },
      { "position": 4, "key": "format", "sample": "Swiss, 5 rounds, 10+0" },
      { "position": 5, "key": "tournament_link", "sample": "https://envisionchessacademy.com/tournaments/6ae1af638b56ba0f5db8235f" }
    ]
  },
  {
    // Sent by src/lib/demoLeadWhatsApp.ts to every new Demo Leads CRM lead (2026-11-20).
    // Built and sent outside sendWhatsAppTemplateMessage, which handles body-only templates.
    "name": "demo_lead_welcome",
    "language": "en",
    "sourceAutomation": "demoLeadWhatsApp.sendDemoLeadWelcome (new Demo Leads CRM lead)",
    "body": "Hi {{1}}! 👋\n\nEvery great chess player starts with a single move, and you have just taken the first step in your child's chess journey!\n\nThank you for choosing Envision Chess Academy. We have received your request for a FREE demo class. Here is a quick recap:\n\n♟️ Age: {{2}}\n♟️ Experience: {{3}}\n📞 Time to call you: {{4}}\n🕒 Demo class time: {{5}}\n\nDuring the demo, your child will experience our online chess classes and meet our coaching team.\n\n{{6}} from our team will call you at the time above to discuss the demo. Tap Confirm call-back to confirm that time, or Call sales person to speak to us right away.\n\nWe look forward to welcoming your child!\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Priya Sharma" },
      { "position": 2, "key": "child_age", "sample": "9–12 years" },
      { "position": 3, "key": "child_level", "sample": "Fresher" },
      { "position": 4, "key": "call_time", "sample": "4:00 PM - 5:00 PM" },
      { "position": 5, "key": "demo_time", "sample": "Saturday 28 November 2026 at 11:00 AM IST" },
      { "position": 6, "key": "salesperson_name", "sample": "Mohammed" }
    ],
    "buttons": [
      { "type": "URL", "text": "Call sales person", "url": "https://envisionchessacademy.com/book-free-demo-class/call/{{1}}", "example": ["https://envisionchessacademy.com/book-free-demo-class/call/6560f1a2b3c4d5e6f7a8b9c0.Xy12Ab34Cd56"] },
      { "type": "QUICK_REPLY", "text": "Confirm call-back" }
    ]
  },
  {
    // Sent twice, ten seconds after demo_lead_welcome: the India fee PDF for the child's level, then the Global profile.
    "name": "demo_lead_brochure",
    "language": "en",
    "sourceAutomation": "demoLeadWhatsApp.sendDemoLeadBrochures (10 seconds after demo_lead_welcome)",
    "body": "Hi {{1}}, here is {{2}} from Envision Chess Academy. Please have a look at it until our sales team gets back to you.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Priya Sharma" },
      { "position": 2, "key": "brochure", "sample": "our fee structure in India for the Beginner & Intermediate programme" }
    ],
    "header": { "format": "DOCUMENT" }
  },
  {
    // WhatsApp nurture sequence (src/lib/demoNurture.ts, 2026-12-02). Media header link chosen per send.
    "name": "demo_nurture_programme",
    "language": "en",
    "category": "MARKETING",
    "sourceAutomation": "demoNurture.sendNurtureStep: Nurture step 1, 3 hours after a nurture lead arrives",
    "body": "Hi {{1}}, thank you for your interest in chess coaching for {{2}}. Here is how our online programme works:\n\n♟️ Live classes with an Envision coach, from home\n👥 Group coaching: ₹3,000 per month, with children at the same level\n👤 Individual coaching: ₹4,000 per month, one-to-one\n📚 A structured curriculum, homework after each class and progress reports for parents\n\nThe first step is a short assessment, so our coach can recommend the right level. Tap Book assessment whenever you are ready.\n\nTeam Envision Chess Academy\nReply STOP to stop these updates.",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Priya" },
      { "position": 2, "key": "child_name", "sample": "Aarav" }
    ],
    "header": { "format": "IMAGE" },
    "buttons": [
      { "type": "QUICK_REPLY", "text": "Book assessment" },
      { "type": "QUICK_REPLY", "text": "Stop updates" }
    ]
  },
  {
    // WhatsApp nurture sequence (src/lib/demoNurture.ts, 2026-12-02). Media header link chosen per send.
    "name": "demo_nurture_portal_guide",
    "language": "en",
    "category": "MARKETING",
    "sourceAutomation": "demoNurture.sendNurtureStep: Nurture step 2 (portal guide PDF), day 1",
    "body": "Hi {{1}}, every Envision student gets their own learning portal. Attached is a short guide for parents showing what {{2}} would use between classes: live class links, homework, puzzles, practice games, monthly coach feedback and progress reports.\n\nTap Book assessment if you would like our team to call you.\n\nTeam Envision Chess Academy\nReply STOP to stop these updates.",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Priya" },
      { "position": 2, "key": "child_name", "sample": "Aarav" }
    ],
    "header": { "format": "DOCUMENT" },
    "buttons": [
      { "type": "QUICK_REPLY", "text": "Book assessment" },
      { "type": "QUICK_REPLY", "text": "Stop updates" }
    ]
  },
  {
    // WhatsApp nurture sequence (src/lib/demoNurture.ts, 2026-12-02). Media header link chosen per send.
    "name": "demo_nurture_coaches",
    "language": "en",
    "category": "MARKETING",
    "sourceAutomation": "demoNurture.sendNurtureStep: Nurture step 3, day 2",
    "body": "Hi {{1}}, meet some of the coaches who teach at Envision Chess Academy. Every class is live and led by an experienced, FIDE-rated coach who follows each child's progress from one lesson to the next.\n\nWould you like {{2}} to meet a coach? Tap Book assessment and we will call you.\n\nTeam Envision Chess Academy\nReply STOP to stop these updates.",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Priya" },
      { "position": 2, "key": "child_name", "sample": "Aarav" }
    ],
    "header": { "format": "IMAGE" },
    "buttons": [
      { "type": "QUICK_REPLY", "text": "Book assessment" },
      { "type": "QUICK_REPLY", "text": "Stop updates" }
    ]
  },
  {
    // WhatsApp nurture sequence (src/lib/demoNurture.ts, 2026-12-02). Media header link chosen per send.
    "name": "demo_nurture_learning_path",
    "language": "en",
    "category": "MARKETING",
    "sourceAutomation": "demoNurture.sendNurtureStep: Nurture step 4, day 4",
    "body": "Hi {{1}}, our curriculum takes children step by step from their first moves to tournament play, across five stages and fifteen levels. The assessment shows where {{2}} should start, so classes are never too easy or too hard.\n\nTap Book assessment to find the right level.\n\nTeam Envision Chess Academy\nReply STOP to stop these updates.",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Priya" },
      { "position": 2, "key": "child_name", "sample": "Aarav" }
    ],
    "header": { "format": "IMAGE" },
    "buttons": [
      { "type": "QUICK_REPLY", "text": "Book assessment" },
      { "type": "QUICK_REPLY", "text": "Stop updates" }
    ]
  },
  {
    // WhatsApp nurture sequence (src/lib/demoNurture.ts, 2026-12-02). Media header link chosen per send.
    "name": "demo_nurture_results",
    "language": "en",
    "category": "MARKETING",
    "sourceAutomation": "demoNurture.sendNurtureStep: Nurture step 5, day 6",
    "body": "Hi {{1}}, here are some of our students and what they have achieved, many of them starting as complete beginners. With regular coaching and practice, children build focus, patience and confidence, whatever their goal.\n\nTap Book assessment to start {{2}}'s chess journey with us.\n\nTeam Envision Chess Academy\nReply STOP to stop these updates.",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Priya" },
      { "position": 2, "key": "child_name", "sample": "Aarav" }
    ],
    "header": { "format": "IMAGE" },
    "buttons": [
      { "type": "QUICK_REPLY", "text": "Book assessment" },
      { "type": "QUICK_REPLY", "text": "Stop updates" }
    ]
  },
  {
    // WhatsApp nurture sequence (src/lib/demoNurture.ts, 2026-12-02). Media header link chosen per send.
    "name": "demo_nurture_book",
    "language": "en",
    "category": "MARKETING",
    "sourceAutomation": "demoNurture.sendNurtureStep: Nurture step 6 (last), day 9",
    "body": "Hi {{1}}, this is our last message about the chess assessment for {{2}}. It is a short one-to-one session where our coach sees your child's current level and recommends the right programme, group or individual.\n\nTo go ahead, tap Book assessment and our team will call you to fix a time. If now is not the right time, no problem: you can message us here whenever you are ready.\n\nTeam Envision Chess Academy\nReply STOP to stop these updates.",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Priya" },
      { "position": 2, "key": "child_name", "sample": "Aarav" }
    ],
    "header": { "format": "IMAGE" },
    "buttons": [
      { "type": "QUICK_REPLY", "text": "Book assessment" },
      { "type": "QUICK_REPLY", "text": "Stop updates" }
    ]
  },
  {
    "name": "tournament_reminder",
    "language": "en",
    "sourceAutomation": "tournamentReminders.sendTournamentReminder (30 and 10 minutes before the start)",
    "body": "Hello {{1}}, a reminder that the chess tournament “{{2}}” starts in {{3}} minutes, at {{4}}.\n\nPlease open the tournament room now and keep it open. Your first game appears automatically when the tournament begins: {{5}}\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "participant_name", "sample": "Aarav" },
      { "position": 2, "key": "tournament_name", "sample": "ECA Wednesday Rapid" },
      { "position": 3, "key": "minutes", "sample": "30" },
      { "position": 4, "key": "start_time", "sample": "18 Nov 2026, 8:00 pm IST" },
      { "position": 5, "key": "tournament_link", "sample": "https://envisionchessacademy.com/tournaments/6ae1af638b56ba0f5db8235f" }
    ]
  },
  {
    "name": "course_assigned",
    "language": "en",
    "sourceAutomation": "New Course / Level Assigned",
    "body": "Hello {{1}}, a new course has been assigned to your Envision Chess Academy account: {{2}}, level {{3}}. Your first scheduled class is {{4}}.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "course_name",
        "sample": "Intermediate Chess"
      },
      {
        "position": 3,
        "key": "level_name",
        "sample": "I2"
      },
      {
        "position": 4,
        "key": "first_class_datetime",
        "sample": "29 Aug 2026, 12:30 PM IST"
      }
    ]
  },
  {
    "name": "achievement_earned_student",
    "language": "en",
    "sourceAutomation": "Achievement / Badge Earned",
    "body": "Hello {{1}}, a new achievement has been added to your Envision Chess Academy profile: \u201c{{2}}\u201d. Open your profile to view the achievement details.",
    "variables": [
      {
        "position": 1,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "achievement_title",
        "sample": "Tournament Champion"
      }
    ]
  },
  {
    "name": "achievement_earned_parent",
    "language": "en",
    "sourceAutomation": "Achievement / Badge Earned",
    "body": "Hello {{1}}, a new achievement has been added to {{2}}\u2019s Envision Chess Academy profile: \u201c{{3}}\u201d. Open the portal to view the achievement details.",
    "variables": [
      {
        "position": 1,
        "key": "parent_name",
        "sample": "Mr. Sharma"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "achievement_title",
        "sample": "Tournament Champion"
      }
    ]
  },
  {
    "name": "student_no_show_notice",
    "language": "en",
    "sourceAutomation": "Student No-Show Warning",
    "body": "Hello {{1}}, our records show that {{2}} did not join \u201c{{3}}\u201d on {{4}}. Credit status: {{5}}. Please review the class record on the academy portal.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Mr. Sharma"
      },
      {
        "position": 2,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 3,
        "key": "class_title",
        "sample": "I2-100"
      },
      {
        "position": 4,
        "key": "session_datetime",
        "sample": "25 Aug 2026, 12:30 PM IST"
      },
      {
        "position": 5,
        "key": "credit_status",
        "sample": "1 credit deducted"
      }
    ]
  },
  {
    "name": "invoice_overdue_action_required",
    "language": "en",
    "sourceAutomation": "Invoice Overdue Escalation",
    "body": "Hello {{1}}, action is required for invoice {{2}} for {{3}}. It is {{4}} days overdue and the outstanding amount is {{5}}. Please review the invoice from the academy portal.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "invoice_number",
        "sample": "ECA-2026-1042"
      },
      {
        "position": 3,
        "key": "student_or_invoice_title",
        "sample": "August Group Classes"
      },
      {
        "position": 4,
        "key": "days_overdue",
        "sample": "3"
      },
      {
        "position": 5,
        "key": "amount",
        "sample": "\u20b92,500"
      }
    ]
  },
  {
    "name": "class_credits_added",
    "language": "en",
    "sourceAutomation": "Credit Added / Credit Removed",
    "body": "Hello {{1}}, {{2}} class credit(s) have been added to {{3}}\u2019s Envision Chess Academy account. The updated balance is {{4}} credits.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Mr. Sharma"
      },
      {
        "position": 2,
        "key": "credits_added",
        "sample": "4"
      },
      {
        "position": 3,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 4,
        "key": "new_balance",
        "sample": "6"
      }
    ]
  },
  {
    "name": "class_credits_removed",
    "language": "en",
    "sourceAutomation": "Credit Added / Credit Removed",
    "body": "Hello {{1}}, {{2}} class credit(s) have been removed from {{3}}\u2019s Envision Chess Academy account. The updated balance is {{4}} credits.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Mr. Sharma"
      },
      {
        "position": 2,
        "key": "credits_removed",
        "sample": "1"
      },
      {
        "position": 3,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 4,
        "key": "new_balance",
        "sample": "5"
      }
    ]
  },
  {
    "name": "class_completed_summary",
    "language": "en",
    "sourceAutomation": "Class Completed Summary",
    "body": "Hello {{1}}, the class \u201c{{2}}\u201d has been completed. Topic covered: {{3}}. Homework/status: {{4}}. Open the academy portal to view the full class summary.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Aarav"
      },
      {
        "position": 2,
        "key": "class_title",
        "sample": "I2-100"
      },
      {
        "position": 3,
        "key": "topic_name",
        "sample": "Knight Outposts"
      },
      {
        "position": 4,
        "key": "homework_or_status",
        "sample": "Homework assigned"
      }
    ]
  },
  {
    "name": "homework_submitted",
    "language": "en",
    "sourceAutomation": "Homework Submitted Confirmation",
    "body": "Hello {{1}}, the homework submission for \u201c{{2}}\u201d has been received. Student: {{3}}. Submission time: {{4}}. Open the academy portal to view the submission details.",
    "variables": [
      {
        "position": 1,
        "key": "recipient_name",
        "sample": "Mr. Sharma"
      },
      {
        "position": 2,
        "key": "homework_title",
        "sample": "Knight Fork Practice"
      },
      {
        "position": 3,
        "key": "student_name",
        "sample": "Aarav"
      },
      {
        "position": 4,
        "key": "submission_datetime",
        "sample": "25 Aug 2026, 7:45 PM IST"
      }
    ]
  },
  {
    "name": "lms_failure_alert_admin",
    "language": "en",
    "sourceAutomation": "System Failure Alert",
    // Matches the body as approved at Meta: four values, the reference folded into {{2}}.
    "body": "Hello {{1}}, an LMS automation failure requires attention. Failure: {{2}}. Environment: {{3}}. Time: {{4}}. Please review the system logs or admin alert details.",
    "variables": [
      {
        "position": 1,
        "key": "admin_name",
        "sample": "Sayantan"
      },
      {
        "position": 2,
        "key": "failure_title",
        "sample": "Homework reminder retry failed (homework_email_reminders)"
      },
      {
        "position": 3,
        "key": "environment",
        "sample": "production"
      },
      {
        "position": 4,
        "key": "timestamp",
        "sample": "25 Aug 2026, 12:05 AM IST"
      }
    ]
  },
  {
    "name": "class_starting_soon_student",
    "language": "en",
    "sourceAutomation": "classSessionNotifications.startingSoon",
    "body": "Hello {{1}}, your class “{{2}}” starts in {{3}} minutes, at {{4}}. Please join from your academy dashboard on time.",
    "variables": [
      { "position": 1, "key": "student_name", "sample": "Aarav" },
      { "position": 2, "key": "class_title", "sample": "I2-100" },
      { "position": 3, "key": "minutes", "sample": "30" },
      { "position": 4, "key": "class_datetime", "sample": "27 Aug 2026, 6:00 PM IST" }
    ]
  },
  {
    "name": "class_starting_soon_coach",
    "language": "en",
    "sourceAutomation": "classSessionNotifications.startingSoon",
    "body": "Hello {{1}}, your class “{{2}}” starts in {{3}} minutes, at {{4}}. Please join the academy portal to start the class on time.",
    "variables": [
      { "position": 1, "key": "coach_name", "sample": "Coach Sanjib" },
      { "position": 2, "key": "class_title", "sample": "I2-100" },
      { "position": 3, "key": "minutes", "sample": "30" },
      { "position": 4, "key": "class_datetime", "sample": "27 Aug 2026, 6:00 PM IST" }
    ]
  },
  {
    "name": "class_coach_missing_admin_alert",
    "language": "en",
    "sourceAutomation": "classSessionNotifications.coachMissing",
    "body": "Hello {{1}}, class “{{2}}” has started and no coach has joined. Assigned coach: {{3}}. Scheduled start: {{4}}. Please check in with the coach or arrange a substitute.",
    "variables": [
      { "position": 1, "key": "staff_name", "sample": "Sayandeb" },
      { "position": 2, "key": "class_title", "sample": "I2-100" },
      { "position": 3, "key": "coach_name", "sample": "Coach Sanjib" },
      { "position": 4, "key": "class_datetime", "sample": "27 Aug 2026, 6:00 PM IST" }
    ]
  },
  {
    "name": "class_cancelled_student",
    "language": "en",
    "sourceAutomation": "classSessionNotifications.cancelled",
    "body": "Hello {{1}}, today’s class “{{2}}” scheduled for {{3}} has been cancelled. No class credit will be used for it, and your next class goes ahead as scheduled.",
    "variables": [
      { "position": 1, "key": "student_name", "sample": "Aarav" },
      { "position": 2, "key": "class_title", "sample": "I2-100" },
      { "position": 3, "key": "class_datetime", "sample": "27 Aug 2026, 6:00 PM IST" }
    ]
  },
  {
    "name": "attendance_absence_notice",
    "language": "en",
    "sourceAutomation": "attendanceNotifications.absence",
    "body": "Hello {{1}}, {{2}} was marked absent from “{{3}}” on {{4}}. If this is incorrect, please tell the coach so the register can be corrected.",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "student_name", "sample": "Aarav" },
      { "position": 3, "key": "class_title", "sample": "I2-100" },
      { "position": 4, "key": "class_date", "sample": "27 Aug 2026" }
    ]
  },
  {
    "name": "student_pause_started",
    "language": "en",
    "sourceAutomation": "studentLifecycleNotifications.pauseStarted",
    "body": "Hello {{1}}, your Envision Chess Academy classes are paused from {{2}} until {{3}}. Billing is paused for this period and we will contact you before classes restart.",
    "variables": [
      { "position": 1, "key": "student_name", "sample": "Aarav" },
      { "position": 2, "key": "paused_from", "sample": "1 Sep 2026" },
      { "position": 3, "key": "paused_until", "sample": "30 Sep 2026" }
    ]
  },
  {
    "name": "student_pause_ending",
    "language": "en",
    "sourceAutomation": "studentLifecycleNotifications.pauseEnding",
    "body": "Hello {{1}}, your break ends on {{2}} and classes are due to restart on {{3}}. Billing restarts along with the classes. Please tell us before then if you need longer.",
    "variables": [
      { "position": 1, "key": "student_name", "sample": "Aarav" },
      { "position": 2, "key": "paused_until", "sample": "30 Sep 2026" },
      { "position": 3, "key": "restart_date", "sample": "1 Oct 2026" }
    ]
  },
  {
    "name": "student_resumed",
    "language": "en",
    "sourceAutomation": "studentLifecycleNotifications.resumed",
    "body": "Hello {{1}}, welcome back. Your Envision Chess Academy classes restart on {{2}}. Your schedule is available on the academy dashboard.",
    "variables": [
      { "position": 1, "key": "student_name", "sample": "Aarav" },
      { "position": 2, "key": "restart_date", "sample": "1 Oct 2026" }
    ]
  },
  {
    "name": "class_credits_reversed",
    "language": "en",
    "sourceAutomation": "studentLifecycleNotifications.creditReversal",
    "body": "Hello {{1}}, {{2}} class credit(s) have been removed from your balance. Remaining balance: {{3}} credit(s). Please contact the academy if this looks incorrect.",
    "variables": [
      { "position": 1, "key": "student_name", "sample": "Aarav" },
      { "position": 2, "key": "reversed_credits", "sample": "4" },
      { "position": 3, "key": "balance_after", "sample": "2" }
    ]
  },
  {
    "name": "batch_vacancy_sales_alert",
    "language": "en",
    "sourceAutomation": "studentLifecycleNotifications.batchVacancy",
    "body": "Hello {{1}}, {{3}} seat(s) have opened in {{2}}. Please review the waiting list in the academy portal.",
    "variables": [
      { "position": 1, "key": "staff_name", "sample": "Sayandeb" },
      { "position": 2, "key": "batch_name", "sample": "I2-100" },
      { "position": 3, "key": "seats_open", "sample": "1" }
    ]
  },
  {
    "name": "account_password_changed",
    "language": "en",
    "sourceAutomation": "accountSecurityNotifications.passwordChanged",
    "body": "Hello {{1}}, the password for your Envision Chess Academy account was changed on {{2}}. If this was not you, please contact academy support immediately.",
    "variables": [
      { "position": 1, "key": "account_name", "sample": "Aarav" },
      { "position": 2, "key": "changed_at", "sample": "27 Aug 2026, 6:00 PM IST" }
    ]
  },
  {
    "name": "review_request_level_complete",
    "language": "en",
    "sourceAutomation": "reviewRequests.levelComplete",
    "category": "MARKETING",
    "body": "Hello {{1}}, congratulations to {{2}} on completing {{3}} at Envision Chess Academy. If the coaching has served you well, we would be grateful for a short Google review: https://search.google.com/local/writereview?placeid=ChIJCyzcAPt3AjoRok7LxzV7m04",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "student_name", "sample": "Aarav" },
      { "position": 3, "key": "level_name", "sample": "Intermediate 2" }
    ]
  },
  {
    "name": "review_request_farewell",
    "language": "en",
    "sourceAutomation": "reviewRequests.studentLeft",
    "category": "MARKETING",
    "body": "Hello {{1}}, thank you for the time {{2}} spent with Envision Chess Academy. If the coaching served you well, a short Google review would help other parents choosing an academy: https://search.google.com/local/writereview?placeid=ChIJCyzcAPt3AjoRok7LxzV7m04",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "student_name", "sample": "Aarav" }
    ]
  },
  {
    "name": "batch_student_left_coach",
    "language": "en",
    "sourceAutomation": "batchMembershipNotifications.studentLeftBatch",
    "body": "Hello {{1}}, {{2}} has left {{3}} with effect from {{4}}.\n\nTheir upcoming classes in this batch have been taken off your register. The classes you have already taught them stay on their record.\n\nPlease review the batch in the academy portal.",
    "variables": [
      { "position": 1, "key": "coach_name", "sample": "Coach Sanjib" },
      { "position": 2, "key": "student_name", "sample": "Aarav Sharma" },
      { "position": 3, "key": "batch_code", "sample": "I2-100" },
      { "position": 4, "key": "effective_from", "sample": "5 Sep 2026" }
    ]
  },
  {
    "name": "batch_changed_student",
    "language": "en",
    "sourceAutomation": "batchMembershipNotifications.studentBatchChanged",
    "body": "Hello {{1}}, {{2}}'s batch has been changed to {{3}}.\n\nCoach: {{4}}\nTimings:\n{{5}}\nNext Class Date: {{6}}\n\nEverything from the previous batch stays in the academy portal to look back on.\n\nRegards,\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Mr. Sharma" },
      { "position": 2, "key": "student_name", "sample": "Aarav Sharma" },
      { "position": 3, "key": "batch_code", "sample": "I2-100" },
      { "position": 4, "key": "coach_name", "sample": "Coach Sanjib" },
      { "position": 5, "key": "timings", "sample": "Saturday at 18:00 (60 min)" },
      { "position": 6, "key": "next_class_date", "sample": "5 Sep 2026, 6:00 PM IST" }
    ]
  },
  {
    "name": "batch_student_joined_coach",
    "language": "en",
    "sourceAutomation": "batchMembershipNotifications.studentJoinedBatch",
    "body": "Hello {{1}}, {{2}} has joined your batch {{3}}.\n\nCourse: {{4}}\nCourse Level: {{5}}\nTimings:\n{{6}}\nNext Class Date: {{7}}\n\nPlease review the batch and classroom details in the academy portal.",
    "variables": [
      { "position": 1, "key": "coach_name", "sample": "Coach Sanjib" },
      { "position": 2, "key": "student_name", "sample": "Aarav Sharma" },
      { "position": 3, "key": "batch_code", "sample": "I2-100" },
      { "position": 4, "key": "course_name", "sample": "Intermediate Chess" },
      { "position": 5, "key": "course_level", "sample": "I2" },
      { "position": 6, "key": "timings", "sample": "Saturday at 18:00 (60 min)" },
      { "position": 7, "key": "next_class_date", "sample": "5 Sep 2026, 6:00 PM IST" }
    ]
  },
  {
    "name": "academy_holiday_notice",
    "language": "en",
    "sourceAutomation": "holidayNotifications.deliverTo",
    "body": "Hello {{1}}, Envision Chess Academy will be closed from {{2}} to {{3}} for {{4}}.\n\nMessage from the academy: {{5}}\n\nClasses on these days move to the next scheduled class, and every course continues from the same topic. Your updated schedule is on the academy portal calendar.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "start_day", "sample": "Mon, 20 Oct 2026" },
      { "position": 3, "key": "end_day", "sample": "Wed, 22 Oct 2026" },
      { "position": 4, "key": "reason", "sample": "Diwali" },
      { "position": 5, "key": "message", "sample": "Wishing all our students and families a very happy Diwali!" }
    ]
  },
  {
    "name": "academy_holiday_cancelled",
    "language": "en",
    "sourceAutomation": "holidayNotifications.deliverTo",
    "body": "Hello {{1}}, the academy holiday planned from {{2}} to {{3}} has been cancelled.\n\nMessage from the academy: {{4}}\n\nClasses go back to their original dates. Please check the academy portal calendar.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "start_day", "sample": "Mon, 20 Oct 2026" },
      { "position": 3, "key": "end_day", "sample": "Wed, 22 Oct 2026" },
      { "position": 4, "key": "message", "sample": "Classes will run as usual this week." }
    ]
  },
  {
    "name": "leave_request_approver_alert",
    "language": "en",
    "sourceAutomation": "leaveService.announceRequest",
    "body": "Hello {{1}}, {{2}} has applied for {{3}} leave on {{4}}.\n\nClasses: {{5}}\nReason: {{6}}\n\nPlease approve or reject it from the Leave page on the academy portal.",
    "variables": [
      { "position": 1, "key": "approver_name", "sample": "Sayan Bose" },
      { "position": 2, "key": "applicant_name", "sample": "Coach Sanjib" },
      { "position": 3, "key": "leave_type", "sample": "half-day" },
      { "position": 4, "key": "leave_day", "sample": "Sat, 4 Oct 2026" },
      { "position": 5, "key": "classes", "sample": "6:00 pm I2-100, 7:30 pm B1-20" },
      { "position": 6, "key": "reason", "sample": "Family function" }
    ]
  },
  {
    "name": "leave_request_received_applicant",
    "language": "en",
    "sourceAutomation": "leaveService.announceRequest",
    "body": "Hello {{1}}, your {{2}} leave request for {{3}} has been received and is waiting for approval. You will get a message as soon as it is reviewed.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "applicant_name", "sample": "Coach Sanjib" },
      { "position": 2, "key": "leave_type", "sample": "full-day" },
      { "position": 3, "key": "leave_day", "sample": "Sat, 4 Oct 2026" }
    ]
  },
  {
    "name": "leave_request_decision_applicant",
    "language": "en",
    "sourceAutomation": "leaveService.announceDecision",
    "body": "Hello {{1}}, your {{2}} leave for {{3}} has been {{4}} by {{5}}.\n\nNote: {{6}}\n\nYou can see the full details on the Leave page of the academy portal.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "applicant_name", "sample": "Coach Sanjib" },
      { "position": 2, "key": "leave_type", "sample": "full-day" },
      { "position": 3, "key": "leave_day", "sample": "Sat, 4 Oct 2026" },
      { "position": 4, "key": "decision", "sample": "approved" },
      { "position": 5, "key": "approver_name", "sample": "Sayan Bose" },
      { "position": 6, "key": "detail", "sample": "The academy will arrange substitutes for your classes. Leave credits left: 2.5." }
    ]
  },
  {
    "name": "leave_decision_approver_confirmation",
    "language": "en",
    "sourceAutomation": "leaveService.announceDecision",
    "body": "Hello {{1}}, this confirms that you have {{2}} the {{3}} leave of {{4}} for {{5}} on the academy portal.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "approver_name", "sample": "Dhritabrata" },
      { "position": 2, "key": "decision", "sample": "approved" },
      { "position": 3, "key": "leave_type", "sample": "half-day" },
      { "position": 4, "key": "applicant_name", "sample": "Coach Sanjib" },
      { "position": 5, "key": "leave_day", "sample": "Sat, 4 Oct 2026" }
    ]
  },
  {
    "name": "leave_substitution_admin_alert",
    "language": "en",
    "sourceAutomation": "leaveService.announceSubstitution",
    "body": "Hello {{1}}, {{2}}'s {{3}} leave on {{4}} has been approved.\n\nClasses needing a substitute: {{5}}\n\nPlease assign a substitute for each class from the classroom page. The task in Tasks closes once every class is covered.",
    "variables": [
      { "position": 1, "key": "staff_name", "sample": "Sayan Bose" },
      { "position": 2, "key": "applicant_name", "sample": "Coach Sanjib" },
      { "position": 3, "key": "leave_type", "sample": "full-day" },
      { "position": 4, "key": "leave_day", "sample": "Sat, 4 Oct 2026" },
      { "position": 5, "key": "classes", "sample": "6:00 pm I2-100, 7:30 pm B1-20" }
    ]
  },
  {
    "name": "leave_cancelled_alert",
    "language": "en",
    "sourceAutomation": "leaveService.announceClosed",
    "body": "Hello {{1}}, the {{2}} leave of {{3}} for {{4}} has been {{5}}.\n\nNote: {{6}}\n\nYou can see the full details on the Leave page of the academy portal.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Sayan Bose" },
      { "position": 2, "key": "leave_type", "sample": "half-day" },
      { "position": 3, "key": "applicant_name", "sample": "Coach Sanjib" },
      { "position": 4, "key": "leave_day", "sample": "Sat, 4 Oct 2026" },
      { "position": 5, "key": "how", "sample": "cancelled by the applicant" },
      { "position": 6, "key": "detail", "sample": "No action is needed." }
    ]
  },
  {
    "name": "leave_credits_updated",
    "language": "en",
    "sourceAutomation": "leaveService.applyCreditAction",
    "body": "Hello {{1}}, {{2}} has updated your leave credits ({{3}}). Your balance is now {{4}} credits.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "staff_name", "sample": "Coach Sanjib" },
      { "position": 2, "key": "admin_name", "sample": "Sayantan" },
      { "position": 3, "key": "change", "sample": "+2" },
      { "position": 4, "key": "balance", "sample": "4.5" }
    ]
  },
  {
    "name": "coach_class_released",
    "language": "en",
    "sourceAutomation": "Permanent Coach Change - Previous Coach",
    "body": "Hello {{1}},\n\nFrom {{2}}, you no longer need to take the {{3}} classes. They have been removed from your schedule.\n\nThank you for all your work with this class. The classes you have already taught stay on your record. Please share any notes on the students' progress with the academy team.\n\nRegards,\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "coach_name", "sample": "Coach Sanjib" },
      { "position": 2, "key": "effective_from", "sample": "Saturday, 11 October" },
      { "position": 3, "key": "batch_code", "sample": "I2-100" }
    ]
  },
  {
    "name": "coach_handover_new_coach",
    "language": "en",
    "sourceAutomation": "Permanent Coach Change - New Coach",
    "body": "Hello {{1}},\n\nThe {{2}} classes have been permanently handed over to you, starting {{3}}. Coach {{4}} taught them until now.\n\nCourse: {{5}}\nCourse Level: {{6}}\nNext Topic: {{7}}\nTimings: {{8}}\nStudents: {{9}}\n\nPlease review the class history in the academy portal before your first class, and continue from where the class left off so the syllabus stays well-coordinated.\n\nRegards,\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "coach_name", "sample": "Coach Ritam" },
      { "position": 2, "key": "batch_code", "sample": "I2-100" },
      { "position": 3, "key": "effective_from", "sample": "Saturday, 11 October" },
      { "position": 4, "key": "previous_coach_name", "sample": "Coach Sanjib" },
      { "position": 5, "key": "course_name", "sample": "Intermediate Chess" },
      { "position": 6, "key": "course_level", "sample": "I2" },
      { "position": 7, "key": "next_topic", "sample": "Knight Forks" },
      { "position": 8, "key": "timings", "sample": "Saturday at 18:00 (60 min)" },
      { "position": 9, "key": "students", "sample": "Aarav, Riya (2 total)" }
    ]
  },
  {
    "name": "coach_handover_student",
    "language": "en",
    "sourceAutomation": "Permanent Coach Change - Student/Parent",
    "body": "Hello {{1}},\n\nA quick update on the {{2}} chess classes: from {{3}}, Coach {{4}} will be the permanent coach.\n\nYour syllabus and progress carry over in full, and classes continue from exactly where they left off. Our academy team coordinates every coach handover closely, so the quality of teaching stays the best, as always.\n\nCourse: {{5}}\nCourse Level: {{6}}\nTimings: {{7}}\n\nFor any questions, please contact the academy team.\n\nRegards,\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Mr. Sharma" },
      { "position": 2, "key": "batch_code", "sample": "I2-100" },
      { "position": 3, "key": "effective_from", "sample": "Saturday, 11 October" },
      { "position": 4, "key": "new_coach_name", "sample": "Coach Ritam" },
      { "position": 5, "key": "course_name", "sample": "Intermediate Chess" },
      { "position": 6, "key": "course_level", "sample": "I2" },
      { "position": 7, "key": "timings", "sample": "Saturday at 18:00 (60 min)" }
    ]
  },
  {
    "name": "student_discontinued_coach",
    "language": "en",
    "sourceAutomation": "Student Deactivated - Coach",
    "body": "Hello {{1}},\n\n{{2}} has discontinued classes at Envision Chess Academy with effect from {{3}}.\n\nAffected: {{4}}\n\nThey will not attend upcoming classes. The classes you have already taught them stay on your record.\n\nRegards,\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "coach_name", "sample": "Coach Sanjib" },
      { "position": 2, "key": "student_name", "sample": "Aarav Sharma" },
      { "position": 3, "key": "effective_from", "sample": "5 Oct 2026" },
      { "position": 4, "key": "groups", "sample": "I2-100" }
    ]
  },
  {
    "name": "student_paused_coach",
    "language": "en",
    "sourceAutomation": "Student Paused - Coach",
    "body": "Hello {{1}},\n\n{{2}} is taking a break from classes from {{3}} and is expected back on {{4}}.\n\nAffected: {{5}}\n\nThey have been taken off your upcoming classes until they return. We will let you know when they restart.\n\nRegards,\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "coach_name", "sample": "Coach Sanjib" },
      { "position": 2, "key": "student_name", "sample": "Aarav Sharma" },
      { "position": 3, "key": "paused_from", "sample": "1 Dec 2026" },
      { "position": 4, "key": "expected_back", "sample": "5 Jan 2027" },
      { "position": 5, "key": "groups", "sample": "I2-100" }
    ]
  },
  {
    "name": "student_resumed_coach",
    "language": "en",
    "sourceAutomation": "Student Resumed - Coach",
    "body": "Hello {{1}},\n\n{{2}} is back from their break and restarts classes on {{3}}.\n\nClasses: {{4}}\n\nThey are on your upcoming classes again from that date.\n\nRegards,\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "coach_name", "sample": "Coach Sanjib" },
      { "position": 2, "key": "student_name", "sample": "Aarav Sharma" },
      { "position": 3, "key": "restart_date", "sample": "5 Jan 2027" },
      { "position": 4, "key": "groups", "sample": "I2-100" }
    ]
  },
  {
    "name": "coach_no_show_family_free",
    "language": "en",
    "sourceAutomation": "Coach No-Show Ruling - Student/Parent (free next class)",
    "body": "Hello {{1}},\n\nWe are sorry. The {{2}} chess class on {{3}} did not take place because the coach could not join. You have not been charged for it.\n\nAs an apology, the next class is free of cost: one class credit has been added for {{4}}.\n\nFor any questions, please contact the academy team.\n\nRegards,\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Mr. Sharma" },
      { "position": 2, "key": "class_name", "sample": "I2-100" },
      { "position": 3, "key": "class_date", "sample": "Tuesday, 18 November" },
      { "position": 4, "key": "student_name", "sample": "Viaan" }
    ]
  },
  {
    "name": "coach_no_show_family",
    "language": "en",
    "sourceAutomation": "Coach No-Show Ruling - Student/Parent",
    "body": "Hello {{1}},\n\nWe are sorry. The {{2}} chess class on {{3}} did not take place because the coach could not join. You have not been charged for it, and the academy team is making sure it does not happen again.\n\nFor any questions, please contact the academy team.\n\nRegards,\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Mr. Sharma" },
      { "position": 2, "key": "class_name", "sample": "I2-100" },
      { "position": 3, "key": "class_date", "sample": "Tuesday, 18 November" }
    ]
  },
  {
    "name": "coach_no_show_coach",
    "language": "en",
    "sourceAutomation": "Coach No-Show Ruling - Coach",
    "body": "Hello {{1}},\n\nYou did not join the {{2}} class scheduled on {{3}}, so it has been recorded as a coach no-show.\n\nDecision: {{4}}\n\nPlease join every scheduled class on time, or tell the academy in advance so a substitute can be arranged.\n\nRegards,\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "coach_name", "sample": "Coach Sanjib" },
      { "position": 2, "key": "class_name", "sample": "I2-100" },
      { "position": 3, "key": "class_date", "sample": "Tuesday, 18 November" },
      { "position": 4, "key": "decision", "sample": "a fine of Rs 300 is deducted from your pay, and your next class in this batch is unpaid because it is free for the family." }
    ]
  },
  {
    "name": "weekly_progress_digest",
    "language": "en",
    "sourceAutomation": "weeklyEngagementJob.deliver",
    "body": "Hello! Here is {{1}}'s week at Envision Chess Academy.\n\nClasses attended: {{2}} of {{3}}\nHomework completed: {{4}}\nPuzzles and lessons solved: {{5}}\nNext class: {{6}}\n\nSee the full progress on the academy portal: {{7}}\n\nReply STOP to stop these weekly updates. Class and fee messages will continue.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "student_name", "sample": "Aarav" },
      { "position": 2, "key": "classes_attended", "sample": "2" },
      { "position": 3, "key": "classes_scheduled", "sample": "2" },
      { "position": 4, "key": "homework_completed", "sample": "1" },
      { "position": 5, "key": "puzzles_solved", "sample": "14" },
      { "position": 6, "key": "next_class", "sample": "Sat, 1 Nov, 5:00 pm" },
      { "position": 7, "key": "portal_link", "sample": "https://envisionchessacademy.com/dashboard" }
    ]
  },
  {
    "name": "practice_nudge",
    "language": "en",
    "sourceAutomation": "weeklyEngagementJob.deliver",
    "body": "Hello! {{1}} has not practised on the Envision Chess Academy portal for {{2}} days. A short practice keeps what they learn in class fresh.\n\nSuggested next step: {{3}}\n\nOpen it here: {{4}}\n\nReply STOP to stop these weekly updates. Class and fee messages will continue.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "student_name", "sample": "Aarav" },
      { "position": 2, "key": "idle_days", "sample": "9" },
      { "position": 3, "key": "task", "sample": "the next Learn Chess lesson" },
      { "position": 4, "key": "task_link", "sample": "https://envisionchessacademy.com/learn" }
    ]
  },
  {
    "name": "offline_lead_assignment",
    "language": "en",
    "category": "UTILITY",
    "sourceAutomation": "Offline Lead Assignment",
    "body": "Hello {{1}}, a new offline admission lead has been assigned to the {{2}} centre.\n\nParent: {{3}}\nStudent: {{4}}\nWhatsApp: {{5}}\nEmail: {{6}}\nNote: {{7}}\n\nPlease call the family and use a button below as soon as the final outcome is known.",
    "variables": [
      { "position": 1, "key": "centre_head", "sample": "Sayan" },
      { "position": 2, "key": "branch", "sample": "Haridevpur" },
      { "position": 3, "key": "parent_name", "sample": "Mrs Sen" },
      { "position": 4, "key": "student_name", "sample": "Aarav" },
      { "position": 5, "key": "parent_phone", "sample": "+91 9876543210" },
      { "position": 6, "key": "parent_email", "sample": "parent@example.com" },
      { "position": 7, "key": "note", "sample": "Please call after 6 PM" }
    ],
    "buttons": [
      { "type": "QUICK_REPLY", "text": "Admission taken" },
      { "type": "QUICK_REPLY", "text": "Lead lost" }
    ]
  },
  {
    "name": "offline_lead_followup",
    "language": "en",
    "category": "UTILITY",
    "sourceAutomation": "Offline Lead Follow-up",
    "body": "Hello {{1}}, this is the day-{{2}} follow-up for an open {{3}} offline lead.\n\nParent: {{4}}\nWhatsApp: {{5}}\n\nPlease call the family. If the outcome is final, use a button below; otherwise no action is needed and the lead remains open.",
    "variables": [
      { "position": 1, "key": "centre_head", "sample": "Sayan" },
      { "position": 2, "key": "followup_day", "sample": "5" },
      { "position": 3, "key": "branch", "sample": "Haridevpur" },
      { "position": 4, "key": "parent_name", "sample": "Mrs Sen" },
      { "position": 5, "key": "parent_phone", "sample": "+91 9876543210" }
    ],
    "buttons": [
      { "type": "QUICK_REPLY", "text": "Admission taken" },
      { "type": "QUICK_REPLY", "text": "Lead lost" }
    ]
  },
  {
    "name": "bowbazar_portal_registration",
    "language": "en",
    "category": "UTILITY",
    "sourceAutomation": "Bowbazar Existing Student Portal Registration",
    "body": "Hello {{1}}, we are setting up online portal access for existing students of Envision Chess Academy's Bowbazar centre.\n\nTo register {{2}} for the online portal, kindly check and update the details here: {{3}}\n\nKeep a photo of the student and an identity document ready. The link works for {{4}} days.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Mrs Sen" },
      { "position": 2, "key": "student_name", "sample": "Aarav" },
      { "position": 3, "key": "form_link", "sample": "https://envisionchessacademy.com/admission/abc123" },
      { "position": 4, "key": "valid_days", "sample": "14" }
    ]
  },
  {
    "name": "bowbazar_admission_form",
    "language": "en",
    "sourceAutomation": "Bowbazar Admission Form Link",
    "body": "Hello {{1}}, thank you for choosing the Envision Chess Academy Bowbazar centre for {{2}}.\n\nPlease fill in the admission form here: {{3}}\n\nKeep a photo of the student and an identity document ready. The link works for {{4}} days.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Mrs Sen" },
      { "position": 2, "key": "student_name", "sample": "Aarav" },
      { "position": 3, "key": "form_link", "sample": "https://envisionchessacademy.com/admission/abc123" },
      { "position": 4, "key": "valid_days", "sample": "14" }
    ]
  },
  {
    "name": "bowbazar_enquiry_reply",
    "language": "en",
    "sourceAutomation": "Bowbazar Enquiry Reply",
    "body": "Hello {{1}}, thank you for asking about chess classes at the Envision Chess Academy Bowbazar centre.\n\nBatches with seats free now: {{2}}\n\nFees: {{3}}\n\nLive seats and the waitlist: {{4}}\n\nOur team will call you to fix a free demo class.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Mrs Sen" },
      { "position": 2, "key": "open_slots", "sample": "Wed 5:00 PM–6:00 PM (3 left); Sat 10:00 AM–11:00 AM (2 left)" },
      { "position": 3, "key": "fees", "sample": "1 class a week: ₹1,000 a month; 2 classes a week: ₹1,500 a month; admission fee ₹500 one time" },
      { "position": 4, "key": "page_link", "sample": "https://envisionchessacademy.com/chess-academy-in-kolkata/bowbazar" }
    ]
  },
  {
    "name": "bowbazar_waitlist_seat_free",
    "language": "en",
    "sourceAutomation": "Bowbazar Waitlist Seat Free",
    "body": "Hello {{1}}, good news: a seat has opened up in the {{3}} batch at the Envision Chess Academy Bowbazar centre, which {{2}} is waiting for.\n\nSeats go to the first family to confirm, so please reply here or call the centre to take it.\n\nLive seats: {{4}}\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Mrs Sen" },
      { "position": 2, "key": "student_name", "sample": "Aarav" },
      { "position": 3, "key": "slot", "sample": "Sat 10:00 AM–11:00 AM" },
      { "position": 4, "key": "page_link", "sample": "https://envisionchessacademy.com/chess-academy-in-kolkata/bowbazar" }
    ]
  },
  {
    "name": "exam_available",
    "language": "en",
    "sourceAutomation": "examNotifications.notifyExamAssigned",
    "body": "Hello {{1}}, your {{2}} exam has been assigned to you in the Exam Center of the Envision Chess Academy portal.\n\nPlease complete it before {{3}}. Once started, the exam runs for 90 minutes and cannot be paused.\n\nYour certificate will be issued only after you submit the exam.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "exam_level", "sample": "Beginner Level 2" },
      { "position": 3, "key": "deadline", "sample": "4 Nov 2026, 11:59 pm IST" }
    ]
  },
  {
    "name": "exam_time_extended",
    "language": "en",
    "category": "UTILITY",
    "sourceAutomation": "examNotifications.notifyExamTimeExtended",
    "body": "Hello {{1}}, the time for your {{2}} exam has been extended.\n\nUpdated {{3}}: {{4}}.\n\nOpen the Exam Center in your Envision Chess Academy portal to view the updated exam time.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "exam_level", "sample": "Beginner Level 2" },
      { "position": 3, "key": "time_type", "sample": "deadline to start" },
      { "position": 4, "key": "new_deadline", "sample": "12 Nov 2026, 11:59 pm IST" }
    ]
  },
  {
    "name": "exam_reminder",
    "language": "en",
    "sourceAutomation": "examNotifications.notifyExamReminder",
    "body": "Hello {{1}}, a reminder that the {{2}} exam in the Envision Chess Academy portal is still waiting, and {{3}}.\n\nThe exam closes at {{4}}. Once started it runs for 90 minutes and cannot be paused or left.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "exam_level", "sample": "Beginner Level 2" },
      { "position": 3, "key": "time_left", "sample": "3 days are left" },
      { "position": 4, "key": "deadline", "sample": "4 Nov 2026, 11:59 pm IST" }
    ]
  },
  {
    "name": "bowbazar_fee_reminder",
    "language": "en",
    "sourceAutomation": "Bowbazar Fee Reminder",
    "body": "Hello {{1}}, this is a reminder from the Envision Chess Academy Bowbazar centre. The chess class fees for {{2}} are due: {{3}} for {{4}}.\n\nPlease pay at the centre by cash or UPI. If you have already paid, please ignore this message.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Mrs Sen" },
      { "position": 2, "key": "student_name", "sample": "Aarav" },
      { "position": 3, "key": "amount", "sample": "₹1,000" },
      { "position": 4, "key": "months", "sample": "October 2026" }
    ]
  },
  {
    "name": "bowbazar_fee_reminder_pay",
    "language": "en",
    "sourceAutomation": "Bowbazar Fee Reminder",
    "body": "Hello {{1}}, this is a reminder from the Envision Chess Academy Bowbazar centre. The chess class fees for {{2}} are due: {{3}} for {{4}}.\n\nPay by UPI here, the amount is filled in: {{5}}\nYou can also pay at the centre by cash. If you have already paid, please ignore this message.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Mrs Sen" },
      { "position": 2, "key": "student_name", "sample": "Aarav" },
      { "position": 3, "key": "amount", "sample": "₹1,000" },
      { "position": 4, "key": "months", "sample": "November 2026" },
      { "position": 5, "key": "pay_link", "sample": "https://envisionchessacademy.com/pay/bowbazar/6b04b2fa6fe594ea828fc07a/AbCdEf123" }
    ]
  },
  {
    "name": "bowbazar_fee_receipt",
    "language": "en",
    "category": "UTILITY",
    "sourceAutomation": "Bowbazar Fee Receipt",
    "body": "Hello {{1}}, we have received {{2}} ({{3}}) for {{4}}'s chess class fees for {{5}} at the Envision Chess Academy Bowbazar centre.\n\nReceipt no. {{6}}. {{7}}\n\nView or print the receipt (sign in first): {{8}}\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Mrs Sen" },
      { "position": 2, "key": "amount", "sample": "₹1,000" },
      { "position": 3, "key": "mode", "sample": "UPI" },
      { "position": 4, "key": "student_name", "sample": "Aarav" },
      { "position": 5, "key": "months", "sample": "December 2026" },
      { "position": 6, "key": "receipt_no", "sample": "BB/26-27/0423" },
      { "position": 7, "key": "status", "sample": "December 2026 is fully paid. Thank you!" },
      { "position": 8, "key": "receipt_link", "sample": "https://envisionchessacademy.com/bowbazar/me/receipts/6b13911235604889d0c68d71" }
    ]
  },
  {
    "name": "bowbazar_welcome_login",
    "language": "en",
    "sourceAutomation": "Bowbazar Welcome + Set Password",
    "body": "Hello {{1}}, welcome to the Envision Chess Academy Bowbazar centre portal. {{2}}'s username is {{3}}.\n\nPlease set the password here: {{4}}\nThis link works for {{5}} days.\n\nAfter signing in, open Account Settings to update the profile and photo.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Mrs Sen" },
      { "position": 2, "key": "student_name", "sample": "Aarav" },
      { "position": 3, "key": "username", "sample": "Aarav@ENV" },
      { "position": 4, "key": "set_password_link", "sample": "https://envisionchessacademy.com/reset-password?token=abc123" },
      { "position": 5, "key": "valid_days", "sample": "7" }
    ]
  },
  {
    "name": "bowbazar_monthly_report",
    "language": "en",
    "sourceAutomation": "Bowbazar Monthly Parent Report",
    "body": "Hello {{1}}, here is how {{2}} did at the Envision Chess Academy Bowbazar centre in {{3}}.\n\nClasses attended: {{4}}\nTopics covered: {{5}}\nHomework done: {{6}}\n\nSee every class on the academy portal: {{7}}\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Mrs Sen" },
      { "position": 2, "key": "student_name", "sample": "Aarav" },
      { "position": 3, "key": "month", "sample": "October 2026" },
      { "position": 4, "key": "classes_attended", "sample": "7 of 8" },
      { "position": 5, "key": "topics", "sample": "Knight forks, pins, back-rank mate" },
      { "position": 6, "key": "homework_done", "sample": "3 of 4" },
      { "position": 7, "key": "portal_link", "sample": "https://envisionchessacademy.com/bowbazar/me" }
    ]
  },
  {
    "name": "bowbazar_class_cancelled",
    "language": "en",
    "sourceAutomation": "Bowbazar Class Changes",
    "body": "Hello {{1}}, the Envision Chess Academy Bowbazar centre has cancelled the online class “{{2}}” on {{3}}.\n\nNote from the centre: {{4}}\n\nYour other classes go ahead as usual. You can see your schedule on your Bowbazar page.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "class_name", "sample": "Upasana" },
      { "position": 3, "key": "class_datetime", "sample": "2 Dec 2026, 5:00 PM IST" },
      { "position": 4, "key": "note", "sample": "The coach is unwell." }
    ]
  },
  {
    "name": "bowbazar_class_rescheduled",
    "language": "en",
    "sourceAutomation": "Bowbazar Class Changes",
    "body": "Hello {{1}}, the Envision Chess Academy Bowbazar centre has moved the online class “{{2}}” from {{3}} to {{4}}.\n\nNote from the centre: {{5}}\n\nJoin it from your Bowbazar page at the new time.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "class_name", "sample": "Upasana" },
      { "position": 3, "key": "old_datetime", "sample": "2 Dec 2026, 5:00 PM IST" },
      { "position": 4, "key": "new_datetime", "sample": "4 Dec 2026, 6:00 PM IST" },
      { "position": 5, "key": "note", "sample": "School exams this week." }
    ]
  },
  {
    "name": "bowbazar_extra_class",
    "language": "en",
    "sourceAutomation": "Bowbazar Class Changes",
    "body": "Hello {{1}}, the Envision Chess Academy Bowbazar centre has added an extra online class “{{2}}” on {{3}}.\n\nNote from the centre: {{4}}\n\nJoin it from your Bowbazar page at class time.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "class_name", "sample": "Upasana" },
      { "position": 3, "key": "class_datetime", "sample": "29 Nov 2026, 10:00 AM IST" },
      { "position": 4, "key": "note", "sample": "A make-up class before the tournament." }
    ]
  },
  {
    "name": "bowbazar_class_added",
    "language": "en",
    "sourceAutomation": "Bowbazar Class Changes",
    "body": "Hello {{1}}, you have been added to the online class “{{2}}” on {{3}} at the Envision Chess Academy Bowbazar centre. This is for that one class only, and your own weekly classes do not change.\n\nJoin it from your Bowbazar page at class time.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "student_name", "sample": "Aarav" },
      { "position": 2, "key": "class_name", "sample": "Upasana" },
      { "position": 3, "key": "class_datetime", "sample": "25 Nov 2026, 5:00 PM IST" }
    ]
  },
  {
    "name": "bowbazar_class_restored",
    "language": "en",
    "sourceAutomation": "Bowbazar Class Changes",
    "body": "Hello {{1}}, good news from the Envision Chess Academy Bowbazar centre: the online class “{{2}}” on {{3}} is back on as planned.\n\nJoin it from your Bowbazar page at class time.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "class_name", "sample": "Upasana" },
      { "position": 3, "key": "class_datetime", "sample": "2 Dec 2026, 5:00 PM IST" }
    ]
  },
  {
    "name": "bowbazar_class_stopped",
    "language": "en",
    "sourceAutomation": "Bowbazar Class Changes",
    "body": "Hello {{1}}, the online class “{{2}}” at the Envision Chess Academy Bowbazar centre has stopped running. The centre will contact you about your next class.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "recipient_name", "sample": "Aarav" },
      { "position": 2, "key": "class_name", "sample": "Upasana" }
    ]
  },
  {
    "name": "family_call_summary",
    "language": "en",
    "sourceAutomation": "familyCallMessages.sendFamilyCallMessage",
    "body": "Hello {{1}}, thank you for speaking with {{2}} from Envision Chess Academy today about {{3}}'s chess classes.\n\nWhat we agreed: {{4}}\n\nIf anything else comes up, just reply to this message.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Mrs Sen" },
      { "position": 2, "key": "caller_name", "sample": "Priya" },
      { "position": 3, "key": "student_names", "sample": "Aarav" },
      { "position": 4, "key": "agreed", "sample": "Aarav will do 10 puzzles on the portal each week and we will move him to the Saturday batch." }
    ]
  },
  {
    "name": "family_call_missed",
    "language": "en",
    "sourceAutomation": "familyCallMessages.sendFamilyCallMessage",
    "body": "Hello {{1}}, a representative from Envision Chess Academy tried to reach you today regarding {{2}}'s chess classes.\n\nWe will try again soon. You can also reply here with a convenient time to call.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "parent_name", "sample": "Mrs Sen" },
      { "position": 2, "key": "student_names", "sample": "Aarav" }
    ]
  },
  {
    "name": "career_application_received",
    "language": "en",
    "category": "UTILITY",
    "sourceAutomation": "careersMessages",
    "body": "Hello {{1}}, thank you for applying for the {{2}} role at Envision Chess Academy. We have received your application and our team will review it. We will contact you here on WhatsApp or by email about the next step.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "applicant_name", "sample": "Priya" },
      { "position": 2, "key": "role_title", "sample": "Online Chess Coach" }
    ]
  },
  {
    "name": "career_shortlisted",
    "language": "en",
    "category": "UTILITY",
    "sourceAutomation": "careersMessages",
    "body": "Hello {{1}}, good news! Your application for the {{2}} role at Envision Chess Academy has been shortlisted. Our team will contact you soon to schedule the next step.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "applicant_name", "sample": "Priya" },
      { "position": 2, "key": "role_title", "sample": "Online Chess Coach" }
    ]
  },
  {
    "name": "career_interview_scheduled",
    "language": "en",
    "category": "UTILITY",
    "sourceAutomation": "careersMessages",
    "body": "Hello {{1}}, your interview for the {{2}} role at Envision Chess Academy is scheduled for {{3}}.\n\nJoining details: {{4}}\n\nPlease reply here if you need to change the time.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "applicant_name", "sample": "Priya" },
      { "position": 2, "key": "role_title", "sample": "Online Chess Coach" },
      { "position": 3, "key": "interview_time", "sample": "Mon, 30 Nov 2026, 4:00 PM IST" },
      { "position": 4, "key": "interview_details", "sample": "https://meet.google.com/abc-defg-hij" }
    ]
  },
  {
    "name": "career_application_update",
    "language": "en",
    "category": "UTILITY",
    "sourceAutomation": "careersMessages",
    "body": "Hello {{1}}, thank you for your interest in the {{2}} role at Envision Chess Academy. After careful review, we will not be moving forward with your application at this time. We will keep your details on file for future openings.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "applicant_name", "sample": "Priya" },
      { "position": 2, "key": "role_title", "sample": "Online Chess Coach" }
    ]
  },
  {
    "name": "career_hired",
    "language": "en",
    "category": "UTILITY",
    "sourceAutomation": "careersMessages",
    "body": "Hello {{1}}, congratulations! You have been selected for the {{2}} role at Envision Chess Academy. Our team will share your onboarding details shortly.\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "applicant_name", "sample": "Priya" },
      { "position": 2, "key": "role_title", "sample": "Online Chess Coach" }
    ]
  },
  {
    "name": "career_invite",
    "language": "en",
    "category": "UTILITY",
    "sourceAutomation": "careersMessages",
    "body": "Hello {{1}}, Envision Chess Academy would like you to apply for the {{2}} role. Please fill in the short application form here, your name and number are already filled in: {{3}}\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "applicant_name", "sample": "Priya" },
      { "position": 2, "key": "role_title", "sample": "Online Chess Coach" },
      { "position": 3, "key": "form_link", "sample": "https://envisionchessacademy.com/careers/online-chess-coach?invite=3f9c2a7b1d&apply=1" }
    ]
  },
  {
    "name": "offline_tournament_registered",
    "language": "en",
    "category": "UTILITY",
    "sourceAutomation": "offlineTournaments.messages",
    "body": "Hello {{1}}, your registration for the {{2}} is confirmed. Date and venue: {{3}}. Your registration number is {{4}}. Please join the tournament WhatsApp group for updates: {{5}}\n\nTeam Envision Chess Academy",
    "variables": [
      { "position": 1, "key": "player_name", "sample": "Soham" },
      { "position": 2, "key": "tournament_title", "sample": "7th ECA Invitational Chess Championship (Open)" },
      { "position": 3, "key": "date_and_venue", "sample": "Sunday, 13 December 2026 - Haridevpur Branch - Reporting 11:00 AM" },
      { "position": 4, "key": "registration_number", "sample": "#12" },
      { "position": 5, "key": "group_link", "sample": "https://chat.whatsapp.com/AbCdEf123456" }
    ]
  },
  {
    "name": WHATSAPP_OTP_TEMPLATE_NAME,
    "language": "en",
    "category": "AUTHENTICATION",
    "sourceAutomation": "whatsappOtp.issueWhatsAppOtp",
    "body": "*{{1}}* is your verification code. For your security, do not share this code.",
    "variables": [
      { "position": 1, "key": "code", "sample": "482913" }
    ]
  }
] as const satisfies readonly WhatsAppTemplateDefinition[];

export const WHATSAPP_TEMPLATE_META_ALIASES: Record<string, string> = {
  class_credit_empty: "class_credit_balance_reaches_zero",
  invoice_due_admin_alert: "invoice_followup_alert",
};

export function resolveWhatsAppMetaTemplateName(name?: string) {
  const cleanName = String(name || "").trim();
  return WHATSAPP_TEMPLATE_META_ALIASES[cleanName] || cleanName;
}

export function getWhatsAppTemplateDefinition(name?: string) {
  const cleanName = String(name || "").trim();
  return WHATSAPP_TEMPLATE_DEFINITIONS.find((template) => template.name === cleanName) || null;
}

export function templateSampleValues(name?: string) {
  return (getWhatsAppTemplateDefinition(name)?.variables || [])
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((variable) => variable.sample)
    .filter(Boolean);
}

export function renderWhatsAppTemplatePreview(name?: string, values: unknown[] = []) {
  const template = getWhatsAppTemplateDefinition(name);
  const body = template?.body || String(name || "WhatsApp template").replace(/_/g, " ");
  return body.replace(/\{\{\s*(\d+)\s*\}\}/g, (_match, index) => {
    const value = values[Number(index) - 1];
    return value === undefined || value === null || value === "" ? `{{${index}}}` : String(value);
  });
}


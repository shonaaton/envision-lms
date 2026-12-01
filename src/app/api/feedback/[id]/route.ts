import { NextResponse } from "next/server";

import { requireFeedbackViewer } from "@/lib/feedback/feedbackAccess";
import { feedbackErrorResponse } from "@/lib/feedback/feedbackHttp";
import { feedbackActionSchema } from "@/lib/feedback/feedbackRules";
import { applyFeedbackAction } from "@/lib/feedback/feedbackService";
import { recordStaffActivity, subjectOf } from "@/lib/staffActivity";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const viewer = await requireFeedbackViewer();
  if (!viewer || viewer.role === "student") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const input = feedbackActionSchema.parse(await req.json().catch(() => ({})));
    const feedback: any = await applyFeedbackAction(params.id, input, viewer);
    if (input.action !== "save_draft") {
      const verb: Record<string, string> = { submit: "Submitted", skip: "Skipped", approve: "Approved", request_changes: "Sent back for changes", resend: "Resent", reopen: "Reopened" };
      const who = subjectOf(feedback);
      await recordStaffActivity({
        actorId: (viewer as any).id,
        type: `feedback.${input.action}`,
        label: `${verb[input.action] || "Updated"} monthly feedback${who ? ` for ${who}` : ""}`,
        targetUserId: feedback?.student?._id || feedback?.student,
        entityType: "MonthlyFeedback",
        entityId: params.id,
        metadata: { status: feedback?.status },
      });
    }
    return NextResponse.json({ feedback });
  } catch (error) {
    return feedbackErrorResponse(error);
  }
}

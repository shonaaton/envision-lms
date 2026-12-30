/**
 * `notifiedKinds` on a scheduled class records which reminders (and the
 * "coach hasn't joined" alert) already went out, so each is sent once. They
 * were sent for one date and time: a class that moves needs its own set for the
 * new slot, or nobody is reminded about it (PIC-99106, 2026-12).
 *
 * Take the snapshot before moving anything, then call the returned function
 * before saving. Only classes whose start really changed are cleared, so an
 * edit that keeps the time does not send the same reminder twice.
 */
export function trackMovedSessions(sessions: any[] | null | undefined) {
  const before = new Map<string, number>();
  (sessions || []).forEach((session: any) => {
    if (session?._id) before.set(String(session._id), startOf(session));
  });
  return function clearRemindersOfMovedSessions(current: any[] | null | undefined) {
    (current || []).forEach((session: any) => {
      const previous = before.get(String(session?._id || ""));
      if (previous === undefined || previous === startOf(session)) return;
      if (session.notifiedKinds?.length) session.notifiedKinds = [];
    });
  };
}

function startOf(session: any) {
  return new Date(session?.scheduledFor || 0).getTime();
}

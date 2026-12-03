import { Classroom } from "@/models/Classroom";

/**
 * Read only some of each classroom's classes.
 *
 * A classroom keeps every class it ever had in `generatedSessions`, so pages
 * that list "all classrooms" were pulling the academy's whole teaching history
 * to show a day, a range or a report period: the admin dashboard took ~6 s,
 * the attendance summary ~6 s and the classroom report ~16 s on prod
 * (2026-12-03). The caller loads the classrooms with `-generatedSessions` and
 * this puts back only the classes `cond` keeps, cut inside the database.
 *
 * Read-only. Nothing here changes a classroom.
 *
 * - `cond` is an aggregation expression over the class as `$$s`; the helpers
 *   below build the common ones.
 * - `sessionCoachIds` (always set): every coach who held a class here on ANY
 *   date, in the order of the classes, by effectiveSessionCoachId's rule
 *   (conductedBy, then substituteCoach, then assignedCoach, then the
 *   classroom's coach/instructor). Pages that group classrooms by coach use
 *   this instead of walking every class.
 * - A classroom whose classes were all left out loses `classDate` as well
 *   and gets `sessionsLeftOut: true`: the flatteners read an empty class list
 *   plus a classDate (or startDate) as "one single class on that date" and
 *   would invent a row.
 * - `populate` takes the usual populate options for the classes that remain.
 */
export async function attachClassroomSessions(
  classrooms: any[],
  cond: Record<string, unknown>,
  populate: Array<{ path: string; select: string }> = [],
) {
  if (!classrooms.length) return;
  const sessions = { $ifNull: ["$generatedSessions", []] };
  const rows: any[] = await Classroom.aggregate([
    { $match: { _id: { $in: classrooms.map((classroom: any) => classroom._id) } } },
    {
      $project: {
        sessionCount: { $size: sessions },
        sessionCoachIds: {
          $reduce: {
            input: {
              $map: {
                input: sessions,
                as: "s",
                in: { $ifNull: ["$$s.conductedBy", "$$s.substituteCoach", "$$s.assignedCoach", "$coach", "$instructor"] },
              },
            },
            initialValue: [],
            in: { $cond: [{ $in: ["$$this", "$$value"] }, "$$value", { $concatArrays: ["$$value", ["$$this"]] }] },
          },
        },
        generatedSessions: { $filter: { input: sessions, as: "s", cond } },
      },
    },
    { $unset: "generatedSessions.summary" },
  ]);
  const byId = new Map(rows.map((row) => [String(row._id), row]));
  for (const classroom of classrooms) {
    const row = byId.get(String(classroom._id));
    classroom.generatedSessions = row?.generatedSessions || [];
    classroom.sessionCoachIds = (row?.sessionCoachIds || []).filter(Boolean).map(String);
    if (row?.sessionCount && !classroom.generatedSessions.length) {
      delete classroom.classDate;
      classroom.sessionsLeftOut = true;
    }
  }
  if (populate.length) await Classroom.populate(classrooms, populate);
}

const between = (value: unknown, lo: Date, hi: Date) => ({ $and: [{ $gte: [value, lo] }, { $lte: [value, hi] }] });

/** A class whose date, start or end falls inside any of `windows`. */
export function sessionInWindows(windows: Array<[Date, Date]>) {
  return {
    $or: windows.flatMap(([lo, hi]) => [
      between("$$s.scheduledFor", lo, hi),
      between("$$s.actualStartedAt", lo, hi),
      between("$$s.actualEndedAt", lo, hi),
    ]),
  };
}

/**
 * Exactly teachingStats' overlapsRange(actualStartedAt || scheduledFor,
 * actualEndedAt || scheduledFor, range).
 */
export function sessionOverlapsRange(from: Date, to: Date) {
  return {
    $and: [
      { $gte: [{ $ifNull: ["$$s.actualEndedAt", "$$s.scheduledFor"] }, from] },
      { $lte: [{ $ifNull: ["$$s.actualStartedAt", "$$s.scheduledFor"] }, to] },
    ],
  };
}

/** Exactly the reports' inRange(actualStartedAt || scheduledFor, range), either end optional. */
export function sessionStartInRange(from?: Date, to?: Date) {
  const start = { $ifNull: ["$$s.actualStartedAt", "$$s.scheduledFor"] };
  return {
    $and: [
      ...(from ? [{ $gte: [start, from] }] : []),
      ...(to ? [{ $lte: [start, to] }] : []),
      // inRange is false for a class with neither date.
      { $ne: [{ $ifNull: [start, null] }, null] },
    ],
  };
}

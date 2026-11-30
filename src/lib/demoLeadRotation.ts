/**
 * Who the free demo form's leads are shared between, and in what order.
 *
 * By default it is every active account on the Sales access role, so a new
 * salesperson joins the turn-taking as soon as they are given the role, and one
 * who is deactivated or moved off it drops out. They take turns in the order the
 * accounts were created (oldest first), which keeps the order stable between leads.
 *
 * `DEMO_LEAD_ROTATION="mohammed,sayandeb"` pins a fixed list instead: first
 * names matched against staff accounts, or email addresses when a first name is
 * not enough to tell two accounts apart. Lead 1 goes to the first entry, lead 2
 * to the second, and so on round again.
 *
 * Pure, so the turn-taking can be tested without a database. The counter and
 * the staff lookup are in demoLeadCrm.ts.
 */

export type RotationCandidate = { userId: string; name: string; email: string; isSales: boolean };

/** The pinned list from DEMO_LEAD_ROTATION, or [] when it is not set (rotate between all salespeople). */
export function demoLeadRotationNames(raw = process.env.DEMO_LEAD_ROTATION) {
  return String(raw || "")
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
}

function words(value: string) {
  return String(value || "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

/** The one account a rotation entry means, or null when it matches nobody or cannot choose. */
function accountFor(entry: string, candidates: RotationCandidate[]) {
  const matched = entry.includes("@")
    ? candidates.filter((candidate) => candidate.email.toLowerCase() === entry)
    : candidates.filter((candidate) => words(candidate.name).includes(entry));
  if (matched.length === 1) return matched[0];
  // "Mohammed" on the sales role is the salesperson; another Mohammed on staff is not.
  const sales = matched.filter((candidate) => candidate.isSales);
  return sales.length === 1 ? sales[0] : null;
}

/**
 * The rotation as accounts, in order. With no pinned names it is every sales
 * account, in the order given (callers pass them oldest first). With pinned
 * names, entries that resolve to nobody are dropped, so the rest still take turns.
 */
export function resolveDemoLeadRotation(names: string[], candidates: RotationCandidate[]) {
  if (!names.length) {
    const seenSales = new Set<string>();
    return candidates.filter((candidate) => {
      if (!candidate.isSales || seenSales.has(candidate.userId)) return false;
      seenSales.add(candidate.userId);
      return true;
    });
  }
  const seen = new Set<string>();
  return names
    .map((name) => accountFor(name, candidates))
    .filter((candidate): candidate is RotationCandidate => {
      if (!candidate || seen.has(candidate.userId)) return false;
      seen.add(candidate.userId);
      return true;
    });
}

/**
 * The rotation minus anyone on approved leave today, so their turns go to the
 * salespeople who are in. If everybody is on leave the lead still has to land
 * with someone, so the whole rotation is kept rather than leaving it unassigned.
 */
export function withoutStaffOnLeave<T extends { userId: string }>(rotation: T[], onLeave: Set<string>): T[] {
  const available = rotation.filter((candidate) => !onLeave.has(candidate.userId));
  return available.length ? available : rotation;
}

/** `turn` counts from 1: the first lead ever is turn 1 and goes to the first name. */
export function demoLeadOwnerForTurn<T>(turn: number, rotation: T[]): T | null {
  if (!rotation.length) return null;
  return rotation[(((turn - 1) % rotation.length) + rotation.length) % rotation.length];
}

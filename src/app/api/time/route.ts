import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { resolveStudentTimeZone } from "@/lib/localTime/studentTimeZone";
import { User } from "@/models/User";

export const dynamic = "force-dynamic";

/**
 * The student's zone as their account knows it (staff-set, city, country,
 * phone code), deliberately leaving out the zone their device reported: when
 * the device is the thing that is wrong, its zone is no evidence.
 */
async function accountZone(): Promise<string | null> {
  try {
    const session = await auth();
    const user = session?.user as any;
    if (!user?.id || user.role !== "student") return null;
    await dbConnect();
    const person: any = await User.findById(user.id)
      .select("phone countryCode city state country staffTimeZone staffTimeZoneAt staffTimeZoneByName")
      .lean();
    return resolveStudentTimeZone(person)?.timeZone || null;
  } catch {
    return null;
  }
}

/**
 * The server's clock, for pages that open or close something at a set time.
 * A student's phone or tablet clock can be minutes (or hours) out; the Join
 * button and the times on screen correct for the difference (lib/serverClock.ts,
 * lib/deviceClock.ts). `now` is read last so the account lookup does not age it.
 */
export async function GET() {
  const zone = await accountZone();
  return NextResponse.json({ now: Date.now(), zone }, { headers: { "Cache-Control": "no-store" } });
}

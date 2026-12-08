import "server-only";
import { auth } from "@/lib/auth";
import { getFeaturePermissionState } from "@/lib/featureAccess";

export const CERTIFICATES_FEATURE_KEY = "certificates";
const ROLES = ["student", "instructor", "admin", "sub-admin"];

export type CertificateActor = { id: string; role: string; can: { create: boolean; share: boolean } };

/**
 * Who may open the Certificates Center (feature `certificates`, permission
 * `view`) and what else they may do. Students only ever see their own;
 * issuing and revoking is admin/sub-admin work (`create`); sending to the
 * family (`share`) is open to staff and coaches who hold it.
 */
export async function requireCertificateViewer(): Promise<CertificateActor | null> {
  const session = await auth();
  const user = session?.user as any;
  if (!user?.id || !ROLES.includes(user.role)) return null;
  const permissions = await getFeaturePermissionState(CERTIFICATES_FEATURE_KEY, user, ["view", "create", "share"]);
  if (!permissions.view) return null;
  const staff = user.role === "admin" || user.role === "sub-admin";
  return {
    id: String(user.id),
    role: String(user.role),
    can: { create: staff && permissions.create, share: (staff || user.role === "instructor") && permissions.share },
  };
}

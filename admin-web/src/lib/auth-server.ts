import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb, AdminFieldValue } from "./firebase-admin";
import type { UserRole } from "./types";

export const SESSION_COOKIE_NAME = "fc_admin_session";

export interface VerifiedAdmin {
  uid: string;
  email: string | null;
  name: string;
  role: UserRole;
}

/**
 * Verifies the Firebase session cookie (or Authorization Bearer ID token)
 * and enforces SUPER_ADMIN role authorization. Normal family members receive 403.
 */
export async function verifyAdminRequest(
  request?: Request
): Promise<{ admin: VerifiedAdmin } | { error: NextResponse }> {
  try {
    const adminAuth = getAdminAuth();
    let decoded;

    const authHeader = request?.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const idToken = authHeader.slice(7).trim();
      decoded = await adminAuth.verifyIdToken(idToken, true);
    } else {
      const cookieStore = await cookies();
      const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      if (!sessionCookie) {
        return {
          error: NextResponse.json({ error: "Unauthorized. Please sign in." }, { status: 401 }),
        };
      }
      decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    }

    if (decoded.accountStatus === "DISABLED") {
      return {
        error: NextResponse.json({ error: "Account is deactivated." }, { status: 403 }),
      };
    }

    const role = (decoded.role as UserRole | undefined) || "MEMBER";
    if (role !== "SUPER_ADMIN") {
      return {
        error: NextResponse.json(
          { error: "Forbidden. Administrator access is required." },
          { status: 403 }
        ),
      };
    }

    return {
      admin: {
        uid: decoded.uid,
        email: decoded.email ?? null,
        name: decoded.name || decoded.email || "Administrator",
        role,
      },
    };
  } catch {
    return {
      error: NextResponse.json(
        { error: "Invalid or expired session. Please sign in again." },
        { status: 401 }
      ),
    };
  }
}

export async function recordAuditLog(params: {
  actor: VerifiedAdmin;
  action: string;
  targetType: "USER" | "FAMILY" | "SOS" | "SYSTEM";
  targetId: string;
  summary: string;
}) {
  const db = getAdminDb();
  const ref = db.collection("audit_logs").doc();
  await ref.set({
    logId: ref.id,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    summary: params.summary,
    createdAt: AdminFieldValue.serverTimestamp(),
  });
}

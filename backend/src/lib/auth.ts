import { HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { db, FieldValue } from "./firebase";
import { UserRole } from "../types";

export interface CallerContext {
  uid: string;
  role: UserRole;
  familyId: string | null;
  name: string;
}

export async function requireAuthenticated(request: CallableRequest<unknown>): Promise<CallerContext> {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Authentication is required.");
  }

  const uid = request.auth.uid;
  const token = request.auth.token;
  const accountStatus = token.accountStatus as string | undefined;

  if (accountStatus === "DISABLED") {
    throw new HttpsError("permission-denied", "Your account has been deactivated by an administrator.");
  }

  const userSnap = await db.collection("users").doc(uid).get();
  if (!userSnap.exists) {
    throw new HttpsError("not-found", "User profile not found.");
  }

  const data = userSnap.data()!;
  if (data.accountStatus === "DISABLED") {
    throw new HttpsError("permission-denied", "Your account has been deactivated by an administrator.");
  }

  const role = (token.role || data.role || "MEMBER") as UserRole;
  const familyId = (token.familyId ?? data.familyId ?? null) as string | null;

  return {
    uid,
    role,
    familyId,
    name: (data.name as string) || "User",
  };
}

export async function requireSuperAdmin(request: CallableRequest<unknown>): Promise<CallerContext> {
  const ctx = await requireAuthenticated(request);
  if (ctx.role !== "SUPER_ADMIN") {
    throw new HttpsError("permission-denied", "Administrator privileges are required for this action.");
  }
  return ctx;
}

export async function writeAuditLog(params: {
  actor: CallerContext;
  action: string;
  targetType: "USER" | "FAMILY" | "SOS" | "SYSTEM";
  targetId: string;
  summary: string;
}): Promise<void> {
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
    createdAt: FieldValue.serverTimestamp(),
  });
}

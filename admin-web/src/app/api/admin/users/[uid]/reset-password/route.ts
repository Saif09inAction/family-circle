import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, recordAuditLog } from "@/lib/auth-server";
import { getAdminAuth, getAdminDb, AdminFieldValue } from "@/lib/firebase-admin";
import type { AccountStatus } from "@/lib/types";

const resetSchema = z.object({
  newPassword: z.string().min(8, "Password must be at least 8 characters.").max(128),
  requireChangeOnNextLogin: z.boolean().default(false),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ uid: string }> }
) {
  const authResult = await verifyAdminRequest(request);
  if ("error" in authResult) return authResult.error;

  const { uid } = await context.params;
  try {
    const body = await request.json();
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(" ") },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const adminAuth = getAdminAuth();
    const userRef = db.collection("users").doc(uid);
    const snap = await userRef.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const user = snap.data()!;
    await adminAuth.updateUser(uid, { password: parsed.data.newPassword });
    await adminAuth.revokeRefreshTokens(uid);

    const nextStatus: AccountStatus =
      user.accountStatus === "DISABLED"
        ? "DISABLED"
        : parsed.data.requireChangeOnNextLogin
        ? "PENDING_PASSWORD_CHANGE"
        : "ACTIVE";

    await adminAuth.setCustomUserClaims(uid, {
      role: user.role || "MEMBER",
      familyId: user.familyId ?? null,
      accountStatus: nextStatus,
      mustChangePassword: parsed.data.requireChangeOnNextLogin,
    });

    await userRef.update({
      mustChangePassword: parsed.data.requireChangeOnNextLogin,
      accountStatus: nextStatus,
      lastPasswordChangeAt: AdminFieldValue.serverTimestamp(),
      updatedAt: AdminFieldValue.serverTimestamp(),
    });

    await recordAuditLog({
      actor: authResult.admin,
      action: "USER_PASSWORD_RESET",
      targetType: "USER",
      targetId: uid,
      summary: `Reset password for ${user.name} (${user.phoneNumber})`,
    });

    // Never echo password back!
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to reset password." },
      { status: 500 }
    );
  }
}

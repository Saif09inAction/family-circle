import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, recordAuditLog } from "@/lib/auth-server";
import { getAdminAuth, getAdminDb, AdminFieldValue } from "@/lib/firebase-admin";

const statusSchema = z.object({
  accountStatus: z.enum(["ACTIVE", "DISABLED"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ uid: string }> }
) {
  const authResult = await verifyAdminRequest(request);
  if ("error" in authResult) return authResult.error;

  const { uid } = await context.params;
  try {
    const body = await request.json();
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid account status." }, { status: 400 });
    }

    if (uid === authResult.admin.uid && parsed.data.accountStatus === "DISABLED") {
      return NextResponse.json(
        { error: "You cannot deactivate your own administrator account." },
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
    await adminAuth.updateUser(uid, { disabled: parsed.data.accountStatus === "DISABLED" });
    await adminAuth.setCustomUserClaims(uid, {
      role: user.role || "MEMBER",
      familyId: user.familyId ?? null,
      accountStatus: parsed.data.accountStatus,
      mustChangePassword: Boolean(user.mustChangePassword),
    });

    if (parsed.data.accountStatus === "DISABLED") {
      await adminAuth.revokeRefreshTokens(uid);
    }

    await userRef.update({
      accountStatus: parsed.data.accountStatus,
      ...(parsed.data.accountStatus === "DISABLED"
        ? { isOnline: false, locationSharingEnabled: false }
        : {}),
      updatedAt: AdminFieldValue.serverTimestamp(),
    });

    await recordAuditLog({
      actor: authResult.admin,
      action: parsed.data.accountStatus === "DISABLED" ? "USER_DEACTIVATED" : "USER_ACTIVATED",
      targetType: "USER",
      targetId: uid,
      summary: `${parsed.data.accountStatus === "DISABLED" ? "Deactivated" : "Activated"} ${user.name}`,
    });

    return NextResponse.json({ success: true, accountStatus: parsed.data.accountStatus });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update status." },
      { status: 500 }
    );
  }
}

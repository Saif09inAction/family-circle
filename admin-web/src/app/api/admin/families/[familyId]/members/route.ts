import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, recordAuditLog } from "@/lib/auth-server";
import { getAdminAuth, getAdminDb, AdminFieldValue } from "@/lib/firebase-admin";

const memberSchema = z.object({
  uid: z.string().trim().min(1),
  action: z.enum(["ADD", "REMOVE", "PROMOTE_ADMIN", "DEMOTE_ADMIN"]),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ familyId: string }> }
) {
  const authResult = await verifyAdminRequest(request);
  if ("error" in authResult) return authResult.error;

  const { familyId } = await context.params;
  try {
    const body = await request.json();
    const parsed = memberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid member action payload." }, { status: 400 });
    }

    const { uid, action } = parsed.data;
    const db = getAdminDb();
    const adminAuth = getAdminAuth();
    const famRef = db.collection("families").doc(familyId);
    const userRef = db.collection("users").doc(uid);

    const [famSnap, userSnap] = await Promise.all([famRef.get(), userRef.get()]);
    if (!famSnap.exists) return NextResponse.json({ error: "Family group not found." }, { status: 404 });
    if (!userSnap.exists) return NextResponse.json({ error: "User not found." }, { status: 404 });

    const famData = famSnap.data()!;
    const userData = userSnap.data()!;
    const batch = db.batch();

    if (action === "ADD") {
      if (userData.familyId && userData.familyId !== familyId) {
        batch.update(db.collection("families").doc(userData.familyId as string), {
          memberIds: AdminFieldValue.arrayRemove(uid),
          adminIds: AdminFieldValue.arrayRemove(uid),
        });
      }
      batch.update(famRef, {
        memberIds: AdminFieldValue.arrayUnion(uid),
        updatedAt: AdminFieldValue.serverTimestamp(),
      });
      batch.update(userRef, {
        familyId,
        familyName: famData.familyName,
        updatedAt: AdminFieldValue.serverTimestamp(),
      });
      await adminAuth.setCustomUserClaims(uid, {
        role: userData.role || "MEMBER",
        familyId,
        accountStatus: userData.accountStatus || "ACTIVE",
        mustChangePassword: Boolean(userData.mustChangePassword),
      });
      const locSnap = await db.collection("locations").doc(uid).get();
      if (locSnap.exists) batch.update(locSnap.ref, { familyId });
    } else if (action === "REMOVE") {
      const nextRole = userData.role === "FAMILY_ADMIN" ? "MEMBER" : userData.role || "MEMBER";
      batch.update(famRef, {
        memberIds: AdminFieldValue.arrayRemove(uid),
        adminIds: AdminFieldValue.arrayRemove(uid),
        updatedAt: AdminFieldValue.serverTimestamp(),
      });
      batch.update(userRef, {
        familyId: null,
        familyName: null,
        role: nextRole,
        updatedAt: AdminFieldValue.serverTimestamp(),
      });
      await adminAuth.setCustomUserClaims(uid, {
        role: nextRole,
        familyId: null,
        accountStatus: userData.accountStatus || "ACTIVE",
        mustChangePassword: Boolean(userData.mustChangePassword),
      });
      const locSnap = await db.collection("locations").doc(uid).get();
      if (locSnap.exists) batch.update(locSnap.ref, { familyId: null });
    } else if (action === "PROMOTE_ADMIN") {
      const nextRole = userData.role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "FAMILY_ADMIN";
      batch.update(famRef, {
        memberIds: AdminFieldValue.arrayUnion(uid),
        adminIds: AdminFieldValue.arrayUnion(uid),
        updatedAt: AdminFieldValue.serverTimestamp(),
      });
      batch.update(userRef, {
        familyId,
        familyName: famData.familyName,
        role: nextRole,
        updatedAt: AdminFieldValue.serverTimestamp(),
      });
      await adminAuth.setCustomUserClaims(uid, {
        role: nextRole,
        familyId,
        accountStatus: userData.accountStatus || "ACTIVE",
        mustChangePassword: Boolean(userData.mustChangePassword),
      });
    } else if (action === "DEMOTE_ADMIN") {
      const nextRole = userData.role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "MEMBER";
      batch.update(famRef, {
        adminIds: AdminFieldValue.arrayRemove(uid),
        updatedAt: AdminFieldValue.serverTimestamp(),
      });
      batch.update(userRef, {
        role: nextRole,
        updatedAt: AdminFieldValue.serverTimestamp(),
      });
      await adminAuth.setCustomUserClaims(uid, {
        role: nextRole,
        familyId: userData.familyId ?? null,
        accountStatus: userData.accountStatus || "ACTIVE",
        mustChangePassword: Boolean(userData.mustChangePassword),
      });
    }

    await batch.commit();

    await recordAuditLog({
      actor: authResult.admin,
      action: `FAMILY_MEMBER_${action}`,
      targetType: "FAMILY",
      targetId: familyId,
      summary: `${action} ${userData.name} in "${famData.familyName}"`,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update family membership." },
      { status: 500 }
    );
  }
}

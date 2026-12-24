import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, recordAuditLog } from "@/lib/auth-server";
import { getAdminAuth, getAdminDb, AdminFieldValue } from "@/lib/firebase-admin";
import { normalizePhoneE164, phoneToAuthEmail } from "@/lib/phone";
import type { AccountStatus, UserRole } from "@/lib/types";

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phoneNumber: z.string().trim().min(8).max(20).optional(),
  familyId: z.string().trim().min(1).nullable().optional(),
  role: z.enum(["SUPER_ADMIN", "FAMILY_ADMIN", "MEMBER"]).optional(),
  phoneVisibleToFamily: z.boolean().optional(),
  profileImage: z.string().url().nullable().optional().or(z.literal("")),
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
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(" ") },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const db = getAdminDb();
    const adminAuth = getAdminAuth();
    const userRef = db.collection("users").doc(uid);
    const snap = await userRef.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const existing = snap.data()!;
    const prevFamilyId = (existing.familyId as string | null) ?? null;
    const nextFamilyId = input.familyId !== undefined ? input.familyId : prevFamilyId;
    const nextRole = (input.role ?? existing.role ?? "MEMBER") as UserRole;
    const currentStatus = (existing.accountStatus ?? "ACTIVE") as AccountStatus;

    const updates: Record<string, unknown> = {
      updatedAt: AdminFieldValue.serverTimestamp(),
    };
    const authUpdates: Parameters<typeof adminAuth.updateUser>[1] = {};

    if (input.name !== undefined) {
      updates.name = input.name;
      authUpdates.displayName = input.name;
    }

    if (input.profileImage !== undefined) {
      const img = input.profileImage && input.profileImage.length > 0 ? input.profileImage : null;
      updates.profileImage = img;
      authUpdates.photoURL = img ?? undefined;
    }

    if (input.phoneVisibleToFamily !== undefined) {
      updates.phoneVisibleToFamily = input.phoneVisibleToFamily;
    }

    if (input.phoneNumber !== undefined) {
      const normalized = normalizePhoneE164(input.phoneNumber);
      if (normalized !== existing.phoneNumber) {
        const dup = await db.collection("users").where("phoneNumber", "==", normalized).limit(1).get();
        if (!dup.empty && dup.docs[0].id !== uid) {
          return NextResponse.json(
            { error: `Phone number ${normalized} is already assigned to another account.` },
            { status: 409 }
          );
        }
        updates.phoneNumber = normalized;
        updates.userId = normalized;
        authUpdates.phoneNumber = normalized;

        if (existing.role !== "SUPER_ADMIN") {
          const newEmail = phoneToAuthEmail(normalized);
          updates.email = newEmail;
          authUpdates.email = newEmail;
        }
      }
    }

    if (nextFamilyId !== prevFamilyId) {
      let nextFamilyName: string | null = null;
      if (nextFamilyId) {
        const famSnap = await db.collection("families").doc(nextFamilyId).get();
        if (!famSnap.exists) {
          return NextResponse.json({ error: "Target family group not found." }, { status: 404 });
        }
        nextFamilyName = (famSnap.data()?.familyName as string) || null;
      }
      updates.familyId = nextFamilyId;
      updates.familyName = nextFamilyName;
    }

    if (input.role !== undefined) {
      updates.role = input.role;
    }

    if (Object.keys(authUpdates).length > 0) {
      await adminAuth.updateUser(uid, authUpdates);
    }

    await adminAuth.setCustomUserClaims(uid, {
      role: nextRole,
      familyId: nextFamilyId,
      accountStatus: currentStatus,
      mustChangePassword: Boolean(existing.mustChangePassword),
    });

    const batch = db.batch();
    batch.update(userRef, updates);

    if (prevFamilyId && prevFamilyId !== nextFamilyId) {
      batch.update(db.collection("families").doc(prevFamilyId), {
        memberIds: AdminFieldValue.arrayRemove(uid),
        adminIds: AdminFieldValue.arrayRemove(uid),
        updatedAt: AdminFieldValue.serverTimestamp(),
      });
    }

    if (nextFamilyId) {
      const famUpdate: Record<string, unknown> = {
        memberIds: AdminFieldValue.arrayUnion(uid),
        updatedAt: AdminFieldValue.serverTimestamp(),
      };
      if (nextRole === "FAMILY_ADMIN") {
        famUpdate.adminIds = AdminFieldValue.arrayUnion(uid);
      } else {
        famUpdate.adminIds = AdminFieldValue.arrayRemove(uid);
      }
      batch.update(db.collection("families").doc(nextFamilyId), famUpdate);
    }

    const locSnap = await db.collection("locations").doc(uid).get();
    if (locSnap.exists) {
      batch.update(locSnap.ref, {
        familyId: nextFamilyId,
        ...(updates.userId ? { displayUserId: updates.userId } : {}),
      });
    }

    await batch.commit();

    await recordAuditLog({
      actor: authResult.admin,
      action: "USER_UPDATED",
      targetType: "USER",
      targetId: uid,
      summary: `Updated user ${input.name || existing.name}`,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update user." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ uid: string }> }
) {
  const authResult = await verifyAdminRequest(request);
  if ("error" in authResult) return authResult.error;

  const { uid } = await context.params;
  if (uid === authResult.admin.uid) {
    return NextResponse.json(
      { error: "You cannot delete your own administrator account." },
      { status: 400 }
    );
  }

  try {
    const db = getAdminDb();
    const adminAuth = getAdminAuth();
    const userRef = db.collection("users").doc(uid);
    const snap = await userRef.get();
    const existing = snap.exists ? snap.data() : null;

    const batch = db.batch();
    if (existing?.familyId) {
      batch.update(db.collection("families").doc(existing.familyId as string), {
        memberIds: AdminFieldValue.arrayRemove(uid),
        adminIds: AdminFieldValue.arrayRemove(uid),
        updatedAt: AdminFieldValue.serverTimestamp(),
      });
    }
    batch.delete(db.collection("locations").doc(uid));
    if (snap.exists) batch.delete(userRef);
    await batch.commit();

    await adminAuth.deleteUser(uid).catch(() => undefined);

    await recordAuditLog({
      actor: authResult.admin,
      action: "USER_DELETED",
      targetType: "USER",
      targetId: uid,
      summary: `Deleted user ${existing?.name || uid} (${existing?.phoneNumber || "unknown"})`,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete user." },
      { status: 500 }
    );
  }
}

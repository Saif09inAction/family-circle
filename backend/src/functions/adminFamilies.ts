import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { auth, db, FieldValue } from "../lib/firebase";
import { requireSuperAdmin, writeAuditLog } from "../lib/auth";

const createFamilySchema = z.object({
  familyName: z.string().trim().min(2).max(80),
});

const updateFamilySchema = z.object({
  familyId: z.string().trim().min(1),
  familyName: z.string().trim().min(2).max(80),
});

const manageMemberSchema = z.object({
  familyId: z.string().trim().min(1),
  uid: z.string().trim().min(1),
  action: z.enum(["ADD", "REMOVE", "PROMOTE_ADMIN", "DEMOTE_ADMIN"]),
});

export const adminCreateFamily = onCall({ cors: true }, async (request) => {
  const actor = await requireSuperAdmin(request);
  const parsed = createFamilySchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", parsed.error.issues.map((i) => i.message).join("; "));
  }

  const ref = db.collection("families").doc();
  await ref.set({
    familyId: ref.id,
    familyName: parsed.data.familyName,
    adminIds: [],
    memberIds: [],
    messageCount: 0,
    lastMessageAt: null,
    lastActivityType: null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await writeAuditLog({
    actor,
    action: "FAMILY_CREATED",
    targetType: "FAMILY",
    targetId: ref.id,
    summary: `Created family group "${parsed.data.familyName}"`,
  });

  return { familyId: ref.id, familyName: parsed.data.familyName };
});

export const adminUpdateFamily = onCall({ cors: true }, async (request) => {
  const actor = await requireSuperAdmin(request);
  const parsed = updateFamilySchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", parsed.error.issues.map((i) => i.message).join("; "));
  }

  const { familyId, familyName } = parsed.data;
  const familyRef = db.collection("families").doc(familyId);
  const snap = await familyRef.get();
  if (!snap.exists) {
    throw new HttpsError("not-found", "Family group not found.");
  }

  await familyRef.update({
    familyName,
    updatedAt: FieldValue.serverTimestamp(),
  });

  // Update denormalized familyName on member profiles
  const memberIds: string[] = Array.isArray(snap.data()?.memberIds) ? snap.data()!.memberIds : [];
  const batch = db.batch();
  for (const uid of memberIds) {
    batch.update(db.collection("users").doc(uid), { familyName });
  }
  if (memberIds.length > 0) {
    await batch.commit();
  }

  await writeAuditLog({
    actor,
    action: "FAMILY_UPDATED",
    targetType: "FAMILY",
    targetId: familyId,
    summary: `Renamed family group to "${familyName}"`,
  });

  return { success: true, familyId, familyName };
});

export const adminManageFamilyMember = onCall({ cors: true }, async (request) => {
  const actor = await requireSuperAdmin(request);
  const parsed = manageMemberSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", parsed.error.issues.map((i) => i.message).join("; "));
  }

  const { familyId, uid, action } = parsed.data;
  const familyRef = db.collection("families").doc(familyId);
  const userRef = db.collection("users").doc(uid);

  const [famSnap, userSnap] = await Promise.all([familyRef.get(), userRef.get()]);
  if (!famSnap.exists) throw new HttpsError("not-found", "Family group not found.");
  if (!userSnap.exists) throw new HttpsError("not-found", "User not found.");

  const familyData = famSnap.data()!;
  const userData = userSnap.data()!;
  const batch = db.batch();

  if (action === "ADD") {
    // Remove from previous family if moving
    if (userData.familyId && userData.familyId !== familyId) {
      batch.update(db.collection("families").doc(userData.familyId as string), {
        memberIds: FieldValue.arrayRemove(uid),
        adminIds: FieldValue.arrayRemove(uid),
      });
    }
    batch.update(familyRef, {
      memberIds: FieldValue.arrayUnion(uid),
      updatedAt: FieldValue.serverTimestamp(),
    });
    batch.update(userRef, {
      familyId,
      familyName: familyData.familyName,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await auth.setCustomUserClaims(uid, {
      role: userData.role || "MEMBER",
      familyId,
      accountStatus: userData.accountStatus || "ACTIVE",
      mustChangePassword: Boolean(userData.mustChangePassword),
    });
    const locSnap = await db.collection("locations").doc(uid).get();
    if (locSnap.exists) {
      batch.update(locSnap.ref, { familyId });
    }
  } else if (action === "REMOVE") {
    batch.update(familyRef, {
      memberIds: FieldValue.arrayRemove(uid),
      adminIds: FieldValue.arrayRemove(uid),
      updatedAt: FieldValue.serverTimestamp(),
    });
    batch.update(userRef, {
      familyId: null,
      familyName: null,
      ...(userData.role === "FAMILY_ADMIN" ? { role: "MEMBER" } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });
    await auth.setCustomUserClaims(uid, {
      role: userData.role === "FAMILY_ADMIN" ? "MEMBER" : userData.role || "MEMBER",
      familyId: null,
      accountStatus: userData.accountStatus || "ACTIVE",
      mustChangePassword: Boolean(userData.mustChangePassword),
    });
    const locSnap = await db.collection("locations").doc(uid).get();
    if (locSnap.exists) {
      batch.update(locSnap.ref, { familyId: null });
    }
  } else if (action === "PROMOTE_ADMIN") {
    batch.update(familyRef, {
      memberIds: FieldValue.arrayUnion(uid),
      adminIds: FieldValue.arrayUnion(uid),
      updatedAt: FieldValue.serverTimestamp(),
    });
    const nextRole = userData.role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "FAMILY_ADMIN";
    batch.update(userRef, {
      familyId,
      familyName: familyData.familyName,
      role: nextRole,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await auth.setCustomUserClaims(uid, {
      role: nextRole,
      familyId,
      accountStatus: userData.accountStatus || "ACTIVE",
      mustChangePassword: Boolean(userData.mustChangePassword),
    });
  } else if (action === "DEMOTE_ADMIN") {
    batch.update(familyRef, {
      adminIds: FieldValue.arrayRemove(uid),
      updatedAt: FieldValue.serverTimestamp(),
    });
    const nextRole = userData.role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "MEMBER";
    batch.update(userRef, {
      role: nextRole,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await auth.setCustomUserClaims(uid, {
      role: nextRole,
      familyId: userData.familyId ?? null,
      accountStatus: userData.accountStatus || "ACTIVE",
      mustChangePassword: Boolean(userData.mustChangePassword),
    });
  }

  await batch.commit();

  await writeAuditLog({
    actor,
    action: `FAMILY_MEMBER_${action}`,
    targetType: "FAMILY",
    targetId: familyId,
    summary: `${action} user ${userData.name} (${userData.phoneNumber}) in "${familyData.familyName}"`,
  });

  return { success: true };
});

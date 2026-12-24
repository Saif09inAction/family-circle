import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { auth, db, FieldValue } from "../lib/firebase";
import { normalizePhoneE164, phoneToAuthEmail } from "../lib/phone";
import { requireSuperAdmin, writeAuditLog } from "../lib/auth";
import { AccountStatus, UserRole } from "../types";

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phoneNumber: z.string().trim().min(8).max(20),
  password: z.string().min(8).max(128),
  familyId: z.string().trim().min(1).nullable().optional(),
  role: z.enum(["SUPER_ADMIN", "FAMILY_ADMIN", "MEMBER"]).default("MEMBER"),
  accountStatus: z.enum(["ACTIVE", "DISABLED", "PENDING_PASSWORD_CHANGE"]).default("ACTIVE"),
  mustChangePassword: z.boolean().default(false),
  profileImage: z.string().url().nullable().optional(),
  email: z.string().email().optional(), // Only used when creating a SUPER_ADMIN
});

const updateUserSchema = z.object({
  uid: z.string().trim().min(1),
  name: z.string().trim().min(2).max(100).optional(),
  phoneNumber: z.string().trim().min(8).max(20).optional(),
  familyId: z.string().trim().min(1).nullable().optional(),
  role: z.enum(["SUPER_ADMIN", "FAMILY_ADMIN", "MEMBER"]).optional(),
  accountStatus: z.enum(["ACTIVE", "DISABLED", "PENDING_PASSWORD_CHANGE"]).optional(),
  profileImage: z.string().url().nullable().optional(),
  phoneVisibleToFamily: z.boolean().optional(),
});

const resetPasswordSchema = z.object({
  uid: z.string().trim().min(1),
  newPassword: z.string().min(8).max(128),
  requireChangeOnNextLogin: z.boolean().default(true),
});

const toggleStatusSchema = z.object({
  uid: z.string().trim().min(1),
  accountStatus: z.enum(["ACTIVE", "DISABLED"]),
});

const deleteUserSchema = z.object({
  uid: z.string().trim().min(1),
});

export const adminCreateUser = onCall({ cors: true }, async (request) => {
  const actor = await requireSuperAdmin(request);
  const parsed = createUserSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", parsed.error.issues.map((i) => i.message).join("; "));
  }

  const input = parsed.data;
  let normalizedPhone: string;
  try {
    normalizedPhone = normalizePhoneE164(input.phoneNumber);
  } catch (err) {
    throw new HttpsError("invalid-argument", err instanceof Error ? err.message : "Invalid phone number");
  }

  // Ensure phone number uniqueness in Firestore
  const existingPhone = await db
    .collection("users")
    .where("phoneNumber", "==", normalizedPhone)
    .limit(1)
    .get();
  if (!existingPhone.empty) {
    throw new HttpsError("already-exists", `A user with phone number ${normalizedPhone} already exists.`);
  }

  // Verify family exists if specified
  let familyName: string | null = null;
  if (input.familyId) {
    const familySnap = await db.collection("families").doc(input.familyId).get();
    if (!familySnap.exists) {
      throw new HttpsError("not-found", "Selected family group does not exist.");
    }
    familyName = (familySnap.data()?.familyName as string) || null;
  }

  const authEmail =
    input.role === "SUPER_ADMIN" && input.email ? input.email.trim().toLowerCase() : phoneToAuthEmail(normalizedPhone);

  // Create Firebase Auth account — password is NEVER written to Firestore
  let userRecord;
  try {
    userRecord = await auth.createUser({
      email: authEmail,
      password: input.password,
      displayName: input.name,
      phoneNumber: normalizedPhone,
      photoURL: input.profileImage ?? undefined,
      disabled: input.accountStatus === "DISABLED",
    });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "auth/email-already-exists" || code === "auth/phone-number-already-exists") {
      throw new HttpsError("already-exists", "An account with this phone number or email already exists.");
    }
    throw new HttpsError("internal", err instanceof Error ? err.message : "Failed to create auth account.");
  }

  const uid = userRecord.uid;
  const effectiveStatus: AccountStatus =
    input.accountStatus === "DISABLED"
      ? "DISABLED"
      : input.mustChangePassword
      ? "PENDING_PASSWORD_CHANGE"
      : "ACTIVE";

  // Assign custom claims for RBAC & Firestore Security Rules
  await auth.setCustomUserClaims(uid, {
    role: input.role,
    familyId: input.familyId ?? null,
    accountStatus: effectiveStatus,
    mustChangePassword: input.mustChangePassword,
  });

  const batch = db.batch();
  const userRef = db.collection("users").doc(uid);

  batch.set(userRef, {
    uid,
    userId: normalizedPhone,
    name: input.name,
    phoneNumber: normalizedPhone,
    email: authEmail,
    profileImage: input.profileImage ?? null,
    familyId: input.familyId ?? null,
    familyName,
    role: input.role,
    accountStatus: effectiveStatus,
    mustChangePassword: input.mustChangePassword,
    locationSharingEnabled: true,
    phoneVisibleToFamily: true,
    isOnline: false,
    fcmTokens: [],
    permissionStatus: {
      foregroundLocation: false,
      backgroundLocation: false,
      preciseLocation: false,
      notifications: false,
      camera: false,
      microphone: false,
      photosMedia: false,
      batteryOptimizationIgnored: false,
      updatedAt: null,
    },
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    lastSeen: null,
    lastPasswordChangeAt: null,
  });

  // Add user to family memberIds (and adminIds if FAMILY_ADMIN)
  if (input.familyId) {
    const familyRef = db.collection("families").doc(input.familyId);
    const updates: Record<string, unknown> = {
      memberIds: FieldValue.arrayUnion(uid),
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (input.role === "FAMILY_ADMIN") {
      updates.adminIds = FieldValue.arrayUnion(uid);
    }
    batch.update(familyRef, updates);
  }

  await batch.commit();

  await writeAuditLog({
    actor,
    action: "USER_CREATED",
    targetType: "USER",
    targetId: uid,
    summary: `Created ${input.role} account for ${input.name} (${normalizedPhone})`,
  });

  // Never return the password!
  return {
    uid,
    userId: normalizedPhone,
    name: input.name,
    phoneNumber: normalizedPhone,
    familyId: input.familyId ?? null,
    familyName,
    role: input.role,
    accountStatus: effectiveStatus,
    mustChangePassword: input.mustChangePassword,
  };
});

export const adminUpdateUser = onCall({ cors: true }, async (request) => {
  const actor = await requireSuperAdmin(request);
  const parsed = updateUserSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", parsed.error.issues.map((i) => i.message).join("; "));
  }

  const input = parsed.data;
  const userRef = db.collection("users").doc(input.uid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    throw new HttpsError("not-found", "User not found.");
  }

  const existing = userSnap.data()!;
  const prevFamilyId = (existing.familyId as string | null) ?? null;
  const nextFamilyId = input.familyId !== undefined ? input.familyId : prevFamilyId;
  const nextRole = (input.role ?? existing.role) as UserRole;
  const nextStatus = (input.accountStatus ?? existing.accountStatus) as AccountStatus;

  const firestoreUpdates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
  };
  const authUpdates: Parameters<typeof auth.updateUser>[1] = {};

  if (input.name !== undefined) {
    firestoreUpdates.name = input.name;
    authUpdates.displayName = input.name;
  }

  if (input.profileImage !== undefined) {
    firestoreUpdates.profileImage = input.profileImage;
    authUpdates.photoURL = input.profileImage ?? undefined;
  }

  if (input.phoneVisibleToFamily !== undefined) {
    firestoreUpdates.phoneVisibleToFamily = input.phoneVisibleToFamily;
  }

  if (input.phoneNumber !== undefined) {
    let normalizedPhone: string;
    try {
      normalizedPhone = normalizePhoneE164(input.phoneNumber);
    } catch (err) {
      throw new HttpsError("invalid-argument", err instanceof Error ? err.message : "Invalid phone number");
    }

    if (normalizedPhone !== existing.phoneNumber) {
      const dup = await db
        .collection("users")
        .where("phoneNumber", "==", normalizedPhone)
        .limit(1)
        .get();
      if (!dup.empty && dup.docs[0].id !== input.uid) {
        throw new HttpsError("already-exists", `Phone number ${normalizedPhone} is already registered.`);
      }
      firestoreUpdates.phoneNumber = normalizedPhone;
      firestoreUpdates.userId = normalizedPhone;
      authUpdates.phoneNumber = normalizedPhone;

      if (existing.role !== "SUPER_ADMIN") {
        const newAuthEmail = phoneToAuthEmail(normalizedPhone);
        firestoreUpdates.email = newAuthEmail;
        authUpdates.email = newAuthEmail;
      }
    }
  }

  let nextFamilyName: string | null = (existing.familyName as string | null) ?? null;
  if (nextFamilyId !== prevFamilyId) {
    if (nextFamilyId) {
      const famSnap = await db.collection("families").doc(nextFamilyId).get();
      if (!famSnap.exists) {
        throw new HttpsError("not-found", "Target family group does not exist.");
      }
      nextFamilyName = (famSnap.data()?.familyName as string) || null;
    } else {
      nextFamilyName = null;
    }
    firestoreUpdates.familyId = nextFamilyId;
    firestoreUpdates.familyName = nextFamilyName;
  }

  if (input.role !== undefined) {
    firestoreUpdates.role = input.role;
  }

  if (input.accountStatus !== undefined) {
    firestoreUpdates.accountStatus = input.accountStatus;
    authUpdates.disabled = input.accountStatus === "DISABLED";
  }

  if (Object.keys(authUpdates).length > 0) {
    await auth.updateUser(input.uid, authUpdates);
  }

  await auth.setCustomUserClaims(input.uid, {
    role: nextRole,
    familyId: nextFamilyId,
    accountStatus: nextStatus,
    mustChangePassword: Boolean(existing.mustChangePassword),
  });

  const batch = db.batch();
  batch.update(userRef, firestoreUpdates);

  if (prevFamilyId && prevFamilyId !== nextFamilyId) {
    batch.update(db.collection("families").doc(prevFamilyId), {
      memberIds: FieldValue.arrayRemove(input.uid),
      adminIds: FieldValue.arrayRemove(input.uid),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
  if (nextFamilyId) {
    const famUpdate: Record<string, unknown> = {
      memberIds: FieldValue.arrayUnion(input.uid),
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (nextRole === "FAMILY_ADMIN") {
      famUpdate.adminIds = FieldValue.arrayUnion(input.uid);
    } else {
      famUpdate.adminIds = FieldValue.arrayRemove(input.uid);
    }
    batch.update(db.collection("families").doc(nextFamilyId), famUpdate);
  }

  // Keep locations doc familyId in sync
  const locRef = db.collection("locations").doc(input.uid);
  const locSnap = await locRef.get();
  if (locSnap.exists) {
    batch.update(locRef, {
      familyId: nextFamilyId,
      ...(firestoreUpdates.userId ? { displayUserId: firestoreUpdates.userId } : {}),
    });
  }

  await batch.commit();

  if (nextStatus === "DISABLED") {
    await auth.revokeRefreshTokens(input.uid);
  }

  await writeAuditLog({
    actor,
    action: "USER_UPDATED",
    targetType: "USER",
    targetId: input.uid,
    summary: `Updated account details for ${input.name || existing.name}`,
  });

  return { success: true, uid: input.uid };
});

export const adminResetUserPassword = onCall({ cors: true }, async (request) => {
  const actor = await requireSuperAdmin(request);
  const parsed = resetPasswordSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", parsed.error.issues.map((i) => i.message).join("; "));
  }

  const { uid, newPassword, requireChangeOnNextLogin } = parsed.data;
  const userRef = db.collection("users").doc(uid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    throw new HttpsError("not-found", "User not found.");
  }

  const user = userSnap.data()!;
  await auth.updateUser(uid, { password: newPassword });
  await auth.revokeRefreshTokens(uid);

  const nextStatus: AccountStatus =
    user.accountStatus === "DISABLED"
      ? "DISABLED"
      : requireChangeOnNextLogin
      ? "PENDING_PASSWORD_CHANGE"
      : "ACTIVE";

  await auth.setCustomUserClaims(uid, {
    role: user.role || "MEMBER",
    familyId: user.familyId ?? null,
    accountStatus: nextStatus,
    mustChangePassword: requireChangeOnNextLogin,
  });

  await userRef.update({
    mustChangePassword: requireChangeOnNextLogin,
    accountStatus: nextStatus,
    lastPasswordChangeAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await writeAuditLog({
    actor,
    action: "USER_PASSWORD_RESET",
    targetType: "USER",
    targetId: uid,
    summary: `Reset password for ${user.name} (${user.phoneNumber})`,
  });

  return { success: true, uid };
});

export const adminToggleUserStatus = onCall({ cors: true }, async (request) => {
  const actor = await requireSuperAdmin(request);
  const parsed = toggleStatusSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", parsed.error.issues.map((i) => i.message).join("; "));
  }

  const { uid, accountStatus } = parsed.data;
  if (uid === actor.uid && accountStatus === "DISABLED") {
    throw new HttpsError("failed-precondition", "You cannot deactivate your own admin account.");
  }

  const userRef = db.collection("users").doc(uid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    throw new HttpsError("not-found", "User not found.");
  }

  const user = userSnap.data()!;
  await auth.updateUser(uid, { disabled: accountStatus === "DISABLED" });
  await auth.setCustomUserClaims(uid, {
    role: user.role || "MEMBER",
    familyId: user.familyId ?? null,
    accountStatus,
    mustChangePassword: Boolean(user.mustChangePassword),
  });

  if (accountStatus === "DISABLED") {
    await auth.revokeRefreshTokens(uid);
  }

  await userRef.update({
    accountStatus,
    ...(accountStatus === "DISABLED" ? { isOnline: false, locationSharingEnabled: false } : {}),
    updatedAt: FieldValue.serverTimestamp(),
  });

  await writeAuditLog({
    actor,
    action: accountStatus === "DISABLED" ? "USER_DEACTIVATED" : "USER_ACTIVATED",
    targetType: "USER",
    targetId: uid,
    summary: `${accountStatus === "DISABLED" ? "Deactivated" : "Activated"} account for ${user.name}`,
  });

  return { success: true, uid, accountStatus };
});

export const adminDeleteUser = onCall({ cors: true }, async (request) => {
  const actor = await requireSuperAdmin(request);
  const parsed = deleteUserSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", "Valid user UID is required.");
  }

  const { uid } = parsed.data;
  if (uid === actor.uid) {
    throw new HttpsError("failed-precondition", "You cannot delete your own admin account.");
  }

  const userRef = db.collection("users").doc(uid);
  const userSnap = await userRef.get();
  const existing = userSnap.exists ? userSnap.data() : null;

  const batch = db.batch();
  if (existing?.familyId) {
    batch.update(db.collection("families").doc(existing.familyId as string), {
      memberIds: FieldValue.arrayRemove(uid),
      adminIds: FieldValue.arrayRemove(uid),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
  batch.delete(db.collection("locations").doc(uid));
  if (userSnap.exists) {
    batch.delete(userRef);
  }
  await batch.commit();

  await auth.deleteUser(uid).catch(() => undefined);

  await writeAuditLog({
    actor,
    action: "USER_DELETED",
    targetType: "USER",
    targetId: uid,
    summary: `Deleted user account ${existing?.name || uid} (${existing?.phoneNumber || "unknown"})`,
  });

  return { success: true, uid };
});

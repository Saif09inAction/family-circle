import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { auth, db, FieldValue } from "../lib/firebase";
import { requireAuthenticated } from "../lib/auth";
import { normalizePhoneE164 } from "../lib/phone";
import { getSuperAdminIds, sendNotifications } from "../lib/notifications";

/**
 * Called by Android client immediately after the user updates their initial password
 * via Firebase Auth client SDK. Clears mustChangePassword claim and updates status.
 */
export const completePasswordChange = onCall({ cors: true }, async (request) => {
  const actor = await requireAuthenticated(request);
  const userRef = db.collection("users").doc(actor.uid);
  const snap = await userRef.get();
  if (!snap.exists) {
    throw new HttpsError("not-found", "User profile not found.");
  }

  const data = snap.data()!;
  await auth.setCustomUserClaims(actor.uid, {
    role: data.role || "MEMBER",
    familyId: data.familyId ?? null,
    accountStatus: "ACTIVE",
    mustChangePassword: false,
  });

  await userRef.update({
    mustChangePassword: false,
    accountStatus: "ACTIVE",
    lastPasswordChangeAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return { success: true };
});

const resetRequestSchema = z.object({
  phoneNumber: z.string().trim().min(8).max(20),
});

/**
 * Allows an unauthenticated user on the Android login screen to request a password reset
 * from the system administrator. Returns a generic success response to prevent user enumeration.
 */
export const requestPasswordReset = onCall({ cors: true }, async (request) => {
  const parsed = resetRequestSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", "Please enter a valid phone number in E.164 format.");
  }

  let normalizedPhone: string;
  try {
    normalizedPhone = normalizePhoneE164(parsed.data.phoneNumber);
  } catch {
    throw new HttpsError("invalid-argument", "Please include country code (e.g. +919876543210).");
  }

  // Look up user silently (never reveal whether account exists)
  const snap = await db
    .collection("users")
    .where("phoneNumber", "==", normalizedPhone)
    .limit(1)
    .get();

  if (!snap.empty) {
    const userDoc = snap.docs[0];
    const userData = userDoc.data();
    const adminIds = await getSuperAdminIds();

    if (adminIds.length > 0) {
      await sendNotifications({
        recipientIds: adminIds,
        title: "Password Reset Request",
        body: `${userData.name} (${normalizedPhone}) requested a password reset.`,
        type: "PASSWORD_RESET_REQUEST",
        data: {
          targetUid: userDoc.id,
          phoneNumber: normalizedPhone,
        },
        highPriority: false,
      });
    }

    await db.collection("audit_logs").add({
      actorUid: userDoc.id,
      actorName: userData.name || "User",
      actorRole: userData.role || "MEMBER",
      action: "PASSWORD_RESET_REQUESTED",
      targetType: "USER",
      targetId: userDoc.id,
      summary: `Password reset requested by ${normalizedPhone}`,
      createdAt: FieldValue.serverTimestamp(),
    });
  }

  return {
    success: true,
    message:
      "If an account exists for this phone number, your administrator has been notified to reset your password.",
  };
});

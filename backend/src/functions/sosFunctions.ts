import { onDocumentCreated, onDocumentUpdated } from "firebase-functions/v2/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { db, FieldValue } from "../lib/firebase";
import { requireSuperAdmin, writeAuditLog } from "../lib/auth";
import { getSuperAdminIds, sendNotifications } from "../lib/notifications";

/**
 * Triggers high-priority push notifications to all family members AND Super Admins
 * whenever a new SOS emergency alert is created.
 */
export const onSosAlertCreated = onDocumentCreated("sos_alerts/{alertId}", async (event) => {
  const snap = event.data;
  if (!snap) return;

  const alert = snap.data();
  const alertId = event.params.alertId;
  const senderId = alert.senderId as string;
  const familyId = alert.familyId as string;
  const senderName = (alert.senderName as string) || "Family Member";
  const message = (alert.message as string) || "Emergency SOS triggered!";

  const recipients = new Set<string>();

  if (familyId) {
    const familySnap = await db.collection("families").doc(familyId).get();
    if (familySnap.exists) {
      const memberIds: string[] = Array.isArray(familySnap.data()?.memberIds)
        ? familySnap.data()!.memberIds
        : [];
      for (const id of memberIds) {
        if (id !== senderId) recipients.add(id);
      }
    }
  }

  const adminIds = await getSuperAdminIds();
  for (const id of adminIds) {
    if (id !== senderId) recipients.add(id);
  }

  await sendNotifications({
    recipientIds: Array.from(recipients),
    title: `SOS ALERT: ${senderName}`,
    body: message,
    type: "SOS_ALERT",
    data: {
      alertId,
      senderId,
      familyId: familyId || "",
      latitude: String(alert.latitude ?? 0),
      longitude: String(alert.longitude ?? 0),
    },
    highPriority: true,
  });
});

/**
 * Notifies family members & admins when an SOS alert is resolved or cancelled.
 */
export const onSosAlertUpdated = onDocumentUpdated("sos_alerts/{alertId}", async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after) return;

  if (before.status === "ACTIVE" && (after.status === "RESOLVED" || after.status === "CANCELLED")) {
    const alertId = event.params.alertId;
    const familyId = after.familyId as string;
    const senderName = (after.senderName as string) || "Family Member";

    const recipients = new Set<string>();
    if (familyId) {
      const familySnap = await db.collection("families").doc(familyId).get();
      const memberIds: string[] = Array.isArray(familySnap.data()?.memberIds)
        ? familySnap.data()!.memberIds
        : [];
      memberIds.forEach((id) => recipients.add(id));
    }

    const adminIds = await getSuperAdminIds();
    adminIds.forEach((id) => recipients.add(id));

    await sendNotifications({
      recipientIds: Array.from(recipients),
      title: `SOS ${after.status === "RESOLVED" ? "Resolved" : "Cancelled"}`,
      body: `${senderName}'s emergency alert has been marked as ${after.status.toLowerCase()}.`,
      type: "SOS_RESOLVED",
      data: {
        alertId,
        familyId: familyId || "",
      },
      highPriority: false,
    });
  }
});

const resolveSosSchema = z.object({
  alertId: z.string().trim().min(1),
  resolutionNote: z.string().trim().max(300).optional(),
});

export const adminResolveSosAlert = onCall({ cors: true }, async (request) => {
  const actor = await requireSuperAdmin(request);
  const parsed = resolveSosSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", "Valid alertId is required.");
  }

  const { alertId, resolutionNote } = parsed.data;
  const alertRef = db.collection("sos_alerts").doc(alertId);
  const snap = await alertRef.get();
  if (!snap.exists) {
    throw new HttpsError("not-found", "SOS alert not found.");
  }

  await alertRef.update({
    status: "RESOLVED",
    resolvedAt: FieldValue.serverTimestamp(),
    resolvedBy: actor.uid,
    resolutionNote: resolutionNote || "Resolved by administrator.",
    updatedAt: FieldValue.serverTimestamp(),
  });

  await writeAuditLog({
    actor,
    action: "SOS_RESOLVED",
    targetType: "SOS",
    targetId: alertId,
    summary: `Resolved SOS alert ${alertId} for ${snap.data()?.senderName || "member"}`,
  });

  return { success: true, alertId };
});

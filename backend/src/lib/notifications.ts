import { db, messaging, FieldValue } from "./firebase";
import { NotificationType } from "../types";

interface SendNotificationParams {
  recipientIds: string[];
  title: string;
  body: string;
  type: NotificationType;
  data?: Record<string, string>;
  highPriority?: boolean;
}

/**
 * Persists notification documents in Firestore and dispatches FCM push messages
 * to all valid registered device tokens for the target recipients.
 */
export async function sendNotifications(params: SendNotificationParams): Promise<void> {
  const uniqueIds = Array.from(new Set(params.recipientIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  const batch = db.batch();
  const tokens: Array<{ uid: string; token: string }> = [];

  for (const recipientId of uniqueIds) {
    const notifRef = db.collection("notifications").doc();
    batch.set(notifRef, {
      notificationId: notifRef.id,
      recipientId,
      title: params.title,
      body: params.body,
      type: params.type,
      data: params.data ?? {},
      read: false,
      createdAt: FieldValue.serverTimestamp(),
    });
  }

  await batch.commit();

  // Fetch FCM tokens in chunks of 10
  for (let i = 0; i < uniqueIds.length; i += 10) {
    const chunk = uniqueIds.slice(i, i + 10);
    const snap = await db.collection("users").where("uid", "in", chunk).get();
    for (const doc of snap.docs) {
      const data = doc.data();
      const userTokens = Array.isArray(data.fcmTokens) ? data.fcmTokens : [];
      for (const token of userTokens) {
        if (typeof token === "string" && token.trim().length > 0) {
          tokens.push({ uid: doc.id, token });
        }
      }
    }
  }

  if (tokens.length === 0) return;

  const response = await messaging.sendEachForMulticast({
    tokens: tokens.map((t) => t.token),
    notification: {
      title: params.title,
      body: params.body,
    },
    data: {
      type: params.type,
      ...(params.data ?? {}),
    },
    android: {
      priority: params.highPriority ? "high" : "normal",
      notification: {
        channelId: params.highPriority ? "familycircle_sos" : "familycircle_general",
        priority: params.highPriority ? "max" : "high",
        sound: params.highPriority ? "default" : "default",
      },
    },
    webpush: {
      headers: {
        Urgency: params.highPriority ? "high" : "normal",
      },
      notification: {
        title: params.title,
        body: params.body,
      },
    },
  });

  // Clean up invalid / unregistered tokens automatically
  const invalidByUid = new Map<string, string[]>();
  response.responses.forEach((res, idx) => {
    if (!res.success) {
      const code = res.error?.code;
      if (
        code === "messaging/invalid-registration-token" ||
        code === "messaging/registration-token-not-registered"
      ) {
        const { uid, token } = tokens[idx];
        const list = invalidByUid.get(uid) ?? [];
        list.push(token);
        invalidByUid.set(uid, list);
      }
    }
  });

  for (const [uid, badTokens] of invalidByUid.entries()) {
    await db
      .collection("users")
      .doc(uid)
      .update({
        fcmTokens: FieldValue.arrayRemove(...badTokens),
      })
      .catch(() => undefined);
  }
}

export async function getSuperAdminIds(): Promise<string[]> {
  const snap = await db
    .collection("users")
    .where("role", "==", "SUPER_ADMIN")
    .where("accountStatus", "==", "ACTIVE")
    .get();
  return snap.docs.map((d) => d.id);
}

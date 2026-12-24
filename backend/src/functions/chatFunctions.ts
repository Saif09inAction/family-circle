import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { db, FieldValue } from "../lib/firebase";
import { sendNotifications } from "../lib/notifications";

/**
 * Updates aggregate operational metadata on the family document (WITHOUT exposing private
 * message contents to admins) and dispatches FCM push notifications to authorized family members.
 */
export const onChatMessageCreated = onDocumentCreated(
  "families/{familyId}/messages/{messageId}",
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const { familyId, messageId } = event.params;
    const message = snap.data();
    const senderId = message.senderId as string;
    const senderName = (message.senderName as string) || "Family Member";
    const messageType = (message.messageType as string) || "text";

    const familyRef = db.collection("families").doc(familyId);
    const familySnap = await familyRef.get();
    if (!familySnap.exists) return;

    const familyData = familySnap.data()!;
    const familyName = (familyData.familyName as string) || "Family Chat";

    // Update operational metrics only (compliant with Admin Chat Monitoring Policy)
    await familyRef.update({
      messageCount: FieldValue.increment(1),
      lastMessageAt: FieldValue.serverTimestamp(),
      lastActivityType: messageType,
      updatedAt: FieldValue.serverTimestamp(),
    });

    // Notify all other authorized members in this family group ONLY
    const memberIds: string[] = Array.isArray(familyData.memberIds) ? familyData.memberIds : [];
    const recipients = memberIds.filter((id) => id !== senderId);

    if (recipients.length === 0) return;

    let previewBody = "Sent a message";
    if (messageType === "text") {
      const content = typeof message.content === "string" ? message.content : "";
      previewBody = content.length > 90 ? `${content.slice(0, 87)}...` : content || "Sent a message";
    } else if (messageType === "image") {
      previewBody = "Sent a photo";
    } else if (messageType === "voice") {
      previewBody = "Sent a voice message";
    } else if (messageType === "location") {
      previewBody = "Shared a location";
    } else if (messageType === "live_location") {
      previewBody = "Started sharing live location";
    }

    await sendNotifications({
      recipientIds: recipients,
      title: `${senderName} · ${familyName}`,
      body: previewBody,
      type: "CHAT_MESSAGE",
      data: {
        familyId,
        messageId,
        senderId,
      },
      highPriority: false,
    });
  }
);

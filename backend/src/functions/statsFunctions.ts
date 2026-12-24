import { onCall } from "firebase-functions/v2/https";
import { db } from "../lib/firebase";
import { requireSuperAdmin } from "../lib/auth";

/**
 * Returns aggregated operational metrics for the Admin Dashboard.
 * Respects privacy policy: never reads or exposes private family message contents.
 */
export const adminGetDashboardStats = onCall({ cors: true }, async (request) => {
  await requireSuperAdmin(request);

  const [usersSnap, familiesSnap, locationsSnap, sosSnap] = await Promise.all([
    db.collection("users").get(),
    db.collection("families").get(),
    db.collection("locations").get(),
    db.collection("sos_alerts").where("status", "==", "ACTIVE").get(),
  ]);

  const fiveMinutesAgoMs = Date.now() - 5 * 60 * 1000;
  let onlineUsers = 0;
  let sharingLiveLocation = 0;
  let disabledLocationPermission = 0;

  for (const doc of usersSnap.docs) {
    const u = doc.data();
    if (u.role === "SUPER_ADMIN") continue;

    const lastSeenMs = u.lastSeen?.toMillis ? u.lastSeen.toMillis() : 0;
    if (u.isOnline || lastSeenMs >= fiveMinutesAgoMs) {
      onlineUsers++;
    }
    if (u.permissionStatus && u.permissionStatus.foregroundLocation === false) {
      disabledLocationPermission++;
    }
  }

  for (const doc of locationsSnap.docs) {
    const loc = doc.data();
    const updatedMs = loc.updatedAt?.toMillis ? loc.updatedAt.toMillis() : 0;
    if (loc.sharingEnabled && updatedMs >= fiveMinutesAgoMs) {
      sharingLiveLocation++;
    }
  }

  let totalMessages = 0;
  for (const doc of familiesSnap.docs) {
    const count = doc.data().messageCount;
    if (typeof count === "number") totalMessages += count;
  }

  return {
    totalUsers: usersSnap.docs.filter((d) => d.data().role !== "SUPER_ADMIN").length,
    totalFamilies: familiesSnap.size,
    onlineUsers,
    sharingLiveLocation,
    disabledLocationPermission,
    activeSosAlerts: sosSnap.size,
    totalMessages,
  };
});

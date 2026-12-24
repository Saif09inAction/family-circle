import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/auth-server";
import { getAdminDb, serializeTimestamp } from "@/lib/firebase-admin";

export async function GET(request: Request) {
  const authResult = await verifyAdminRequest(request);
  if ("error" in authResult) return authResult.error;

  try {
    const db = getAdminDb();
    const [usersSnap, familiesSnap, locationsSnap, sosSnap] = await Promise.all([
      db.collection("users").get(),
      db.collection("families").get(),
      db.collection("locations").get(),
      db.collection("sos_alerts").where("status", "==", "ACTIVE").get(),
    ]);

    const fiveMinAgo = Date.now() - 5 * 60 * 1000;
    let totalUsers = 0;
    let onlineUsers = 0;
    let disabledLocationPermission = 0;

    for (const doc of usersSnap.docs) {
      const u = doc.data();
      if (u.role === "SUPER_ADMIN") continue;
      totalUsers++;

      const lastSeenIso = serializeTimestamp(u.lastSeen);
      const lastSeenMs = lastSeenIso ? Date.parse(lastSeenIso) : 0;
      if (u.isOnline || lastSeenMs >= fiveMinAgo) {
        onlineUsers++;
      }
      if (u.permissionStatus && u.permissionStatus.foregroundLocation === false) {
        disabledLocationPermission++;
      }
    }

    let sharingLiveLocation = 0;
    for (const doc of locationsSnap.docs) {
      const loc = doc.data();
      const updatedIso = serializeTimestamp(loc.updatedAt);
      const updatedMs = updatedIso ? Date.parse(updatedIso) : 0;
      if (loc.sharingEnabled && updatedMs >= fiveMinAgo) {
        sharingLiveLocation++;
      }
    }

    let totalMessages = 0;
    for (const doc of familiesSnap.docs) {
      const count = doc.data().messageCount;
      if (typeof count === "number") totalMessages += count;
    }

    return NextResponse.json({
      totalUsers,
      totalFamilies: familiesSnap.size,
      onlineUsers,
      sharingLiveLocation,
      disabledLocationPermission,
      activeSosAlerts: sosSnap.size,
      totalMessages,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load dashboard stats." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/auth-server";
import { getAdminDb, serializeTimestamp } from "@/lib/firebase-admin";

export async function GET(request: Request) {
  const authResult = await verifyAdminRequest(request);
  if ("error" in authResult) return authResult.error;

  try {
    const db = getAdminDb();
    const snap = await db
      .collection("audit_logs")
      .orderBy("createdAt", "desc")
      .limit(30)
      .get();

    const logs = snap.docs.map((doc) => {
      const d = doc.data();
      return {
        logId: doc.id,
        actorUid: d.actorUid || "",
        actorName: d.actorName || "System",
        actorRole: d.actorRole || "SUPER_ADMIN",
        action: d.action || "",
        targetType: d.targetType || "SYSTEM",
        targetId: d.targetId || "",
        summary: d.summary || "",
        createdAt: serializeTimestamp(d.createdAt),
      };
    });

    return NextResponse.json({ logs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load audit logs." },
      { status: 500 }
    );
  }
}

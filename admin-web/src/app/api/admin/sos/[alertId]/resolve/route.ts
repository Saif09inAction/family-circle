import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, recordAuditLog } from "@/lib/auth-server";
import { getAdminDb, AdminFieldValue } from "@/lib/firebase-admin";

const resolveSchema = z.object({
  resolutionNote: z.string().trim().max(300).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ alertId: string }> }
) {
  const authResult = await verifyAdminRequest(request);
  if ("error" in authResult) return authResult.error;

  const { alertId } = await context.params;
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = resolveSchema.safeParse(body);
    const note = parsed.success ? parsed.data.resolutionNote : undefined;

    const db = getAdminDb();
    const ref = db.collection("sos_alerts").doc(alertId);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "SOS alert not found." }, { status: 404 });
    }

    await ref.update({
      status: "RESOLVED",
      resolvedAt: AdminFieldValue.serverTimestamp(),
      resolvedBy: authResult.admin.uid,
      resolutionNote: note || "Resolved by administrator.",
      updatedAt: AdminFieldValue.serverTimestamp(),
    });

    await recordAuditLog({
      actor: authResult.admin,
      action: "SOS_RESOLVED",
      targetType: "SOS",
      targetId: alertId,
      summary: `Resolved SOS alert for ${snap.data()?.senderName || "family member"}`,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to resolve SOS alert." },
      { status: 500 }
    );
  }
}

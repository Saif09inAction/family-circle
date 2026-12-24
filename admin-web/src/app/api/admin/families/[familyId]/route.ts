import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, recordAuditLog } from "@/lib/auth-server";
import { getAdminDb, AdminFieldValue } from "@/lib/firebase-admin";

const updateSchema = z.object({
  familyName: z.string().trim().min(2).max(80),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ familyId: string }> }
) {
  const authResult = await verifyAdminRequest(request);
  if ("error" in authResult) return authResult.error;

  const { familyId } = await context.params;
  try {
    const body = await request.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid family name." }, { status: 400 });
    }

    const db = getAdminDb();
    const famRef = db.collection("families").doc(familyId);
    const snap = await famRef.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Family group not found." }, { status: 404 });
    }

    const memberIds: string[] = Array.isArray(snap.data()?.memberIds) ? snap.data()!.memberIds : [];
    const batch = db.batch();
    batch.update(famRef, {
      familyName: parsed.data.familyName,
      updatedAt: AdminFieldValue.serverTimestamp(),
    });
    for (const uid of memberIds) {
      batch.update(db.collection("users").doc(uid), { familyName: parsed.data.familyName });
    }
    await batch.commit();

    await recordAuditLog({
      actor: authResult.admin,
      action: "FAMILY_UPDATED",
      targetType: "FAMILY",
      targetId: familyId,
      summary: `Renamed family group to "${parsed.data.familyName}"`,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update family." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ familyId: string }> }
) {
  const authResult = await verifyAdminRequest(request);
  if ("error" in authResult) return authResult.error;

  const { familyId } = await context.params;
  try {
    const db = getAdminDb();
    const famRef = db.collection("families").doc(familyId);
    const snap = await famRef.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Family group not found." }, { status: 404 });
    }

    const memberIds: string[] = Array.isArray(snap.data()?.memberIds) ? snap.data()!.memberIds : [];
    if (memberIds.length > 0) {
      return NextResponse.json(
        { error: "Remove all members from the family group before deleting it." },
        { status: 400 }
      );
    }

    await famRef.delete();
    await recordAuditLog({
      actor: authResult.admin,
      action: "FAMILY_DELETED",
      targetType: "FAMILY",
      targetId: familyId,
      summary: `Deleted family group "${snap.data()?.familyName}"`,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete family." },
      { status: 500 }
    );
  }
}

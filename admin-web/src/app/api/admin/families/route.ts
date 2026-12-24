import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, recordAuditLog } from "@/lib/auth-server";
import { getAdminDb, AdminFieldValue, serializeTimestamp } from "@/lib/firebase-admin";

const createFamilySchema = z.object({
  familyName: z.string().trim().min(2, "Family name must be at least 2 characters.").max(80),
});

export async function GET(request: Request) {
  const authResult = await verifyAdminRequest(request);
  if ("error" in authResult) return authResult.error;

  try {
    const db = getAdminDb();
    const snap = await db.collection("families").orderBy("createdAt", "desc").get();
    const families = snap.docs.map((doc) => {
      const d = doc.data();
      return {
        familyId: doc.id,
        familyName: d.familyName || "Unnamed Family",
        adminIds: Array.isArray(d.adminIds) ? d.adminIds : [],
        memberIds: Array.isArray(d.memberIds) ? d.memberIds : [],
        messageCount: typeof d.messageCount === "number" ? d.messageCount : 0,
        lastMessageAt: serializeTimestamp(d.lastMessageAt),
        lastActivityType: d.lastActivityType || null,
        createdAt: serializeTimestamp(d.createdAt),
      };
    });

    return NextResponse.json({ families });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load families." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const authResult = await verifyAdminRequest(request);
  if ("error" in authResult) return authResult.error;

  try {
    const body = await request.json();
    const parsed = createFamilySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(" ") },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const ref = db.collection("families").doc();
    await ref.set({
      familyId: ref.id,
      familyName: parsed.data.familyName,
      adminIds: [],
      memberIds: [],
      messageCount: 0,
      lastMessageAt: null,
      lastActivityType: null,
      createdAt: AdminFieldValue.serverTimestamp(),
      updatedAt: AdminFieldValue.serverTimestamp(),
    });

    await recordAuditLog({
      actor: authResult.admin,
      action: "FAMILY_CREATED",
      targetType: "FAMILY",
      targetId: ref.id,
      summary: `Created family group "${parsed.data.familyName}"`,
    });

    return NextResponse.json(
      {
        family: {
          familyId: ref.id,
          familyName: parsed.data.familyName,
          adminIds: [],
          memberIds: [],
          messageCount: 0,
          lastMessageAt: null,
          lastActivityType: null,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create family group." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyAdminRequest, recordAuditLog } from "@/lib/auth-server";
import { getAdminAuth, getAdminDb, AdminFieldValue, serializeTimestamp } from "@/lib/firebase-admin";
import { normalizePhoneE164, phoneToAuthEmail } from "@/lib/phone";
import type { AccountStatus } from "@/lib/types";

const createUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(100),
  phoneNumber: z.string().trim().min(8, "Enter a valid phone number with country code.").max(20),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  familyId: z.string().trim().min(1).nullable().optional(),
  role: z.enum(["SUPER_ADMIN", "FAMILY_ADMIN", "MEMBER"]).default("MEMBER"),
  accountStatus: z.enum(["ACTIVE", "DISABLED", "PENDING_PASSWORD_CHANGE"]).default("ACTIVE"),
  mustChangePassword: z.boolean().default(false),
  profileImage: z.string().url().nullable().optional().or(z.literal("")),
  email: z.string().email().optional(),
});

export async function GET(request: Request) {
  const authResult = await verifyAdminRequest(request);
  if ("error" in authResult) return authResult.error;

  try {
    const db = getAdminDb();
    const snap = await db.collection("users").orderBy("createdAt", "desc").get();

    const users = snap.docs.map((doc) => {
      const d = doc.data();
      // Strictly never expose password-related secrets
      return {
        uid: doc.id,
        userId: d.userId || d.phoneNumber || doc.id,
        name: d.name || "",
        phoneNumber: d.phoneNumber || "",
        email: d.email || "",
        profileImage: d.profileImage || null,
        familyId: d.familyId || null,
        familyName: d.familyName || null,
        role: d.role || "MEMBER",
        accountStatus: d.accountStatus || "ACTIVE",
        mustChangePassword: Boolean(d.mustChangePassword),
        locationSharingEnabled: Boolean(d.locationSharingEnabled),
        phoneVisibleToFamily: d.phoneVisibleToFamily !== false,
        isOnline: Boolean(d.isOnline),
        permissionStatus: d.permissionStatus
          ? {
              foregroundLocation: Boolean(d.permissionStatus.foregroundLocation),
              backgroundLocation: Boolean(d.permissionStatus.backgroundLocation),
              preciseLocation: Boolean(d.permissionStatus.preciseLocation),
              notifications: Boolean(d.permissionStatus.notifications),
              camera: Boolean(d.permissionStatus.camera),
              microphone: Boolean(d.permissionStatus.microphone),
              photosMedia: Boolean(d.permissionStatus.photosMedia),
              batteryOptimizationIgnored: Boolean(d.permissionStatus.batteryOptimizationIgnored),
              updatedAt: serializeTimestamp(d.permissionStatus.updatedAt),
            }
          : null,
        createdAt: serializeTimestamp(d.createdAt),
        lastSeen: serializeTimestamp(d.lastSeen),
        lastPasswordChangeAt: serializeTimestamp(d.lastPasswordChangeAt),
      };
    });

    return NextResponse.json({ users });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load users." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const authResult = await verifyAdminRequest(request);
  if ("error" in authResult) return authResult.error;

  try {
    const body = await request.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(" ") },
        { status: 400 }
      );
    }

    const input = parsed.data;
    let normalizedPhone: string;
    try {
      normalizedPhone = normalizePhoneE164(input.phoneNumber);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid phone number." },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const adminAuth = getAdminAuth();

    // Check duplicate phone
    const existingPhone = await db
      .collection("users")
      .where("phoneNumber", "==", normalizedPhone)
      .limit(1)
      .get();
    if (!existingPhone.empty) {
      return NextResponse.json(
        { error: `A user with phone number ${normalizedPhone} already exists.` },
        { status: 409 }
      );
    }

    let familyName: string | null = null;
    if (input.familyId) {
      const famSnap = await db.collection("families").doc(input.familyId).get();
      if (!famSnap.exists) {
        return NextResponse.json({ error: "Selected family group not found." }, { status: 404 });
      }
      familyName = (famSnap.data()?.familyName as string) || null;
    }

    const authEmail =
      input.role === "SUPER_ADMIN" && input.email
        ? input.email.trim().toLowerCase()
        : phoneToAuthEmail(normalizedPhone);

    const profileImage = input.profileImage && input.profileImage.length > 0 ? input.profileImage : null;

    const userRecord = await adminAuth.createUser({
      email: authEmail,
      password: input.password,
      displayName: input.name,
      phoneNumber: normalizedPhone,
      photoURL: profileImage ?? undefined,
      disabled: input.accountStatus === "DISABLED",
    });

    const effectiveStatus: AccountStatus =
      input.accountStatus === "DISABLED"
        ? "DISABLED"
        : input.mustChangePassword
        ? "PENDING_PASSWORD_CHANGE"
        : "ACTIVE";

    await adminAuth.setCustomUserClaims(userRecord.uid, {
      role: input.role,
      familyId: input.familyId ?? null,
      accountStatus: effectiveStatus,
      mustChangePassword: input.mustChangePassword,
    });

    const batch = db.batch();
    batch.set(db.collection("users").doc(userRecord.uid), {
      uid: userRecord.uid,
      userId: normalizedPhone,
      name: input.name,
      phoneNumber: normalizedPhone,
      email: authEmail,
      profileImage,
      familyId: input.familyId ?? null,
      familyName,
      role: input.role,
      accountStatus: effectiveStatus,
      mustChangePassword: input.mustChangePassword,
      locationSharingEnabled: true,
      phoneVisibleToFamily: true,
      isOnline: false,
      fcmTokens: [],
      permissionStatus: {
        foregroundLocation: false,
        backgroundLocation: false,
        preciseLocation: false,
        notifications: false,
        camera: false,
        microphone: false,
        photosMedia: false,
        batteryOptimizationIgnored: false,
        updatedAt: null,
      },
      createdAt: AdminFieldValue.serverTimestamp(),
      updatedAt: AdminFieldValue.serverTimestamp(),
      lastSeen: null,
      lastPasswordChangeAt: null,
    });

    if (input.familyId) {
      const famUpdate: Record<string, unknown> = {
        memberIds: AdminFieldValue.arrayUnion(userRecord.uid),
        updatedAt: AdminFieldValue.serverTimestamp(),
      };
      if (input.role === "FAMILY_ADMIN") {
        famUpdate.adminIds = AdminFieldValue.arrayUnion(userRecord.uid);
      }
      batch.update(db.collection("families").doc(input.familyId), famUpdate);
    }

    await batch.commit();

    await recordAuditLog({
      actor: authResult.admin,
      action: "USER_CREATED",
      targetType: "USER",
      targetId: userRecord.uid,
      summary: `Created ${input.role} account for ${input.name} (${normalizedPhone})`,
    });

    // Return created user metadata (NEVER return password!)
    return NextResponse.json(
      {
        user: {
          uid: userRecord.uid,
          userId: normalizedPhone,
          name: input.name,
          phoneNumber: normalizedPhone,
          familyId: input.familyId ?? null,
          familyName,
          role: input.role,
          accountStatus: effectiveStatus,
          mustChangePassword: input.mustChangePassword,
          profileImage,
        },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "auth/email-already-exists" || code === "auth/phone-number-already-exists") {
      return NextResponse.json(
        { error: "An account with this phone number or email already exists." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create user." },
      { status: 500 }
    );
  }
}

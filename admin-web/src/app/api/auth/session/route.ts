import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import { SESSION_COOKIE_NAME } from "@/lib/auth-server";

const sessionSchema = z.object({
  idToken: z.string().min(10),
  rememberMe: z.boolean().default(true),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = sessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid session payload." }, { status: 400 });
    }

    const adminAuth = getAdminAuth();
    const decoded = await adminAuth.verifyIdToken(parsed.data.idToken, true);

    if (decoded.accountStatus === "DISABLED") {
      return NextResponse.json(
        { error: "This administrator account has been deactivated." },
        { status: 403 }
      );
    }

    // Strict RBAC: reject normal family members from creating an admin session
    const role = decoded.role as string | undefined;
    if (role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Access denied. This dashboard is restricted to authorized administrators only." },
        { status: 403 }
      );
    }

    const expiresIn = parsed.data.rememberMe
      ? 1000 * 60 * 60 * 24 * 7 // 7 days
      : 1000 * 60 * 60 * 8; // 8 hours

    const sessionCookie = await adminAuth.createSessionCookie(parsed.data.idToken, { expiresIn });

    // Fetch display profile
    const userDoc = await getAdminDb().collection("users").doc(decoded.uid).get();
    const profile = userDoc.exists ? userDoc.data() : null;

    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: Math.floor(expiresIn / 1000),
    });

    return NextResponse.json({
      success: true,
      admin: {
        uid: decoded.uid,
        email: decoded.email ?? null,
        name: profile?.name || decoded.name || decoded.email || "Administrator",
        role: "SUPER_ADMIN",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Authentication failed." },
      { status: 401 }
    );
  }
}

export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  return NextResponse.json({ success: true });
}

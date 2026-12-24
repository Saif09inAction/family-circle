import { auth, db, FieldValue } from "../lib/firebase";
import { normalizePhoneE164 } from "../lib/phone";

/**
 * One-time CLI script to bootstrap the initial SUPER_ADMIN account.
 * Usage:
 *   SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... SEED_ADMIN_NAME=... SEED_ADMIN_PHONE=+1... npm run seed:admin
 */
async function main() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  const name = process.env.SEED_ADMIN_NAME?.trim() || "System Administrator";
  const phoneRaw = process.env.SEED_ADMIN_PHONE?.trim() || "+10000000000";

  if (!email || !password || password.length < 12) {
    throw new Error(
      "SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (min 12 chars) must be set in environment variables."
    );
  }

  const phoneNumber = normalizePhoneE164(phoneRaw);

  let user;
  try {
    user = await auth.getUserByEmail(email);
    console.log(`Admin user already exists with uid=${user.uid}. Updating claims...`);
  } catch {
    user = await auth.createUser({
      email,
      password,
      displayName: name,
      phoneNumber,
      emailVerified: true,
    });
    console.log(`Created SUPER_ADMIN auth user uid=${user.uid}`);
  }

  await auth.setCustomUserClaims(user.uid, {
    role: "SUPER_ADMIN",
    familyId: null,
    accountStatus: "ACTIVE",
    mustChangePassword: false,
  });

  await db.collection("users").doc(user.uid).set(
    {
      uid: user.uid,
      userId: phoneNumber,
      name,
      phoneNumber,
      email,
      profileImage: null,
      familyId: null,
      familyName: null,
      role: "SUPER_ADMIN",
      accountStatus: "ACTIVE",
      mustChangePassword: false,
      locationSharingEnabled: false,
      isOnline: false,
      fcmTokens: [],
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      lastSeen: null,
      lastPasswordChangeAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  console.log(`SUCCESS: SUPER_ADMIN ready (${email})`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Failed to seed admin:", err);
  process.exit(1);
});

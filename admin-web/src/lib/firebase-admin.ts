import * as admin from "firebase-admin";

function initAdmin() {
  if (admin.apps.length > 0) {
    return admin.app();
  }

  const clean = (v?: string) => v?.trim().replace(/^["']|["']$/g, "");

  const projectId = clean(process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
  const clientEmail = clean(process.env.FIREBASE_CLIENT_EMAIL);
  const rawPrivateKey = clean(process.env.FIREBASE_PRIVATE_KEY);

  if (projectId && clientEmail && rawPrivateKey) {
    const privateKey = rawPrivateKey.replace(/\\n/g, "\n");
    return admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      projectId,
    });
  }

  // Fallback to Application Default Credentials (Cloud Run / Firebase App Hosting / Emulator)
  return admin.initializeApp(projectId ? { projectId } : undefined);
}

export function getAdminApp() {
  return initAdmin();
}

export function getAdminAuth() {
  return admin.auth(initAdmin());
}

export function getAdminDb() {
  return admin.firestore(initAdmin());
}

export const AdminFieldValue = admin.firestore.FieldValue;

export function serializeTimestamp(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === "object" && val !== null && "toDate" in val && typeof (val as { toDate: () => Date }).toDate === "function") {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "string") return val;
  return null;
}

# FamilyCircle — Private Family Safety Platform

A complete, production-ready, invitation-only family safety and real-time location tracking platform consisting of:

1. **Native Android App (`/android-app`)** — Kotlin, Jetpack Compose, Material 3, Google Maps Compose, Firebase Auth / Firestore / Storage / FCM / Functions, dynamic Permissions Center, live location foreground service, private family chat, and SOS emergency alerts.
2. **Web Admin Dashboard (`/admin-web`)** — Next.js (App Router), TypeScript, Tailwind CSS v4, Shadcn-style UI components, Firebase Auth + server-verified HTTP-only session cookies, Firebase Admin SDK API routes, user/family management, live location monitoring, SOS emergency management, and privacy-compliant chat activity metrics.
3. **Shared Backend (`/backend`)** — Firebase Cloud Functions v2 (TypeScript) for trusted administrative operations, password-reset requests, SOS push notifications, chat operational counters, and one-time Super Admin seeding.
4. **Firebase Configuration (`/firebase`)** — `firebase.json`, `firestore.rules` (authored and reviewed for strict RBAC & family privacy), `firestore.indexes.json`, and `storage.rules`.

## Project Structure

```
/familycircle
  /android-app    Native Android Studio project (Kotlin + Jetpack Compose + Material 3)
  /admin-web      Next.js Web Admin Dashboard (TypeScript + Tailwind CSS)
  /backend        Firebase Cloud Functions v2 (TypeScript)
  /firebase       firebase.json, firestore.rules, firestore.indexes.json, storage.rules
  /docs           DATABASE.md, API.md, DEPLOYMENT.md, TESTING.md
```

## Quick Start

1. **Firebase Setup & Rules**: See [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md).
2. **Database Schema & Privacy Model**: See [docs/DATABASE.md](./docs/DATABASE.md).
3. **Backend & Admin API Reference**: See [docs/API.md](./docs/API.md).
4. **Testing & Security Verification**: See [docs/TESTING.md](./docs/TESTING.md).

### Key Security Guarantees

- **No public signup**: All accounts are created exclusively by `SUPER_ADMIN` using normalized E.164 phone numbers (`+919876543210`) as User IDs.
- **Zero plaintext passwords**: Passwords are sent strictly over HTTPS to Firebase Admin SDK and never stored in Firestore, logs, or returned by GET endpoints.
- **Private family chat boundary**: `SUPER_ADMIN` cannot silently read `families/{familyId}/messages` or private chat media; only authorized members of that family group have access.
- **Honest location states**: Paused or stale locations are always labeled as last known with timestamps — never misrepresented as live.
- **Admin RBAC**: Every admin route and API verifies Firebase Auth ID token/session cookie custom claims (`role == "SUPER_ADMIN"`).

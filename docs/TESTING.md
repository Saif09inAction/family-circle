# Testing & Verification Checklist

## 1. Firebase Security Rules Tests
Before deploying to production, verify rules with the Firebase Emulator Suite:
```bash
cd familycircle/firebase
npx -y firebase-tools@latest deploy --only firestore:rules --dry-run
npx -y firebase-tools@latest emulators:start --only auth,firestore,storage,functions
```
Test cases to confirm:
- Unauthenticated read/write to every collection is **DENIED**.
- `MEMBER` cannot read/write another family's `users`, `locations`, `sos_alerts`, or `messages`.
- `MEMBER` cannot escalate `role`, `familyId`, `phoneNumber`, or `accountStatus` on `users/{uid}`.
- `SUPER_ADMIN` **CANNOT** read or write `families/{familyId}/messages/{messageId}` (unless assigned to that family).
- `DISABLED` user is rejected on every read/write and `/api/admin/**` route.
- `locations/{uid}` rejects out-of-range coordinates or spoofed `familyId`.
- `sos_alerts/{alertId}` cannot be deleted by any client.

## 2. Admin Web Dashboard Verification
- Non-admin login attempt at `/login` returns `403 Access denied` and signs out immediately.
- Creating a user with `+91 98765 43210` normalizes User ID to `+919876543210`.
- One-time Credential Handoff modal displays password once; closing clears it from state; Firestore document contains **no password field**.
- Resetting a user password revokes old refresh tokens and sets `mustChangePassword: true`.
- Pausing location sharing on Android immediately displays "Sharing paused — Last known location" in Admin Live Map.
- `/chat-activity` displays aggregate counts only — zero private messages.

## 3. Android App End-to-End Flow
- Starts directly on Login screen (no signup button).
- Logs in with normalized phone number + admin-assigned initial password.
- First login prompts mandatory password change before opening `MAP`.
- Bottom navigation displays **exactly 3 tabs**: `MAP`, `CHAT`, `SETTINGS`.
- **Permissions & App Access** reflects real-time state changes immediately on `ON_RESUME` after toggling permissions in Android Settings.
- **SOS button** requires press-and-hold (1.5s progress ring) + confirmation dialog, alerts family & admins, enables high-frequency tracking, shows Navigate/Call/Cancel/Resolve banner, and records history.
- **Family Chat** supports text, gallery image, camera capture, voice notes, location share, live location share, reply, read receipts, soft-delete, and unread badge.

# API & Cloud Functions Reference

## Next.js Admin Web API Routes (`/admin-web/src/app/api`)

All `/api/admin/**` routes enforce `verifyAdminRequest()` using HTTP-only Firebase session cookies (or `Authorization: Bearer <idToken>`) and require `role === "SUPER_ADMIN"`. Normal family members receive **403 Forbidden**.

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/api/auth/session` | Verify Firebase ID token + `SUPER_ADMIN` claim and mint HTTP-only session cookie |
| `DELETE` | `/api/auth/session` | Clear admin session cookie |
| `GET` | `/api/admin/stats` | Aggregated dashboard counts (no private chat content) |
| `GET` | `/api/admin/users` | List all registered users (no passwords ever returned) |
| `POST` | `/api/admin/users` | Create user via Firebase Admin SDK, assign custom claims & family |
| `PATCH` | `/api/admin/users/[uid]` | Edit user name, phone (User ID), family group, role, phone visibility |
| `DELETE` | `/api/admin/users/[uid]` | Delete user from Auth, Firestore, locations, and family membership |
| `POST` | `/api/admin/users/[uid]/reset-password` | Reset user password, revoke refresh tokens, optionally force change on next login |
| `PATCH` | `/api/admin/users/[uid]/status` | Activate or deactivate user account |
| `GET` | `/api/admin/families` | List family groups with operational chat metadata |
| `POST` | `/api/admin/families` | Create family group |
| `PATCH` | `/api/admin/families/[familyId]` | Rename family group (updates denormalized names) |
| `DELETE` | `/api/admin/families/[familyId]` | Delete empty family group |
| `POST` | `/api/admin/families/[familyId]/members` | `ADD`, `REMOVE`, `PROMOTE_ADMIN`, or `DEMOTE_ADMIN` |
| `POST` | `/api/admin/sos/[alertId]/resolve` | Resolve an active SOS alert with optional note |
| `GET` | `/api/admin/audit-logs` | Fetch recent 30 audit log entries |

## Shared Firebase Cloud Functions (`/backend/src/functions`)

### Callable Functions
- `adminCreateUser`, `adminUpdateUser`, `adminResetUserPassword`, `adminToggleUserStatus`, `adminDeleteUser`
- `adminCreateFamily`, `adminUpdateFamily`, `adminManageFamilyMember`
- `adminResolveSosAlert`, `adminGetDashboardStats`
- `completePasswordChange` — called by Android app after first-login password change to clear `mustChangePassword`
- `requestPasswordReset` — unauthenticated callable with generic response (prevents account enumeration) that alerts admins

### Firestore Triggers
- `onSosAlertCreated` — dispatches high-priority FCM push notifications to all family members & active `SUPER_ADMIN`s
- `onSosAlertUpdated` — notifies family members & admins when an SOS alert is resolved or cancelled
- `onChatMessageCreated` — increments `families/{familyId}.messageCount`, updates `lastMessageAt`/`lastActivityType` (without exposing private text), and sends FCM notifications strictly to family members

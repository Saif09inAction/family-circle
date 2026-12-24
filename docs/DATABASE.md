# Database Schema & Architecture (Cloud Firestore)

FamilyCircle uses **Cloud Firestore** with strict custom-claim Role-Based Access Control (`role`, `familyId`, `accountStatus`, `mustChangePassword`).

## Authentication Identity Mapping

- **Document ID (`uid`)**: Firebase Auth UID (stable forever, even if an administrator changes a member's phone number).
- **Display User ID (`userId`)**: Normalized E.164 phone number (e.g. `+919876543210`).
- **Member Auth Email**: Deterministically derived from E.164 phone number (`fc_<digits>@auth.familycircle.app`) so users log in with phone number + password without SMS OTP fees or custom password hashing.
- **Admin Auth Email**: Real administrator email address (supports standard Firebase email password reset).

## Collections

### `users/{uid}`
| Field | Type | Description |
|-------|------|-------------|
| `uid` | `string` | Firebase Auth UID (matches doc ID) |
| `userId` | `string` | Normalized E.164 phone number shown as User ID |
| `name` | `string` | Full display name |
| `phoneNumber` | `string` | Normalized E.164 phone number |
| `email` | `string` | Auth email (synthetic for members, real for admins) |
| `profileImage` | `string \| null` | Download URL in Firebase Storage |
| `familyId` | `string \| null` | Assigned family group ID |
| `familyName` | `string \| null` | Denormalized family display name |
| `role` | `string` | `SUPER_ADMIN`, `FAMILY_ADMIN`, or `MEMBER` |
| `accountStatus` | `string` | `ACTIVE`, `DISABLED`, or `PENDING_PASSWORD_CHANGE` |
| `mustChangePassword` | `boolean` | Forces password update on first login |
| `locationSharingEnabled` | `boolean` | User-controlled independent sharing toggle |
| `phoneVisibleToFamily` | `boolean` | Controls whether family map shows phone number |
| `isOnline` | `boolean` | Real-time presence flag |
| `fcmTokens` | `string[]` | Registered FCM push tokens (max 20) |
| `permissionStatus` | `map` | Operational boolean flags reported by Android Permissions Center |
| `createdAt` | `timestamp` | Server timestamp |
| `lastSeen` | `timestamp \| null` | Last active server timestamp |
| `lastPasswordChangeAt` | `timestamp \| null` | Last password update timestamp |

> **Never stored**: plaintext passwords, password hashes, or temporary passwords.

### `families/{familyId}`
- `familyId`, `familyName`, `adminIds[]`, `memberIds[]`
- Operational chat metadata updated by Cloud Function `onChatMessageCreated`:
  - `messageCount` (`number`)
  - `lastMessageAt` (`timestamp | null`)
  - `lastActivityType` (`string | null`)
- `createdAt`, `updatedAt`

### `families/{familyId}/messages/{messageId}`
Strictly isolated to members of `familyId`. **Super Admins cannot read/write unless they belong to the family.**
- `messageId`, `senderId`, `senderName`, `senderPhoto`
- `messageType`: `text | image | voice | location | live_location | system`
- `content` (`string`, ≤ 4000 chars)
- `mediaUrl` (`string | null`)
- `latitude`, `longitude`, `liveLocationEndsAt` (for location/live location messages)
- `audioDurationMs` (for voice notes)
- `replyToId` (`string | null`)
- `readBy` (`string[]`)
- `isDeleted` (`boolean`)
- `timestamp` (`serverTimestamp`)

### `locations/{uid}`
- `userId` (matches doc ID & Auth UID), `displayUserId` (E.164 phone), `familyId`
- `latitude` (-90..90), `longitude` (-180..180), `accuracy` (`number | null`)
- `batteryPercentage` (0..100 or null), `address` (`string | null`)
- `sharingEnabled` (`boolean`), `isEmergency` (`boolean`), `updatedAt` (`serverTimestamp`)

### `sos_alerts/{alertId}`
- `alertId`, `senderId`, `senderName`, `senderPhone`, `familyId`
- `latitude`, `longitude`, `accuracy`, `address`, `message` (≤ 500 chars)
- `status`: `ACTIVE | RESOLVED | CANCELLED`
- `createdAt`, `updatedAt`, `resolvedAt`, `resolvedBy`, `resolutionNote`

### `notifications/{notificationId}`
- `notificationId`, `recipientId`, `title`, `body`, `type`, `data`, `read`, `createdAt`

### `audit_logs/{logId}`
- Immutable administrative audit trail (`SUPER_ADMIN` read-only). Zero credentials recorded.

export type UserRole = "SUPER_ADMIN" | "FAMILY_ADMIN" | "MEMBER";
export type AccountStatus = "ACTIVE" | "DISABLED" | "PENDING_PASSWORD_CHANGE";
export type SosStatus = "ACTIVE" | "RESOLVED" | "CANCELLED";
export type MessageType = "text" | "image" | "voice" | "location" | "live_location" | "system";
export type NotificationType =
  | "SOS_ALERT"
  | "SOS_RESOLVED"
  | "CHAT_MESSAGE"
  | "PASSWORD_RESET_REQUEST"
  | "ACCOUNT_UPDATE"
  | "SYSTEM";

export interface PermissionSummary {
  foregroundLocation: boolean;
  backgroundLocation: boolean;
  preciseLocation: boolean;
  notifications: boolean;
  camera: boolean;
  microphone: boolean;
  photosMedia: boolean;
  batteryOptimizationIgnored: boolean;
  updatedAt?: FirebaseFirestore.Timestamp | FirebaseFirestore.FieldValue | null;
}

export interface UserDocument {
  uid: string;
  userId: string; // Normalized E.164 phone number displayed as User ID
  name: string;
  phoneNumber: string; // E.164 format
  email: string; // Real email for admins; synthetic internal email for phone-login members
  profileImage: string | null;
  familyId: string | null;
  familyName?: string | null;
  role: UserRole;
  accountStatus: AccountStatus;
  mustChangePassword: boolean;
  locationSharingEnabled: boolean;
  isOnline: boolean;
  fcmTokens?: string[];
  permissionStatus?: PermissionSummary;
  phoneVisibleToFamily?: boolean;
  createdAt: FirebaseFirestore.Timestamp | FirebaseFirestore.FieldValue;
  updatedAt?: FirebaseFirestore.Timestamp | FirebaseFirestore.FieldValue;
  lastSeen: FirebaseFirestore.Timestamp | FirebaseFirestore.FieldValue | null;
  lastPasswordChangeAt: FirebaseFirestore.Timestamp | FirebaseFirestore.FieldValue | null;
}

export interface FamilyDocument {
  familyId: string;
  familyName: string;
  adminIds: string[];
  memberIds: string[];
  messageCount: number;
  lastMessageAt: FirebaseFirestore.Timestamp | FirebaseFirestore.FieldValue | null;
  lastActivityType: MessageType | null;
  createdAt: FirebaseFirestore.Timestamp | FirebaseFirestore.FieldValue;
  updatedAt?: FirebaseFirestore.Timestamp | FirebaseFirestore.FieldValue;
}

export interface LocationDocument {
  userId: string; // Firebase Auth uid (matches document ID)
  displayUserId: string; // E.164 phone number
  familyId: string | null;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  batteryPercentage: number | null;
  address: string | null;
  sharingEnabled: boolean;
  isEmergency: boolean;
  updatedAt: FirebaseFirestore.Timestamp | FirebaseFirestore.FieldValue;
}

export interface SosAlertDocument {
  alertId: string;
  senderId: string;
  senderName: string;
  senderPhone: string;
  familyId: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  address: string | null;
  message: string;
  status: SosStatus;
  createdAt: FirebaseFirestore.Timestamp | FirebaseFirestore.FieldValue;
  updatedAt?: FirebaseFirestore.Timestamp | FirebaseFirestore.FieldValue;
  resolvedAt: FirebaseFirestore.Timestamp | FirebaseFirestore.FieldValue | null;
  resolvedBy: string | null;
  resolutionNote?: string | null;
}

export interface AuditLogDocument {
  logId: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType: "USER" | "FAMILY" | "SOS" | "SYSTEM";
  targetId: string;
  summary: string;
  createdAt: FirebaseFirestore.Timestamp | FirebaseFirestore.FieldValue;
}

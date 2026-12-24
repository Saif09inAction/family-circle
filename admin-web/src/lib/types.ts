export type UserRole = "SUPER_ADMIN" | "FAMILY_ADMIN" | "MEMBER";
export type AccountStatus = "ACTIVE" | "DISABLED" | "PENDING_PASSWORD_CHANGE";
export type SosStatus = "ACTIVE" | "RESOLVED" | "CANCELLED";

export interface PermissionSummary {
  foregroundLocation: boolean;
  backgroundLocation: boolean;
  preciseLocation: boolean;
  notifications: boolean;
  camera: boolean;
  microphone: boolean;
  photosMedia: boolean;
  batteryOptimizationIgnored: boolean;
  updatedAt: string | null;
}

export interface UserRecord {
  uid: string;
  userId: string;
  name: string;
  phoneNumber: string;
  email: string;
  profileImage: string | null;
  familyId: string | null;
  familyName: string | null;
  role: UserRole;
  accountStatus: AccountStatus;
  mustChangePassword: boolean;
  locationSharingEnabled: boolean;
  phoneVisibleToFamily: boolean;
  isOnline: boolean;
  permissionStatus: PermissionSummary | null;
  createdAt: string | null;
  lastSeen: string | null;
  lastPasswordChangeAt: string | null;
}

export interface FamilyRecord {
  familyId: string;
  familyName: string;
  adminIds: string[];
  memberIds: string[];
  messageCount: number;
  lastMessageAt: string | null;
  lastActivityType: string | null;
  createdAt: string | null;
}

export interface LocationRecord {
  userId: string;
  displayUserId: string;
  familyId: string | null;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  batteryPercentage: number | null;
  address: string | null;
  sharingEnabled: boolean;
  isEmergency: boolean;
  updatedAt: string | null;
}

export interface SosAlertRecord {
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
  createdAt: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolutionNote: string | null;
}

export interface AuditLogRecord {
  logId: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType: "USER" | "FAMILY" | "SOS" | "SYSTEM";
  targetId: string;
  summary: string;
  createdAt: string | null;
}

export interface DashboardStats {
  totalUsers: number;
  totalFamilies: number;
  onlineUsers: number;
  sharingLiveLocation: number;
  disabledLocationPermission: number;
  activeSosAlerts: number;
  totalMessages: number;
}

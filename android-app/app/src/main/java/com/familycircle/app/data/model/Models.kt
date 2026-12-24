package com.familycircle.app.data.model

import com.google.firebase.Timestamp

data class PermissionStatusSummary(
    val foregroundLocation: Boolean = false,
    val backgroundLocation: Boolean = false,
    val preciseLocation: Boolean = false,
    val notifications: Boolean = false,
    val camera: Boolean = false,
    val microphone: Boolean = false,
    val photosMedia: Boolean = false,
    val batteryOptimizationIgnored: Boolean = false,
    val updatedAt: Timestamp? = null
) {
    fun toMap(): Map<String, Any?> = mapOf(
        "foregroundLocation" to foregroundLocation,
        "backgroundLocation" to backgroundLocation,
        "preciseLocation" to preciseLocation,
        "notifications" to notifications,
        "camera" to camera,
        "microphone" to microphone,
        "photosMedia" to photosMedia,
        "batteryOptimizationIgnored" to batteryOptimizationIgnored,
        "updatedAt" to com.google.firebase.firestore.FieldValue.serverTimestamp()
    )
}

data class FamilyMember(
    val uid: String = "",
    val userId: String = "",
    val name: String = "",
    val phoneNumber: String = "",
    val email: String = "",
    val profileImage: String? = null,
    val familyId: String? = null,
    val familyName: String? = null,
    val role: String = "MEMBER",
    val accountStatus: String = "ACTIVE",
    val mustChangePassword: Boolean = false,
    val locationSharingEnabled: Boolean = true,
    val phoneVisibleToFamily: Boolean = true,
    val isOnline: Boolean = false,
    val lastSeen: Timestamp? = null,
    val createdAt: Timestamp? = null,
    val lastPasswordChangeAt: Timestamp? = null
)

data class MemberLocation(
    val userId: String = "",
    val displayUserId: String = "",
    val familyId: String? = null,
    val latitude: Double = 0.0,
    val longitude: Double = 0.0,
    val accuracy: Double? = null,
    val batteryPercentage: Int? = null,
    val address: String? = null,
    val sharingEnabled: Boolean = true,
    val isEmergency: Boolean = false,
    val updatedAt: Timestamp? = null
) {
    fun isLive(maxAgeMinutes: Long = 5): Boolean {
        if (!sharingEnabled) return false
        val ts = updatedAt?.toDate()?.time ?: return false
        return System.currentTimeMillis() - ts <= maxAgeMinutes * 60 * 1000
    }
}

data class ChatMessage(
    val messageId: String = "",
    val senderId: String = "",
    val senderName: String = "",
    val senderPhoto: String? = null,
    val messageType: String = "text", // text, image, voice, location, live_location, system
    val content: String = "",
    val mediaUrl: String? = null,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val liveLocationEndsAt: Timestamp? = null,
    val audioDurationMs: Long? = null,
    val replyToId: String? = null,
    val readBy: List<String> = emptyList(),
    val isDeleted: Boolean = false,
    val timestamp: Timestamp? = null
)

data class SosAlert(
    val alertId: String = "",
    val senderId: String = "",
    val senderName: String = "",
    val senderPhone: String = "",
    val familyId: String = "",
    val latitude: Double = 0.0,
    val longitude: Double = 0.0,
    val accuracy: Double? = null,
    val address: String? = null,
    val message: String = "Emergency SOS triggered!",
    val status: String = "ACTIVE", // ACTIVE, RESOLVED, CANCELLED
    val createdAt: Timestamp? = null,
    val resolvedAt: Timestamp? = null,
    val resolvedBy: String? = null,
    val resolutionNote: String? = null
)

enum class PermissionState {
    ENABLED,
    DISABLED,
    ATTENTION
}

data class PermissionItemStatus(
    val key: String,
    val title: String,
    val description: String,
    val impactIfDenied: String,
    val state: PermissionState,
    val statusLabel: String,
    val isPermanentlyDenied: Boolean = false
)

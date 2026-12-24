package com.familycircle.app.data.repository

import android.net.Uri
import com.familycircle.app.data.model.ChatMessage
import com.familycircle.app.data.model.FamilyMember
import com.familycircle.app.data.model.MemberLocation
import com.familycircle.app.data.model.PermissionStatusSummary
import com.familycircle.app.data.model.SosAlert
import com.familycircle.app.data.util.PhoneUtils
import com.google.firebase.Timestamp
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import com.google.firebase.functions.FirebaseFunctions
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.storage.FirebaseStorage
import com.google.firebase.storage.storageMetadata
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.io.File
import java.util.Date

class FamilyCircleRepository(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance(),
    private val storage: FirebaseStorage = FirebaseStorage.getInstance(),
    private val functions: FirebaseFunctions = FirebaseFunctions.getInstance()
) {

    fun currentUid(): String? = auth.currentUser?.uid

    // ======================== AUTH ========================

    suspend fun signInWithPhone(rawPhone: String, password: String): Result<FamilyMember> = runCatching {
        val normalized = PhoneUtils.normalizeE164(rawPhone)
        val authEmail = PhoneUtils.phoneToAuthEmail(normalized)

        val result = auth.signInWithEmailAndPassword(authEmail, password).await()
        val uid = result.user?.uid ?: error("Authentication failed.")

        // Force token refresh so custom claims (role, familyId, accountStatus) are fresh
        val token = result.user?.getIdToken(true)?.await()
        val status = token?.claims?.get("accountStatus") as? String
        if (status == "DISABLED") {
            auth.signOut()
            error("Your account has been deactivated by an administrator.")
        }

        val member = fetchCurrentUser() ?: error("User profile not found.")
        if (member.accountStatus == "DISABLED") {
            auth.signOut()
            error("Your account has been deactivated by an administrator.")
        }

        // Register FCM token silently
        runCatching {
            val fcmToken = FirebaseMessaging.getInstance().token.await()
            db.collection("users").document(uid).update(
                mapOf(
                    "fcmTokens" to FieldValue.arrayUnion(fcmToken),
                    "isOnline" to true,
                    "lastSeen" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
        }

        member
    }

    suspend fun fetchCurrentUser(): FamilyMember? {
        val uid = currentUid() ?: return null
        val snap = db.collection("users").document(uid).get().await()
        return snap.toObject(FamilyMember::class.java)?.copy(uid = snap.id)
    }

    fun observeCurrentUser(): Flow<FamilyMember?> = callbackFlow {
        val uid = currentUid()
        if (uid == null) {
            trySend(null)
            close()
            return@callbackFlow
        }
        val reg = db.collection("users").document(uid).addSnapshotListener { snap, _ ->
            trySend(snap?.toObject(FamilyMember::class.java)?.copy(uid = snap.id))
        }
        awaitClose { reg.remove() }
    }

    suspend fun changePassword(currentPassword: String?, newPassword: String): Result<Unit> = runCatching {
        val user = auth.currentUser ?: error("Not signed in.")
        if (!currentPassword.isNullOrEmpty() && user.email != null) {
            val credential = EmailAuthProvider.getCredential(user.email!!, currentPassword)
            user.reauthenticate(credential).await()
        }
        user.updatePassword(newPassword).await()

        // Update Firestore timestamp immediately (optional callable runs best-effort without blocking)
        db.collection("users").document(user.uid).update(
            mapOf(
                "lastPasswordChangeAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()

        runCatching {
            kotlinx.coroutines.withTimeout(3000L) {
                functions.getHttpsCallable("completePasswordChange").call().await()
            }
        }
        runCatching { user.getIdToken(true).await() }
    }

    suspend fun requestPasswordReset(rawPhone: String): Result<String> = runCatching {
        val normalized = PhoneUtils.normalizeE164(rawPhone)
        val res = functions.getHttpsCallable("requestPasswordReset")
            .call(mapOf("phoneNumber" to normalized))
            .await()
        val map = res.getData() as? Map<*, *>
        (map?.get("message") as? String)
            ?: "Your administrator has been notified to reset your password."
    }

    suspend fun signOut() {
        currentUid()?.let { uid ->
            runCatching {
                db.collection("users").document(uid).update(
                    mapOf(
                        "isOnline" to false,
                        "lastSeen" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
        }
        auth.signOut()
    }

    // ======================== PROFILE & PRIVACY ========================

    suspend fun updateProfileName(name: String): Result<Unit> = runCatching {
        val uid = currentUid() ?: error("Not signed in.")
        db.collection("users").document(uid).update(
            mapOf(
                "name" to name.trim(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun uploadProfilePhoto(uri: Uri): Result<String> = runCatching {
        val uid = currentUid() ?: error("Not signed in.")
        val ref = storage.reference.child("profiles/$uid/avatar_${System.currentTimeMillis()}.jpg")
        ref.putFile(uri).await()
        val downloadUrl = ref.downloadUrl.await().toString()
        db.collection("users").document(uid).update(
            mapOf(
                "profileImage" to downloadUrl,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
        downloadUrl
    }

    suspend fun setLocationSharingEnabled(
        enabled: Boolean,
        familyId: String?,
        displayUserId: String
    ): Result<Unit> = runCatching {
        val uid = currentUid() ?: error("Not signed in.")
        db.collection("users").document(uid).update(
            mapOf(
                "locationSharingEnabled" to enabled,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()

        // Also update locations/{uid}.sharingEnabled if doc exists (preserves last known location!)
        val locRef = db.collection("locations").document(uid)
        val snap = locRef.get().await()
        if (snap.exists()) {
            val lat = snap.getDouble("latitude") ?: 0.0
            val lng = snap.getDouble("longitude") ?: 0.0
            locRef.set(
                mapOf(
                    "userId" to uid,
                    "displayUserId" to displayUserId.take(30),
                    "familyId" to familyId,
                    "latitude" to lat,
                    "longitude" to lng,
                    "sharingEnabled" to enabled,
                    "isEmergency" to false,
                    "updatedAt" to FieldValue.serverTimestamp()
                ),
                SetOptions.merge()
            ).await()
        }
    }

    suspend fun syncPermissionSummary(summary: PermissionStatusSummary) {
        val uid = currentUid() ?: return
        runCatching {
            db.collection("users").document(uid).update(
                mapOf(
                    "permissionStatus" to summary.toMap(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
        }
    }

    // ======================== FAMILY & LOCATIONS ========================

    fun observeFamilyMembers(familyId: String): Flow<List<FamilyMember>> = callbackFlow {
        val reg = db.collection("users")
            .whereEqualTo("familyId", familyId)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.mapNotNull { doc ->
                    doc.toObject(FamilyMember::class.java)?.copy(uid = doc.id)
                } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    fun observeFamilyLocations(familyId: String): Flow<Map<String, MemberLocation>> = callbackFlow {
        val reg = db.collection("locations")
            .whereEqualTo("familyId", familyId)
            .addSnapshotListener { snap, _ ->
                val map = mutableMapOf<String, MemberLocation>()
                snap?.documents?.forEach { doc ->
                    doc.toObject(MemberLocation::class.java)?.let { loc ->
                        map[doc.id] = loc.copy(userId = doc.id)
                    }
                }
                trySend(map)
            }
        awaitClose { reg.remove() }
    }

    // ======================== SOS ALERTS ========================

    fun observeFamilySosAlerts(familyId: String): Flow<List<SosAlert>> = callbackFlow {
        val reg = db.collection("sos_alerts")
            .whereEqualTo("familyId", familyId)
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(30)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.mapNotNull { doc ->
                    doc.toObject(SosAlert::class.java)?.copy(alertId = doc.id)
                } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    suspend fun triggerSosAlert(
        sender: FamilyMember,
        latitude: Double,
        longitude: Double,
        accuracy: Double?,
        address: String?,
        message: String = "Emergency! I need help right away."
    ): Result<String> = runCatching {
        val familyId = sender.familyId ?: error("You are not assigned to a family group.")
        val ref = db.collection("sos_alerts").document()
        val data = hashMapOf(
            "alertId" to ref.id,
            "senderId" to sender.uid,
            "senderName" to sender.name,
            "senderPhone" to sender.phoneNumber,
            "familyId" to familyId,
            "latitude" to latitude,
            "longitude" to longitude,
            "accuracy" to accuracy,
            "address" to address?.take(300),
            "message" to message.take(500),
            "status" to "ACTIVE",
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        ref.set(data).await()
        ref.id
    }

    suspend fun resolveOrCancelSos(alertId: String, status: String): Result<Unit> = runCatching {
        val uid = currentUid() ?: error("Not signed in.")
        db.collection("sos_alerts").document(alertId).update(
            mapOf(
                "status" to status, // RESOLVED or CANCELLED
                "resolvedAt" to FieldValue.serverTimestamp(),
                "resolvedBy" to uid,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    // ======================== CHAT ========================

    fun observeMessages(familyId: String): Flow<List<ChatMessage>> = callbackFlow {
        val reg = db.collection("families").document(familyId)
            .collection("messages")
            .orderBy("timestamp", Query.Direction.ASCENDING)
            .limitToLast(150)
            .addSnapshotListener { snap, _ ->
                val list = snap?.documents?.mapNotNull { doc ->
                    doc.toObject(ChatMessage::class.java)?.copy(messageId = doc.id)
                } ?: emptyList()
                trySend(list)
            }
        awaitClose { reg.remove() }
    }

    suspend fun sendTextMessage(
        familyId: String,
        sender: FamilyMember,
        content: String,
        replyToId: String? = null
    ): Result<Unit> = runCatching {
        val ref = db.collection("families").document(familyId).collection("messages").document()
        val data = hashMapOf<String, Any?>(
            "messageId" to ref.id,
            "senderId" to sender.uid,
            "senderName" to sender.name,
            "senderPhoto" to sender.profileImage,
            "messageType" to "text",
            "content" to content.trim().take(4000),
            "replyToId" to replyToId,
            "readBy" to listOf(sender.uid),
            "isDeleted" to false,
            "timestamp" to FieldValue.serverTimestamp()
        )
        ref.set(data).await()
    }

    suspend fun sendImageMessage(
        familyId: String,
        sender: FamilyMember,
        imageUri: Uri,
        caption: String = ""
    ): Result<Unit> = runCatching {
        val path = "families/$familyId/chat/images/${sender.uid}_${System.currentTimeMillis()}.jpg"
        val ref = storage.reference.child(path)
        val metadata = storageMetadata {
            contentType = "image/jpeg"
            setCustomMetadata("senderId", sender.uid)
        }
        ref.putFile(imageUri, metadata).await()
        val url = ref.downloadUrl.await().toString()

        val msgRef = db.collection("families").document(familyId).collection("messages").document()
        msgRef.set(
            hashMapOf(
                "messageId" to msgRef.id,
                "senderId" to sender.uid,
                "senderName" to sender.name,
                "senderPhoto" to sender.profileImage,
                "messageType" to "image",
                "content" to caption.take(4000),
                "mediaUrl" to url,
                "readBy" to listOf(sender.uid),
                "isDeleted" to false,
                "timestamp" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun sendVoiceMessage(
        familyId: String,
        sender: FamilyMember,
        audioFile: File,
        durationMs: Long
    ): Result<Unit> = runCatching {
        val path = "families/$familyId/chat/voice/${sender.uid}_${System.currentTimeMillis()}.m4a"
        val ref = storage.reference.child(path)
        val metadata = storageMetadata {
            contentType = "audio/mp4"
            setCustomMetadata("senderId", sender.uid)
        }
        ref.putFile(Uri.fromFile(audioFile), metadata).await()
        val url = ref.downloadUrl.await().toString()

        val msgRef = db.collection("families").document(familyId).collection("messages").document()
        msgRef.set(
            hashMapOf(
                "messageId" to msgRef.id,
                "senderId" to sender.uid,
                "senderName" to sender.name,
                "senderPhoto" to sender.profileImage,
                "messageType" to "voice",
                "content" to "Voice message",
                "mediaUrl" to url,
                "audioDurationMs" to durationMs,
                "readBy" to listOf(sender.uid),
                "isDeleted" to false,
                "timestamp" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun sendLocationMessage(
        familyId: String,
        sender: FamilyMember,
        latitude: Double,
        longitude: Double,
        isLive: Boolean,
        durationMinutes: Int? = null
    ): Result<Unit> = runCatching {
        val msgRef = db.collection("families").document(familyId).collection("messages").document()
        val endsAt = if (isLive && durationMinutes != null) {
            Timestamp(Date(System.currentTimeMillis() + durationMinutes * 60_000L))
        } else null

        msgRef.set(
            hashMapOf<String, Any?>(
                "messageId" to msgRef.id,
                "senderId" to sender.uid,
                "senderName" to sender.name,
                "senderPhoto" to sender.profileImage,
                "messageType" to if (isLive) "live_location" else "location",
                "content" to if (isLive) "Sharing live location for $durationMinutes min" else "Shared current location",
                "latitude" to latitude,
                "longitude" to longitude,
                "liveLocationEndsAt" to endsAt,
                "readBy" to listOf(sender.uid),
                "isDeleted" to false,
                "timestamp" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun markMessageRead(familyId: String, messageId: String) {
        val uid = currentUid() ?: return
        runCatching {
            db.collection("families").document(familyId)
                .collection("messages").document(messageId)
                .update("readBy", FieldValue.arrayUnion(uid))
                .await()
        }
    }

    suspend fun deleteMessage(familyId: String, messageId: String): Result<Unit> = runCatching {
        db.collection("families").document(familyId)
            .collection("messages").document(messageId)
            .update(
                mapOf(
                    "isDeleted" to true,
                    "content" to "This message was deleted",
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
    }
}

package com.familycircle.app.data.service

import com.familycircle.app.data.util.NotificationHelper
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class FamilyCircleMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        val uid = FirebaseAuth.getInstance().currentUser?.uid ?: return
        FirebaseFirestore.getInstance()
            .collection("users")
            .document(uid)
            .update("fcmTokens", FieldValue.arrayUnion(token))
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val type = message.data["type"] ?: ""
        val isEmergency = type == "SOS_ALERT"
        val title = message.notification?.title ?: message.data["title"] ?: if (isEmergency) "SOS Emergency Alert" else "FamilyCircle"
        val body = message.notification?.body ?: message.data["body"] ?: "New update in your family circle."

        NotificationHelper.showPushNotification(
            context = this,
            title = title,
            body = body,
            isEmergency = isEmergency
        )
    }
}

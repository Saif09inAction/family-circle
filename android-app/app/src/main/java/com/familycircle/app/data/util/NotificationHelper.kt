package com.familycircle.app.data.util

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.familycircle.app.MainActivity
import com.familycircle.app.R

object NotificationHelper {
    const val CHANNEL_LOCATION = "familycircle_location"
    const val CHANNEL_SOS = "familycircle_sos"
    const val CHANNEL_GENERAL = "familycircle_general"
    const val NOTIFICATION_ID_LOCATION = 1001

    fun createChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(NotificationManager::class.java) ?: return

        val locationChannel = NotificationChannel(
            CHANNEL_LOCATION,
            context.getString(R.string.channel_location_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = context.getString(R.string.channel_location_desc)
            setShowBadge(false)
        }

        val sosChannel = NotificationChannel(
            CHANNEL_SOS,
            context.getString(R.string.channel_sos_name),
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = context.getString(R.string.channel_sos_desc)
            enableVibration(true)
            enableLights(true)
        }

        val generalChannel = NotificationChannel(
            CHANNEL_GENERAL,
            context.getString(R.string.channel_general_name),
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = context.getString(R.string.channel_general_desc)
        }

        manager.createNotificationChannels(listOf(locationChannel, sosChannel, generalChannel))
    }

    fun showPushNotification(
        context: Context,
        title: String,
        body: String,
        isEmergency: Boolean
    ) {
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            System.currentTimeMillis().toInt(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val channel = if (isEmergency) CHANNEL_SOS else CHANNEL_GENERAL
        val builder = NotificationCompat.Builder(context, channel)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(if (isEmergency) NotificationCompat.PRIORITY_MAX else NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)

        val manager = context.getSystemService(NotificationManager::class.java)
        manager?.notify((System.currentTimeMillis() and 0x7FFFFFFF).toInt(), builder.build())
    }
}

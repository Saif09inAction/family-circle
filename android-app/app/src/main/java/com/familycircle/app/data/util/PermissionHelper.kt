package com.familycircle.app.data.util

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.familycircle.app.data.model.PermissionItemStatus
import com.familycircle.app.data.model.PermissionState
import com.familycircle.app.data.model.PermissionStatusSummary

object PermissionHelper {

    fun isGranted(context: Context, permission: String): Boolean {
        return ContextCompat.checkSelfPermission(context, permission) ==
            PackageManager.PERMISSION_GRANTED
    }

    fun hasForegroundLocation(context: Context): Boolean {
        return isGranted(context, Manifest.permission.ACCESS_FINE_LOCATION) ||
            isGranted(context, Manifest.permission.ACCESS_COARSE_LOCATION)
    }

    fun hasPreciseLocation(context: Context): Boolean {
        return isGranted(context, Manifest.permission.ACCESS_FINE_LOCATION)
    }

    fun hasBackgroundLocation(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            isGranted(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION)
        } else {
            hasForegroundLocation(context)
        }
    }

    fun hasNotificationPermission(context: Context): Boolean {
        val runtimeOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            isGranted(context, Manifest.permission.POST_NOTIFICATIONS)
        } else true
        return runtimeOk && NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    fun hasCamera(context: Context): Boolean = isGranted(context, Manifest.permission.CAMERA)

    fun hasMicrophone(context: Context): Boolean =
        isGranted(context, Manifest.permission.RECORD_AUDIO)

    fun hasFullMedia(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            isGranted(context, Manifest.permission.READ_MEDIA_IMAGES)
        } else {
            isGranted(context, Manifest.permission.READ_EXTERNAL_STORAGE)
        }
    }

    fun hasPartialMedia(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            isGranted(context, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) &&
                !hasFullMedia(context)
        } else false
    }

    fun buildSummary(context: Context): PermissionStatusSummary {
        return PermissionStatusSummary(
            foregroundLocation = hasForegroundLocation(context),
            backgroundLocation = hasBackgroundLocation(context),
            preciseLocation = hasPreciseLocation(context),
            notifications = hasNotificationPermission(context),
            camera = hasCamera(context),
            microphone = hasMicrophone(context),
            photosMedia = hasFullMedia(context) || hasPartialMedia(context),
            batteryOptimizationIgnored = LocationUtils.isIgnoringBatteryOptimizations(context)
        )
    }

    fun isPermanentlyDenied(
        activity: Activity?,
        permission: String,
        wasAskedBefore: Boolean
    ): Boolean {
        if (activity == null || !wasAskedBefore) return false
        return !isGranted(activity, permission) &&
            !ActivityCompat.shouldShowRequestPermissionRationale(activity, permission)
    }

    fun evaluateAllPermissions(
        context: Context,
        activity: Activity?,
        askedPermissions: Set<String>
    ): List<PermissionItemStatus> {
        val fgGranted = hasForegroundLocation(context)
        val bgGranted = hasBackgroundLocation(context)
        val preciseGranted = hasPreciseLocation(context)
        val notifGranted = hasNotificationPermission(context)
        val camGranted = hasCamera(context)
        val micGranted = hasMicrophone(context)
        val mediaFull = hasFullMedia(context)
        val mediaPartial = hasPartialMedia(context)
        val batteryOk = LocationUtils.isIgnoringBatteryOptimizations(context)

        val mediaPerm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            Manifest.permission.READ_MEDIA_IMAGES
        } else {
            Manifest.permission.READ_EXTERNAL_STORAGE
        }

        return listOf(
            PermissionItemStatus(
                key = "fg_location",
                title = "Location Access (Foreground)",
                description = "Allows showing your live position on the family map while using the app.",
                impactIfDenied = "Family members won't see your location or receive GPS with SOS alerts.",
                state = if (fgGranted) PermissionState.ENABLED else PermissionState.DISABLED,
                statusLabel = if (fgGranted) "ENABLED" else "DISABLED",
                isPermanentlyDenied = isPermanentlyDenied(
                    activity,
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    askedPermissions.contains(Manifest.permission.ACCESS_FINE_LOCATION)
                )
            ),
            PermissionItemStatus(
                key = "bg_location",
                title = "Background Location",
                description = "Keeps safety location updates accurate when the app is minimized.",
                impactIfDenied = "Location updates pause whenever the screen turns off or app is closed.",
                state = when {
                    bgGranted -> PermissionState.ENABLED
                    fgGranted -> PermissionState.ATTENTION
                    else -> PermissionState.DISABLED
                },
                statusLabel = when {
                    bgGranted -> "ENABLED"
                    fgGranted -> "REQUIRES ATTENTION"
                    else -> "DISABLED"
                },
                isPermanentlyDenied = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
                    isPermanentlyDenied(
                        activity,
                        Manifest.permission.ACCESS_BACKGROUND_LOCATION,
                        askedPermissions.contains(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
                    )
            ),
            PermissionItemStatus(
                key = "precise_location",
                title = "Precise Location",
                description = "Provides exact street-level GPS accuracy for emergencies and navigation.",
                impactIfDenied = "Only approximate city-block location can be shared with your family.",
                state = when {
                    preciseGranted -> PermissionState.ENABLED
                    fgGranted -> PermissionState.ATTENTION
                    else -> PermissionState.DISABLED
                },
                statusLabel = when {
                    preciseGranted -> "ENABLED"
                    fgGranted -> "APPROXIMATE ONLY"
                    else -> "DISABLED"
                },
                isPermanentlyDenied = isPermanentlyDenied(
                    activity,
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    askedPermissions.contains(Manifest.permission.ACCESS_FINE_LOCATION)
                )
            ),
            PermissionItemStatus(
                key = "notifications",
                title = "Notifications",
                description = "Delivers instant high-priority SOS alerts and private family chat messages.",
                impactIfDenied = "You may miss urgent emergency alerts and incoming family messages.",
                state = if (notifGranted) PermissionState.ENABLED else PermissionState.DISABLED,
                statusLabel = if (notifGranted) "ENABLED" else "DISABLED",
                isPermanentlyDenied = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                    isPermanentlyDenied(
                        activity,
                        Manifest.permission.POST_NOTIFICATIONS,
                        askedPermissions.contains(Manifest.permission.POST_NOTIFICATIONS)
                    )
            ),
            PermissionItemStatus(
                key = "camera",
                title = "Camera",
                description = "Take photos to share inside your private family chat or update your profile photo.",
                impactIfDenied = "In-app camera capture won't be available.",
                state = if (camGranted) PermissionState.ENABLED else PermissionState.DISABLED,
                statusLabel = if (camGranted) "ENABLED" else "DISABLED",
                isPermanentlyDenied = isPermanentlyDenied(
                    activity,
                    Manifest.permission.CAMERA,
                    askedPermissions.contains(Manifest.permission.CAMERA)
                )
            ),
            PermissionItemStatus(
                key = "microphone",
                title = "Microphone",
                description = "Record and send quick voice notes inside the family group chat.",
                impactIfDenied = "Voice messaging will be disabled.",
                state = if (micGranted) PermissionState.ENABLED else PermissionState.DISABLED,
                statusLabel = if (micGranted) "ENABLED" else "DISABLED",
                isPermanentlyDenied = isPermanentlyDenied(
                    activity,
                    Manifest.permission.RECORD_AUDIO,
                    askedPermissions.contains(Manifest.permission.RECORD_AUDIO)
                )
            ),
            PermissionItemStatus(
                key = "photos_media",
                title = "Photos & Media",
                description = "Select images from your gallery to share in chat or set your avatar.",
                impactIfDenied = "Gallery photo selection may require system picker or be unavailable.",
                state = when {
                    mediaFull -> PermissionState.ENABLED
                    mediaPartial -> PermissionState.ATTENTION
                    else -> PermissionState.DISABLED
                },
                statusLabel = when {
                    mediaFull -> "ENABLED"
                    mediaPartial -> "LIMITED ACCESS"
                    else -> "DISABLED"
                },
                isPermanentlyDenied = isPermanentlyDenied(
                    activity,
                    mediaPerm,
                    askedPermissions.contains(mediaPerm)
                )
            ),
            PermissionItemStatus(
                key = "battery",
                title = "Battery & Background Activity",
                description = "Prevents Android from throttling background GPS updates during long trips or SOS emergencies.",
                impactIfDenied = "Aggressive battery saving may delay live location updates.",
                state = if (batteryOk) PermissionState.ENABLED else PermissionState.ATTENTION,
                statusLabel = if (batteryOk) "UNRESTRICTED" else "REQUIRES ATTENTION",
                isPermanentlyDenied = true // Opens system settings screen
            )
        )
    }

    fun openAppSettings(context: Context) {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", context.packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    fun openNotificationSettings(context: Context) {
        val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
            putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    fun openBatteryOptimizationSettings(context: Context) {
        try {
            val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            context.startActivity(
                Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            )
        }
    }
}

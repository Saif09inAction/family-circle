package com.familycircle.app.data.service

import android.annotation.SuppressLint
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import com.familycircle.app.data.util.LocationUtils
import com.familycircle.app.data.util.NotificationHelper
import com.familycircle.app.data.util.PermissionHelper
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class LocationTrackingService : Service() {

    companion object {
        const val ACTION_START = "com.familycircle.app.START_LOCATION"
        const val ACTION_STOP = "com.familycircle.app.STOP_LOCATION"
        const val ACTION_SET_EMERGENCY = "com.familycircle.app.SET_EMERGENCY"
        const val EXTRA_EMERGENCY = "extra_emergency"
        const val EXTRA_FAMILY_ID = "extra_family_id"
        const val EXTRA_USER_ID_DISPLAY = "extra_user_id_display"

        fun start(context: Context, familyId: String?, displayUserId: String, emergency: Boolean = false) {
            if (!PermissionHelper.hasForegroundLocation(context)) return
            val intent = Intent(context, LocationTrackingService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_FAMILY_ID, familyId)
                putExtra(EXTRA_USER_ID_DISPLAY, displayUserId)
                putExtra(EXTRA_EMERGENCY, emergency)
            }
            context.startForegroundService(intent)
        }

        fun stop(context: Context) {
            val intent = Intent(context, LocationTrackingService::class.java).apply {
                action = ACTION_STOP
            }
            context.startService(intent)
        }
    }

    private lateinit var fusedClient: FusedLocationProviderClient
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var isEmergency = false
    private var familyId: String? = null
    private var displayUserId: String = ""
    private var callback: LocationCallback? = null

    override fun onCreate() {
        super.onCreate()
        fusedClient = LocationServices.getFusedLocationProviderClient(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopUpdates()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_SET_EMERGENCY -> {
                isEmergency = intent.getBooleanExtra(EXTRA_EMERGENCY, false)
                startLocationUpdates()
            }
            else -> {
                familyId = intent?.getStringExtra(EXTRA_FAMILY_ID)
                displayUserId = intent?.getStringExtra(EXTRA_USER_ID_DISPLAY) ?: ""
                isEmergency = intent?.getBooleanExtra(EXTRA_EMERGENCY, false) ?: false
                val notification = NotificationCompat.Builder(this, NotificationHelper.CHANNEL_LOCATION)
                    .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                    .setContentTitle(if (isEmergency) "Emergency SOS Active" else "FamilyCircle Safety")
                    .setContentText(
                        if (isEmergency) "Sharing live emergency location with your family."
                        else "Location sharing is active for your family circle."
                    )
                    .setOngoing(true)
                    .build()
                startForeground(NotificationHelper.NOTIFICATION_ID_LOCATION, notification)
                startLocationUpdates()
            }
        }
        return START_STICKY
    }

    @SuppressLint("MissingPermission")
    private fun startLocationUpdates() {
        if (!PermissionHelper.hasForegroundLocation(this)) {
            stopSelf()
            return
        }
        stopUpdates()

        val intervalMs = if (isEmergency) 5_000L else 30_000L
        val request = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, intervalMs)
            .setMinUpdateIntervalMillis(if (isEmergency) 3_000L else 15_000L)
            .setMinUpdateDistanceMeters(if (isEmergency) 5f else 15f)
            .build()

        callback = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) {
                val loc = result.lastLocation ?: return
                val uid = FirebaseAuth.getInstance().currentUser?.uid ?: return
                serviceScope.launch {
                    val address = LocationUtils.reverseGeocode(
                        this@LocationTrackingService,
                        loc.latitude,
                        loc.longitude
                    )
                    val battery = LocationUtils.getBatteryPercentage(this@LocationTrackingService)

                    val data = mutableMapOf<String, Any?>(
                        "userId" to uid,
                        "displayUserId" to displayUserId.take(30),
                        "familyId" to familyId,
                        "latitude" to loc.latitude,
                        "longitude" to loc.longitude,
                        "accuracy" to loc.accuracy.toDouble(),
                        "batteryPercentage" to battery,
                        "address" to address?.take(300),
                        "sharingEnabled" to true,
                        "isEmergency" to isEmergency,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )

                    FirebaseFirestore.getInstance()
                        .collection("locations")
                        .document(uid)
                        .set(data, SetOptions.merge())

                    FirebaseFirestore.getInstance()
                        .collection("users")
                        .document(uid)
                        .update(
                            mapOf(
                                "isOnline" to true,
                                "lastSeen" to FieldValue.serverTimestamp()
                            )
                        )
                }
            }
        }

        fusedClient.requestLocationUpdates(request, callback!!, Looper.getMainLooper())
    }

    private fun stopUpdates() {
        callback?.let { fusedClient.removeLocationUpdates(it) }
        callback = null
    }

    override fun onDestroy() {
        stopUpdates()
        serviceScope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}

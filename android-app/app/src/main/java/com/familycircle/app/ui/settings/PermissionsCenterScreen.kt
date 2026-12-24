package com.familycircle.app.ui.settings

import android.Manifest
import android.app.Activity
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Security
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.familycircle.app.data.local.PreferencesManager
import com.familycircle.app.data.model.FamilyMember
import com.familycircle.app.data.model.PermissionItemStatus
import com.familycircle.app.data.model.PermissionState
import com.familycircle.app.data.repository.FamilyCircleRepository
import com.familycircle.app.data.service.LocationTrackingService
import com.familycircle.app.data.util.PermissionHelper
import com.familycircle.app.ui.theme.Slate500
import com.familycircle.app.ui.theme.StatusGreen
import com.familycircle.app.ui.theme.StatusGreenBg
import com.familycircle.app.ui.theme.StatusOrange
import com.familycircle.app.ui.theme.StatusOrangeBg
import com.familycircle.app.ui.theme.StatusRed
import com.familycircle.app.ui.theme.StatusRedBg
import com.familycircle.app.ui.theme.TealContainer
import com.familycircle.app.ui.theme.TealPrimary
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PermissionsCenterScreen(
    currentUser: FamilyMember,
    repository: FamilyCircleRepository,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val activity = context as? Activity
    val scope = rememberCoroutineScope()
    val prefs = remember { PreferencesManager(context) }

    var askedSet by remember { mutableStateOf(setOf<String>()) }
    var items by remember {
        mutableStateOf(PermissionHelper.evaluateAllPermissions(context, activity, emptySet()))
    }
    var sharingEnabled by remember(currentUser.locationSharingEnabled) {
        mutableStateOf(currentUser.locationSharingEnabled)
    }

    fun refreshPermissions() {
        val next = PermissionHelper.evaluateAllPermissions(context, activity, askedSet)
        items = next
        scope.launch {
            repository.syncPermissionSummary(PermissionHelper.buildSummary(context))
        }
    }

    // Dynamically re-check permissions on every ON_RESUME lifecycle event
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                refreshPermissions()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val singlePermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { refreshPermissions() }

    val multiPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { refreshPermissions() }

    fun markAndRequest(permission: String) {
        askedSet = askedSet + permission
        scope.launch { prefs.markPermissionAsked(permission) }
        singlePermLauncher.launch(permission)
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Permissions & App Access", fontWeight = FontWeight.Bold) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                }
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Independent Location Sharing toggle
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = TealContainer),
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Filled.LocationOn, contentDescription = null, tint = TealPrimary)
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                "Live Location Sharing",
                                fontWeight = FontWeight.Bold,
                                style = MaterialTheme.typography.titleSmall
                            )
                            Text(
                                "Pause or resume sharing with your family independently of Android permissions.",
                                style = MaterialTheme.typography.bodySmall,
                                color = Slate500
                            )
                        }
                        Switch(
                            checked = sharingEnabled,
                            onCheckedChange = { enabled ->
                                sharingEnabled = enabled
                                scope.launch {
                                    repository.setLocationSharingEnabled(
                                        enabled = enabled,
                                        familyId = currentUser.familyId,
                                        displayUserId = currentUser.userId
                                    )
                                    if (enabled && PermissionHelper.hasForegroundLocation(context)) {
                                        LocationTrackingService.start(
                                            context, currentUser.familyId, currentUser.userId
                                        )
                                    } else {
                                        LocationTrackingService.stop(context)
                                    }
                                }
                            }
                        )
                    }
                }
            }

            item {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.padding(top = 4.dp)
                ) {
                    Icon(Icons.Filled.Security, contentDescription = null, tint = TealPrimary)
                    Spacer(Modifier.width(8.dp))
                    Text(
                        "Live Device Permission Status",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }

            items(items, key = { it.key }) { item ->
                PermissionStatusCard(
                    item = item,
                    onEnable = {
                        when (item.key) {
                            "fg_location", "precise_location" -> {
                                val perms = arrayOf(
                                    Manifest.permission.ACCESS_FINE_LOCATION,
                                    Manifest.permission.ACCESS_COARSE_LOCATION
                                )
                                askedSet = askedSet + perms
                                multiPermLauncher.launch(perms)
                            }
                            "bg_location" -> {
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                                    if (PermissionHelper.hasForegroundLocation(context)) {
                                        markAndRequest(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
                                    } else {
                                        multiPermLauncher.launch(
                                            arrayOf(
                                                Manifest.permission.ACCESS_FINE_LOCATION,
                                                Manifest.permission.ACCESS_COARSE_LOCATION
                                            )
                                        )
                                    }
                                }
                            }
                            "notifications" -> {
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                    markAndRequest(Manifest.permission.POST_NOTIFICATIONS)
                                } else {
                                    PermissionHelper.openNotificationSettings(context)
                                }
                            }
                            "camera" -> markAndRequest(Manifest.permission.CAMERA)
                            "microphone" -> markAndRequest(Manifest.permission.RECORD_AUDIO)
                            "photos_media" -> {
                                val perm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                    Manifest.permission.READ_MEDIA_IMAGES
                                } else {
                                    Manifest.permission.READ_EXTERNAL_STORAGE
                                }
                                markAndRequest(perm)
                            }
                            "battery" -> PermissionHelper.openBatteryOptimizationSettings(context)
                        }
                    },
                    onOpenSettings = {
                        when (item.key) {
                            "notifications" -> PermissionHelper.openNotificationSettings(context)
                            "battery" -> PermissionHelper.openBatteryOptimizationSettings(context)
                            else -> PermissionHelper.openAppSettings(context)
                        }
                    }
                )
            }

            item { Spacer(Modifier.height(24.dp)) }
        }
    }
}

@Composable
private fun PermissionStatusCard(
    item: PermissionItemStatus,
    onEnable: () -> Unit,
    onOpenSettings: () -> Unit
) {
    val (bgColor, fgColor) = when (item.state) {
        PermissionState.ENABLED -> StatusGreenBg to StatusGreen
        PermissionState.ATTENTION -> StatusOrangeBg to StatusOrange
        PermissionState.DISABLED -> StatusRedBg to StatusRed
    }

    Card(
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(16.dp),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = item.title,
                    fontWeight = FontWeight.SemiBold,
                    style = MaterialTheme.typography.bodyLarge,
                    modifier = Modifier.weight(1f)
                )
                Surface(color = bgColor, shape = RoundedCornerShape(8.dp)) {
                    Text(
                        text = item.statusLabel,
                        color = fgColor,
                        fontWeight = FontWeight.Bold,
                        fontSize = 10.sp,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
            }

            Text(
                text = item.description,
                style = MaterialTheme.typography.bodySmall,
                color = Slate500
            )

            if (item.state != PermissionState.ENABLED) {
                Text(
                    text = "Impact: ${item.impactIfDenied}",
                    style = MaterialTheme.typography.labelSmall,
                    color = fgColor
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (!item.isPermanentlyDenied) {
                        Button(onClick = onEnable, modifier = Modifier.weight(1f)) {
                            Text("Enable Permission", fontSize = 12.sp)
                        }
                    }
                    OutlinedButton(onClick = onOpenSettings, modifier = Modifier.weight(1f)) {
                        Icon(Icons.Filled.OpenInNew, contentDescription = null)
                        Spacer(Modifier.width(4.dp))
                        Text("Open Settings", fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

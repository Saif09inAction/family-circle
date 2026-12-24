package com.familycircle.app.ui.map

import android.annotation.SuppressLint
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BatteryChargingFull
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Directions
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.LocationOff
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SmallFloatingActionButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.familycircle.app.data.model.FamilyMember
import com.familycircle.app.data.model.MemberLocation
import com.familycircle.app.data.model.SosAlert
import com.familycircle.app.data.repository.FamilyCircleRepository
import com.familycircle.app.data.service.LocationTrackingService
import com.familycircle.app.data.util.LocationUtils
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
import com.google.android.gms.location.LocationServices
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.LatLngBounds
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.MapProperties
import com.google.maps.android.compose.MapUiSettings
import com.google.maps.android.compose.MarkerComposable
import com.google.maps.android.compose.MarkerState
import com.google.maps.android.compose.rememberCameraPositionState
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

@SuppressLint("MissingPermission")
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MapScreen(
    currentUser: FamilyMember,
    repository: FamilyCircleRepository,
    onNavigateToChat: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val familyId = currentUser.familyId

    val members by remember(familyId) {
        if (familyId != null) repository.observeFamilyMembers(familyId) else flowOf(emptyList())
    }.collectAsState(initial = emptyList())

    val locations by remember(familyId) {
        if (familyId != null) repository.observeFamilyLocations(familyId) else flowOf(emptyMap())
    }.collectAsState(initial = emptyMap())

    val sosAlerts by remember(familyId) {
        if (familyId != null) repository.observeFamilySosAlerts(familyId) else flowOf(emptyList())
    }.collectAsState(initial = emptyList())

    val activeSos = sosAlerts.firstOrNull { it.status == "ACTIVE" }
    val hasLocPerm = remember { PermissionHelper.hasForegroundLocation(context) }

    var selectedMember by remember { mutableStateOf<FamilyMember?>(null) }
    var viewingProfileMember by remember { mutableStateOf<FamilyMember?>(null) }
    var showSosConfirm by remember { mutableStateOf(false) }
    var showSosHistory by remember { mutableStateOf(false) }
    var myLatLng by remember { mutableStateOf<LatLng?>(null) }

    val cameraState = rememberCameraPositionState {
        position = CameraPosition.fromLatLngZoom(LatLng(20.5937, 78.9629), 5f)
    }

    // Start foreground tracking when permitted & sharing enabled
    LaunchedEffect(hasLocPerm, currentUser.locationSharingEnabled, familyId) {
        if (hasLocPerm && currentUser.locationSharingEnabled) {
            LocationTrackingService.start(
                context = context,
                familyId = familyId,
                displayUserId = currentUser.userId,
                emergency = activeSos?.senderId == currentUser.uid
            )
            runCatching {
                val fused = LocationServices.getFusedLocationProviderClient(context)
                val loc = fused.lastLocation.await()
                if (loc != null) {
                    val latLng = LatLng(loc.latitude, loc.longitude)
                    myLatLng = latLng
                    cameraState.animate(CameraUpdateFactory.newLatLngZoom(latLng, 15f))
                }
            }
        } else if (!currentUser.locationSharingEnabled) {
            LocationTrackingService.stop(context)
        }
    }

    Box(modifier = Modifier.fillMaxSize()) {
        GoogleMap(
            modifier = Modifier.fillMaxSize(),
            cameraPositionState = cameraState,
            properties = MapProperties(isMyLocationEnabled = hasLocPerm),
            uiSettings = MapUiSettings(
                myLocationButtonEnabled = false,
                zoomControlsEnabled = false,
                compassEnabled = true
            )
        ) {
            members.forEach { member ->
                val loc = locations[member.uid] ?: return@forEach
                val latLng = LatLng(loc.latitude, loc.longitude)
                val isLive = member.locationSharingEnabled && loc.isLive()

                MarkerComposable(
                    keys = arrayOf(member.uid, member.name, loc.updatedAt?.seconds ?: 0L, isLive),
                    state = MarkerState(position = latLng),
                    title = member.name,
                    onClick = {
                        selectedMember = member
                        true
                    }
                ) {
                    MemberMapMarker(
                        member = member,
                        isLive = isLive,
                        isEmergency = activeSos?.senderId == member.uid
                    )
                }
            }
        }

        // Top Overlay: Active SOS Alert Banner or Sharing Paused Chip
        Column(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth()
                .padding(top = 48.dp, start = 16.dp, end = 16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (activeSos != null) {
                SosActiveBanner(
                    alert = activeSos,
                    isSender = activeSos.senderId == currentUser.uid,
                    onNavigate = {
                        LocationUtils.openGoogleMapsNavigation(
                            context,
                            activeSos.latitude,
                            activeSos.longitude
                        )
                    },
                    onCall = {
                        if (activeSos.senderPhone.isNotBlank()) {
                            LocationUtils.openDialer(context, activeSos.senderPhone)
                        }
                    },
                    onResolve = {
                        scope.launch {
                            repository.resolveOrCancelSos(
                                activeSos.alertId,
                                if (activeSos.senderId == currentUser.uid) "CANCELLED" else "RESOLVED"
                            )
                        }
                    }
                )
            } else if (!currentUser.locationSharingEnabled) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = StatusOrangeBg,
                    shadowElevation = 4.dp,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Filled.LocationOff, contentDescription = null, tint = StatusOrange)
                        Spacer(Modifier.width(10.dp))
                        Text(
                            "Your location sharing is paused. Others see only your last known location.",
                            style = MaterialTheme.typography.bodySmall,
                            color = StatusOrange,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }
            }
        }

        // Right-side Map Controls (Center on Me, Fit All, SOS History)
        Column(
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(end = 16.dp, bottom = 20.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            SmallFloatingActionButton(
                onClick = { showSosHistory = true },
                containerColor = Color.White,
                contentColor = TealPrimary
            ) {
                Icon(Icons.Filled.History, contentDescription = "SOS History")
            }

            SmallFloatingActionButton(
                onClick = {
                    scope.launch {
                        val validCoords = locations.values.map { LatLng(it.latitude, it.longitude) }
                        if (validCoords.size >= 2) {
                            val bounds = LatLngBounds.builder().apply {
                                validCoords.forEach { include(it) }
                            }.build()
                            cameraState.animate(CameraUpdateFactory.newLatLngBounds(bounds, 140))
                        } else if (validCoords.size == 1) {
                            cameraState.animate(CameraUpdateFactory.newLatLngZoom(validCoords.first(), 15f))
                        }
                    }
                },
                containerColor = Color.White,
                contentColor = TealPrimary
            ) {
                Icon(Icons.Filled.Groups, contentDescription = "Show all family members")
            }

            FloatingActionButton(
                onClick = {
                    scope.launch {
                        myLatLng?.let {
                            cameraState.animate(CameraUpdateFactory.newLatLngZoom(it, 16f))
                        } ?: locations[currentUser.uid]?.let {
                            cameraState.animate(
                                CameraUpdateFactory.newLatLngZoom(LatLng(it.latitude, it.longitude), 16f)
                            )
                        }
                    }
                },
                containerColor = Color.White,
                contentColor = TealPrimary
            ) {
                Icon(Icons.Filled.MyLocation, contentDescription = "Center on me")
            }
        }

        // Floating Hold-to-SOS Button (bottom-left)
        SosHoldButton(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .padding(start = 16.dp, bottom = 20.dp),
            onTrigger = { showSosConfirm = true }
        )
    }

    // Selected Member Bottom Sheet
    val member = selectedMember
    if (member != null) {
        val loc = locations[member.uid]
        MemberDetailSheet(
            member = member,
            location = loc,
            myLocation = myLatLng,
            onDismiss = { selectedMember = null },
            onDirections = {
                loc?.let { LocationUtils.openGoogleMapsNavigation(context, it.latitude, it.longitude) }
            },
            onChat = {
                selectedMember = null
                onNavigateToChat()
            },
            onViewProfile = {
                viewingProfileMember = member
                selectedMember = null
            }
        )
    }

    // Profile Quick View Dialog
    viewingProfileMember?.let { prof ->
        AlertDialog(
            onDismissRequest = { viewingProfileMember = null },
            title = { Text(prof.name) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Role: ${prof.role}", style = MaterialTheme.typography.bodySmall)
                    if (prof.phoneVisibleToFamily) {
                        Text("Phone: ${prof.phoneNumber}", style = MaterialTheme.typography.bodySmall)
                    }
                    Text("Family: ${prof.familyName ?: "Family Group"}", style = MaterialTheme.typography.bodySmall)
                    Text(
                        "Status: ${if (prof.isOnline) "Online" else "Offline"}",
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = { viewingProfileMember = null }) { Text("Close") }
            }
        )
    }

    // SOS Confirmation Dialog
    if (showSosConfirm) {
        AlertDialog(
            onDismissRequest = { showSosConfirm = false },
            icon = { Icon(Icons.Filled.Warning, contentDescription = null, tint = StatusRed) },
            title = { Text("Send Emergency SOS?") },
            text = {
                Text(
                    "This will immediately notify all authorized family members and administrators with your current GPS location and enable high-frequency updates."
                )
            },
            confirmButton = {
                Button(
                    colors = ButtonDefaults.buttonColors(containerColor = StatusRed),
                    onClick = {
                        showSosConfirm = false
                        scope.launch {
                            val lat = myLatLng?.latitude ?: locations[currentUser.uid]?.latitude ?: 0.0
                            val lng = myLatLng?.longitude ?: locations[currentUser.uid]?.longitude ?: 0.0
                            val addr = if (lat != 0.0 || lng != 0.0) {
                                LocationUtils.reverseGeocode(context, lat, lng)
                            } else null
                            repository.triggerSosAlert(
                                sender = currentUser,
                                latitude = lat,
                                longitude = lng,
                                accuracy = null,
                                address = addr
                            )
                        }
                    }
                ) { Text("Send SOS Now") }
            },
            dismissButton = {
                TextButton(onClick = { showSosConfirm = false }) { Text("Cancel") }
            }
        )
    }

    // SOS History Sheet
    if (showSosHistory) {
        ModalBottomSheet(
            onDismissRequest = { showSosHistory = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 12.dp)
            ) {
                Text(
                    "Emergency History",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold
                )
                Spacer(Modifier.height(12.dp))
                if (sosAlerts.isEmpty()) {
                    Text(
                        "No SOS alerts recorded in your family group.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Slate500,
                        modifier = Modifier.padding(vertical = 24.dp)
                    )
                } else {
                    LazyColumn(
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.height(340.dp)
                    ) {
                        items(sosAlerts) { alert ->
                            Card(
                                colors = CardDefaults.cardColors(
                                    containerColor = if (alert.status == "ACTIVE") StatusRedBg else Color(0xFFF1F5F9)
                                )
                            ) {
                                Column(modifier = Modifier.padding(14.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(alert.senderName, fontWeight = FontWeight.SemiBold)
                                        Text(
                                            alert.status,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (alert.status == "ACTIVE") StatusRed else Slate500,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                    Text(alert.message, style = MaterialTheme.typography.bodySmall)
                                    Text(
                                        "Updated ${LocationUtils.formatRelativeTime(alert.createdAt?.toDate()?.time)}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = Slate500
                                    )
                                }
                            }
                        }
                    }
                }
                Spacer(Modifier.height(20.dp))
            }
        }
    }
}

@Composable
private fun MemberMapMarker(
    member: FamilyMember,
    isLive: Boolean,
    isEmergency: Boolean
) {
    val ringColor = when {
        isEmergency -> StatusRed
        isLive -> StatusGreen
        else -> Slate500
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            modifier = Modifier
                .size(46.dp)
                .clip(CircleShape)
                .background(Color.White)
                .border(3.dp, ringColor, CircleShape),
            contentAlignment = Alignment.Center
        ) {
            if (!member.profileImage.isNullOrBlank()) {
                AsyncImage(
                    model = member.profileImage,
                    contentDescription = member.name,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize().clip(CircleShape)
                )
            } else {
                Text(
                    text = member.name.take(1).uppercase(),
                    color = TealPrimary,
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp
                )
            }
        }
        Spacer(Modifier.height(2.dp))
        Surface(
            color = if (isEmergency) StatusRed else Color.White,
            shape = RoundedCornerShape(8.dp),
            shadowElevation = 2.dp
        ) {
            Text(
                text = member.name.substringBefore(" "),
                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                fontSize = 10.sp,
                fontWeight = FontWeight.SemiBold,
                color = if (isEmergency) Color.White else Color(0xFF0F172A)
            )
        }
    }
}

@Composable
private fun SosHoldButton(
    modifier: Modifier = Modifier,
    onTrigger: () -> Unit
) {
    var holding by remember { mutableStateOf(false) }
    val progress by animateFloatAsState(
        targetValue = if (holding) 1f else 0f,
        animationSpec = tween(durationMillis = if (holding) 1500 else 150),
        label = "sosProgress"
    )

    LaunchedEffect(holding) {
        if (holding) {
            delay(1500)
            holding = false
            onTrigger()
        }
    }

    Box(
        modifier = modifier
            .size(72.dp)
            .pointerInput(Unit) {
                detectTapGestures(
                    onPress = {
                        holding = true
                        tryAwaitRelease()
                        holding = false
                    }
                )
            },
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            drawArc(
                color = Color.White,
                startAngle = -90f,
                sweepAngle = 360f * progress,
                useCenter = false,
                style = Stroke(width = 6.dp.toPx(), cap = StrokeCap.Round)
            )
        }
        Box(
            modifier = Modifier
                .size(62.dp)
                .clip(CircleShape)
                .background(StatusRed)
                .border(2.dp, Color.White, CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = "SOS",
                color = Color.White,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 15.sp
            )
        }
    }
}

@Composable
private fun SosActiveBanner(
    alert: SosAlert,
    isSender: Boolean,
    onNavigate: () -> Unit,
    onCall: () -> Unit,
    onResolve: () -> Unit
) {
    Surface(
        color = StatusRed,
        shape = RoundedCornerShape(18.dp),
        shadowElevation = 6.dp,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.Warning, contentDescription = null, tint = Color.White)
                Spacer(Modifier.width(8.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        "EMERGENCY SOS · ${alert.senderName}",
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.labelLarge
                    )
                    Text(
                        alert.address ?: "${alert.latitude.format(4)}, ${alert.longitude.format(4)}",
                        color = Color.White.copy(alpha = 0.9f),
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = onNavigate,
                    colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = StatusRed),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Filled.Directions, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Navigate", fontSize = 12.sp)
                }
                if (!isSender && alert.senderPhone.isNotBlank()) {
                    OutlinedButton(
                        onClick = onCall,
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Filled.Call, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Call", fontSize = 12.sp)
                    }
                }
                OutlinedButton(
                    onClick = onResolve,
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Filled.Close, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(if (isSender) "Cancel" else "Resolve", fontSize = 12.sp)
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MemberDetailSheet(
    member: FamilyMember,
    location: MemberLocation?,
    myLocation: LatLng?,
    onDismiss: () -> Unit,
    onDirections: () -> Unit,
    onChat: () -> Unit,
    onViewProfile: () -> Unit
) {
    val isLive = location != null && member.locationSharingEnabled && location.isLive()
    val distanceText = if (myLocation != null && location != null) {
        val m = LocationUtils.distanceBetweenMeters(
            myLocation.latitude, myLocation.longitude,
            location.latitude, location.longitude
        )
        LocationUtils.formatDistance(m)
    } else null

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .size(56.dp)
                        .clip(CircleShape)
                        .background(TealContainer),
                    contentAlignment = Alignment.Center
                ) {
                    if (!member.profileImage.isNullOrBlank()) {
                        AsyncImage(
                            model = member.profileImage,
                            contentDescription = member.name,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize().clip(CircleShape)
                        )
                    } else {
                        Text(
                            member.name.take(1).uppercase(),
                            color = TealPrimary,
                            fontWeight = FontWeight.Bold,
                            fontSize = 22.sp
                        )
                    }
                }
                Spacer(Modifier.width(14.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(member.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    if (member.phoneVisibleToFamily) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.Phone, contentDescription = null, modifier = Modifier.size(13.dp), tint = Slate500)
                            Spacer(Modifier.width(4.dp))
                            Text(member.phoneNumber, style = MaterialTheme.typography.bodySmall, color = Slate500)
                        }
                    }
                    Surface(
                        color = if (isLive) StatusGreenBg else StatusOrangeBg,
                        shape = RoundedCornerShape(6.dp),
                        modifier = Modifier.padding(top = 4.dp)
                    ) {
                        Text(
                            text = when {
                                !member.locationSharingEnabled -> "SHARING PAUSED · LAST KNOWN"
                                isLive -> "LIVE LOCATION"
                                else -> "LAST KNOWN LOCATION"
                            },
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (isLive) StatusGreen else StatusOrange
                        )
                    }
                }
                location?.batteryPercentage?.let { batt ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.BatteryChargingFull, contentDescription = null, tint = TealPrimary, modifier = Modifier.size(18.dp))
                        Text("$batt%", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            if (location != null) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        location.address ?: "Coordinates: ${location.latitude.format(5)}, ${location.longitude.format(5)}",
                        style = MaterialTheme.typography.bodyMedium
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        distanceText?.let {
                            Text(it, style = MaterialTheme.typography.bodySmall, color = TealPrimary, fontWeight = FontWeight.Medium)
                        }
                        Text(
                            "Updated ${LocationUtils.formatRelativeTime(location.updatedAt?.toDate()?.time)}",
                            style = MaterialTheme.typography.bodySmall,
                            color = Slate500
                        )
                    }
                }
            } else {
                Text("No location shared yet.", style = MaterialTheme.typography.bodySmall, color = Slate500)
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = onDirections,
                    enabled = location != null,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Filled.Directions, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Directions", fontSize = 13.sp)
                }
                OutlinedButton(onClick = onChat, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Filled.Chat, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Chat", fontSize = 13.sp)
                }
                IconButton(onClick = onViewProfile) {
                    Icon(Icons.Filled.Person, contentDescription = "View profile", tint = TealPrimary)
                }
            }

            Spacer(Modifier.height(16.dp))
        }
    }
}

private fun Double.format(decimals: Int): String = "%.${decimals}f".format(this)

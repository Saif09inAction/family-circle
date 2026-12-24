package com.familycircle.app.ui.settings

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Policy
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.SupportAgent
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.familycircle.app.BuildConfig
import com.familycircle.app.data.local.PreferencesManager
import com.familycircle.app.data.model.FamilyMember
import com.familycircle.app.data.repository.FamilyCircleRepository
import com.familycircle.app.data.service.LocationTrackingService
import com.familycircle.app.data.util.PermissionHelper
import com.familycircle.app.ui.theme.Slate500
import com.familycircle.app.ui.theme.StatusRed
import com.familycircle.app.ui.theme.TealContainer
import com.familycircle.app.ui.theme.TealPrimary
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(
    currentUser: FamilyMember,
    repository: FamilyCircleRepository,
    onOpenPermissions: () -> Unit,
    onChangePassword: () -> Unit,
    onSignedOut: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val prefs = remember { PreferencesManager(context) }
    val notificationsPref by prefs.notificationsEnabledFlow.collectAsState(initial = true)

    var showEditName by remember { mutableStateOf(false) }
    var editedName by remember(currentUser.name) { mutableStateOf(currentUser.name) }
    var infoDialogTitle by remember { mutableStateOf<String?>(null) }
    var infoDialogBody by remember { mutableStateOf("") }

    val avatarPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.GetContent()
    ) { uri ->
        uri?.let {
            scope.launch { repository.uploadProfilePhoto(it) }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(title = { Text("Settings", fontWeight = FontWeight.Bold) })
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // A. My Profile
            item {
                SectionLabel("My Profile")
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    shape = RoundedCornerShape(18.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                modifier = Modifier
                                    .size(64.dp)
                                    .clip(CircleShape)
                                    .background(TealContainer)
                                    .clickable { avatarPicker.launch("image/*") },
                                contentAlignment = Alignment.Center
                            ) {
                                if (!currentUser.profileImage.isNullOrBlank()) {
                                    AsyncImage(
                                        model = currentUser.profileImage,
                                        contentDescription = "Profile photo",
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier.fillMaxSize().clip(CircleShape)
                                    )
                                } else {
                                    Text(
                                        currentUser.name.take(1).uppercase(),
                                        color = TealPrimary,
                                        fontSize = 24.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                            Spacer(Modifier.width(14.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(currentUser.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                Text("Tap photo to update", style = MaterialTheme.typography.labelSmall, color = TealPrimary)
                                Text(
                                    currentUser.familyName ?: "No family group assigned",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = Slate500
                                )
                            }
                            IconButton(onClick = { showEditName = true }) {
                                Icon(Icons.Filled.Edit, contentDescription = "Edit name", tint = TealPrimary)
                            }
                        }

                        HorizontalDivider()

                        ProfileReadOnlyRow("Registered Phone", currentUser.phoneNumber)
                        ProfileReadOnlyRow("User ID", currentUser.userId)
                        ProfileReadOnlyRow("Family Group", currentUser.familyName ?: "Unassigned")
                        Text(
                            "Phone number and User ID can only be updated by your administrator.",
                            style = MaterialTheme.typography.labelSmall,
                            color = Slate500
                        )
                    }
                }
            }

            // B. Permissions Center
            item {
                SectionLabel("Permissions Center")
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    shape = RoundedCornerShape(18.dp)
                ) {
                    SettingsNavRow(
                        icon = Icons.Filled.Security,
                        title = "Permissions & App Access",
                        subtitle = "Live status for Location, Background, Notifications, Camera, Mic & Battery",
                        onClick = onOpenPermissions
                    )
                }
            }

            // C. Privacy & Security
            item {
                SectionLabel("Privacy & Security")
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    shape = RoundedCornerShape(18.dp)
                ) {
                    Column {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Filled.Security, contentDescription = null, tint = TealPrimary)
                            Spacer(Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Location Sharing", fontWeight = FontWeight.Medium)
                                Text("Share live GPS with authorized family", style = MaterialTheme.typography.bodySmall, color = Slate500)
                            }
                            Switch(
                                checked = currentUser.locationSharingEnabled,
                                onCheckedChange = { enabled ->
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
                        HorizontalDivider(modifier = Modifier.padding(horizontal = 16.dp))
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Filled.Notifications, contentDescription = null, tint = TealPrimary)
                            Spacer(Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Push Notifications", fontWeight = FontWeight.Medium)
                                Text("Chat and account alerts (SOS always prioritized)", style = MaterialTheme.typography.bodySmall, color = Slate500)
                            }
                            Switch(
                                checked = notificationsPref,
                                onCheckedChange = { scope.launch { prefs.setNotificationsEnabled(it) } }
                            )
                        }
                        HorizontalDivider(modifier = Modifier.padding(horizontal = 16.dp))
                        SettingsNavRow(
                            icon = Icons.Filled.Lock,
                            title = "Change Password",
                            subtitle = "Update your login password securely",
                            onClick = onChangePassword
                        )
                    }
                }
            }

            // D. App Information
            item {
                SectionLabel("App Information")
                Card(
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    shape = RoundedCornerShape(18.dp)
                ) {
                    Column {
                        SettingsNavRow(
                            icon = Icons.Filled.Info,
                            title = "App Version",
                            subtitle = "FamilyCircle v${BuildConfig.APP_VERSION}",
                            onClick = {}
                        )
                        HorizontalDivider(modifier = Modifier.padding(horizontal = 16.dp))
                        SettingsNavRow(
                            icon = Icons.Filled.Policy,
                            title = "Privacy Policy & Terms",
                            subtitle = "How your location and private chat are protected",
                            onClick = {
                                infoDialogTitle = "Privacy Policy"
                                infoDialogBody = "FamilyCircle shares your GPS location exclusively with authorized members of your assigned family group when location sharing is enabled. Private family chats are never exposed to administrators. Passwords are never stored in plaintext."
                            }
                        )
                        HorizontalDivider(modifier = Modifier.padding(horizontal = 16.dp))
                        SettingsNavRow(
                            icon = Icons.Filled.SupportAgent,
                            title = "Contact Administrator",
                            subtitle = "Account changes, phone updates, or access help",
                            onClick = {
                                infoDialogTitle = "Contact Administrator"
                                infoDialogBody = "Please reach out to your FamilyCircle system administrator for phone number updates, password resets, or family group changes."
                            }
                        )
                    }
                }
            }

            // Logout
            item {
                Button(
                    onClick = {
                        LocationTrackingService.stop(context)
                        scope.launch {
                            repository.signOut()
                            onSignedOut()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = StatusRed),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth().height(50.dp)
                ) {
                    Icon(Icons.AutoMirrored.Filled.ExitToApp, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("Log Out", fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }

    if (showEditName) {
        AlertDialog(
            onDismissRequest = { showEditName = false },
            title = { Text("Update Display Name") },
            text = {
                OutlinedTextField(
                    value = editedName,
                    onValueChange = { editedName = it },
                    label = { Text("Full Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(
                    enabled = editedName.trim().length >= 2,
                    onClick = {
                        showEditName = false
                        scope.launch { repository.updateProfileName(editedName.trim()) }
                    }
                ) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { showEditName = false }) { Text("Cancel") }
            }
        )
    }

    infoDialogTitle?.let { title ->
        AlertDialog(
            onDismissRequest = { infoDialogTitle = null },
            title = { Text(title) },
            text = { Text(infoDialogBody, style = MaterialTheme.typography.bodyMedium) },
            confirmButton = {
                TextButton(onClick = { infoDialogTitle = null }) { Text("OK") }
            }
        )
    }
}

@Composable
private fun SectionLabel(text: String) {
    Text(
        text = text.uppercase(),
        style = MaterialTheme.typography.labelSmall,
        color = Slate500,
        fontWeight = FontWeight.Bold,
        modifier = Modifier.padding(start = 6.dp, bottom = 6.dp)
    )
}

@Composable
private fun ProfileReadOnlyRow(label: String, value: String) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = Slate500)
        Text(value, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun SettingsNavRow(
    icon: ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() }
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, contentDescription = null, tint = TealPrimary)
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.Medium)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = Slate500)
        }
        Icon(Icons.Filled.ChevronRight, contentDescription = null, tint = Slate500)
    }
}

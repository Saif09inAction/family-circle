package com.familycircle.app.ui.navigation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import com.familycircle.app.data.model.FamilyMember
import com.familycircle.app.data.repository.FamilyCircleRepository
import com.familycircle.app.ui.auth.ChangePasswordScreen
import com.familycircle.app.ui.auth.LoginScreen
import com.familycircle.app.ui.chat.ChatScreen
import com.familycircle.app.ui.map.MapScreen
import com.familycircle.app.ui.settings.PermissionsCenterScreen
import com.familycircle.app.ui.settings.SettingsScreen
import com.familycircle.app.ui.splash.SplashScreen
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.flow.flowOf

// EXACTLY THREE primary bottom navigation destinations as required
enum class MainTab(val route: String, val label: String, val icon: ImageVector) {
    MAP("map", "MAP", Icons.Filled.Map),
    CHAT("chat", "CHAT", Icons.Filled.Chat),
    SETTINGS("settings", "SETTINGS", Icons.Filled.Settings)
}

@Composable
fun AppNavigation() {
    val repository = remember { FamilyCircleRepository() }
    var showSplash by remember { mutableStateOf(true) }
    var authChecked by remember { mutableStateOf(false) }
    var isAuthenticated by remember { mutableStateOf(FirebaseAuth.getInstance().currentUser != null) }
    var currentUser by remember { mutableStateOf<FamilyMember?>(null) }
    var currentTab by remember { mutableStateOf(MainTab.MAP) }
    var showPermissionsScreen by remember { mutableStateOf(false) }
    var showChangePasswordScreen by remember { mutableStateOf(false) }

    LaunchedEffect(isAuthenticated) {
        if (isAuthenticated) {
            currentUser = repository.fetchCurrentUser()
            if (currentUser == null) {
                isAuthenticated = false
            }
        }
        authChecked = true
    }

    // Observe real-time user doc updates when signed in
    val observedUser by remember(isAuthenticated) {
        if (isAuthenticated) repository.observeCurrentUser() else flowOf(null)
    }.collectAsState(initial = currentUser)

    val activeUser = observedUser ?: currentUser

    // Unread chat count badge
    val unreadCount by remember(activeUser?.familyId, activeUser?.uid) {
        val fid = activeUser?.familyId
        val uid = activeUser?.uid
        if (fid != null && uid != null) {
            repository.observeMessages(fid)
        } else flowOf(emptyList())
    }.collectAsState(initial = emptyList()).let { state ->
        remember(state.value, activeUser?.uid) {
            val uid = activeUser?.uid ?: ""
            mutableStateOf(state.value.count { it.senderId != uid && !it.readBy.contains(uid) && !it.isDeleted })
        }
    }

    if (showSplash) {
        SplashScreen(onFinished = { showSplash = false })
        return
    }

    if (!authChecked) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        return
    }

    if (!isAuthenticated || activeUser == null) {
        LoginScreen(
            repository = repository,
            onLoginSuccess = { member ->
                currentUser = member
                isAuthenticated = true
                currentTab = MainTab.MAP
            }
        )
        return
    }

    // Force password change on first login if required by admin
    if (activeUser.mustChangePassword) {
        ChangePasswordScreen(
            repository = repository,
            isFirstLogin = true,
            onComplete = {
                currentUser = activeUser.copy(mustChangePassword = false, accountStatus = "ACTIVE")
            }
        )
        return
    }

    if (showPermissionsScreen) {
        PermissionsCenterScreen(
            currentUser = activeUser,
            repository = repository,
            onBack = { showPermissionsScreen = false }
        )
        return
    }

    if (showChangePasswordScreen) {
        ChangePasswordScreen(
            repository = repository,
            isFirstLogin = false,
            onComplete = { showChangePasswordScreen = false }
        )
        return
    }

    Scaffold(
        bottomBar = {
            NavigationBar {
                MainTab.entries.forEach { tab ->
                    NavigationBarItem(
                        selected = currentTab == tab,
                        onClick = { currentTab = tab },
                        icon = {
                            if (tab == MainTab.CHAT && unreadCount > 0) {
                                BadgedBox(badge = { Badge { Text("$unreadCount") } }) {
                                    Icon(tab.icon, contentDescription = tab.label)
                                }
                            } else {
                                Icon(tab.icon, contentDescription = tab.label)
                            }
                        },
                        label = { Text(tab.label) }
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(bottom = innerPadding.calculateBottomPadding())
        ) {
            when (currentTab) {
                MainTab.MAP -> MapScreen(
                    currentUser = activeUser,
                    repository = repository,
                    onNavigateToChat = { currentTab = MainTab.CHAT }
                )
                MainTab.CHAT -> ChatScreen(
                    currentUser = activeUser,
                    repository = repository
                )
                MainTab.SETTINGS -> SettingsScreen(
                    currentUser = activeUser,
                    repository = repository,
                    onOpenPermissions = { showPermissionsScreen = true },
                    onChangePassword = { showChangePasswordScreen = true },
                    onSignedOut = {
                        currentUser = null
                        isAuthenticated = false
                    }
                )
            }
        }
    }
}

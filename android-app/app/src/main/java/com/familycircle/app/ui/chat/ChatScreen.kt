package com.familycircle.app.ui.chat

import android.Manifest
import android.annotation.SuppressLint
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Reply
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.AttachFile
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.DoneAll
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import coil.compose.AsyncImage
import com.familycircle.app.data.model.ChatMessage
import com.familycircle.app.data.model.FamilyMember
import com.familycircle.app.data.repository.FamilyCircleRepository
import com.familycircle.app.data.util.AudioPlayerHelper
import com.familycircle.app.data.util.AudioRecorderHelper
import com.familycircle.app.data.util.LocationUtils
import com.familycircle.app.data.util.PermissionHelper
import com.familycircle.app.ui.theme.Slate100
import com.familycircle.app.ui.theme.Slate500
import com.familycircle.app.ui.theme.StatusRed
import com.familycircle.app.ui.theme.TealContainer
import com.familycircle.app.ui.theme.TealPrimary
import com.google.android.gms.location.LocationServices
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.io.File
import java.text.SimpleDateFormat
import java.util.Locale

@SuppressLint("MissingPermission")
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatScreen(
    currentUser: FamilyMember,
    repository: FamilyCircleRepository
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val familyId = currentUser.familyId

    if (familyId == null) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text(
                "You are not assigned to a family group yet. Contact your administrator.",
                color = Slate500,
                modifier = Modifier.padding(24.dp)
            )
        }
        return
    }

    val messages by remember(familyId) {
        repository.observeMessages(familyId)
    }.collectAsState(initial = emptyList())

    val listState = rememberLazyListState()
    var messageText by remember { mutableStateOf("") }
    var replyTarget by remember { mutableStateOf<ChatMessage?>(null) }
    var showAttachMenu by remember { mutableStateOf(false) }
    var showLiveLocDialog by remember { mutableStateOf(false) }
    var isRecording by remember { mutableStateOf(false) }
    var playingUrl by remember { mutableStateOf<String?>(null) }
    var pendingCameraUri by remember { mutableStateOf<Uri?>(null) }

    val recorder = remember { AudioRecorderHelper(context) }
    val player = remember { AudioPlayerHelper() }

    DisposableEffect(Unit) {
        onDispose {
            recorder.cancel()
            player.stop()
        }
    }

    // Mark unread messages as read and scroll to newest
    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.lastIndex)
            messages.filter { !it.readBy.contains(currentUser.uid) && it.senderId != currentUser.uid }
                .forEach { repository.markMessageRead(familyId, it.messageId) }
        }
    }

    val imagePicker = rememberLauncherForActivityResult(
        ActivityResultContracts.GetContent()
    ) { uri ->
        uri?.let {
            scope.launch {
                repository.sendImageMessage(familyId, currentUser, it)
            }
        }
    }

    val cameraLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.TakePicture()
    ) { success ->
        if (success) {
            pendingCameraUri?.let { uri ->
                scope.launch {
                    repository.sendImageMessage(familyId, currentUser, uri)
                }
            }
        }
    }

    val cameraPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            val dir = File(context.cacheDir, "images").apply { mkdirs() }
            val file = File(dir, "cam_${System.currentTimeMillis()}.jpg")
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            pendingCameraUri = uri
            cameraLauncher.launch(uri)
        }
    }

    val micPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            recorder.startRecording()
            isRecording = true
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = currentUser.familyName ?: "Family Group Chat",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "Private encrypted family channel",
                            style = MaterialTheme.typography.labelSmall,
                            color = TealPrimary
                        )
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            LazyColumn(
                state = listState,
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(messages, key = { it.messageId }) { msg ->
                    val isMine = msg.senderId == currentUser.uid
                    val replyPreview = msg.replyToId?.let { id ->
                        messages.firstOrNull { it.messageId == id }
                    }
                    ChatBubble(
                        message = msg,
                        isMine = isMine,
                        replyPreview = replyPreview,
                        isPlayingAudio = playingUrl == msg.mediaUrl && msg.mediaUrl != null,
                        onReply = { replyTarget = msg },
                        onDelete = {
                            if (isMine && !msg.isDeleted) {
                                scope.launch { repository.deleteMessage(familyId, msg.messageId) }
                            }
                        },
                        onOpenLocation = { lat, lng ->
                            LocationUtils.openGoogleMapsNavigation(context, lat, lng)
                        },
                        onToggleVoice = { url ->
                            player.toggle(url) { playingUrl = null }
                            playingUrl = player.currentlyPlayingUrl
                        }
                    )
                }
            }

            // Reply bar
            replyTarget?.let { target ->
                Surface(color = TealContainer, modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.AutoMirrored.Filled.Reply, contentDescription = null, tint = TealPrimary, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(8.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(target.senderName, fontWeight = FontWeight.Bold, fontSize = 11.sp, color = TealPrimary)
                            Text(target.content.take(60), fontSize = 12.sp, maxLines = 1)
                        }
                        IconButton(onClick = { replyTarget = null }, modifier = Modifier.size(28.dp)) {
                            Icon(Icons.Filled.Close, contentDescription = "Cancel reply", modifier = Modifier.size(16.dp))
                        }
                    }
                }
            }

            // Input bar
            Surface(shadowElevation = 4.dp, color = Color.White) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box {
                        IconButton(onClick = { showAttachMenu = true }) {
                            Icon(Icons.Filled.AttachFile, contentDescription = "Attach", tint = TealPrimary)
                        }
                        DropdownMenu(
                            expanded = showAttachMenu,
                            onDismissRequest = { showAttachMenu = false }
                        ) {
                            DropdownMenuItem(
                                text = { Text("Photo from Gallery") },
                                leadingIcon = { Icon(Icons.Filled.Image, contentDescription = null) },
                                onClick = {
                                    showAttachMenu = false
                                    imagePicker.launch("image/*")
                                }
                            )
                            DropdownMenuItem(
                                text = { Text("Take Photo") },
                                leadingIcon = { Icon(Icons.Filled.CameraAlt, contentDescription = null) },
                                onClick = {
                                    showAttachMenu = false
                                    if (PermissionHelper.hasCamera(context)) {
                                        val dir = File(context.cacheDir, "images").apply { mkdirs() }
                                        val file = File(dir, "cam_${System.currentTimeMillis()}.jpg")
                                        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                                        pendingCameraUri = uri
                                        cameraLauncher.launch(uri)
                                    } else {
                                        cameraPermLauncher.launch(Manifest.permission.CAMERA)
                                    }
                                }
                            )
                            DropdownMenuItem(
                                text = { Text("Send Current Location") },
                                leadingIcon = { Icon(Icons.Filled.LocationOn, contentDescription = null) },
                                onClick = {
                                    showAttachMenu = false
                                    if (PermissionHelper.hasForegroundLocation(context)) {
                                        scope.launch {
                                            runCatching {
                                                val loc = LocationServices.getFusedLocationProviderClient(context).lastLocation.await()
                                                if (loc != null) {
                                                    repository.sendLocationMessage(
                                                        familyId, currentUser,
                                                        loc.latitude, loc.longitude,
                                                        isLive = false
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            )
                            DropdownMenuItem(
                                text = { Text("Share Live Location") },
                                leadingIcon = { Icon(Icons.Filled.MyLocation, contentDescription = null) },
                                onClick = {
                                    showAttachMenu = false
                                    showLiveLocDialog = true
                                }
                            )
                        }
                    }

                    OutlinedTextField(
                        value = messageText,
                        onValueChange = { messageText = it },
                        placeholder = { Text(if (isRecording) "Recording voice note..." else "Message family...") },
                        enabled = !isRecording,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(24.dp),
                        maxLines = 4
                    )

                    Spacer(Modifier.width(6.dp))

                    if (messageText.isNotBlank()) {
                        IconButton(
                            onClick = {
                                val text = messageText
                                val rId = replyTarget?.messageId
                                messageText = ""
                                replyTarget = null
                                scope.launch {
                                    repository.sendTextMessage(familyId, currentUser, text, rId)
                                }
                            },
                            modifier = Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                                .background(TealPrimary)
                        ) {
                            Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = Color.White)
                        }
                    } else {
                        IconButton(
                            onClick = {
                                if (isRecording) {
                                    val rec = recorder.stopRecording()
                                    isRecording = false
                                    rec?.let { (file, duration) ->
                                        scope.launch {
                                            repository.sendVoiceMessage(familyId, currentUser, file, duration)
                                        }
                                    }
                                } else if (PermissionHelper.hasMicrophone(context)) {
                                    recorder.startRecording()
                                    isRecording = true
                                } else {
                                    micPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                }
                            },
                            modifier = Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                                .background(if (isRecording) StatusRed else TealPrimary)
                        ) {
                            Icon(
                                imageVector = if (isRecording) Icons.Filled.Stop else Icons.Filled.Mic,
                                contentDescription = if (isRecording) "Stop recording" else "Record voice message",
                                tint = Color.White
                            )
                        }
                    }
                }
            }
        }
    }

    if (showLiveLocDialog) {
        AlertDialog(
            onDismissRequest = { showLiveLocDialog = false },
            title = { Text("Share Live Location") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Choose how long to share your live location inside chat:", style = MaterialTheme.typography.bodySmall)
                    listOf(15 to "15 Minutes", 60 to "1 Hour", 240 to "4 Hours").forEach { (mins, label) ->
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = TealContainer,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    showLiveLocDialog = false
                                    if (PermissionHelper.hasForegroundLocation(context)) {
                                        scope.launch {
                                            runCatching {
                                                val loc = LocationServices.getFusedLocationProviderClient(context).lastLocation.await()
                                                if (loc != null) {
                                                    repository.sendLocationMessage(
                                                        familyId, currentUser,
                                                        loc.latitude, loc.longitude,
                                                        isLive = true,
                                                        durationMinutes = mins
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                        ) {
                            Text(
                                text = label,
                                modifier = Modifier.padding(14.dp),
                                fontWeight = FontWeight.SemiBold,
                                color = TealPrimary
                            )
                        }
                    }
                }
            },
            confirmButton = {},
            dismissButton = { TextButton(onClick = { showLiveLocDialog = false }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun ChatBubble(
    message: ChatMessage,
    isMine: Boolean,
    replyPreview: ChatMessage?,
    isPlayingAudio: Boolean,
    onReply: () -> Unit,
    onDelete: () -> Unit,
    onOpenLocation: (Double, Double) -> Unit,
    onToggleVoice: (String) -> Unit
) {
    val timeText = remember(message.timestamp) {
        message.timestamp?.toDate()?.let {
            SimpleDateFormat("HH:mm", Locale.getDefault()).format(it)
        } ?: ""
    }

    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = if (isMine) Arrangement.End else Arrangement.Start,
        verticalAlignment = Alignment.Bottom
    ) {
        if (!isMine) {
            Box(
                modifier = Modifier
                    .size(28.dp)
                    .clip(CircleShape)
                    .background(TealContainer),
                contentAlignment = Alignment.Center
            ) {
                if (!message.senderPhoto.isNullOrBlank()) {
                    AsyncImage(
                        model = message.senderPhoto,
                        contentDescription = message.senderName,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize().clip(CircleShape)
                    )
                } else {
                    Text(message.senderName.take(1).uppercase(), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = TealPrimary)
                }
            }
            Spacer(Modifier.width(6.dp))
        }

        Column(horizontalAlignment = if (isMine) Alignment.End else Alignment.Start) {
            if (!isMine) {
                Text(
                    text = message.senderName,
                    fontSize = 11.sp,
                    color = Slate500,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier.padding(start = 6.dp, bottom = 2.dp)
                )
            }

            Surface(
                shape = RoundedCornerShape(
                    topStart = 16.dp,
                    topEnd = 16.dp,
                    bottomStart = if (isMine) 16.dp else 4.dp,
                    bottomEnd = if (isMine) 4.dp else 16.dp
                ),
                color = if (isMine) TealPrimary else Slate100,
                modifier = Modifier.widthIn(max = 280.dp)
            ) {
                Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                    replyPreview?.let {
                        Surface(
                            color = Color.Black.copy(alpha = 0.08f),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp)
                        ) {
                            Text(
                                text = "${it.senderName}: ${it.content.take(40)}",
                                fontSize = 11.sp,
                                color = if (isMine) Color.White.copy(alpha = 0.9f) else Slate500,
                                modifier = Modifier.padding(6.dp)
                            )
                        }
                    }

                    when {
                        message.isDeleted -> Text(
                            text = "This message was deleted",
                            fontStyle = FontStyle.Italic,
                            fontSize = 13.sp,
                            color = if (isMine) Color.White.copy(alpha = 0.7f) else Slate500
                        )
                        message.messageType == "image" && !message.mediaUrl.isNullOrBlank() -> {
                            AsyncImage(
                                model = message.mediaUrl,
                                contentDescription = "Shared photo",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(180.dp)
                                    .clip(RoundedCornerShape(10.dp))
                            )
                            if (message.content.isNotBlank()) {
                                Spacer(Modifier.height(4.dp))
                                Text(message.content, color = if (isMine) Color.White else Color.Black, fontSize = 13.sp)
                            }
                        }
                        message.messageType == "voice" && !message.mediaUrl.isNullOrBlank() -> {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.clickable { onToggleVoice(message.mediaUrl) }
                            ) {
                                Icon(
                                    imageVector = if (isPlayingAudio) Icons.Filled.Stop else Icons.Filled.PlayArrow,
                                    contentDescription = "Play voice message",
                                    tint = if (isMine) Color.White else TealPrimary
                                )
                                Spacer(Modifier.width(6.dp))
                                val sec = ((message.audioDurationMs ?: 0L) / 1000L).coerceAtLeast(1L)
                                Text(
                                    text = "Voice note · ${sec}s",
                                    color = if (isMine) Color.White else Color.Black,
                                    fontSize = 13.sp
                                )
                            }
                        }
                        (message.messageType == "location" || message.messageType == "live_location") &&
                            message.latitude != null && message.longitude != null -> {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.clickable { onOpenLocation(message.latitude, message.longitude) }
                            ) {
                                Icon(
                                    Icons.Filled.LocationOn,
                                    contentDescription = null,
                                    tint = if (isMine) Color.White else TealPrimary
                                )
                                Spacer(Modifier.width(6.dp))
                                Column {
                                    Text(
                                        text = if (message.messageType == "live_location") "Live Location" else "Shared Location",
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 13.sp,
                                        color = if (isMine) Color.White else Color.Black
                                    )
                                    Text(
                                        text = "Tap to open navigation",
                                        fontSize = 11.sp,
                                        color = if (isMine) Color.White.copy(alpha = 0.85f) else Slate500
                                    )
                                }
                            }
                        }
                        else -> Text(
                            text = message.content,
                            color = if (isMine) Color.White else Color(0xFF0F172A),
                            fontSize = 14.sp
                        )
                    }

                    Spacer(Modifier.height(3.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier.align(Alignment.End)
                    ) {
                        Text(
                            text = timeText,
                            fontSize = 10.sp,
                            color = if (isMine) Color.White.copy(alpha = 0.75f) else Slate500
                        )
                        if (isMine && !message.isDeleted) {
                            Icon(
                                imageVector = Icons.Filled.DoneAll,
                                contentDescription = "Read receipt",
                                modifier = Modifier.size(13.dp),
                                tint = if (message.readBy.size > 1) Color(0xFF99F6E4) else Color.White.copy(alpha = 0.6f)
                            )
                        }
                    }
                }
            }

            // Quick message actions
            if (!message.isDeleted) {
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    IconButton(onClick = onReply, modifier = Modifier.size(24.dp)) {
                        Icon(Icons.AutoMirrored.Filled.Reply, contentDescription = "Reply", modifier = Modifier.size(14.dp), tint = Slate500)
                    }
                    if (isMine) {
                        IconButton(onClick = onDelete, modifier = Modifier.size(24.dp)) {
                            Icon(Icons.Filled.Delete, contentDescription = "Delete", modifier = Modifier.size(14.dp), tint = Slate500)
                        }
                    }
                }
            }
        }
    }
}

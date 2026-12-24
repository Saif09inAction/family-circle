package com.familycircle.app.ui.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.LockReset
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.familycircle.app.data.repository.FamilyCircleRepository
import com.familycircle.app.ui.theme.Slate500
import com.familycircle.app.ui.theme.StatusRed
import com.familycircle.app.ui.theme.TealPrimary
import kotlinx.coroutines.launch

@Composable
fun ChangePasswordScreen(
    repository: FamilyCircleRepository,
    isFirstLogin: Boolean,
    onComplete: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var currentPw by remember { mutableStateOf("") }
    var newPw by remember { mutableStateOf("") }
    var confirmPw by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }

    Scaffold { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(
                imageVector = Icons.Filled.LockReset,
                contentDescription = null,
                tint = TealPrimary,
                modifier = Modifier.height(56.dp)
            )
            Spacer(Modifier.height(12.dp))
            Text(
                text = if (isFirstLogin) "Create Your Private Password" else "Change Password",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                textAlign = TextAlign.Center
            )
            Text(
                text = if (isFirstLogin)
                    "For your privacy, please replace the initial password assigned by your administrator."
                else "Enter your current password and choose a strong new password.",
                style = MaterialTheme.typography.bodySmall,
                color = Slate500,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 6.dp)
            )

            Spacer(Modifier.height(24.dp))

            if (!isFirstLogin) {
                OutlinedTextField(
                    value = currentPw,
                    onValueChange = { currentPw = it },
                    label = { Text("Current Password") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp)
                )
                Spacer(Modifier.height(12.dp))
            }

            OutlinedTextField(
                value = newPw,
                onValueChange = { newPw = it; error = null },
                label = { Text("New Password (min 8 characters)") },
                visualTransformation = PasswordVisualTransformation(),
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp)
            )
            Spacer(Modifier.height(12.dp))

            OutlinedTextField(
                value = confirmPw,
                onValueChange = { confirmPw = it; error = null },
                label = { Text("Confirm New Password") },
                visualTransformation = PasswordVisualTransformation(),
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp)
            )

            if (error != null) {
                Spacer(Modifier.height(8.dp))
                Text(error!!, color = StatusRed, style = MaterialTheme.typography.bodySmall)
            }

            Spacer(Modifier.height(20.dp))

            Button(
                enabled = !saving,
                onClick = {
                    if (newPw.length < 8) {
                        error = "Password must be at least 8 characters."
                        return@Button
                    }
                    if (newPw != confirmPw) {
                        error = "Passwords do not match."
                        return@Button
                    }
                    scope.launch {
                        saving = true
                        val res = repository.changePassword(
                            currentPassword = if (isFirstLogin) null else currentPw,
                            newPassword = newPw
                        )
                        saving = false
                        res.onSuccess { onComplete() }
                            .onFailure { error = it.message ?: "Failed to update password." }
                    }
                },
                modifier = Modifier.fillMaxWidth().height(52.dp),
                shape = RoundedCornerShape(14.dp)
            ) {
                Text(if (saving) "Updating..." else "Save New Password")
            }
        }
    }
}

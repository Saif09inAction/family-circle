package com.familycircle.app.data.local

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "familycircle_prefs")

class PreferencesManager(private val context: Context) {

    companion object {
        private val KEY_REMEMBER_ME = booleanPreferencesKey("remember_me")
        private val KEY_SAVED_PHONE = stringPreferencesKey("saved_phone")
        private val KEY_NOTIFICATIONS_ENABLED = booleanPreferencesKey("notif_prefs_enabled")
        private val KEY_ASKED_PERMISSIONS = stringSetPreferencesKey("asked_permissions")
    }

    val rememberMeFlow: Flow<Boolean> = context.dataStore.data.map { it[KEY_REMEMBER_ME] ?: true }
    val savedPhoneFlow: Flow<String> = context.dataStore.data.map { it[KEY_SAVED_PHONE] ?: "" }
    val notificationsEnabledFlow: Flow<Boolean> =
        context.dataStore.data.map { it[KEY_NOTIFICATIONS_ENABLED] ?: true }

    suspend fun saveLoginPreference(rememberMe: Boolean, phone: String) {
        context.dataStore.edit { prefs ->
            prefs[KEY_REMEMBER_ME] = rememberMe
            prefs[KEY_SAVED_PHONE] = if (rememberMe) phone else ""
        }
    }

    suspend fun setNotificationsEnabled(enabled: Boolean) {
        context.dataStore.edit { prefs ->
            prefs[KEY_NOTIFICATIONS_ENABLED] = enabled
        }
    }

    suspend fun markPermissionAsked(permission: String) {
        context.dataStore.edit { prefs ->
            val current = prefs[KEY_ASKED_PERMISSIONS] ?: emptySet()
            prefs[KEY_ASKED_PERMISSIONS] = current + permission
        }
    }

    suspend fun wasPermissionAsked(permission: String): Boolean {
        return context.dataStore.data.first()[KEY_ASKED_PERMISSIONS]?.contains(permission) ?: false
    }
}

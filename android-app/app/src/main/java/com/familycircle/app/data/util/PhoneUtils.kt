package com.familycircle.app.data.util

object PhoneUtils {
    /**
     * Normalizes user-entered phone numbers to strict E.164 format (e.g. +919876543210).
     */
    fun normalizeE164(raw: String): String {
        val trimmed = raw.trim()
        require(trimmed.isNotEmpty()) { "Phone number is required." }

        var cleaned = trimmed.replace(Regex("[\\s\\-().]"), "")
        if (cleaned.startsWith("00")) {
            cleaned = "+${cleaned.substring(2)}"
        }
        require(cleaned.startsWith("+")) {
            "Include country code (e.g. +919876543210)."
        }

        val digits = cleaned.substring(1)
        require(digits.matches(Regex("^\\d{7,15}$"))) {
            "Enter a valid phone number in E.164 format."
        }
        return "+$digits"
    }

    /**
     * Matches backend phoneToAuthEmail mapping for phone+password Firebase Auth login.
     */
    fun phoneToAuthEmail(e164Phone: String): String {
        val normalized = normalizeE164(e164Phone)
        return "fc_${normalized.substring(1)}@auth.familycircle.app"
    }
}

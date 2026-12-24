package com.familycircle.app.data.util

object PhoneUtils {
    /**
     * Flexibly normalizes a phone number to E.164 format.
     * Country code is optional:
     *  - "9324843419"     -> "+919324843419"
     *  - "09324843419"    -> "+919324843419"
     *  - "919324843419"   -> "+919324843419"
     *  - "+919324843419"  -> "+919324843419"
     *  - "+14155551234"   -> "+14155551234"
     */
    fun normalizeE164(raw: String, defaultCountryCode: String = "91"): String {
        val trimmed = raw.trim()
        require(trimmed.isNotEmpty()) { "Phone number is required." }

        var cleaned = trimmed.replace(Regex("[\\s\\-().]"), "")
        if (cleaned.startsWith("00")) {
            cleaned = "+${cleaned.substring(2)}"
        }

        if (cleaned.startsWith("+")) {
            val digits = cleaned.substring(1)
            require(digits.matches(Regex("^\\d{7,15}$"))) {
                "Enter a valid phone number."
            }
            return "+$digits"
        }

        // Only digits without leading '+'
        require(cleaned.matches(Regex("^\\d{7,15}$"))) {
            "Enter a valid phone number."
        }

        // Strip single leading trunk '0' (e.g. 09324843419 -> 9324843419)
        val noTrunkZero = if (cleaned.length == 11 && cleaned.startsWith("0")) {
            cleaned.substring(1)
        } else {
            cleaned
        }

        return when {
            noTrunkZero.length == 10 -> "+$defaultCountryCode$noTrunkZero"
            noTrunkZero.length == 12 && noTrunkZero.startsWith(defaultCountryCode) -> "+$noTrunkZero"
            else -> "+$noTrunkZero"
        }
    }

    /**
     * Matches backend phoneToAuthEmail mapping for phone+password Firebase Auth login.
     */
    fun phoneToAuthEmail(rawPhone: String): String {
        val normalized = normalizeE164(rawPhone)
        return "fc_${normalized.substring(1)}@auth.familycircle.app"
    }
}

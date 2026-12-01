package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.model.EncryptedToken
import com.github.zzave.teambalance.api.domain.model.TeamId
import java.security.SecureRandom
import java.util.Base64
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

class TokenCipher(private val key: SecretKeySpec) {

    enum class Purpose(internal val label: String) {
        BUNQ_GRANT("bunq-grant"),
        BUNQ_API_CONTEXT("bunq-api-context"),
        INVITE_LINK("invite-link"),
        CALENDAR_LINK("calendar-link"),
    }

    companion object {
        private const val IV_LENGTH = 12
        private const val TAG_BIT_LENGTH = 128
        private const val KEY_BYTE_LENGTH = 32
        private val secureRandom = SecureRandom()

        /** Same bytes as no AAD at all: what the invite and calendar links were encrypted with before issue #465. */
        val NO_AAD = ByteArray(0)

        fun aadOf(teamId: TeamId, purpose: Purpose): ByteArray = "${purpose.label}:${teamId.value}".toByteArray(Charsets.UTF_8)

        fun aadOf(teamId: TeamId, purpose: Purpose, rowId: UUID): ByteArray =
            "${purpose.label}:${teamId.value}:$rowId".toByteArray(Charsets.UTF_8)

        fun fromBase64Key(encodedKey: String, property: String): TokenCipher {
            val keyBytes = runCatching { Base64.getDecoder().decode(encodedKey.trim()) }
                .getOrElse { error("$property must be valid base64") }
            require(keyBytes.size == KEY_BYTE_LENGTH) {
                "$property must decode to $KEY_BYTE_LENGTH bytes, was ${keyBytes.size}"
            }
            return TokenCipher(SecretKeySpec(keyBytes, "AES"))
        }
    }

    fun encrypt(plaintext: String, aad: ByteArray): EncryptedToken {
        val iv = ByteArray(IV_LENGTH).also { secureRandom.nextBytes(it) }
        val ciphertext = cipher(Cipher.ENCRYPT_MODE, iv, aad).doFinal(plaintext.toByteArray())
        return EncryptedToken(Base64.getEncoder().encodeToString(iv + ciphertext))
    }

    fun decrypt(encrypted: EncryptedToken, aad: ByteArray): String {
        val raw = Base64.getDecoder().decode(encrypted.value)
        val iv = raw.copyOfRange(0, IV_LENGTH)
        val ciphertext = raw.copyOfRange(IV_LENGTH, raw.size)
        return String(cipher(Cipher.DECRYPT_MODE, iv, aad).doFinal(ciphertext))
    }

    fun rebindLegacy(encrypted: EncryptedToken, aad: ByteArray): EncryptedToken? {
        if (runCatching { decrypt(encrypted, aad) }.isSuccess) return null
        return encrypt(decrypt(encrypted, NO_AAD), aad)
    }

    private fun cipher(mode: Int, iv: ByteArray, aad: ByteArray): Cipher =
        Cipher.getInstance("AES/GCM/NoPadding").apply {
            init(mode, key, GCMParameterSpec(TAG_BIT_LENGTH, iv))
            updateAAD(aad)
        }
}

package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.application.TokenCipher.Purpose
import com.github.zzave.teambalance.api.domain.model.CalendarLinkId
import com.github.zzave.teambalance.api.domain.model.CalendarToken
import com.github.zzave.teambalance.api.domain.model.EncryptedToken
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TokenHash
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64

class CalendarLinkTokens(
    private val salt: String,
    private val cipher: TokenCipher,
) {
    fun mint(): CalendarToken {
        val bytes = ByteArray(TOKEN_BYTE_LENGTH).also { secureRandom.nextBytes(it) }
        return CalendarToken(Base64.getUrlEncoder().withoutPadding().encodeToString(bytes))
    }

    fun hash(presented: String): TokenHash =
        TokenHash(
            MessageDigest.getInstance("SHA-256")
                .digest((salt + presented).toByteArray())
                .joinToString("") { "%02x".format(it) },
        )

    fun conceal(token: CalendarToken, teamId: TeamId, linkId: CalendarLinkId): EncryptedToken =
        cipher.encrypt(token.value, aad(teamId, linkId))

    fun reveal(encrypted: EncryptedToken, teamId: TeamId, linkId: CalendarLinkId): CalendarToken =
        CalendarToken(cipher.decrypt(encrypted, aad(teamId, linkId)))

    fun rebindLegacy(encrypted: EncryptedToken, teamId: TeamId, linkId: CalendarLinkId): EncryptedToken? =
        cipher.rebindLegacy(encrypted, aad(teamId, linkId))

    private fun aad(teamId: TeamId, linkId: CalendarLinkId) = TokenCipher.aadOf(teamId, Purpose.CALENDAR_LINK, linkId.value)

    private companion object {
        const val TOKEN_BYTE_LENGTH = 32
        val secureRandom = SecureRandom()
    }
}

package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.CreationCodeConsumedException
import com.github.zzave.teambalance.api.domain.exception.CreationCodeNotFoundException
import com.github.zzave.teambalance.api.domain.model.CreationCode
import com.github.zzave.teambalance.api.domain.model.TeamCreationCode
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.PlatformAdminGateway
import com.github.zzave.teambalance.api.domain.port.TeamCreationCodeRepository
import java.security.SecureRandom
import java.time.Clock
import java.time.Instant

class CreationCodeAdminService(
    private val creationCodeRepository: TeamCreationCodeRepository,
    private val platformAdminGateway: PlatformAdminGateway,
    private val clock: Clock,
) {
    fun list(callerId: UserId): List<TeamCreationCode> {
        platformAdminGateway.requirePlatformAdmin(callerId.value)
        return creationCodeRepository.findAll()
    }

    fun create(callerId: UserId, expiresAt: Instant?): TeamCreationCode {
        platformAdminGateway.requirePlatformAdmin(callerId.value)
        return creationCodeRepository.insert(generateCode(), clock.instant(), expiresAt)
    }

    fun revoke(callerId: UserId, code: CreationCode) {
        platformAdminGateway.requirePlatformAdmin(callerId.value)
        val existing = creationCodeRepository.findByCode(code) ?: throw CreationCodeNotFoundException(code.value)
        if (existing.consumedAt != null) throw CreationCodeConsumedException(code.value)
        creationCodeRepository.delete(code)
    }

    companion object {
        fun generateCode(): CreationCode =
            CreationCode((0 until GROUP_COUNT).joinToString("-") { randomGroup() })

        private fun randomGroup(): String =
            buildString { repeat(GROUP_SIZE) { append(ALPHABET[random.nextInt(ALPHABET.length)]) } }

        private const val ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        private const val GROUP_COUNT = 3
        private const val GROUP_SIZE = 4
        private val random = SecureRandom()
    }
}

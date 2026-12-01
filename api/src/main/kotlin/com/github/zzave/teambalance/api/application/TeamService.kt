package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.InvalidCreationCodeException
import com.github.zzave.teambalance.api.domain.exception.TeamSlugTakenException
import com.github.zzave.teambalance.api.domain.model.CreationCode
import com.github.zzave.teambalance.api.domain.model.Language
import com.github.zzave.teambalance.api.domain.model.Slug
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamName
import com.github.zzave.teambalance.api.domain.model.TeamNaming
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.PlatformAdminGateway
import com.github.zzave.teambalance.api.domain.port.TeamCreationCodeRepository
import com.github.zzave.teambalance.api.domain.port.TeamNotificationGateway
import com.github.zzave.teambalance.api.domain.port.TeamRegistrationGateway
import com.github.zzave.teambalance.api.domain.port.TeamRepository
import com.github.zzave.teambalance.api.domain.port.TenantProvisioningGateway
import com.github.zzave.teambalance.api.domain.port.UserRepository
import org.slf4j.LoggerFactory
import java.time.Clock
import java.time.Instant

data class CreatedTeam(val id: TeamId, val name: TeamName, val slug: Slug)

class TeamService(
    private val teamRepository: TeamRepository,
    private val creationCodeRepository: TeamCreationCodeRepository,
    private val tenantProvisioningGateway: TenantProvisioningGateway,
    private val teamRegistrationGateway: TeamRegistrationGateway,
    private val userRepository: UserRepository,
    private val teamNotificationGateway: TeamNotificationGateway,
    private val activeTeamService: ActiveTeamService,
    private val platformAdminGateway: PlatformAdminGateway,
    private val clock: Clock,
) {
    private val log = LoggerFactory.getLogger(TeamService::class.java)

    fun createTeam(
        founderId: UserId,
        rawName: String,
        rawSlug: String,
        creationCode: CreationCode,
        language: Language? = null,
    ): CreatedTeam {
        val names = TeamNaming.validate(rawName, rawSlug)
        requireSlugAvailable(names.slug)

        val now = clock.instant()
        requireRedeemable(creationCode, now)

        tenantProvisioningGateway.provisionTenant(names.schemaName)

        val teamId = teamRegistrationGateway.register(
            creationCode = creationCode,
            founderId = founderId.value,
            name = names.name,
            slug = names.slug,
            schemaName = names.schemaName,
            now = now,
        )

        activeTeamService.activate(founderId, teamId)

        notifyBestEffort(founderId, names.name, names.slug, language)

        return CreatedTeam(id = teamId, name = names.name, slug = names.slug)
    }

    fun createMemberlessTeam(adminId: UserId, rawName: String, rawSlug: String): CreatedTeam {
        platformAdminGateway.requirePlatformAdmin(adminId.value)

        val names = TeamNaming.validate(rawName, rawSlug)
        requireSlugAvailable(names.slug)

        tenantProvisioningGateway.provisionTenant(names.schemaName)

        val teamId = teamRegistrationGateway.registerMemberless(
            createdBy = adminId.value,
            name = names.name,
            slug = names.slug,
            schemaName = names.schemaName,
            now = clock.instant(),
        )

        notifyCreatedBestEffort(adminId, names.name, names.slug)

        return CreatedTeam(id = teamId, name = names.name, slug = names.slug)
    }

    private fun requireSlugAvailable(slug: Slug) {
        if (teamRepository.existsBySlug(slug)) {
            throw TeamSlugTakenException(slug.value)
        }
    }

    private fun requireRedeemable(creationCode: CreationCode, now: Instant) {
        if (!creationCodeRepository.isRedeemable(creationCode, now)) {
            throw InvalidCreationCodeException()
        }
    }

    @Suppress("TooGenericExceptionCaught")
    private fun notifyBestEffort(founderId: UserId, teamName: TeamName, teamSlug: Slug, requested: Language?) {
        try {
            val founderEmail = userRepository.findById(founderId)?.email ?: return
            val language = emailLanguage(userRepository.findLanguage(founderId), requested)
            teamNotificationGateway.teamCreated(founderEmail.value, teamName.value, teamSlug.value, language)
            teamNotificationGateway.creationCodeConsumed(teamName.value, teamSlug.value, founderEmail.value)
        } catch (e: Exception) {
            log.warn("Post-create notifications failed for team '{}' (creation succeeded)", teamSlug, e)
        }
    }

    @Suppress("TooGenericExceptionCaught")
    private fun notifyCreatedBestEffort(creatorId: UserId, teamName: TeamName, teamSlug: Slug) {
        try {
            val creatorEmail = userRepository.findById(creatorId)?.email ?: return
            val language = emailLanguage(userRepository.findLanguage(creatorId), requested = null)
            teamNotificationGateway.teamCreated(creatorEmail.value, teamName.value, teamSlug.value, language)
        } catch (e: Exception) {
            log.warn("Post-create notification failed for team '{}' (creation succeeded)", teamSlug, e)
        }
    }
}

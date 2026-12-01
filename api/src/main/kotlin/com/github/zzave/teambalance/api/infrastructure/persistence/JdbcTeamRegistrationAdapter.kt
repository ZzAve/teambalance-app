package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.domain.exception.InvalidCreationCodeException
import com.github.zzave.teambalance.api.domain.exception.TeamSlugTakenException
import com.github.zzave.teambalance.api.domain.model.CreationCode
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.SchemaName
import com.github.zzave.teambalance.api.domain.model.Slug
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamName
import com.github.zzave.teambalance.api.domain.port.TeamRegistrationGateway
import org.springframework.dao.DuplicateKeyException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional
import java.sql.Timestamp
import java.time.Instant
import java.util.UUID

@Repository
class JdbcTeamRegistrationAdapter(
    private val jdbcTemplate: JdbcTemplate,
) : TeamRegistrationGateway {

    @Transactional
    override fun register(
        creationCode: CreationCode,
        founderId: UUID,
        name: TeamName,
        slug: Slug,
        schemaName: SchemaName,
        now: Instant,
    ): TeamId {
        val at = Timestamp.from(now)

        val consumed = jdbcTemplate.update(
            """
            UPDATE public.team_creation_codes
            SET consumed_at = ?, consumed_by_user_id = ?
            WHERE code = ?
              AND consumed_at IS NULL
              AND (expires_at IS NULL OR expires_at > ?)
            """.trimIndent(),
            at,
            founderId,
            creationCode.value,
            at,
        )
        if (consumed != 1) {
            throw InvalidCreationCodeException()
        }

        val teamId = insertTeam(name, slug, schemaName, createdBy = founderId)

        jdbcTemplate.update(
            "UPDATE public.team_creation_codes SET created_team_id = ? WHERE code = ?",
            teamId.value,
            creationCode.value,
        )

        jdbcTemplate.update(
            "INSERT INTO public.team_members (team_id, user_id, role, onboarded_at) VALUES (?, ?, ?, ?)",
            teamId.value,
            founderId,
            Role.ADMIN.toDbValue(),
            at,
        )

        return teamId
    }

    @Transactional
    override fun registerMemberless(
        createdBy: UUID,
        name: TeamName,
        slug: Slug,
        schemaName: SchemaName,
        now: Instant,
    ): TeamId = insertTeam(name, slug, schemaName, createdBy = createdBy)

    @Suppress("SwallowedException")
    private fun insertTeam(name: TeamName, slug: Slug, schemaName: SchemaName, createdBy: UUID): TeamId =
        try {
            TeamId(
                jdbcTemplate.queryForObject(
                    "INSERT INTO public.teams (name, slug, schema_name, created_by) " +
                        "VALUES (?, ?, ?, ?) RETURNING id",
                    UUID::class.java,
                    name.value,
                    slug.value,
                    schemaName.value,
                    createdBy,
                )!!,
            )
        } catch (e: DuplicateKeyException) {
            throw TeamSlugTakenException(slug.value)
        }
}

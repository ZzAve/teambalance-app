package com.github.zzave.teambalance.api.domain.model

import com.github.zzave.teambalance.api.domain.exception.InvalidSlugException
import com.github.zzave.teambalance.api.domain.exception.InvalidTeamNameException

data class TeamNames(
    val name: TeamName,
    val slug: Slug,
    val schemaName: SchemaName,
)

object TeamNaming {
    const val MAX_NAME_LENGTH = 100

    // "team_" (5 bytes) + 58 = 63, exactly Postgres' identifier limit.
    const val MAX_SLUG_LENGTH = 58

    private const val SCHEMA_PREFIX = "team_"
    private val SLUG_FORMAT = Regex("^[a-z0-9]+(-[a-z0-9]+)*$")
    private val SAFE_SCHEMA = Regex("^team_[a-z0-9_]+$")

    fun validate(rawName: String, rawSlug: String): TeamNames {
        val name = validatedName(rawName)
        val slug = validatedSlug(rawSlug)
        val schemaName = SCHEMA_PREFIX + slug.value.replace('-', '_')
        require(SAFE_SCHEMA.matches(schemaName)) { "derived schema '$schemaName' is not a safe identifier" }
        return TeamNames(name = name, slug = slug, schemaName = SchemaName(schemaName))
    }

    fun validatedName(rawName: String): TeamName {
        val name = rawName.trim()
        if (name.isBlank()) {
            throw InvalidTeamNameException("Team name must not be blank")
        }
        if (name.length > MAX_NAME_LENGTH) {
            throw InvalidTeamNameException("Team name must be at most $MAX_NAME_LENGTH characters")
        }
        return TeamName(name)
    }

    private fun validatedSlug(rawSlug: String): Slug {
        if (rawSlug.length > MAX_SLUG_LENGTH) {
            throw InvalidSlugException("Team address must be at most $MAX_SLUG_LENGTH characters")
        }
        if (!SLUG_FORMAT.matches(rawSlug)) {
            throw InvalidSlugException("Team address must be lowercase letters, numbers, and single hyphens")
        }
        return Slug(rawSlug)
    }
}

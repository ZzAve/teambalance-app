package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.CreationCode
import com.github.zzave.teambalance.api.domain.model.SchemaName
import com.github.zzave.teambalance.api.domain.model.Slug
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TeamName
import java.time.Instant
import java.util.UUID

interface TeamRegistrationGateway {
    /**
     * Atomically: consume [creationCode] (conditional on it still being redeemable at [now]), insert
     * the team ([name]/[slug]/[schemaName]), and insert [founderId] as its ADMIN with onboarding
     * already complete ([now]). Returns the new team id. Writes nothing on failure.
     *
     * @throws com.github.zzave.teambalance.api.domain.exception.InvalidCreationCodeException
     *   if the code was no longer redeemable at commit time (a race lost the code).
     * @throws com.github.zzave.teambalance.api.domain.exception.TeamSlugTakenException
     *   if the slug / schema name collides with an existing team.
     */
    fun register(
        creationCode: CreationCode,
        founderId: UUID,
        name: TeamName,
        slug: Slug,
        schemaName: SchemaName,
        now: Instant,
    ): TeamId

    /**
     * Inserts the team ([name]/[slug]/[schemaName]) with **no `team_members` row and no creation code**
     * — the memberless creation of ADR-0024 §5. [createdBy] is the Platform Admin, recorded as the
     * team's creator for provenance ([now] as `created_at`); it is deliberately *not* made a member,
     * because the platform account is structurally teamless (ADR-0024 §3). Returns the new team id.
     *
     * @throws com.github.zzave.teambalance.api.domain.exception.TeamSlugTakenException
     *   if the slug / schema name collides with an existing team.
     */
    fun registerMemberless(
        createdBy: UUID,
        name: TeamName,
        slug: Slug,
        schemaName: SchemaName,
        now: Instant,
    ): TeamId
}

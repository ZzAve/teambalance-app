package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.ActAs
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId

interface ActAsRepository {
    /**
     * The caller's open episode, **expired or not**.
     */
    fun findOpenFor(userId: UserId): ActAs?

    /** Inserts a new episode or updates an existing one by [ActAs.id]. */
    fun save(actAs: ActAs)

    /**
     * Recent episodes inside [teamId], newest first — the team-visible record (ADR-0024 §4).
     */
    fun findForTeam(teamId: TeamId): List<ActAs>
}

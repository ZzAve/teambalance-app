package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.ActAs
import com.github.zzave.teambalance.api.domain.model.ActAsId
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import java.time.Instant

interface ActAsRepository {
    /**
     * The caller's open episode, **expired or not**. An open row whose box has passed is precisely
     * "entered and lapsed", which is what tells `ACT_AS_EXPIRED` apart from a generic 403 — so
     * filtering expiry out here would delete the distinction.
     */
    fun findOpenFor(userId: UserId): ActAs?

    /** Opens a new episode. */
    fun enter(actAs: ActAs)

    /**
     * Moves an **open** episode's box to [ActAs.lastActiveAt] / [ActAs.expiresAt]. False when the episode
     * was exited after the caller read it: a slide only ever extends an open grant, never reopens one.
     */
    fun slide(actAs: ActAs): Boolean

    /** Closes an open episode at [exitedAt]. False when it was already closed. */
    fun exit(id: ActAsId, exitedAt: Instant): Boolean

    /**
     * Recent episodes inside [teamId], newest first — the team-visible record (ADR-0024 §4). Bounded,
     * because it renders on a screen every member opens and platform access has no natural end; the
     * full history stays in the store for the general audit log (#237).
     */
    fun findForTeam(teamId: TeamId): List<ActAs>
}

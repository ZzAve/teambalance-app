package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.UserId

interface AuthSessionGateway {

    fun startSession(userId: UserId)

    /** The user the current session belongs to, or null when the caller has no session. */
    fun currentUserId(): UserId?

    /** Drops the current session. A no-op when there is none. */
    fun endSession()
}

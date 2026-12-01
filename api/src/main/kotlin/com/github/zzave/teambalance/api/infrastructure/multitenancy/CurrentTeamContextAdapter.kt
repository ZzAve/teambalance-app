package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.domain.exception.ActAsExpiredException
import com.github.zzave.teambalance.api.domain.exception.NoTeamMembershipException
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.port.ActAsGateway
import com.github.zzave.teambalance.api.domain.port.CurrentTeamGateway
import com.github.zzave.teambalance.api.domain.port.CurrentUserGateway
import org.springframework.stereotype.Component

@Component
class CurrentTeamContextAdapter(
    private val currentUser: CurrentUserGateway,
    private val actAs: ActAsGateway,
) : CurrentTeamGateway {
    override fun requireCurrentTeamId(): TeamId =
        findCurrentTeamId() ?: currentUser.requireCurrentUserId().let {
            throw if (actAs.lapsed()?.userId == it) ActAsExpiredException(it) else NoTeamMembershipException(it)
        }

    override fun findCurrentTeamId(): TeamId? = CurrentTeamContext.get()?.let(::TeamId)
}

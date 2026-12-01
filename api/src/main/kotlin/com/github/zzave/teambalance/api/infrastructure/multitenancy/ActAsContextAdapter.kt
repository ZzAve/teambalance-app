package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.domain.model.ActAs
import com.github.zzave.teambalance.api.domain.port.ActAsGateway
import org.springframework.stereotype.Component

@Component
class ActAsContextAdapter : ActAsGateway {
    override fun current(): ActAs? = ActAsContext.get()
    override fun lapsed(): ActAs? = ActAsContext.lapsed()
}

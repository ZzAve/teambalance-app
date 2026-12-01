package com.github.zzave.teambalance.api.infrastructure.multitenancy

import com.github.zzave.teambalance.api.domain.model.ActAs
import com.github.zzave.teambalance.api.domain.port.ActAsGateway
import org.springframework.stereotype.Component

/**
 * It can only ever *report* a grant the pipeline already established — there is no path from here to
 * `isPlatformAdmin`, which is what keeps act-as a mode you enter rather than a property you carry.
 */
@Component
class ActAsContextAdapter : ActAsGateway {
    override fun current(): ActAs? = ActAsContext.get()
    override fun lapsed(): ActAs? = ActAsContext.lapsed()
}

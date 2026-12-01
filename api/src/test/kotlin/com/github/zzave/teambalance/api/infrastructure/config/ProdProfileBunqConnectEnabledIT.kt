package com.github.zzave.teambalance.api.infrastructure.config

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.application.BunqConnectionService
import com.github.zzave.teambalance.api.domain.exception.NotTeamAdminException
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.BunqGateway
import com.github.zzave.teambalance.api.infrastructure.bunq.RealBunqGatewayAdapter
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.types.shouldBeInstanceOf
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.context.ApplicationContext
import java.util.UUID

/**
 * The pure `prod` profile with `TEAMBALANCE_BUNQ_CONNECT_ENABLED=true` on top of the production Bunq environment, the
 * last step of switching Bunq on in prod: the app starts and connecting is no longer refused. The real adapter is only
 * wired here, never called. Test values only. The other combinations (prod with the sandbox or no Bunq environment)
 * refuse to start; a context that fails to start cannot be asserted from a [TeamBalanceIT], so that refusal is proven
 * in [BunqConnectConfigTest].
 */
@ProdWithEverySwitchOn
class ProdProfileBunqConnectEnabledIT : TeamBalanceIT() {

    @Autowired
    lateinit var applicationContext: ApplicationContext

    init {
        test("prod with the production Bunq environment and connecting on starts with the real adapter") {
            applicationContext.getBean(BunqGateway::class.java).shouldBeInstanceOf<RealBunqGatewayAdapter>()
        }

        test("connecting is on: a caller who is no Admin of the team is turned away as such, not as connecting being disabled") {
            val service = applicationContext.getBean(BunqConnectionService::class.java)

            // The admin check comes before the gateway, so Bunq is never called.
            shouldThrow<NotTeamAdminException> { service.start(UserId.random(), TeamId(UUID.randomUUID())) }
        }
    }
}

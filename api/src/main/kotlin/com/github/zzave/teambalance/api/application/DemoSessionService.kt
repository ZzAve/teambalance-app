package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import java.util.UUID

enum class DemoPersona(val userId: UserId) {
    MEMBER(UserId(UUID.fromString("d0000000-0000-0000-0000-000000000011"))),
    ADMIN(UserId(UUID.fromString("d0000000-0000-0000-0000-000000000012"))),
    ;

    companion object {
        val TEAM_ID = TeamId(UUID.fromString("d0000000-0000-0000-0000-000000000001"))
        const val SCHEMA = "team_de_smashers"
        const val SLUG = "de-smashers"
    }
}

private fun String.toDemoPersona(): DemoPersona? = when (this) {
    "MEMBER" -> DemoPersona.MEMBER
    "ADMIN" -> DemoPersona.ADMIN
    else -> null
}

enum class DemoSessionOutcome { STARTED, DISABLED, UNKNOWN_PERSONA }

class DemoSessionService(
    private val enabled: Boolean,
    private val authService: AuthService,
    private val demoResetService: DemoResetService,
) {
    fun start(persona: String): DemoSessionOutcome {
        val known = persona.toDemoPersona()
        return when {
            !enabled -> DemoSessionOutcome.DISABLED
            known == null -> DemoSessionOutcome.UNKNOWN_PERSONA
            else -> {
                demoResetService.resetIfDue()
                authService.startSession(known.userId)
                DemoSessionOutcome.STARTED
            }
        }
    }
}

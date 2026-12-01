package com.github.zzave.teambalance.api.infrastructure.identity

import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.AuthSessionGateway
import jakarta.servlet.http.HttpServletRequest
import org.springframework.stereotype.Component
import java.util.UUID

/**
 * This is the same key and the same string format `SessionUserContextFilter` reads back, which is
 * why it lives in the shared [SessionKeys] object.
 */
@Component
class AuthSessionGatewayAdapter(
    private val request: HttpServletRequest,
) : AuthSessionGateway {

    /**
     * Always on a new session, never the one the request arrived with: a session ID that existed before
     * sign-in may have been planted by someone else (session fixation, ADR-0012). The old session is
     * dropped rather than renamed, so nothing it held carries over and the new one's creation time,
     * which the absolute lifetime cap counts from (ADR-0015), is this sign-in.
     */
    override fun startSession(userId: UserId) {
        request.getSession(false)?.invalidate()
        request.getSession(true).setAttribute(SessionKeys.USER_ID, userId.value.toString())
    }

    override fun currentUserId(): UserId? =
        (request.getSession(false)?.getAttribute(SessionKeys.USER_ID) as? String)
            ?.let { UserId(UUID.fromString(it)) }

    override fun endSession() {
        request.getSession(false)?.invalidate()
    }
}

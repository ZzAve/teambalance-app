package com.github.zzave.teambalance.api.infrastructure.identity

import com.github.zzave.teambalance.api.application.AuthService
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.security.core.Authentication
import org.springframework.security.web.authentication.AuthenticationSuccessHandler
import org.springframework.security.web.webauthn.api.PublicKeyCredentialUserEntity
import org.springframework.stereotype.Component

@Component
class PasskeySignInSuccessHandler(
    private val authService: AuthService,
) : AuthenticationSuccessHandler {

    override fun onAuthenticationSuccess(
        request: HttpServletRequest,
        response: HttpServletResponse,
        authentication: Authentication,
    ) {
        val userEntity = authentication.principal as PublicKeyCredentialUserEntity
        authService.startSession(userEntity.id.toUserId())
        response.status = HttpServletResponse.SC_NO_CONTENT
    }
}

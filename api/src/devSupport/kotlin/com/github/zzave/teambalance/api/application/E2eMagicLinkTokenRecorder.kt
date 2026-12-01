package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.model.Email
import org.springframework.context.annotation.Profile
import org.springframework.stereotype.Component
import java.util.concurrent.ConcurrentHashMap

@Component
@Profile("(dev | e2e) & !prod")
class E2eMagicLinkTokenRecorder {
    private val tokensByEmail = ConcurrentHashMap<Email, String>()

    fun record(email: Email, token: String) {
        tokensByEmail[email] = token
    }

    fun lastTokenFor(email: Email): String? = tokensByEmail[email]
}

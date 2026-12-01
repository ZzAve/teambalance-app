package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.application.E2eMagicLinkTokenRecorder
import com.github.zzave.teambalance.api.domain.model.Email
import org.springframework.context.annotation.Profile
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

@RestController
@Profile("(dev | e2e) & !prod")
class E2eSupportController(private val recorder: E2eMagicLinkTokenRecorder) {

    data class MagicLinkTokenResponse(val token: String)

    @GetMapping("/internal/e2e/magic-link-token")
    fun magicLinkToken(@RequestParam email: String): ResponseEntity<MagicLinkTokenResponse> =
        recorder.lastTokenFor(Email(email))
            ?.let { ResponseEntity.ok(MagicLinkTokenResponse(it)) }
            ?: ResponseEntity.notFound().build()
}

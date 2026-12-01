package com.github.zzave.teambalance.api.domain.model

import java.security.MessageDigest

/**
 * The hex-encoded SHA-256 of a magic-link or invite token — never the plaintext, which is shown to
 * its recipient once and never stored.
 *
 * Salted hashing stays in the service that owns the salt; this type carries the result. [unsalted] is
 * for the single-use, short-lived tokens whose 256 random bits a salt would add nothing to (magic
 * links, the Bunq OAuth state).
 */
@JvmInline
value class TokenHash(val value: String) {
    override fun toString(): String = value

    companion object {
        fun unsalted(token: String): TokenHash =
            TokenHash(MessageDigest.getInstance("SHA-256").digest(token.toByteArray()).joinToString("") { "%02x".format(it) })
    }
}

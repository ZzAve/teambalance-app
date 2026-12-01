package com.github.zzave.teambalance.api.domain.model

import java.security.MessageDigest

@JvmInline
value class TokenHash(val value: String) {
    override fun toString(): String = value

    companion object {
        fun unsalted(token: String): TokenHash =
            TokenHash(MessageDigest.getInstance("SHA-256").digest(token.toByteArray()).joinToString("") { "%02x".format(it) })
    }
}

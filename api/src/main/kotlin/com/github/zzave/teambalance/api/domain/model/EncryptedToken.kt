package com.github.zzave.teambalance.api.domain.model

@JvmInline
value class EncryptedToken(val value: String) {
    override fun toString(): String = "EncryptedToken(****)"
}

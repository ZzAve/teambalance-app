package com.github.zzave.teambalance.api.domain.model

/**
 * [toString] is masked for the same reason [InviteToken]'s is: this is one key away from plaintext,
 * so it must not land in a log line or a debugger's default rendering either.
 */
@JvmInline
value class EncryptedToken(val value: String) {
    override fun toString(): String = "EncryptedToken(****)"
}

package com.github.zzave.teambalance.api.domain.model

import java.util.Locale

@JvmInline
value class Email private constructor(val value: String) {
    override fun toString(): String = value

    companion object {
        operator fun invoke(raw: String): Email {
            val normalised = raw.trim().lowercase(Locale.ROOT)
            require(normalised.isNotEmpty()) { "Email must not be blank" }
            val parts = normalised.split('@')
            require(parts.size == 2 && parts.none(String::isEmpty)) { "Email must have the form name@domain" }
            return Email(normalised)
        }
    }
}

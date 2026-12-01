package com.github.zzave.teambalance.api.domain.model

import java.net.URI

data class EventReference(
    val title: EventReferenceText?,
    val url: Url,
) {
    @JvmInline
    value class Url(val value: String) {
        init {
            require(value.isNotBlank()) { "Reference url must not be blank" }
            require(value.length <= MAX_URL_LENGTH) { "Reference url must be at most $MAX_URL_LENGTH characters" }
            require(isHttpUrl(value)) { "Reference url must be a valid http(s) URL: $value" }
        }

        companion object {
            const val MAX_URL_LENGTH = 2048

            private fun isHttpUrl(value: String): Boolean {
                val uri = runCatching { URI(value) }.getOrNull() ?: return false
                val scheme = uri.scheme?.lowercase()
                return (scheme == "http" || scheme == "https") && !uri.host.isNullOrBlank()
            }
        }
    }

    companion object {
        fun of(title: String?, url: String): EventReference =
            EventReference(
                title = title?.trim()?.takeIf { it.isNotEmpty() }?.let(::EventReferenceText),
                url = Url(url.trim()),
            )
    }
}

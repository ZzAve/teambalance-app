package com.github.zzave.teambalance.api.domain.model

class PlatformAdminAllowlist(rawEmails: List<String>) {
    private val emails: Set<String> = rawEmails.map { it.trim().lowercase() }.filter { it.isNotBlank() }.toSet()

    fun contains(email: String): Boolean = emails.contains(email.trim().lowercase())

    fun all(): Set<String> = emails
}

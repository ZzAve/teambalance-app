package com.github.zzave.teambalance.api.domain.model

/**
 * Fail-closed by design: the empty allowlist (the default) admits nobody. Matching is
 * whitespace-trimmed and case-insensitive, and blank entries are dropped so a trailing comma in the
 * configured value cannot widen the list.
 *
 * Deliberately keyed on raw [String] rather than [Email]: entries come from deployment config, and a
 * malformed one must be ignored (fail-closed), never fail construction of the allowlist.
 */
class PlatformAdminAllowlist(rawEmails: List<String>) {
    private val emails: Set<String> = rawEmails.map { it.trim().lowercase() }.filter { it.isNotBlank() }.toSet()

    fun contains(email: String): Boolean = emails.contains(email.trim().lowercase())

    fun all(): Set<String> = emails
}

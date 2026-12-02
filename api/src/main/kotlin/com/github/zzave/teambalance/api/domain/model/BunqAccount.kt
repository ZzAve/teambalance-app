package com.github.zzave.teambalance.api.domain.model

@JvmInline
value class BunqAccountName(val value: String) {
    override fun toString(): String = value
}

data class BunqAccount(val id: BunqAccountId, val name: BunqAccountName)

data class BunqAccounts(val accounts: List<BunqAccount>, val selected: BunqAccountId?)

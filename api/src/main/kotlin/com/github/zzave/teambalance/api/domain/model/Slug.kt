package com.github.zzave.teambalance.api.domain.model

@JvmInline
value class Slug(val value: String) {
    override fun toString(): String = value
}

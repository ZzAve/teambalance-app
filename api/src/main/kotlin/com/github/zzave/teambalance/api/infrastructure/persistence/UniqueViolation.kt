package com.github.zzave.teambalance.api.infrastructure.persistence

import org.springframework.dao.DataIntegrityViolationException

internal inline fun <T> refusingDuplicate(constraint: String, toError: () -> Exception, block: () -> T): T =
    try {
        block()
    } catch (e: DataIntegrityViolationException) {
        if (e.mostSpecificCause.message?.contains(constraint) == true) throw toError()
        throw e
    }

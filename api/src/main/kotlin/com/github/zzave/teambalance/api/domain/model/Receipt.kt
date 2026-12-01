package com.github.zzave.teambalance.api.domain.model

import com.github.zzave.teambalance.api.domain.exception.InvalidReceiptException
import com.github.zzave.teambalance.api.domain.exception.ReceiptTooLargeException

class Receipt(val bytes: ByteArray) {
    init {
        if (bytes.size > MAX_BYTES) throw ReceiptTooLargeException(MAX_BYTES)
    }

    val contentType: String = ImageFormat.contentTypeOf(bytes) ?: throw InvalidReceiptException("Receipt must be WebP or JPEG")

    val version: String by lazy { ImageFormat.versionOf(bytes) }

    companion object {
        const val MAX_BYTES = 500 * 1024
    }
}

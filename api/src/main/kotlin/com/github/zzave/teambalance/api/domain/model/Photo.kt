package com.github.zzave.teambalance.api.domain.model

import com.github.zzave.teambalance.api.domain.exception.InvalidPhotoException
import com.github.zzave.teambalance.api.domain.exception.PhotoTooLargeException

class Photo(val bytes: ByteArray) {
    init {
        if (bytes.isEmpty()) throw InvalidPhotoException("Photo is empty")
        if (bytes.size > MAX_BYTES) throw PhotoTooLargeException(MAX_BYTES)
    }

    val contentType: String = ImageFormat.contentTypeOf(bytes) ?: throw InvalidPhotoException("Photo must be WebP or JPEG")

    val version: String by lazy { ImageFormat.versionOf(bytes) }

    companion object {
        const val MAX_BYTES = 200 * 1024
        const val WEBP_TYPE = ImageFormat.WEBP_TYPE
        const val JPEG_TYPE = ImageFormat.JPEG_TYPE
    }
}

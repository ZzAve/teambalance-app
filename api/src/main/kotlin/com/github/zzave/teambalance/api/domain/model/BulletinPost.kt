package com.github.zzave.teambalance.api.domain.model

import java.time.Duration
import java.time.Instant
import java.util.UUID

@JvmInline
value class BulletinPostId(val value: UUID) {
    override fun toString(): String = value.toString()
}

@JvmInline
value class PostMarkdown private constructor(val value: String) {
    companion object {
        const val MAX_LENGTH = 5000

        fun of(raw: String): PostMarkdown {
            val markdown = raw.trim()
            require(markdown.isNotBlank()) { "A post must not be blank" }
            require(markdown.length <= MAX_LENGTH) { "A post must be at most $MAX_LENGTH characters" }
            return PostMarkdown(markdown)
        }

        fun stored(value: String) = PostMarkdown(value)
    }
}

data class NewPostContent(
    val markdown: PostMarkdown,
    val pinned: Boolean = false,
    val showUntil: Instant? = null,
)

data class PostEdit(
    val editorId: MemberId,
    val editedAt: Instant,
)

data class BulletinPost(
    val id: BulletinPostId,
    val markdown: PostMarkdown,
    val authorId: MemberId,
    val postedAt: Instant,
    /** Oldest first. */
    val edits: List<PostEdit> = emptyList(),
    val pinned: Boolean = false,
    val showUntil: Instant? = null,
    val deletedAt: Instant? = null,
) {
    val removedAt: Instant? get() = deletedAt?.plus(RETENTION)

    companion object {
        val RETENTION: Duration = Duration.ofDays(14)
    }
}

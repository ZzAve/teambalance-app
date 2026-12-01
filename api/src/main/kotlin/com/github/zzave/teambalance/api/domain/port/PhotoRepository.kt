package com.github.zzave.teambalance.api.domain.port

import com.github.zzave.teambalance.api.domain.model.Photo
import com.github.zzave.teambalance.api.domain.model.UserId

/**
 * The personal photo belongs to the person (platform schema). The team photo is scoped by the routed
 * tenant schema, like member profiles, so it takes no team id.
 */
interface PhotoRepository {
    fun findPersonal(userId: UserId): Photo?

    fun findPersonalVersion(userId: UserId): String?
    fun savePersonal(userId: UserId, photo: Photo)
    fun deletePersonal(userId: UserId)

    fun findTeam(userId: UserId): Photo?
    fun saveTeam(userId: UserId, photo: Photo)
    fun deleteTeam(userId: UserId)
}

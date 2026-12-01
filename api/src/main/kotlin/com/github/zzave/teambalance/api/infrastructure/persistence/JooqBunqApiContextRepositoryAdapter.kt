package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.domain.model.EncryptedToken
import com.github.zzave.teambalance.api.domain.model.StoredBunqApiContext
import com.github.zzave.teambalance.api.domain.port.BunqApiContextRepository
import com.github.zzave.teambalance.api.domain.port.CurrentTeamGateway
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.Tables.BUNQ_CONNECTION
import org.jooq.DSLContext
import org.springframework.stereotype.Repository

private const val SINGLETON_ID: Short = 1

@Repository
class JooqBunqApiContextRepositoryAdapter(
    private val dsl: DSLContext,
    private val currentTeam: CurrentTeamGateway,
) : BunqApiContextRepository {

    override fun find(): StoredBunqApiContext? =
        if (inTenantScope()) {
            dsl.select(BUNQ_CONNECTION.ACCESS_TOKEN_ENCRYPTED, BUNQ_CONNECTION.API_CONTEXT_ENCRYPTED)
                .from(BUNQ_CONNECTION)
                .where(BUNQ_CONNECTION.ID.eq(SINGLETON_ID))
                .fetchOne()
                ?.let { StoredBunqApiContext(EncryptedToken(it.value1()), it.value2()?.let(::EncryptedToken)) }
        } else {
            null
        }

    override fun save(context: EncryptedToken, ifGrant: EncryptedToken): Boolean =
        inTenantScope() &&
            dsl.update(BUNQ_CONNECTION)
                .set(BUNQ_CONNECTION.API_CONTEXT_ENCRYPTED, context.value)
                .where(BUNQ_CONNECTION.ID.eq(SINGLETON_ID))
                .and(BUNQ_CONNECTION.ACCESS_TOKEN_ENCRYPTED.eq(ifGrant.value))
                .execute() == 1

    private fun inTenantScope() = currentTeam.findCurrentTeamId() != null
}

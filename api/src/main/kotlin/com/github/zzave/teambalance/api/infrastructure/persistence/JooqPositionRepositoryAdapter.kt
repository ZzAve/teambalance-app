package com.github.zzave.teambalance.api.infrastructure.persistence

import com.github.zzave.teambalance.api.domain.exception.PositionLabelTakenException
import com.github.zzave.teambalance.api.domain.model.Position
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.PositionKind
import com.github.zzave.teambalance.api.domain.model.PositionLabel
import com.github.zzave.teambalance.api.domain.port.PositionRepository
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.Tables.POSITIONS
import com.github.zzave.teambalance.api.infrastructure.persistence.jooq.default_schema.tables.records.PositionsRecord
import org.jooq.DSLContext
import org.springframework.stereotype.Repository
import java.util.UUID

@Repository
class JooqPositionRepositoryAdapter(
    private val dsl: DSLContext,
) : PositionRepository {

    override fun list(): List<Position> =
        dsl.selectFrom(POSITIONS).orderBy(POSITIONS.LABEL.asc()).fetch { it.toDomain() }

    override fun create(label: PositionLabel): Position =
        refusingDuplicate(LABEL_INDEX, { PositionLabelTakenException(label.value) }) {
            checkNotNull(
                dsl.insertInto(POSITIONS)
                    .set(POSITIONS.ID, UUID.randomUUID())
                    .set(POSITIONS.LABEL, label.value)
                    .returning()
                    .fetchOne(),
            ).toDomain()
        }

    override fun rename(id: PositionId, label: PositionLabel): Position =
        refusingDuplicate(LABEL_INDEX, { PositionLabelTakenException(label.value) }) {
            dsl.update(POSITIONS)
                .set(POSITIONS.LABEL, label.value)
                .where(POSITIONS.ID.eq(id.value))
                .returning()
                .fetchOne()
        }
            ?.toDomain()
            ?: throw IllegalStateException("Position $id disappeared during rename")

    override fun setKind(id: PositionId, kind: PositionKind): Position =
        dsl.update(POSITIONS)
            .set(POSITIONS.KIND, kind.toDbValue())
            .where(POSITIONS.ID.eq(id.value))
            .returning()
            .fetchOne()
            ?.toDomain()
            ?: throw IllegalStateException("Position $id disappeared while setting its kind")

    override fun delete(id: PositionId) {
        dsl.deleteFrom(POSITIONS).where(POSITIONS.ID.eq(id.value)).execute()
    }

    override fun findById(id: PositionId): Position? =
        dsl.selectFrom(POSITIONS).where(POSITIONS.ID.eq(id.value)).fetchOne()?.toDomain()

    override fun exists(positionId: PositionId): Boolean =
        dsl.fetchExists(POSITIONS, POSITIONS.ID.eq(positionId.value))

    private fun PositionsRecord.toDomain() =
        Position(id = PositionId(id), label = PositionLabel(label), kind = kind.toPositionKind())
}

private const val LABEL_INDEX = "uq_positions_label"

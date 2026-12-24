package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.DemoPersonaProtectedException
import com.github.zzave.teambalance.api.domain.exception.NotTeamAdminException
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.Email
import com.github.zzave.teambalance.api.domain.model.EncryptedToken
import com.github.zzave.teambalance.api.domain.model.Invitation
import com.github.zzave.teambalance.api.domain.model.PositionId
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.TenantRouting
import com.github.zzave.teambalance.api.domain.model.TeamMember
import com.github.zzave.teambalance.api.domain.model.TokenHash
import com.github.zzave.teambalance.api.domain.model.User
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.InvitationRepository
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.core.spec.style.FunSpec
import io.kotest.matchers.shouldBe
import io.kotest.matchers.shouldNotBe
import io.kotest.matchers.types.shouldBeInstanceOf
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import java.util.Base64
import java.util.UUID
import javax.crypto.AEADBadTagException

// Records saves and always resolves a live invitation for the accept path (token hashing is not the
// subject here — authorization is).
//
// `active` is deliberately separate from `live` and starts empty: `live` answers "some token was
// presented and it resolves", while `active` answers "this team already has a link", which is the
// question the idempotent mint asks. A team with no link yet is the state most tests want.
private class FakeInvitationRepo(private var live: Invitation?) : InvitationRepository {
    val saved = mutableListOf<Invitation>()
    var expiredTeam: TeamId? = null
    val rotated = mutableListOf<Invitation>()
    var active: Invitation? = null
    var activeAdmin: Invitation? = null
    private val consumed = mutableSetOf<UUID>()

    fun expire() { live = null; active = null }

    fun present(invitation: Invitation) { live = invitation }

    fun isConsumed(id: UUID): Boolean = id in consumed

    fun consumedCount(): Int = consumed.size

    override fun save(invitation: Invitation): Invitation {
        saved += invitation
        if (invitation.role == Role.ADMIN) activeAdmin = invitation else active = invitation
        return invitation
    }
    override fun findByTokenHash(tokenHash: TokenHash): Invitation? = live?.asStored()

    override fun findById(invitationId: UUID): Invitation? = live?.takeIf { it.id == invitationId }?.asStored()

    /**
     * What a read would actually come back with: [consume] stamps `consumed_at` on the row in the real
     * adapter, so a fake that kept handing back `consumedAt = null` would hide every bug about reading
     * a spent link. Tracking consumption in a set and projecting it here keeps the single-use
     * assertions readable while still telling callers the truth.
     */
    private fun Invitation.asStored(): Invitation =
        if (id in consumed) copy(consumedAt = Instant.EPOCH) else this
    override fun findActiveByTeam(teamId: TeamId, now: Instant): Invitation? =
        active?.takeIf { it.role == Role.USER && it.teamId == teamId && it.expiresAt.isAfter(now) }
    override fun findActiveAdminByTeam(teamId: TeamId, now: Instant): Invitation? =
        activeAdmin?.takeIf {
            it.role == Role.ADMIN && it.consumedAt == null && it.id !in consumed &&
                it.teamId == teamId && it.expiresAt.isAfter(now)
        }
    // Like the real conditional UPDATE: a link whose expires_at is not after [now] is not consumed.
    override fun consumeAndGrant(invitationId: UUID, now: Instant, grant: () -> Unit): Boolean =
        error("claim links are covered by ClaimLinkIT")

    override fun consume(invitationId: UUID, now: Instant): Boolean =
        live?.takeIf { it.id == invitationId }?.expiresAt?.isAfter(now) != false && consumed.add(invitationId)
    override fun findActiveClaimByMember(memberId: MemberId, now: Instant): Invitation? = error("not used")
    override fun rotateClaim(memberId: MemberId, replacement: Invitation, now: Instant): Invitation = error("not used")
    override fun expireClaims(memberId: MemberId, now: Instant) = error("not used")
    override fun expireActive(teamId: TeamId, role: Role, now: Instant) {
        expiredTeam = teamId
        if (role == Role.ADMIN) activeAdmin = null else active = null
    }
    override fun rotate(teamId: TeamId, replacement: Invitation, now: Instant): Invitation {
        rotated += replacement
        if (replacement.role == Role.ADMIN) activeAdmin = replacement else active = replacement
        return replacement
    }
}

class InvitationServiceTest : FunSpec() {
    init {
        val clock = Clock.fixed(Instant.EPOCH, ZoneOffset.UTC)
        val testCipher = TokenCipher.fromBase64Key(
            Base64.getEncoder().encodeToString(ByteArray(32) { it.toByte() }),
            "test-key",
        )
        val adminId = UserId.random()
        val nonAdmin = UserId.random()
        val joiner = User(id = nonAdmin, email = Email("joiner@example.com"), displayName = DisplayName("Joiner"))

        class Fixture(val directory: TeamDirectory, val teamId: TeamId) {
            val invitations = FakeInvitationRepo(
                Invitation(
                    id = UUID.randomUUID(),
                    teamId = teamId,
                    role = Role.USER,
                    consumedAt = null,
                    tokenHash = TokenHash("hash"),
                    encryptedToken = null,
                    createdBy = adminId,
                    expiresAt = Instant.EPOCH.plus(Duration.ofDays(1)),
                    createdAt = Instant.EPOCH,
                ),
            )
            val routingGateway = RecordingTenantRoutingGateway()
            val members = directory.teamMemberRepository()
            val service = InvitationService(
                invitationRepository = invitations,
                teamMemberRepository = members,
                authorizationService = AuthorizationService(members, FakeActAsGateway()),
                activeTeamService = directory.activeTeamService(routingGateway, joiner),
                clock = clock,
                tokenSalt = "salt",
                tokenCipher = testCipher,
                teamRepository = directory.teamRepository(),
                tenantScopeGateway = NoTenantScope,
            )
        }

        fun newFixture(): Fixture {
            val directory = TeamDirectory()
            val teamId = directory.addTeam("Setpoint VT", "setpoint-vt")
            directory.join(adminId, teamId, Role.ADMIN)
            return Fixture(directory, teamId)
        }

        test("generateInviteLink by a non-admin is forbidden") {
            val f = newFixture()
            shouldThrow<NotTeamAdminException> { f.service.generateInviteLink(callerId = nonAdmin, teamId = f.teamId) }
        }

        test("expireActiveInvitations by a non-admin is forbidden") {
            val f = newFixture()
            shouldThrow<NotTeamAdminException> {
                f.service.expireActiveInvitations(callerId = nonAdmin, teamId = f.teamId)
            }
        }

        test("rotateInviteLink by a non-admin is forbidden") {
            val f = newFixture()
            shouldThrow<NotTeamAdminException> { f.service.rotateInviteLink(callerId = nonAdmin, teamId = f.teamId) }
        }

        // The expire and the mint must reach the port as ONE call: that single call is what the adapter
        // makes atomic, so a failure to mint can't leave the team with no usable link. Two separate
        // calls would be two transactions and would reintroduce that gap.
        test("rotateInviteLink hands the expire and the mint over as a single port call") {
            val f = newFixture()
            val result = f.service.rotateInviteLink(callerId = adminId, teamId = f.teamId)

            f.invitations.rotated.single().createdBy shouldBe adminId
            f.invitations.saved.isEmpty() shouldBe true
            f.invitations.expiredTeam shouldBe null
            result.token.value.isNotBlank() shouldBe true
        }

        test("generateInviteLink by an admin mints a link attributed to the caller") {
            val f = newFixture()
            val result = f.service.generateInviteLink(callerId = adminId, teamId = f.teamId)
            result.token.value.isNotBlank() shouldBe true
            f.invitations.saved.single().createdBy shouldBe adminId
        }

        test("acceptInvitation requires no admin role - any authenticated user may join") {
            val f = newFixture()
            val joinedTeam = f.service.acceptInvitation(token = "anything", userId = nonAdmin)
            joinedTeam shouldBe AcceptOutcome.Joined(f.teamId)
            f.members.findRole(f.teamId, nonAdmin) shouldBe Role.USER
        }

        context("a demo persona and an ADMIN link") {
            fun demoService(f: Fixture, expiresAt: Instant = Instant.EPOCH.plus(Duration.ofDays(1))): InvitationService {
                val adminLink = Invitation(
                    id = UUID.randomUUID(),
                    teamId = f.teamId,
                    role = Role.ADMIN,
                    consumedAt = null,
                    tokenHash = TokenHash("hash"),
                    encryptedToken = null,
                    createdBy = adminId,
                    expiresAt = expiresAt,
                    createdAt = Instant.EPOCH,
                )
                f.invitations.present(adminLink)
                return InvitationService(
                    invitationRepository = f.invitations,
                    teamMemberRepository = f.members,
                    authorizationService = AuthorizationService(f.members, FakeActAsGateway()),
                    activeTeamService = f.directory.activeTeamService(f.routingGateway, joiner),
                    clock = clock,
                    tokenSalt = "salt",
                    tokenCipher = testCipher,
                    teamRepository = f.directory.teamRepository(),
                    tenantScopeGateway = NoTenantScope,
                    demoProtection = DemoProtection(f.teamId, setOf(nonAdmin)),
                )
            }

            test("accepting by token is refused and the link stays unspent") {
                val f = newFixture()
                val service = demoService(f)

                shouldThrow<DemoPersonaProtectedException> { service.acceptInvitation("anything", nonAdmin) }

                f.invitations.consumedCount() shouldBe 0
                f.members.findRole(f.teamId, nonAdmin) shouldBe null
            }

            test("an expired link is still unavailable, not refused") {
                val f = newFixture()
                val service = demoService(f, expiresAt = Instant.EPOCH.minusSeconds(1))

                service.acceptInvitation("anything", nonAdmin) shouldBe AcceptOutcome.Unavailable
            }

            test("a magic link requested from the link signs in with the invitation unavailable") {
                val f = newFixture()
                val service = demoService(f)
                val id = f.invitations.findByTokenHash(TokenHash("hash"))!!.id

                service.acceptPendingInvitation(id, nonAdmin) shouldBe AcceptOutcome.Unavailable

                f.invitations.consumedCount() shouldBe 0
                f.members.findRole(f.teamId, nonAdmin) shouldBe null
            }
        }

        test("acceptInvitation makes the joined Team the joiner's Active Team") {
            val f = newFixture()
            val other = f.directory.addTeam("Tovo Heren 5", "tovo-heren-5")
            f.directory.join(nonAdmin, other)

            f.service.acceptInvitation(token = "anything", userId = nonAdmin)

            f.directory.rememberedTeamOf(nonAdmin) shouldBe f.teamId
            f.routingGateway.lastPinned?.schemaName shouldBe f.directory.schemaOf(f.teamId)
        }

        // The defect ADR-0025 fixes: the dialog re-minted whenever it had no in-memory link, which
        // after a refresh was always, so a team accumulated an unbounded set of concurrently-valid
        // credentials that no screen ever showed. A team has one link; asking again returns that one.
        test("generateInviteLink returns the team's existing link instead of minting a second") {
            val f = newFixture()
            val first = f.service.generateInviteLink(callerId = adminId, teamId = f.teamId)
            val second = f.service.generateInviteLink(callerId = adminId, teamId = f.teamId)

            second.token.value shouldBe first.token.value
            f.invitations.saved.size shouldBe 1
        }

        test("activeInviteLink hands back the very token that was minted") {
            val f = newFixture()
            val minted = f.service.generateInviteLink(callerId = adminId, teamId = f.teamId)

            f.service.activeInviteLink(callerId = adminId, teamId = f.teamId)?.token?.value shouldBe
                minted.token.value
        }

        fun linkIn(f: Fixture, encryptedToken: EncryptedToken) {
            f.invitations.active = Invitation(
                id = UUID.randomUUID(),
                teamId = f.teamId,
                role = Role.USER,
                consumedAt = null,
                tokenHash = TokenHash("stored-elsewhere"),
                encryptedToken = encryptedToken,
                createdBy = adminId,
                expiresAt = Instant.EPOCH.plus(Duration.ofDays(1)),
                createdAt = Instant.EPOCH,
            )
        }

        // Issue #465: the encrypted copy is bound to its team, so one copied into another team's row does not open.
        // It throws rather than reading as "no link": generateInviteLink would otherwise mint a second live link
        // beside the one whose hash still accepts joiners.
        test("a link encrypted for another team does not reveal, and generateInviteLink does not mint beside it") {
            val f = newFixture()
            linkIn(f, testCipher.encrypt("team-a-link", TokenCipher.aadOf(TeamId(UUID.randomUUID()), TokenCipher.Purpose.INVITE_LINK)))

            shouldThrow<AEADBadTagException> { f.service.activeInviteLink(callerId = adminId, teamId = f.teamId) }
            shouldThrow<AEADBadTagException> { f.service.generateInviteLink(callerId = adminId, teamId = f.teamId) }
            f.invitations.saved.size shouldBe 0
        }

        // Rows stored before #465 are rebound at startup (LinkTokenAadMigration); the service itself no longer opens them.
        test("a link stored without AAD no longer reveals") {
            val f = newFixture()
            linkIn(f, legacyEncrypt(ByteArray(32) { it.toByte() }, "a-link-stored-long-ago"))

            shouldThrow<AEADBadTagException> { f.service.activeInviteLink(callerId = adminId, teamId = f.teamId) }
        }

        test("activeInviteLink is null for a team with no link") {
            val f = newFixture()
            f.service.activeInviteLink(callerId = adminId, teamId = f.teamId) shouldBe null
        }

        test("activeInviteLink is null once the link is expired") {
            val f = newFixture()
            f.service.generateInviteLink(callerId = adminId, teamId = f.teamId)
            f.service.expireActiveInvitations(callerId = adminId, teamId = f.teamId)

            f.service.activeInviteLink(callerId = adminId, teamId = f.teamId) shouldBe null
        }

        test("activeInviteLink follows a rotate to the replacement link") {
            val f = newFixture()
            val before = f.service.generateInviteLink(callerId = adminId, teamId = f.teamId)
            val rotated = f.service.rotateInviteLink(callerId = adminId, teamId = f.teamId)

            rotated.token.value shouldNotBe before.token.value
            f.service.activeInviteLink(callerId = adminId, teamId = f.teamId)?.token?.value shouldBe
                rotated.token.value
        }

        // V011 expired every hash-only row, so this is unreachable in practice — but a stray one must
        // read as "no link" (which the UI turns into an offer to generate) rather than throwing.
        test("activeInviteLink treats a pre-ADR-0025 hash-only link as no link") {
            val f = newFixture()
            f.invitations.active = Invitation(
                id = UUID.randomUUID(),
                teamId = f.teamId,
                role = Role.USER,
                consumedAt = null,
                tokenHash = TokenHash("legacy"),
                encryptedToken = null,
                createdBy = adminId,
                expiresAt = Instant.EPOCH.plus(Duration.ofDays(1)),
                createdAt = Instant.EPOCH,
            )

            f.service.activeInviteLink(callerId = adminId, teamId = f.teamId) shouldBe null
        }

        // ...and the mint must not be blocked by one either, or such a team could never get a link.
        test("generateInviteLink replaces a pre-ADR-0025 hash-only link with a readable one") {
            val f = newFixture()
            f.invitations.active = Invitation(
                id = UUID.randomUUID(),
                teamId = f.teamId,
                role = Role.USER,
                consumedAt = null,
                tokenHash = TokenHash("legacy"),
                encryptedToken = null,
                createdBy = adminId,
                expiresAt = Instant.EPOCH.plus(Duration.ofDays(1)),
                createdAt = Instant.EPOCH,
            )

            val minted = f.service.generateInviteLink(callerId = adminId, teamId = f.teamId)

            minted.token.value.isNotBlank() shouldBe true
            f.service.activeInviteLink(callerId = adminId, teamId = f.teamId)?.token?.value shouldBe
                minted.token.value
        }

        test("activeInviteLink by a non-admin is forbidden") {
            val f = newFixture()
            shouldThrow<NotTeamAdminException> {
                f.service.activeInviteLink(callerId = nonAdmin, teamId = f.teamId)
            }
        }

        test("an expired token joins nothing and switches nothing") {
            val f = newFixture()
            val other = f.directory.addTeam("Tovo Heren 5", "tovo-heren-5")
            f.directory.join(nonAdmin, other)
            f.service.acceptInvitation(token = "anything", userId = nonAdmin)
            f.invitations.expire()
            f.routingGateway.writes.clear()

            f.service.acceptInvitation(token = "anything", userId = nonAdmin) shouldBe AcceptOutcome.Unavailable

            f.routingGateway.pins shouldBe emptyList()
        }

        val recipient = UserId.random()

        fun adminLink(id: UUID = UUID.randomUUID(), teamId: TeamId) = Invitation(
            id = id,
            teamId = teamId,
            role = Role.ADMIN,
            consumedAt = null,
            tokenHash = TokenHash("hash"),
            encryptedToken = null,
            createdBy = adminId,
            expiresAt = Instant.EPOCH.plus(Duration.ofDays(1)),
            createdAt = Instant.EPOCH,
        )

        test("generateAdminInviteLink by a non-admin is forbidden") {
            val f = newFixture()
            shouldThrow<NotTeamAdminException> {
                f.service.generateAdminInviteLink(callerId = nonAdmin, teamId = f.teamId)
            }
        }

        test("generateAdminInviteLink mints an ADMIN link attributed to the caller") {
            val f = newFixture()
            val result = f.service.generateAdminInviteLink(callerId = adminId, teamId = f.teamId)

            result.token.value.isNotBlank() shouldBe true
            f.invitations.saved.single().role shouldBe Role.ADMIN
            f.invitations.saved.single().createdBy shouldBe adminId
        }

        test("generateAdminInviteLink returns the existing unspent admin link instead of minting a second") {
            val f = newFixture()
            val first = f.service.generateAdminInviteLink(callerId = adminId, teamId = f.teamId)
            val second = f.service.generateAdminInviteLink(callerId = adminId, teamId = f.teamId)

            second.token.value shouldBe first.token.value
            f.invitations.saved.size shouldBe 1
        }

        test("an admin handover link is not returned as the team's shareable USER link") {
            val f = newFixture()
            f.service.generateAdminInviteLink(callerId = adminId, teamId = f.teamId)

            f.service.activeInviteLink(callerId = adminId, teamId = f.teamId) shouldBe null
        }

        test("rotating the shareable link leaves the admin handover link mintable and unchanged") {
            val f = newFixture()
            val admin = f.service.generateAdminInviteLink(callerId = adminId, teamId = f.teamId)
            f.service.generateInviteLink(callerId = adminId, teamId = f.teamId)
            f.service.rotateInviteLink(callerId = adminId, teamId = f.teamId)

            f.service.generateAdminInviteLink(callerId = adminId, teamId = f.teamId).token.value shouldBe
                admin.token.value
        }

        // The pre-send gate has to agree with the accept path about what "live" means, or a magic-link
        // request succeeds, an email goes out, and verification then fails on a link that was already
        // spent — landing the joiner on ?invite=unavailable, the exact round trip this gate exists to
        // avoid. Expiry was checked; consumption was not.
        test("findPendingInvitation refuses a single-use admin link that has already been accepted") {
            val f = newFixture()
            val admin = f.service.generateAdminInviteLink(callerId = adminId, teamId = f.teamId)
            f.invitations.present(f.invitations.saved.last { it.role == Role.ADMIN })

            f.service.findPendingInvitation(admin.token.value) shouldNotBe null
            f.service.acceptInvitation(admin.token.value, joiner.id).shouldBeInstanceOf<AcceptOutcome.Joined>()

            f.service.findPendingInvitation(admin.token.value) shouldBe null
        }

        test("findPendingInvitation keeps resolving the shareable link after someone joins with it") {
            val f = newFixture()
            val shareable = f.service.generateInviteLink(callerId = adminId, teamId = f.teamId)
            f.invitations.present(f.invitations.saved.last { it.role == Role.USER })

            f.service.acceptInvitation(shareable.token.value, joiner.id).shouldBeInstanceOf<AcceptOutcome.Joined>()

            f.service.findPendingInvitation(shareable.token.value) shouldNotBe null
        }

        test("activeAdminInviteLink hands back the very admin link that was minted (survives a refresh)") {
            val f = newFixture()
            val minted = f.service.generateAdminInviteLink(callerId = adminId, teamId = f.teamId)

            f.service.activeAdminInviteLink(callerId = adminId, teamId = f.teamId)?.token?.value shouldBe
                minted.token.value
        }

        test("activeAdminInviteLink is null for a team with no admin link, and forbidden for a non-admin") {
            val f = newFixture()
            f.service.activeAdminInviteLink(callerId = adminId, teamId = f.teamId) shouldBe null
            shouldThrow<NotTeamAdminException> {
                f.service.activeAdminInviteLink(callerId = nonAdmin, teamId = f.teamId)
            }
        }

        test("rotateAdminInviteLink replaces the admin link with a new one and follows it") {
            val f = newFixture()
            val before = f.service.generateAdminInviteLink(callerId = adminId, teamId = f.teamId)
            val rotated = f.service.rotateAdminInviteLink(callerId = adminId, teamId = f.teamId)

            rotated.token.value shouldNotBe before.token.value
            f.service.activeAdminInviteLink(callerId = adminId, teamId = f.teamId)?.token?.value shouldBe
                rotated.token.value
        }

        test("rotateAdminInviteLink and expireAdminInviteLinks by a non-admin are forbidden") {
            val f = newFixture()
            shouldThrow<NotTeamAdminException> { f.service.rotateAdminInviteLink(callerId = nonAdmin, teamId = f.teamId) }
            shouldThrow<NotTeamAdminException> { f.service.expireAdminInviteLinks(callerId = nonAdmin, teamId = f.teamId) }
        }

        test("expireAdminInviteLinks revokes the admin link without a replacement") {
            val f = newFixture()
            f.service.generateAdminInviteLink(callerId = adminId, teamId = f.teamId)
            f.service.expireAdminInviteLinks(callerId = adminId, teamId = f.teamId)

            f.service.activeAdminInviteLink(callerId = adminId, teamId = f.teamId) shouldBe null
        }

        test("rotating/revoking the admin link leaves the shareable USER link untouched") {
            val f = newFixture()
            val user = f.service.generateInviteLink(callerId = adminId, teamId = f.teamId)
            f.service.generateAdminInviteLink(callerId = adminId, teamId = f.teamId)

            f.service.rotateAdminInviteLink(callerId = adminId, teamId = f.teamId)
            f.service.activeInviteLink(callerId = adminId, teamId = f.teamId)?.token?.value shouldBe user.token.value

            f.service.expireAdminInviteLinks(callerId = adminId, teamId = f.teamId)
            f.service.activeInviteLink(callerId = adminId, teamId = f.teamId)?.token?.value shouldBe user.token.value
        }

        test("accepting an ADMIN link joins the recipient as ADMIN and switches them in") {
            val f = newFixture()
            f.invitations.present(adminLink(teamId = f.teamId))

            val joined = f.service.acceptInvitation(token = "handover", userId = recipient)

            joined shouldBe AcceptOutcome.Joined(f.teamId)
            f.members.findRole(f.teamId, recipient) shouldBe Role.ADMIN
            f.routingGateway.lastPinned?.schemaName shouldBe f.directory.schemaOf(f.teamId)
        }

        test("an ADMIN link is single-use: a second accept joins nobody and switches nothing") {
            val f = newFixture()
            val id = UUID.randomUUID()
            f.invitations.present(adminLink(id = id, teamId = f.teamId))
            val second = UserId.random()

            f.service.acceptInvitation(token = "handover", userId = recipient) shouldBe AcceptOutcome.Joined(f.teamId)
            f.invitations.isConsumed(id) shouldBe true
            f.routingGateway.writes.clear()

            f.service.acceptInvitation(token = "handover", userId = second) shouldBe AcceptOutcome.Unavailable
            f.members.findRole(f.teamId, second) shouldBe null
            f.routingGateway.pins shouldBe emptyList()
        }

        // A revoke sets expires_at to the revoke time, which falls after the accept first read the clock.
        // The consume must compare against a time read after that, or the revoked link is still spent.
        test("an ADMIN link revoked between the accept's read and its consume joins nobody") {
            val f = newFixture()
            val id = UUID.randomUUID()
            f.invitations.present(adminLink(id = id, teamId = f.teamId).copy(expiresAt = Instant.EPOCH.plusSeconds(60)))
            val times = ArrayDeque(listOf(Instant.EPOCH, Instant.EPOCH.plusSeconds(120)))
            val ticking = object : Clock() {
                override fun instant(): Instant = times.removeFirstOrNull() ?: Instant.EPOCH.plusSeconds(120)
                override fun getZone() = ZoneOffset.UTC
                override fun withZone(zone: java.time.ZoneId) = this
            }
            val service = InvitationService(
                invitationRepository = f.invitations,
                teamMemberRepository = f.members,
                authorizationService = AuthorizationService(f.members, FakeActAsGateway()),
                activeTeamService = f.directory.activeTeamService(f.routingGateway, joiner),
                clock = ticking,
                tokenSalt = "salt",
                tokenCipher = testCipher,
                teamRepository = f.directory.teamRepository(),
                tenantScopeGateway = NoTenantScope,
            )

            service.acceptInvitation(token = "handover", userId = recipient) shouldBe AcceptOutcome.Unavailable
            f.invitations.isConsumed(id) shouldBe false
            f.members.findRole(f.teamId, recipient) shouldBe null
        }

        test("a USER link is reusable: two different people can both accept it") {
            val f = newFixture()
            val second = UserId.random()

            f.service.acceptInvitation(token = "shared", userId = nonAdmin) shouldBe AcceptOutcome.Joined(f.teamId)
            f.service.acceptInvitation(token = "shared", userId = second) shouldBe AcceptOutcome.Joined(f.teamId)

            f.members.findRole(f.teamId, nonAdmin) shouldBe Role.USER
            f.members.findRole(f.teamId, second) shouldBe Role.USER
        }
    }
}

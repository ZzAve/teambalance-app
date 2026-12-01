package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.infrastructure.email.FakeEmailGateway
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.MvcResult
import org.springframework.test.web.servlet.ResultActions
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders
import org.springframework.test.web.servlet.result.MockMvcResultMatchers
import java.security.MessageDigest
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

private const val ADMIN_USER_ID = "c0000000-0000-0000-0000-000000000011"
private const val TEAM_ID = "a0000000-0000-0000-0000-000000000011"
private const val TEAM_SCHEMA = "team_carry"

private const val TEST_SALT = "test-invitation-salt"

@AutoConfigureMockMvc
class MagicLinkInviteCarryIT : TeamBalanceIT() {

    @Autowired
    lateinit var mockMvc: MockMvc

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    @Autowired
    lateinit var fakeEmailGateway: FakeEmailGateway

    init {
        test("an invite requested on one device is applied when the emailed link is opened on another") {
            seedTeam()
            val inviteToken = "invite-${UUID.randomUUID()}"
            val invitationId = seedInvitation(inviteToken)
            val email = "carry-${UUID.randomUUID()}@test.com"

            requestMagicLink(email, inviteToken).andExpect(MockMvcResultMatchers.status().isAccepted)

            pendingInvitationOf(email) shouldBe invitationId

            val magicLinkToken = lastEmailedToken(email)
            verify(magicLinkToken)
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.inviteOutcome").value("JOINED"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.user.email").value(email))

            isMemberOfTeam(email) shouldBe true
        }

        test("a magic link requested with an expired invite is refused, and no email is sent") {
            seedTeam()
            val inviteToken = "expired-${UUID.randomUUID()}"
            seedInvitation(inviteToken, expiresAt = "2000-01-01T00:00:00Z")
            val email = "dead-invite-${UUID.randomUUID()}@test.com"

            requestMagicLink(email, inviteToken).andExpect(MockMvcResultMatchers.status().isNotFound)

            fakeEmailGateway.sentMagicLinks.none { it.first.value == email } shouldBe true
            tokenRowCount(email) shouldBe 0
        }

        test("an invite rotated away after the email was sent still signs the joiner in, reported unavailable") {
            seedTeam()
            val inviteToken = "rotated-${UUID.randomUUID()}"
            seedInvitation(inviteToken)
            val email = "rotated-joiner-${UUID.randomUUID()}@test.com"

            requestMagicLink(email, inviteToken).andExpect(MockMvcResultMatchers.status().isAccepted)
            val magicLinkToken = lastEmailedToken(email)

            expireAllInvitations()

            verify(magicLinkToken)
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.inviteOutcome").value("UNAVAILABLE"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.user.email").value(email))

            isMemberOfTeam(email) shouldBe false
        }

        test("an invite accepted under a differently-cased address joins the existing user") {
            seedTeam()
            val inviteToken = "case-${UUID.randomUUID()}"
            seedInvitation(inviteToken)
            val existingUserId = UUID.randomUUID()
            val email = "existing-$existingUserId@test.com"
            jdbcTemplate.update(
                "INSERT INTO public.users (id, email, display_name) VALUES (?, ?, 'Existing')",
                existingUserId,
                email,
            )

            requestMagicLink(" Existing-$existingUserId@Test.COM", inviteToken)
                .andExpect(MockMvcResultMatchers.status().isAccepted)

            verify(lastEmailedToken(email))
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.inviteOutcome").value("JOINED"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.user.id").value(existingUserId.toString()))

            isMemberOfTeam(email) shouldBe true
        }

        test("an ordinary sign-in records no pending invite and reports no outcome") {
            val email = "plain-${UUID.randomUUID()}@test.com"

            requestMagicLink(email, inviteToken = null).andExpect(MockMvcResultMatchers.status().isAccepted)

            pendingInvitationOf(email) shouldBe null
            verify(lastEmailedToken(email))
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.inviteOutcome").doesNotExist())
        }
    }

    private fun requestMagicLink(email: String, inviteToken: String?): ResultActions {
        val body = if (inviteToken == null) {
            """{"email":"$email"}"""
        } else {
            """{"email":"$email","inviteToken":"$inviteToken"}"""
        }
        val (_, dispatched) = performAsync(
            MockMvcRequestBuilders.post("/api/auth/magic-link/request")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body),
        )
        return dispatched
    }

    private fun verify(magicLinkToken: String): ResultActions {
        val (_, dispatched) = performAsync(
            MockMvcRequestBuilders.post("/api/auth/magic-link/verify")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"token":"$magicLinkToken"}"""),
        )
        return dispatched
    }

    private fun lastEmailedToken(email: String): String =
        fakeEmailGateway.sentMagicLinks.last { it.first.value == email }.second

    private fun seedTeam() {
        tenantSchemaAdapter.provisionPlatformSchema()
        tenantSchemaAdapter.provisionTenantSchema(TEAM_SCHEMA)
        jdbcTemplate.execute(
            "INSERT INTO public.teams (id, name, slug, schema_name) " +
                "VALUES ('$TEAM_ID'::uuid, 'Carry Team', 'carry-team', '$TEAM_SCHEMA') ON CONFLICT DO NOTHING",
        )
        jdbcTemplate.execute(
            "INSERT INTO public.users (id, email, display_name) " +
                "VALUES ('$ADMIN_USER_ID'::uuid, 'carry-admin@test.com', 'Carry Admin') ON CONFLICT DO NOTHING",
        )
        jdbcTemplate.execute(
            "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$ADMIN_USER_ID'::uuid, 'ADMIN', 'Setter')",
        )
    }

    private fun seedInvitation(plaintextToken: String, expiresAt: String = "2099-01-01T00:00:00Z"): UUID {
        expireAllInvitations()
        return jdbcTemplate.queryForObject(
            "INSERT INTO public.invitations (team_id, token, created_by, expires_at) " +
                "VALUES (?::uuid, ?, ?::uuid, ?::timestamptz) RETURNING id",
            UUID::class.java,
            TEAM_ID,
            sha256Hex(TEST_SALT, plaintextToken),
            ADMIN_USER_ID,
            expiresAt,
        )!!
    }

    // Stamped with the JVM clock, the clock the application compares expires_at against. The
    // database's now() runs on a different clock under colima (its VM was measured ~100 ms ahead of
    // the host), and a row expired by that clock stays live for the application until it catches up.
    private fun expireAllInvitations() {
        val now = OffsetDateTime.now(ZoneOffset.UTC)
        jdbcTemplate.update(
            "UPDATE public.invitations SET expires_at = ? WHERE team_id = ?::uuid AND expires_at > ?",
            now,
            TEAM_ID,
            now,
        )
    }

    private fun pendingInvitationOf(email: String): UUID? =
        jdbcTemplate.queryForObject(
            "SELECT invitation_id FROM public.magic_link_tokens WHERE email = ? ORDER BY created_at DESC LIMIT 1",
            UUID::class.java,
            email,
        )

    private fun tokenRowCount(email: String): Long =
        jdbcTemplate.queryForObject(
            "SELECT count(*) FROM public.magic_link_tokens WHERE email = ?",
            Long::class.java,
            email,
        )!!

    private fun isMemberOfTeam(email: String): Boolean =
        jdbcTemplate.queryForObject(
            "SELECT EXISTS(SELECT 1 FROM public.team_members m JOIN public.users u ON u.id = m.user_id " +
                "WHERE m.team_id = ?::uuid AND u.email = ?)",
            Boolean::class.java,
            TEAM_ID,
            email,
        )!!

    private fun performAsync(builder: MockHttpServletRequestBuilder): Pair<MvcResult, ResultActions> {
        val started = mockMvc.perform(builder)
            .andExpect(MockMvcResultMatchers.request().asyncStarted())
            .andReturn()
        return started to mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(started))
    }

    private fun sha256Hex(salt: String, token: String): String =
        MessageDigest.getInstance("SHA-256").digest((salt + token).toByteArray())
            .joinToString("") { "%02x".format(it) }
}

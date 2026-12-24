package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.exception.AlreadyMemberException
import com.github.zzave.teambalance.api.domain.exception.MemberNotClaimableException
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.infrastructure.email.FakeEmailGateway
import com.github.zzave.teambalance.api.infrastructure.identity.loginAs
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.shouldBe
import io.kotest.matchers.shouldNotBe
import io.kotest.matchers.collections.shouldContainExactlyInAnyOrder
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.context.annotation.Primary
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActions
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import tools.jackson.databind.JsonNode
import tools.jackson.module.kotlin.jacksonObjectMapper
import java.time.Duration
import java.time.Instant
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors

private const val ADMIN = "e4000000-0000-0000-0000-0000000000a1"
private const val LISA = "e4000000-0000-0000-0000-0000000000a2"
private const val TEAM_ID = "b4000000-0000-0000-0000-0000000000aa"
private const val SCHEMA = "team_claim_it"
private const val OTHER_TEAM_ID = "b4000000-0000-0000-0000-0000000000bb"

/** ADR-0051: the Member Claim Link hands one Accountless Member, with its history, to one Account. */
@AutoConfigureMockMvc
@Import(ClaimLinkIT.ClockConfig::class)
class ClaimLinkIT : TeamBalanceIT() {

    @TestConfiguration
    class ClockConfig {
        @Bean
        @Primary
        fun movableClock() = MovableClock()
    }

    @Autowired lateinit var mockMvc: MockMvc
    @Autowired lateinit var jdbcTemplate: JdbcTemplate
    @Autowired lateinit var tenantSchemaAdapter: TenantSchemaAdapter
    @Autowired lateinit var teamMemberRepository: TeamMemberRepository
    @Autowired lateinit var fakeEmailGateway: FakeEmailGateway
    @Autowired lateinit var clock: MovableClock

    private val json = jacksonObjectMapper()

    init {
        beforeTest { seedTeam() }

        test("an Admin makes a claim link that lasts 7 days and reads it back") {
            val sanne = addSanne()
            val before = clock.instant()

            val minted = read(mint(ADMIN, sanne), 201)

            val expiresAt = Instant.parse(minted["expiresAt"].asString())
            (expiresAt >= before.plus(Duration.ofDays(7)).minusSeconds(1)) shouldBe true
            (expiresAt <= clock.instant().plus(Duration.ofDays(7))) shouldBe true
            val current = read(current(ADMIN, sanne), 200)
            current["token"].asString() shouldBe minted["token"].asString()
            // Postgres keeps microseconds.
            val drift = Duration.between(Instant.parse(current["expiresAt"].asString()), expiresAt).abs()
            (drift < Duration.ofMillis(1)) shouldBe true
        }

        test("a new claim link revokes the old one") {
            val sanne = addSanne()
            val first = tokenFor(sanne)

            val second = tokenFor(sanne)

            second shouldNotBe first
            accept(first, account("x")).andExpect(status().isNotFound)
            accountOf(sanne) shouldBe null
            read(current(ADMIN, sanne), 200)["token"].asString() shouldBe second
        }

        test("two claim links made at the same moment leave one live link") {
            val sanne = addSanne()

            repeat(8) {
                together({ mint(ADMIN, sanne) }, { mint(ADMIN, sanne) }, { mint(ADMIN, sanne) })
                    .forEach { it.andExpect(status().isCreated) }

                liveClaims(sanne) shouldBe 1
            }
        }

        test("a revoked claim link is dead") {
            val sanne = addSanne()
            val link = tokenFor(sanne)

            call(delete("/api/members/$sanne/claim-link"), ADMIN).andExpect(status().isNoContent)

            current(ADMIN, sanne).andExpect(status().isNoContent)
            preview(link).andExpect(status().isNotFound)
            accept(link, account("x")).andExpect(status().isNotFound)
            accountOf(sanne) shouldBe null
        }

        test("a claim link works for 6 days and is dead after 7") {
            val sanne = addSanne()
            val piet = addMember("Piet")
            val early = tokenFor(sanne)
            val late = tokenFor(piet)

            clock.advance(Duration.ofDays(6))
            accept(early, account("x")).andExpect(status().isOk)

            clock.advance(Duration.ofDays(1).plusSeconds(1))
            accept(late, account("y")).andExpect(status().isNotFound)
            preview(late).andExpect(status().isNotFound)
            current(ADMIN, piet).andExpect(status().isNoContent)
            accountOf(piet) shouldBe null
        }

        test("only an Admin handles claim links, and only for an Accountless Member of the team") {
            val sanne = addSanne()
            val lisa = memberOf(LISA)

            mint(LISA, sanne).andExpect(status().isForbidden)
            current(LISA, sanne).andExpect(status().isForbidden)
            call(delete("/api/members/$sanne/claim-link"), LISA).andExpect(status().isForbidden)
            mint(ADMIN, lisa).andExpect(status().isConflict).andExpect(jsonPath("$.code").value("HAS_ACCOUNT"))
            val unknown = UUID.randomUUID().toString()
            mint(ADMIN, unknown).andExpect(status().isNotFound)
            current(ADMIN, unknown).andExpect(status().isNotFound)
            call(delete("/api/members/$unknown/claim-link"), ADMIN).andExpect(status().isNotFound)
            liveClaims(sanne) shouldBe 0
        }

        test("the team Invite Link and claim links do not touch each other") {
            val sanne = addSanne()
            val teamLink = read(call(post("/api/invitations"), ADMIN), 201)["token"].asString()
            val claim = tokenFor(sanne)

            val rotated = read(call(post("/api/invitations/rotate"), ADMIN), 201)["token"].asString()

            preview(claim).andExpect(status().isOk)
            read(call(get("/api/invitations/active"), ADMIN), 200)["token"].asString() shouldBe rotated

            tokenFor(sanne)
            read(call(get("/api/invitations/active"), ADMIN), 200)["token"].asString() shouldBe rotated
            call(post("/api/invitations/expire"), ADMIN).andExpect(status().isNoContent)
            current(ADMIN, sanne).andExpect(status().isOk)
            call(get("/api/invitations/active"), ADMIN).andExpect(status().isNoContent)
            rotated shouldNotBe teamLink
        }

        test("a signed-in Account claims the Member with its history") {
            val sanne = addSanne()
            listOf(insertEvent(), insertEvent()).forEach { attend(it, sanne) }
            val link = tokenFor(sanne)
            val x = account("x")

            accept(link, x).andExpect(status().isOk).andExpect(jsonPath("$.teamId").value(TEAM_ID))

            val me = read(call(get("/api/auth/me"), x), 200)
            me["memberId"].asString() shouldBe sanne
            me["teams"].toList().map { it["id"].asString() } shouldBe listOf(TEAM_ID)
            val member = read(call(get("/api/members"), x), 200)["members"].single { it["userId"].asString() == sanne }
            member["hasAccount"].asBoolean() shouldBe true
            member["displayName"].asString() shouldBe "Sanne de Vries"
            member["shirtNumber"].asInt() shouldBe 7
            member["onboarded"].asBoolean() shouldBe false
            jdbcTemplate.queryForObject(
                "SELECT count(*) FROM $SCHEMA.attendances WHERE member_id = ?::uuid", Long::class.java, sanne,
            ) shouldBe 2L
        }

        test("a new Account claims through the Magic Link") {
            val sanne = addSanne()
            val link = tokenFor(sanne)
            val email = "claim-${UUID.randomUUID()}@test.com"

            requestMagicLink(email, link).andExpect(status().isAccepted)

            verify(email)
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.inviteOutcome").value("JOINED"))
                .andExpect(jsonPath("$.user.memberId").value(sanne))
        }

        test("a second use is refused, also after the Member lost its Account again") {
            val sanne = addSanne()
            val link = tokenFor(sanne)
            val x = account("x")
            accept(link, x).andExpect(status().isOk)

            accept(link, account("y")).andExpect(status().isNotFound)
            accountOf(sanne) shouldBe x

            jdbcTemplate.update("UPDATE public.team_members SET user_id = NULL WHERE id = ?::uuid", sanne)
            accept(link, account("z")).andExpect(status().isNotFound)
            preview(link).andExpect(status().isNotFound)
            accountOf(sanne) shouldBe null
        }

        test("two Accounts accepting at the same moment: one gets the Member") {
            repeat(5) { round ->
                val member = addMember("Racer $round")
                val link = tokenFor(member)
                val accounts = listOf(account("race-a$round"), account("race-b$round"))

                val statuses = together({ accept(link, accounts[0]) }, { accept(link, accounts[1]) })
                    .map { it.andReturn().response.status }

                statuses shouldContainExactlyInAnyOrder listOf(200, 404)
                accountOf(member) shouldBe accounts[statuses.indexOf(200)]
                memberCountOf(accounts[statuses.indexOf(404)]) shouldBe 0
            }
        }

        test("an Account that already has a Member is refused and the link stays live") {
            val sanne = addSanne()
            val link = tokenFor(sanne)
            val lisaBefore = memberOf(LISA)

            accept(link, LISA).andExpect(status().isConflict).andExpect(jsonPath("$.code").value("ALREADY_MEMBER"))

            memberOf(LISA) shouldBe lisaBefore
            accountOf(sanne) shouldBe null
            val email = emailOf(LISA)
            requestMagicLink(email, link).andExpect(status().isAccepted)
            verify(email)
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.inviteOutcome").value("ALREADY_MEMBER"))
                .andExpect(jsonPath("$.user.memberId").value(lisaBefore))

            accept(link, account("x")).andExpect(status().isOk)
        }

        listOf("USER", "ADMIN").forEach { role ->
            test("an Account that was removed before (as $role) can claim") {
                val sanne = addSanne()
                val x = account("x")
                val old = UUID.randomUUID().toString()
                jdbcTemplate.update(
                    "INSERT INTO public.team_members (id, team_id, user_id, role, active) " +
                        "VALUES (?::uuid, ?::uuid, ?::uuid, ?, false)",
                    old, TEAM_ID, x, role,
                )

                accept(tokenFor(sanne), x).andExpect(status().isOk)

                accountOf(sanne) shouldBe x
                accountOf(old) shouldBe null
                jdbcTemplate.queryForObject(
                    "SELECT active FROM public.team_members WHERE id = ?::uuid", Boolean::class.java, old,
                ) shouldBe false
            }
        }

        test("a removed Member's link is dead") {
            val sanne = addSanne()
            val link = tokenFor(sanne)
            call(delete("/api/members/$sanne"), ADMIN).andExpect(status().isNoContent)
            val x = account("x")

            preview(link).andExpect(status().isNotFound)
            accept(link, x).andExpect(status().isNotFound)

            memberCountOf(x) shouldBe 0
            current(ADMIN, sanne).andExpect(status().isNotFound)
        }

        test("a link for a Member that has an Account by now is dead and stays unspent") {
            val sanne = addSanne()
            val link = tokenFor(sanne)
            val other = account("other")
            jdbcTemplate.update("UPDATE public.team_members SET user_id = ?::uuid WHERE id = ?::uuid", other, sanne)

            preview(link).andExpect(status().isNotFound)
            accept(link, account("x")).andExpect(status().isNotFound)

            accountOf(sanne) shouldBe other
            liveClaims(sanne) shouldBe 1
        }

        test("linking an Account changes only an active Member without one, and nothing when refused") {
            val sanne = addSanne()
            val account = account("x")
            val old = UUID.randomUUID().toString()
            jdbcTemplate.update(
                "INSERT INTO public.team_members (id, team_id, user_id, active) VALUES (?::uuid, ?::uuid, ?::uuid, false)",
                old, TEAM_ID, account,
            )
            jdbcTemplate.update("UPDATE public.team_members SET active = false WHERE id = ?::uuid", sanne)
            val x = UserId(UUID.fromString(account))
            val team = TeamId(UUID.fromString(TEAM_ID))

            listOf(memberOf(LISA), sanne).forEach {
                shouldThrow<MemberNotClaimableException> {
                    teamMemberRepository.linkAccount(team, MemberId(UUID.fromString(it)), x)
                }
            }

            accountOf(sanne) shouldBe null
            accountOf(old) shouldBe account
        }

        test("linking an Account that has a Member in the team is refused, not an error") {
            val sanne = addSanne()

            shouldThrow<AlreadyMemberException> {
                teamMemberRepository.linkAccount(
                    TeamId(UUID.fromString(TEAM_ID)),
                    MemberId(UUID.fromString(sanne)),
                    UserId(UUID.fromString(LISA)),
                )
            }

            accountOf(sanne) shouldBe null
        }

        test("the preview tells the Team and the Member to a claim link only") {
            val position = read(call(json(post("/api/positions"), """{"label":"Setter","kind":"PLAYING"}"""), ADMIN), 201)
            val sanne = read(
                call(
                    json(
                        post("/api/members"),
                        """{"displayName":"Sanne de Vries","shirtNumber":7,"positionId":"${position["id"].asString()}"}""",
                    ),
                    ADMIN,
                ),
                201,
            )["userId"].asString()
            val claim = tokenFor(sanne)
            val teamLink = read(call(post("/api/invitations"), ADMIN), 201)["token"].asString()

            val body = read(preview(claim), 200)

            body shouldBe json.readTree(
                """{"teamName":"Heren 3","memberId":"$sanne","displayName":"Sanne de Vries","shirtNumber":7,"position":"Setter"}""",
            )
            val refusals = listOf(teamLink, "no-such-token").map {
                preview(it).andExpect(status().isNotFound).andReturn().response.contentAsString
            }
            refusals[0] shouldBe refusals[1]
        }

        mapOf<String, (String) -> Unit>(
            "revoked" to { call(delete("/api/members/$it/claim-link"), ADMIN).andExpect(status().isNoContent) },
            "spent" to { jdbcTemplate.update("UPDATE public.invitations SET consumed_at = now() WHERE member_id = ?::uuid", it) },
            "expired" to { clock.advance(Duration.ofDays(8)) },
            "for a removed Member" to { call(delete("/api/members/$it"), ADMIN).andExpect(status().isNoContent) },
            "for a Member that has an Account" to {
                jdbcTemplate.update("UPDATE public.team_members SET user_id = ?::uuid WHERE id = ?::uuid", account("taken"), it)
            },
        ).forEach { (state, kill) ->
            test("a claim link that is $state sends no Magic Link") {
                val sanne = addSanne()
                val link = tokenFor(sanne)
                kill(sanne)
                val email = "dead-${UUID.randomUUID()}@test.com"

                requestMagicLink(email, link).andExpect(status().isNotFound)

                fakeEmailGateway.sentMagicLinks.none { it.first.value == email } shouldBe true
            }
        }

        test("removing a Member expires its claim links") {
            val sanne = addSanne()
            tokenFor(sanne)

            call(delete("/api/members/$sanne"), ADMIN).andExpect(status().isNoContent)

            liveClaims(sanne) shouldBe 0
        }

        test("one Account accepting two claim links at the same moment gets one Member and spends one link") {
            repeat(5) { round ->
                val members = listOf(addMember("Twin A$round"), addMember("Twin B$round"))
                val links = members.map { tokenFor(it) }
                val x = account("twin$round")

                val statuses = together({ accept(links[0], x) }, { accept(links[1], x) })
                    .map { it.andReturn().response.status }

                statuses shouldContainExactlyInAnyOrder listOf(200, 409)
                liveClaims(members[statuses.indexOf(409)]) shouldBe 1
                accountOf(members[statuses.indexOf(409)]) shouldBe null
            }
        }

        test("a claim makes the claimed Team the active one, also for an Account that was in another Team") {
            val sanne = addSanne()
            val x = account("x")
            joinOtherTeam(x)

            accept(tokenFor(sanne), x).andExpect(status().isOk)

            read(call(get("/api/auth/me"), x), 200)["memberId"].asString() shouldBe sanne
        }

        test("an ALREADY_MEMBER refusal makes the claimed Team the active one") {
            val sanne = addSanne()
            joinOtherTeam(LISA)

            accept(tokenFor(sanne), LISA).andExpect(status().isConflict)

            read(call(get("/api/auth/me"), LISA), 200)["memberId"].asString() shouldBe memberOf(LISA)
        }
    }

    /** Puts [account] in a second Team and makes that one the last active. */
    private fun joinOtherTeam(account: String) {
        tenantSchemaAdapter.provisionTenantSchema("team_claim_other")
        jdbcTemplate.update(
            "INSERT INTO public.teams (id, name, slug, schema_name) VALUES (?::uuid, 'Dames 1', 'claim-other', 'team_claim_other') " +
                "ON CONFLICT DO NOTHING",
            OTHER_TEAM_ID,
        )
        jdbcTemplate.update(
            "INSERT INTO public.team_members (team_id, user_id) VALUES (?::uuid, ?::uuid) ON CONFLICT DO NOTHING",
            OTHER_TEAM_ID, account,
        )
        jdbcTemplate.update("UPDATE public.users SET last_active_team_id = ?::uuid WHERE id = ?::uuid", OTHER_TEAM_ID, account)
    }

    private fun seedTeam() {
        tenantSchemaAdapter.provisionPlatformSchema()
        tenantSchemaAdapter.provisionTenantSchema(SCHEMA)
        jdbcTemplate.update(
            "INSERT INTO public.teams (id, name, slug, schema_name) VALUES (?::uuid, 'Heren 3', 'claim-it', ?) " +
                "ON CONFLICT DO NOTHING",
            TEAM_ID, SCHEMA,
        )
        jdbcTemplate.update("DELETE FROM public.invitations WHERE team_id = ?::uuid", TEAM_ID)
        jdbcTemplate.update("DELETE FROM public.team_members WHERE team_id = ?::uuid", TEAM_ID)
        listOf("attendances", "events", "member_profiles", "positions")
            .forEach { jdbcTemplate.update("DELETE FROM $SCHEMA.$it") }
        listOf(Triple(ADMIN, "Jan de Vries", "ADMIN"), Triple(LISA, "Lisa Bakker", "USER")).forEach { (id, name, role) ->
            jdbcTemplate.update(
                "INSERT INTO public.users (id, email, display_name) VALUES (?::uuid, ?, ?) ON CONFLICT (id) DO NOTHING",
                id, emailOf(id), name,
            )
            jdbcTemplate.update(
                "INSERT INTO public.team_members (team_id, user_id, role) VALUES (?::uuid, ?::uuid, ?)",
                TEAM_ID, id, role,
            )
            jdbcTemplate.update(
                "INSERT INTO $SCHEMA.member_profiles (member_id, display_name) VALUES (?::uuid, ?)",
                memberOf(id), name,
            )
        }
    }

    private fun emailOf(account: String) = "$account@claim.test"

    /** A new Account with no Member anywhere. */
    private fun account(name: String): String {
        val id = UUID.randomUUID().toString()
        jdbcTemplate.update("INSERT INTO public.users (id, email, display_name) VALUES (?::uuid, ?, ?)", id, emailOf(id), name)
        return id
    }

    private fun memberOf(account: String) = jdbcTemplate.memberIdOf(account, TEAM_ID)

    private fun accountOf(member: String): String? =
        jdbcTemplate.queryForObject("SELECT user_id::text FROM public.team_members WHERE id = ?::uuid", String::class.java, member)

    private fun memberCountOf(account: String): Int =
        jdbcTemplate.queryForObject("SELECT count(*) FROM public.team_members WHERE user_id = ?::uuid", Int::class.java, account)!!

    private fun liveClaims(member: String): Int =
        jdbcTemplate.queryForObject(
            "SELECT count(*) FROM public.invitations WHERE member_id = ?::uuid AND consumed_at IS NULL AND expires_at > ?",
            Int::class.java,
            member,
            java.sql.Timestamp.from(clock.instant()),
        )!!

    private fun addMember(name: String, extra: String = ""): String =
        read(call(json(post("/api/members"), """{"displayName":"$name"$extra}"""), ADMIN), 201)["userId"].asString()

    private fun addSanne() = addMember("Sanne de Vries", ""","shirtNumber":7""")

    private fun insertEvent(): UUID {
        val event = UUID.randomUUID()
        jdbcTemplate.update(
            "INSERT INTO $SCHEMA.events (uuid, event_type_id, title, start_time, end_time, created_by_member_id, created_at, updated_at) " +
                "VALUES (?, (SELECT id FROM $SCHEMA.event_types ORDER BY id LIMIT 1), 'Training', " +
                "'2050-07-01 20:00:00+00', '2050-07-01 22:00:00+00', ?::uuid, now(), now())",
            event, memberOf(ADMIN),
        )
        return event
    }

    private fun attend(event: UUID, member: String) {
        call(json(put("/api/events/$event/attendances/$member"), """{"state":"ATTENDING"}"""), ADMIN)
            .andExpect(status().isOk)
    }

    private fun mint(account: String, member: String) = call(post("/api/members/$member/claim-link"), account)

    private fun current(account: String, member: String) = call(get("/api/members/$member/claim-link"), account)

    private fun tokenFor(member: String): String = read(mint(ADMIN, member), 201)["token"].asString()

    private fun accept(token: String, account: String) = call(post("/api/invitations/$token/accept"), account)

    private fun preview(token: String) = anonymous(get("/api/invitations/$token/claim-preview"))

    private fun requestMagicLink(email: String, token: String) =
        anonymous(json(post("/api/auth/magic-link/request"), """{"email":"$email","inviteToken":"$token"}"""))

    private fun verify(email: String): ResultActions {
        val magic = fakeEmailGateway.sentMagicLinks.last { it.first.value == email }.second
        return anonymous(json(post("/api/auth/magic-link/verify"), """{"token":"$magic"}"""))
    }

    private fun together(vararg calls: () -> ResultActions): List<ResultActions> {
        val pool = Executors.newFixedThreadPool(calls.size)
        val start = CountDownLatch(1)
        try {
            val results = calls.map { call ->
                pool.submit<ResultActions> {
                    start.await()
                    call()
                }
            }
            start.countDown()
            return results.map { it.get() }
        } finally {
            pool.shutdown()
        }
    }

    private fun read(result: ResultActions, expected: Int): JsonNode =
        json.readTree(result.andExpect(status().`is`(expected)).andReturn().response.contentAsString)

    private fun json(builder: MockHttpServletRequestBuilder, body: String) =
        builder.contentType(MediaType.APPLICATION_JSON).content(body)

    private fun call(builder: MockHttpServletRequestBuilder, account: String): ResultActions =
        dispatched(builder.with(loginAs(account)))

    private fun anonymous(builder: MockHttpServletRequestBuilder): ResultActions = dispatched(builder)

    private fun dispatched(builder: MockHttpServletRequestBuilder): ResultActions {
        val first = mockMvc.perform(builder)
        val result = first.andReturn()
        return if (result.request.isAsyncStarted) mockMvc.perform(asyncDispatch(result)) else first
    }
}

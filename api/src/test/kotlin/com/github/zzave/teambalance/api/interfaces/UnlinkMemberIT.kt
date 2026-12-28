package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.exception.LastAdminException
import com.github.zzave.teambalance.api.domain.exception.MemberNotFoundException
import com.github.zzave.teambalance.api.domain.exception.NoAccountException
import com.github.zzave.teambalance.api.domain.model.DisplayName
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.Role
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.TeamMemberRepository
import com.github.zzave.teambalance.api.infrastructure.identity.SessionKeys
import com.github.zzave.teambalance.api.infrastructure.identity.loginAs
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantContext
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import io.kotest.assertions.throwables.shouldThrow
import io.kotest.matchers.shouldBe
import io.kotest.matchers.shouldNotBe
import jakarta.servlet.http.Cookie
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.session.Session
import org.springframework.session.SessionRepository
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
import org.springframework.web.context.WebApplicationContext
import tools.jackson.databind.JsonNode
import tools.jackson.module.kotlin.jacksonObjectMapper
import java.net.URI
import java.time.Instant
import java.util.Base64
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors

private const val ADMIN = "e5000000-0000-0000-0000-0000000000a1"
private const val BEN = "e5000000-0000-0000-0000-0000000000a2"
private const val TEAM_ID = "b5000000-0000-0000-0000-0000000000aa"
private const val SCHEMA = "team_unlink_it"
private const val SLUG = "unlink-it"
private const val OTHER_TEAM_ID = "b5000000-0000-0000-0000-0000000000bb"
private const val OTHER_SCHEMA = "team_unlink_other"
private const val OTHER_SLUG = "unlink-other"

/** ADR-0051: an Admin unlinks a Member from its Account. The Member keeps its data, the Account loses the Team. */
@AutoConfigureMockMvc
class UnlinkMemberIT : TeamBalanceIT() {

    @Autowired lateinit var mockMvc: MockMvc
    @Autowired lateinit var jdbcTemplate: JdbcTemplate
    @Autowired lateinit var tenantSchemaAdapter: TenantSchemaAdapter
    @Autowired lateinit var teamMemberRepository: TeamMemberRepository
    @Autowired lateinit var context: WebApplicationContext

    private val json = jacksonObjectMapper()

    init {
        beforeTest { seedTeams() }

        test("the unlinked Member keeps its id, number, position, photo, attendance, aliases and expenses") {
            val x = account("x")
            val thijs = join(x, "Thijs Jansen")
            val position = read(call(json(post("/api/positions"), """{"label":"Libero","kind":"PLAYING"}"""), ADMIN), 201)["id"].asString()
            val profile = """{"displayName":"Thijs Jansen","role":"USER","positionId":"$position","shirtNumber":9}"""
            read(call(json(put("/api/members/$thijs"), profile), ADMIN), 200)
            jdbcTemplate.update(
                "INSERT INTO $SCHEMA.member_photos (member_id, image, version) VALUES (?::uuid, ?, 'v1')",
                thijs, byteArrayOf(1),
            )
            jdbcTemplate.update("UPDATE public.team_members SET onboarded_at = now() WHERE id = ?::uuid", thijs)
            val events = listOf(insertEvent(), insertEvent())
            events.forEach { attend(it, thijs) }
            read(call(json(post("/api/members/$thijs/payment-aliases"), """{"name":"T. Jansen"}"""), ADMIN), 201)
            jdbcTemplate.update(
                "INSERT INTO $SCHEMA.out_of_pocket_expenses (id, paid_by_member_id, amount_cents, paid_on, description) " +
                    "VALUES (gen_random_uuid(), ?::uuid, 1250, current_date, 'Balls')",
                thijs,
            )
            val before = rows(thijs)

            val after = read(unlink(ADMIN, thijs), 200)

            after["userId"].asString() shouldBe thijs
            after["hasAccount"].asBoolean() shouldBe false
            after["displayName"].asString() shouldBe "Thijs Jansen"
            after["shirtNumber"].asInt() shouldBe 9
            after["position"]["id"].asString() shouldBe position
            after["photoVersion"].asString() shouldBe "v1"
            after["onboarded"].asBoolean() shouldBe false
            rows(thijs) shouldBe before
            events.forEach { event ->
                val row = read(call(get("/api/events/$event"), ADMIN), 200)["attendances"].single { it["userId"].asString() == thijs }
                row["state"].asString() shouldBe "ATTENDING"
            }
        }

        // Accepting the team Invite Link writes no profile row: the name is the Account's until Unlink takes that away.
        test("a Member that joined by Invite Link and never saved a profile keeps its name") {
            val x = account("Nina de Boer")
            val token = read(call(post("/api/invitations"), ADMIN), 201)["token"].asString()
            call(post("/api/invitations/$token/accept"), x).andExpect(status().isOk)
            val nina = memberOf(x)
            profileCount(nina) shouldBe 0
            val event = insertEvent()

            read(unlink(ADMIN, nina), 200)["displayName"].asString() shouldBe "Nina de Boer"

            val listed = read(call(get("/api/members"), ADMIN), 200)["members"].single { it["userId"].asString() == nina }
            listed["displayName"].asString() shouldBe "Nina de Boer"
            read(call(get("/api/events?include-past=false"), ADMIN), 200)
            read(call(get("/api/events/$event"), ADMIN), 200)["attendances"]
                .single { it["userId"].asString() == nina }["displayName"].asString() shouldBe "Nina de Boer"
        }

        test("a Member with no name anywhere does not fail the Roster or the events") {
            val t = join(account("x"), "Thijs Jansen", profile = false)
            jdbcTemplate.update("UPDATE public.team_members SET user_id = NULL WHERE id = ?::uuid", t)
            insertEvent()

            val members = read(call(get("/api/members"), ADMIN), 200)["members"].toList()

            members.single { it["userId"].asString() == t }["displayName"].asString() shouldBe "Unknown member"
            members.size shouldBe 3
            read(call(get("/api/events?include-past=false"), ADMIN), 200)
        }

        test("an unlinked Admin becomes a User") {
            val t = join(account("t"), "Thijs Jansen", "ADMIN")

            read(unlink(ADMIN, t), 200)["role"].asString() shouldBe "USER"

            admins() shouldBe 1
        }

        test("only an Admin unlinks, never itself, and only a Member of this team that has an Account") {
            val ben = memberOf(BEN)
            val admin = memberOf(ADMIN)
            val sanne = read(call(json(post("/api/members"), """{"displayName":"Sanne de Vries"}"""), ADMIN), 201)["userId"].asString()
            val elsewhere = account("elsewhere")
            join(elsewhere, "Else Where", teamId = OTHER_TEAM_ID)
            val foreign = jdbcTemplate.memberIdOf(elsewhere, OTHER_TEAM_ID)
            val claim = read(call(post("/api/members/$sanne/claim-link"), ADMIN), 201)["token"].asString()
            val before = links()

            unlink(BEN, admin).andExpect(status().isForbidden)
            unlink(ADMIN, admin).andExpect(status().isConflict).andExpect(jsonPath("$.code").value("CANNOT_UNLINK_SELF"))
            unlink(ADMIN, sanne).andExpect(status().isConflict).andExpect(jsonPath("$.code").value("NO_ACCOUNT"))
            unlink(ADMIN, UUID.randomUUID().toString()).andExpect(status().isNotFound)
            unlink(ADMIN, foreign).andExpect(status().isNotFound)
            unlink(BEN, ben).andExpect(status().isForbidden)

            links() shouldBe before
            // A refused Unlink leaves Sanne's claim link alive.
            call(get("/api/invitations/$claim/claim-preview"), BEN).andExpect(status().isOk)
        }

        test("two Admins unlinking each other at once leave one Admin") {
            repeat(5) {
                seedTeams()
                val other = account("other")
                val t = join(other, "Thijs Jansen", "ADMIN")
                val admin = memberOf(ADMIN)

                val (won, lost) = together({ unlink(ADMIN, t) }, { unlink(other, admin) })
                    .map { it.andReturn().response }
                    .sortedBy { it.status }

                won.status shouldBe 200
                // 409 when both passed the Admin check, 403 when the loser was checked after the winner's write.
                if (lost.status == 409) {
                    json.readTree(lost.contentAsString)["code"].asString() shouldBe "LAST_ADMIN"
                } else {
                    lost.status shouldBe 403
                }
                admins() shouldBe 1
            }
        }

        test("the write itself refuses to unlink the last Admin") {
            val admin = MemberId(UUID.fromString(memberOf(ADMIN)))

            TenantContext.set(SCHEMA)
            try {
                shouldThrow<LastAdminException> {
                    teamMemberRepository.unlinkAccount(TeamId(UUID.fromString(TEAM_ID)), admin)
                }
            } finally {
                TenantContext.clear()
            }

            accountOf(memberOf(ADMIN)) shouldBe ADMIN
        }

        // The state a "Make admin" finds when an Unlink committed after it read the Member.
        test("making a just unlinked Member Admin is refused as NO_ACCOUNT") {
            val t = join(account("x"), "Thijs Jansen")
            read(unlink(ADMIN, t), 200)

            inTeam {
                shouldThrow<NoAccountException> { edit(t, "Thijs Jansen", Role.ADMIN) }
            }

            admins() shouldBe 1
        }

        // The state the Account's own profile or onboarding save finds when an Unlink committed after it started.
        test("an Account's own write does not land on the Member it was just unlinked from") {
            val x = account("x")
            val t = join(x, "Thijs Jansen")
            read(unlink(ADMIN, t), 200)

            inTeam {
                shouldThrow<MemberNotFoundException> {
                    edit(t, "Changed Name", null, markOnboardedAt = Instant.now(), account = x)
                }
            }

            rows(t).single().contains("Thijs Jansen") shouldBe true
            jdbcTemplate.queryForObject(
                "SELECT onboarded_at IS NULL FROM public.team_members WHERE id = ?::uuid", Boolean::class.java, t,
            ) shouldBe true
        }

        test("the Account loses the Team, its calendar links there and its Active Team, and nothing elsewhere") {
            val x = account("x")
            val inP = join(x, "Thijs Jansen")
            join(x, "Thijs Jansen", teamId = OTHER_TEAM_ID)
            activate(x, OTHER_SLUG)
            val kept = createLink(x)
            activate(x, SLUG)
            val gone = listOf(createLink(x), createLink(x))
            gone.forEach { feed(it).andExpect(status().isOk) }

            read(unlink(ADMIN, inP), 200)

            val me = read(call(get("/api/auth/me"), x), 200)
            me["teams"].toList().map { it["id"].asString() } shouldBe listOf(OTHER_TEAM_ID)
            gone.forEach { feed(it).andExpect(status().isNotFound) }
            feed(kept).andExpect(status().isOk)
            linkCount(SCHEMA, x) shouldBe 0
            linkCount(OTHER_SCHEMA, x) shouldBe 1
            lastActiveTeam(x) shouldNotBe TEAM_ID
        }

        test("the open session of the unlinked Account reads nothing from the Team on its next request") {
            val x = account("x")
            val t = join(x, "Thijs Jansen")
            val session = pinnedSession(x)
            read(withSession(get("/api/members"), session), 200)

            read(unlink(ADMIN, t), 200)

            listOf("/api/members", "/api/events?include-past=false").forEach { path ->
                withSession(get(path), session)
                    .andExpect(status().isForbidden)
                    .andExpect(jsonPath("$.code").value("NO_TEAM_MEMBERSHIP"))
            }
            sessions().findById(session)!!.getAttribute<String>("tenantSchema") shouldBe null
            sessions().findById(session)!!.getAttribute<String>("tenantTeamId") shouldBe null
        }

        test("the open session of a removed Member loses its reads too") {
            val x = account("x")
            val t = join(x, "Thijs Jansen")
            val session = pinnedSession(x)
            // The events list asks only for the current Team, so the memo alone decides it.
            read(withSession(get("/api/events?include-past=false"), session), 200)

            call(delete("/api/members/$t"), ADMIN).andExpect(status().isNoContent)

            withSession(get("/api/events?include-past=false"), session).andExpect(status().isForbidden)
        }

        test("an open session of a Member that was not touched keeps reading") {
            val y = account("y")
            join(y, "Yara Smit")
            val t = join(account("x"), "Thijs Jansen")
            val session = pinnedSession(y)

            read(unlink(ADMIN, t), 200)

            read(withSession(get("/api/members"), session), 200)
            read(withSession(get("/api/members"), session), 200)
            sessions().findById(session)!!.getAttribute<String>("tenantSchema") shouldBe SCHEMA
        }

        test("an unlinked Account that joins again gets a new, empty Member, also from its old session") {
            val x = account("x")
            val t = join(x, "Thijs Jansen")
            read(call(json(put("/api/members/$t"), """{"displayName":"Thijs Jansen","role":"USER","shirtNumber":9}"""), ADMIN), 200)
            val event = insertEvent()
            attend(event, t)
            val session = pinnedSession(x)
            val token = read(call(post("/api/invitations"), ADMIN), 201)["token"].asString()
            read(unlink(ADMIN, t), 200)

            withSession(post("/api/invitations/$token/accept"), session).andExpect(status().isOk)

            val rejoined = memberOf(x)
            rejoined shouldNotBe t
            attendanceCount(rejoined) shouldBe 0
            attendanceCount(t) shouldBe 1
            val roster = read(withSession(get("/api/members"), session), 200)["members"].toList()
            val old = roster.single { it["userId"].asString() == t }
            old["hasAccount"].asBoolean() shouldBe false
            old["shirtNumber"].asInt() shouldBe 9
            roster.single { it["userId"].asString() == rejoined }["shirtNumber"]?.takeIf { !it.isNull } shouldBe null
        }

        test("after Unlink the right Account claims the Member") {
            val x = account("x")
            val t = join(x, "Thijs Jansen")
            val event = insertEvent()
            attend(event, t)

            read(unlink(ADMIN, t), 200)
            val claim = read(call(post("/api/members/$t/claim-link"), ADMIN), 201)["token"].asString()
            val z = account("z")
            call(post("/api/invitations/$claim/accept"), z).andExpect(status().isOk)

            val me = read(call(get("/api/auth/me"), z), 200)
            me["memberId"].asString() shouldBe t
            read(call(get("/api/members/me"), z), 200)["onboarded"].asBoolean() shouldBe false
            attendanceCount(t) shouldBe 1
            jdbcTemplate.queryForObject(
                "SELECT count(*) FROM public.team_members WHERE user_id = ?::uuid", Int::class.java, x,
            ) shouldBe 0
        }

        // A claim minted while another one was being accepted can stay live on a linked Member.
        test("Unlink leaves no live claim link behind") {
            val sanne = read(call(json(post("/api/members"), """{"displayName":"Sanne de Vries"}"""), ADMIN), 201)["userId"].asString()
            val claim = read(call(post("/api/members/$sanne/claim-link"), ADMIN), 201)["token"].asString()
            jdbcTemplate.update("UPDATE public.team_members SET user_id = ?::uuid WHERE id = ?::uuid", account("x"), sanne)

            read(unlink(ADMIN, sanne), 200)

            call(post("/api/invitations/$claim/accept"), account("stranger")).andExpect(status().is4xxClientError)
            accountOf(sanne) shouldBe null
        }
    }

    private fun inTeam(block: () -> Unit) {
        TenantContext.set(SCHEMA)
        try {
            block()
        } finally {
            TenantContext.clear()
        }
    }

    private fun edit(member: String, name: String, role: Role?, markOnboardedAt: Instant? = null, account: String? = null) =
        teamMemberRepository.applyMemberEdit(
            TeamId(UUID.fromString(TEAM_ID)), MemberId(UUID.fromString(member)), DisplayName(name), role,
            positionId = null, shirtNumber = null, markOnboardedAt = markOnboardedAt,
            ownAccount = account?.let { UserId(UUID.fromString(it)) },
        )

    private fun seedTeams() {
        tenantSchemaAdapter.provisionPlatformSchema()
        seedTeam(TEAM_ID, "Heren 3", SLUG, SCHEMA)
        seedTeam(OTHER_TEAM_ID, "Dames 1", OTHER_SLUG, OTHER_SCHEMA)
        jdbcTemplate.update("UPDATE $SCHEMA.money_pool_settings SET enabled = true WHERE id = 1")
        listOf(Triple(ADMIN, "Jan de Vries", "ADMIN"), Triple(BEN, "Ben Bakker", "USER")).forEach { (id, name, role) ->
            jdbcTemplate.update(
                "INSERT INTO public.users (id, email, display_name) VALUES (?::uuid, ?, ?) ON CONFLICT (id) DO NOTHING",
                id, "$id@unlink.test", name,
            )
            addMember(TEAM_ID, SCHEMA, id, name, role)
        }
    }

    private fun seedTeam(id: String, name: String, slug: String, schema: String) {
        tenantSchemaAdapter.provisionTenantSchema(schema)
        jdbcTemplate.update(
            "INSERT INTO public.teams (id, name, slug, schema_name) VALUES (?::uuid, ?, ?, ?) ON CONFLICT DO NOTHING",
            id, name, slug, schema,
        )
        jdbcTemplate.update("DELETE FROM public.invitations WHERE team_id = ?::uuid", id)
        jdbcTemplate.update("DELETE FROM public.team_members WHERE team_id = ?::uuid", id)
        listOf(
            "attendances", "events", "out_of_pocket_expenses", "member_payment_aliases",
            "member_photos", "member_profiles", "positions", "calendar_links",
        ).forEach { jdbcTemplate.update("DELETE FROM $schema.$it") }
    }

    private fun account(name: String): String {
        val id = UUID.randomUUID().toString()
        jdbcTemplate.update("INSERT INTO public.users (id, email, display_name) VALUES (?::uuid, ?, ?)", id, "$id@unlink.test", name)
        return id
    }

    private fun join(
        account: String,
        name: String,
        role: String = "USER",
        teamId: String = TEAM_ID,
        profile: Boolean = true,
    ): String = addMember(teamId, if (teamId == TEAM_ID) SCHEMA else OTHER_SCHEMA, account, name.takeIf { profile }, role)

    /** A null [name] leaves the Member without a profile row, as accepting an Invite Link does. */
    private fun addMember(teamId: String, schema: String, account: String, name: String?, role: String): String {
        jdbcTemplate.update("INSERT INTO public.team_members (team_id, user_id, role) VALUES (?::uuid, ?::uuid, ?)", teamId, account, role)
        val member = jdbcTemplate.memberIdOf(account, teamId)
        if (name != null) {
            jdbcTemplate.update("INSERT INTO $schema.member_profiles (member_id, display_name) VALUES (?::uuid, ?)", member, name)
        }
        return member
    }

    private fun memberOf(account: String) = jdbcTemplate.memberIdOf(account, TEAM_ID)

    private fun accountOf(member: String): String? =
        jdbcTemplate.queryForObject("SELECT user_id::text FROM public.team_members WHERE id = ?::uuid", String::class.java, member)

    private fun admins(): Int = jdbcTemplate.queryForObject(
        "SELECT count(*) FROM public.team_members WHERE team_id = ?::uuid AND role = 'ADMIN' AND active", Int::class.java, TEAM_ID,
    )!!

    private fun links(): List<String> = jdbcTemplate.queryForList(
        "SELECT concat(id, ':', user_id, ':', role) FROM public.team_members WHERE team_id IN (?::uuid, ?::uuid) ORDER BY id",
        String::class.java, TEAM_ID, OTHER_TEAM_ID,
    ).filterNotNull()

    /** The team rows that name a Member, as text, to prove none of them changed. */
    private fun rows(member: String): List<String> = listOf(
        "SELECT a::text FROM $SCHEMA.attendances a WHERE member_id = ?::uuid ORDER BY 1",
        "SELECT a::text FROM $SCHEMA.member_payment_aliases a WHERE member_id = ?::uuid ORDER BY 1",
        "SELECT a::text FROM $SCHEMA.out_of_pocket_expenses a WHERE paid_by_member_id = ?::uuid ORDER BY 1",
        "SELECT a::text FROM $SCHEMA.member_photos a WHERE member_id = ?::uuid ORDER BY 1",
        "SELECT a::text FROM $SCHEMA.member_profiles a WHERE member_id = ?::uuid ORDER BY 1",
    ).flatMap { jdbcTemplate.queryForList(it, String::class.java, member).filterNotNull() }

    private fun profileCount(member: String): Int =
        jdbcTemplate.queryForObject("SELECT count(*) FROM $SCHEMA.member_profiles WHERE member_id = ?::uuid", Int::class.java, member)!!

    private fun attendanceCount(member: String): Int =
        jdbcTemplate.queryForObject("SELECT count(*) FROM $SCHEMA.attendances WHERE member_id = ?::uuid", Int::class.java, member)!!

    private fun linkCount(schema: String, account: String): Int =
        jdbcTemplate.queryForObject("SELECT count(*) FROM $schema.calendar_links WHERE user_id = ?::uuid", Int::class.java, account)!!

    private fun lastActiveTeam(account: String): String? =
        jdbcTemplate.queryForObject("SELECT last_active_team_id::text FROM public.users WHERE id = ?::uuid", String::class.java, account)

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
        read(call(json(put("/api/events/$event/attendances/$member"), """{"state":"ATTENDING"}"""), ADMIN), 200)
    }

    private fun unlink(account: String, member: String) = call(post("/api/members/$member/unlink"), account)

    private fun activate(account: String, slug: String) {
        call(post("/api/teams/$slug/activate"), account).andExpect(status().isOk)
    }

    private fun createLink(account: String): String =
        URI(read(call(json(post("/api/calendar-links"), "{}"), account), 201)["url"].asString()).path

    private fun feed(path: String): ResultActions = dispatched(get(path))

    @Suppress("UNCHECKED_CAST")
    private fun sessions() = context.getBean(SessionRepository::class.java) as SessionRepository<Session>

    /** One session with the Team pinned, as sign-in leaves it, to send several requests on. Its id. */
    private fun pinnedSession(account: String): String {
        val session = sessions().createSession()
        session.setAttribute(SessionKeys.USER_ID, account)
        session.setAttribute("tenantSchema", SCHEMA)
        session.setAttribute("tenantTeamId", TEAM_ID)
        sessions().save(session)
        return session.id
    }

    private fun withSession(builder: MockHttpServletRequestBuilder, session: String): ResultActions =
        dispatched(builder.cookie(Cookie("SESSION", Base64.getEncoder().encodeToString(session.toByteArray()))).with(csrf()))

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

    private fun dispatched(builder: MockHttpServletRequestBuilder): ResultActions {
        val first = mockMvc.perform(builder)
        val result = first.andReturn()
        return if (result.request.isAsyncStarted) mockMvc.perform(asyncDispatch(result)) else first
    }
}

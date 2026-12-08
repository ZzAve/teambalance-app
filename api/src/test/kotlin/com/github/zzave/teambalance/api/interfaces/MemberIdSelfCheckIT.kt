package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.domain.model.webpBytes
import com.github.zzave.teambalance.api.infrastructure.identity.loginAs
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActions
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders
import org.springframework.test.web.servlet.result.MockMvcResultMatchers

private const val ADMIN = "d2000000-0000-0000-0000-0000000000a1"
private const val LISA = "d2000000-0000-0000-0000-0000000000a2"
private const val TEAM_ID = "b2000000-0000-0000-0000-0000000000aa"
private const val TEAM_SCHEMA = "team_member_id_self"

/**
 * ADR-0051: a Member's id is its own, never the Account's. These are the self checks that used to compare the
 * caller's Account id with an id from the request. For each: the caller who passes their Account id where a Member id
 * is expected is a stranger to the check (403 or 404, nothing changes), and the caller who passes their Member id is
 * the owner. Every Member here has an id different from its Account id (tb_add_member draws a random one), so a check
 * that still compares Account ids fails these tests.
 *
 * The sixth site, who may see a payment's counterparty name (MoneyPoolService), and the expense one
 * (OutOfPocketExpenseService) need a connected Bunq pool: they are in MoneyPoolControllerIT.
 */
@AutoConfigureMockMvc
class MemberIdSelfCheckIT : TeamBalanceIT() {

    @Autowired
    lateinit var mockMvc: MockMvc

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    init {
        beforeTest { seedTeam() }

        test("Member id and Account id of a member are different values in this fixture") {
            (memberOf(LISA) == LISA) shouldBe false
            (memberOf(ADMIN) == ADMIN) shouldBe false
        }

        // MemberService.updateMember: "self" skips the Admin check.
        test("a member edits their own name by Member id; by Account id they are no self and nothing changes") {
            edit(LISA, memberOf(LISA), """{"displayName":"Lisa Renamed","role":"USER"}""")
                .andExpect(MockMvcResultMatchers.status().isOk)
            nameOf(LISA) shouldBe "Lisa Renamed"

            val byAccount = edit(LISA, LISA, """{"displayName":"Hijacked","role":"USER"}""").andReturn().response.status
            byAccount shouldBe 403
            nameOf(LISA) shouldBe "Lisa Renamed"
        }

        // MemberService.guardRoleChange: no self promotion, no changing one's own role.
        test("a member cannot promote themselves by Member id, and by Account id the request reaches nobody") {
            edit(LISA, memberOf(LISA), """{"displayName":"Lisa","role":"ADMIN"}""")
                .andExpect(MockMvcResultMatchers.status().isForbidden)
                .andExpect(MockMvcResultMatchers.jsonPath("$.code").value("CANNOT_SELF_PROMOTE"))
            roleOf(LISA) shouldBe "USER"

            val byAccount = edit(LISA, LISA, """{"displayName":"Lisa","role":"ADMIN"}""").andReturn().response.status
            byAccount shouldBe 403
            roleOf(LISA) shouldBe "USER"
        }

        test("the only Admin cannot demote themselves by Member id, and by Account id the request reaches nobody") {
            edit(ADMIN, memberOf(ADMIN), """{"displayName":"Admin","role":"USER"}""")
                .andExpect(MockMvcResultMatchers.status().isConflict)
                .andExpect(MockMvcResultMatchers.jsonPath("$.code").value("LAST_ADMIN"))
            roleOf(ADMIN) shouldBe "ADMIN"

            val byAccount = edit(ADMIN, ADMIN, """{"displayName":"Admin","role":"USER"}""").andReturn().response.status
            byAccount shouldBe 404
            roleOf(ADMIN) shouldBe "ADMIN"
        }

        // PhotoService.removeTeamPhoto: a member removes their own photo without being Admin.
        test("a member removes their own Team Photo by Member id; by Account id it is refused and the photo stays") {
            send(MockMvcRequestBuilders.put("/api/members/me/photo"), LISA, webpBytes(64))
                .andExpect(MockMvcResultMatchers.status().isNoContent)

            val byAccount = send(MockMvcRequestBuilders.delete("/api/members/$LISA/photo"), LISA).andReturn().response.status
            byAccount shouldBe 403
            photoCount() shouldBe 1

            send(MockMvcRequestBuilders.delete("/api/members/${memberOf(LISA)}/photo"), LISA)
                .andExpect(MockMvcResultMatchers.status().isNoContent)
            photoCount() shouldBe 0
        }

        // PaymentAliasService: the owner manages their own aliases, an Admin anyone's.
        test("a member adds an alias to their own Member id; to their Account id it is refused and nothing is stored") {
            alias(LISA, memberOf(LISA), """{"name":"Lisa B."}""").andExpect(MockMvcResultMatchers.status().isCreated)

            val byAccount = alias(LISA, LISA, """{"name":"Other name"}""").andReturn().response.status
            byAccount shouldBe 403
            jdbcTemplate.queryForObject("SELECT count(*) FROM $TEAM_SCHEMA.member_payment_aliases", Long::class.java) shouldBe 1L
        }

        test("a member cannot add an alias to another member's Member id") {
            alias(LISA, memberOf(ADMIN), """{"name":"Not mine"}""").andExpect(MockMvcResultMatchers.status().isForbidden)
            jdbcTemplate.queryForObject("SELECT count(*) FROM $TEAM_SCHEMA.member_payment_aliases", Long::class.java) shouldBe 0L
        }
    }

    private fun memberOf(userId: String) = jdbcTemplate.memberIdOf(userId)

    private fun nameOf(userId: String): String? =
        jdbcTemplate.queryForObject(
            "SELECT display_name FROM $TEAM_SCHEMA.member_profiles WHERE member_id = ?::uuid",
            String::class.java,
            memberOf(userId),
        )

    private fun roleOf(userId: String): String? =
        jdbcTemplate.queryForObject(
            "SELECT role FROM public.team_members WHERE team_id = ?::uuid AND user_id = ?::uuid",
            String::class.java,
            TEAM_ID,
            userId,
        )

    private fun photoCount(): Int =
        jdbcTemplate.queryForObject("SELECT count(*) FROM $TEAM_SCHEMA.member_photos", Int::class.java)!!

    private fun edit(caller: String, pathId: String, json: String) =
        call(
            MockMvcRequestBuilders.put("/api/members/$pathId").contentType(MediaType.APPLICATION_JSON).content(json),
            caller,
        )

    private fun alias(caller: String, ownerId: String, json: String) =
        call(
            MockMvcRequestBuilders.post("/api/members/$ownerId/payment-aliases").contentType(MediaType.APPLICATION_JSON).content(json),
            caller,
        )

    private fun send(builder: MockHttpServletRequestBuilder, caller: String, body: ByteArray? = null): ResultActions {
        if (body != null) builder.content(body).contentType("image/webp")
        return call(builder, caller)
    }

    // Wirespec endpoints are suspend functions: MockMvc answers some in two steps, others at once.
    private fun call(builder: MockHttpServletRequestBuilder, userId: String): ResultActions {
        val first = mockMvc.perform(builder.with(loginAs(userId)))
        val result = first.andReturn()
        return if (result.request.isAsyncStarted) mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(result)) else first
    }

    private fun seedTeam() {
        tenantSchemaAdapter.provisionPlatformSchema()
        tenantSchemaAdapter.provisionTenantSchema(TEAM_SCHEMA)
        jdbcTemplate.execute(
            "INSERT INTO public.teams (id, name, slug, schema_name) " +
                "VALUES ('$TEAM_ID'::uuid, 'Member id IT Team', 'member-id-it-team', '$TEAM_SCHEMA') ON CONFLICT DO NOTHING",
        )
        jdbcTemplate.execute("DELETE FROM $TEAM_SCHEMA.member_payment_aliases")
        jdbcTemplate.execute("DELETE FROM $TEAM_SCHEMA.member_photos")
        jdbcTemplate.execute("DELETE FROM $TEAM_SCHEMA.member_profiles")
        jdbcTemplate.execute("DELETE FROM public.team_members WHERE team_id = '$TEAM_ID'::uuid")
        listOf(ADMIN to "ADMIN", LISA to "USER").forEach { (id, role) ->
            jdbcTemplate.execute(
                "INSERT INTO public.users (id, email, display_name) VALUES ('$id'::uuid, '$id@member-id-it.test', 'U $id') " +
                    "ON CONFLICT (id) DO NOTHING",
            )
            jdbcTemplate.execute("SELECT public.tb_add_member('$TEAM_ID'::uuid, '$id'::uuid, '$role', 'Setter')")
        }
    }
}

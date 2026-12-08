package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.TeamBalanceIT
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
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import tools.jackson.module.kotlin.jacksonObjectMapper

private const val FOUNDER = "a4000000-0000-0000-0000-000000000001"
private const val JOINER = "a4000000-0000-0000-0000-000000000002"
private const val SLUG = "member-paths-it"
private const val SCHEMA = "team_member_paths_it"
private const val CODE = "MEMBER-PATHS-IT"

/**
 * ADR-0051: a `team_members` row is written three ways: team creation (the founder), an Invite Link join, and a
 * rejoin after removal. Each must give a Member that works through the API under its own id: it is listed, it is the
 * caller's own Member in /me, and it may edit itself.
 *
 * The three steps are one flow in one test (team, then join, then remove and rejoin), because the later steps need the
 * team the first one creates.
 */
@AutoConfigureMockMvc
class MemberCreationPathsIT : TeamBalanceIT() {

    @Autowired lateinit var mockMvc: MockMvc
    @Autowired lateinit var jdbcTemplate: JdbcTemplate
    @Autowired lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    private val json = jacksonObjectMapper()

    init {
        test("a new team's founder, an Invite Link join and a rejoin after removal each give a working Member") {
            tenantSchemaAdapter.provisionPlatformSchema()
            listOf(FOUNDER, JOINER).forEachIndexed { i, id ->
                jdbcTemplate.update(
                    "INSERT INTO public.users (id, email, display_name) VALUES (?::uuid, ?, ?) ON CONFLICT (id) DO NOTHING",
                    id, "member-paths-$i@test.com", "Person $i",
                )
            }
            jdbcTemplate.update("INSERT INTO public.team_creation_codes (code) VALUES (?) ON CONFLICT (code) DO NOTHING", CODE)

            // 1. Team creation: the founder is the first Member.
            call(
                MockMvcRequestBuilders.post("/api/teams").contentType(MediaType.APPLICATION_JSON)
                    .content("""{"name":"Member paths","slug":"$SLUG","creationCode":"$CODE"}"""),
                FOUNDER, tenant = false,
            ).andExpect(status().isCreated)
            val founderMember = memberOf(FOUNDER)
            (founderMember == FOUNDER) shouldBe false
            worksAs(FOUNDER, founderMember, expectedRole = "ADMIN")

            // 2. Invite Link: the founder makes a link, the joiner accepts it.
            val token = newInviteToken()
            call(MockMvcRequestBuilders.post("/api/invitations/$token/accept"), JOINER, tenant = false).andExpect(status().isOk)
            val joinerMember = memberOf(JOINER)
            (joinerMember == JOINER) shouldBe false
            (joinerMember == founderMember) shouldBe false
            worksAs(JOINER, joinerMember, expectedRole = "USER")

            // 3. Removal, then a rejoin through a new link. The removed row is reactivated, so the Member keeps its id.
            call(MockMvcRequestBuilders.delete("/api/members/$joinerMember"), FOUNDER).andExpect(status().isNoContent)
            roster(FOUNDER).map { it["userId"].asString() } shouldBe listOf(founderMember)

            val second = newInviteToken()
            call(MockMvcRequestBuilders.post("/api/invitations/$second/accept"), JOINER, tenant = false).andExpect(status().isOk)
            memberOf(JOINER) shouldBe joinerMember
            worksAs(JOINER, joinerMember, expectedRole = "USER")
        }
    }

    /** The Member is listed under its own id, is the caller's Member in /me, and may edit itself. */
    private fun worksAs(account: String, member: String, expectedRole: String) {
        roster(account).first { it["userId"].asString() == member }["role"].asString() shouldBe expectedRole
        call(MockMvcRequestBuilders.get("/api/auth/me"), account).andExpect(status().isOk).andExpect(jsonPath("$.memberId").value(member))
        call(
            MockMvcRequestBuilders.put("/api/members/$member").contentType(MediaType.APPLICATION_JSON)
                .content("""{"displayName":"Renamed $expectedRole","role":"$expectedRole"}"""),
            account,
        ).andExpect(status().isOk)
        roster(account).first { it["userId"].asString() == member }["displayName"].asString() shouldBe "Renamed $expectedRole"
    }

    private fun newInviteToken(): String {
        val body = call(MockMvcRequestBuilders.post("/api/invitations"), FOUNDER).andExpect(status().isCreated).andReturn().response
        return json.readTree(body.contentAsString)["token"].asString()
    }

    private fun roster(account: String): List<tools.jackson.databind.JsonNode> {
        val body = call(MockMvcRequestBuilders.get("/api/members"), account).andExpect(status().isOk).andReturn().response.contentAsString
        return json.readTree(body)["members"].toList()
    }

    private fun memberOf(account: String): String =
        jdbcTemplate.queryForObject(
            "SELECT tm.id::text FROM public.team_members tm JOIN public.teams t ON t.id = tm.team_id " +
                "WHERE t.slug = ? AND tm.user_id = ?::uuid AND tm.active",
            String::class.java, SLUG, account,
        )!!

    // [tenant]: route the session to the team created above; the request that creates the team has none yet.
    private fun call(builder: MockHttpServletRequestBuilder, userId: String, tenant: Boolean = true): ResultActions {
        val first = mockMvc.perform(builder.with(if (tenant) loginAs(userId, tenant = SCHEMA) else loginAs(userId)))
        val result = first.andReturn()
        return if (result.request.isAsyncStarted) mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(result)) else first
    }
}

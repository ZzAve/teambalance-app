package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.application.BulletinService
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantContext
import com.github.zzave.teambalance.api.infrastructure.identity.loginAs
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders
import org.springframework.test.web.servlet.result.MockMvcResultMatchers
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import java.time.Duration
import java.time.Instant
import java.time.temporal.ChronoUnit

// Namespaced after ADR-0050, for the reason RosterFillIT gives: every IT shares one `public` schema.
private const val ADMIN_USER_ID = "00500000-0000-0000-0000-000000000001"
private const val MEMBER_USER_ID = "00500000-0000-0000-0000-000000000002"
private const val TEAM_ID = "a0000000-0000-0000-0000-000000000001"

@AutoConfigureMockMvc
class BulletinIT : TeamBalanceIT() {

    @Autowired
    lateinit var mockMvc: MockMvc

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    @Autowired
    lateinit var bulletinService: BulletinService

    init {
        beforeEach {
            seedTeam()
            jdbcTemplate.update("DELETE FROM public.bulletin_posts")
        }

        test("an admin posts and a member reads the posts newest first, with the author") {
            post("### Ball bag rotation\n- Week 46 — Lisa", ADMIN_USER_ID)
                .andExpect(status().isCreated)
                .andExpect(jsonPath("$.authorId").value(jdbcTemplate.memberIdOf(ADMIN_USER_ID)))
            post("Clubhouse closes at **22:30**", ADMIN_USER_ID).andExpect(status().isCreated)

            perform(MockMvcRequestBuilders.get("/api/bulletin-posts"), MEMBER_USER_ID)
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.posts.length()").value(2))
                .andExpect(jsonPath("$.posts[0].markdown").value("Clubhouse closes at **22:30**"))
                .andExpect(jsonPath("$.posts[1].markdown").value("### Ball bag rotation\n- Week 46 — Lisa"))
                .andExpect(jsonPath("$.posts[1].authorId").value(jdbcTemplate.memberIdOf(ADMIN_USER_ID)))
        }

        test("a member who is not an admin may not post") {
            post("Not mine to post", MEMBER_USER_ID).andExpect(status().isForbidden)

            perform(MockMvcRequestBuilders.get("/api/bulletin-posts"), MEMBER_USER_ID)
                .andExpect(jsonPath("$.posts.length()").value(0))
        }

        test("an admin's edit replaces the text and is listed with who edited and when") {
            val id = createdId("Clubhouse closes at 22:00")

            put(id, "Clubhouse closes at 22:30", ADMIN_USER_ID)
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.edits.length()").value(1))

            perform(MockMvcRequestBuilders.get("/api/bulletin-posts"), MEMBER_USER_ID)
                .andExpect(jsonPath("$.posts[0].markdown").value("Clubhouse closes at 22:30"))
                .andExpect(jsonPath("$.posts[0].authorId").value(jdbcTemplate.memberIdOf(ADMIN_USER_ID)))
                .andExpect(jsonPath("$.posts[0].edits.length()").value(1))
                .andExpect(jsonPath("$.posts[0].edits[0].editorId").value(jdbcTemplate.memberIdOf(ADMIN_USER_ID)))
                .andExpect(jsonPath("$.posts[0].edits[0].editedAt").isNotEmpty)
        }

        test("a member may not edit, and a missing post is 404") {
            val id = createdId("Original")

            put(id, "Changed", MEMBER_USER_ID).andExpect(status().isForbidden)
            put("00500000-0000-0000-0000-0000000000ff", "Changed", ADMIN_USER_ID).andExpect(status().isNotFound)
            perform(MockMvcRequestBuilders.get("/api/bulletin-posts"), MEMBER_USER_ID)
                .andExpect(jsonPath("$.posts[0].markdown").value("Original"))
                .andExpect(jsonPath("$.posts[0].edits.length()").value(0))
        }

        test("a deleted post is hidden from members, kept for admins with its removal date, and restored") {
            val id = createdId("Closed on Friday")

            perform(MockMvcRequestBuilders.delete("/api/bulletin-posts/$id"), ADMIN_USER_ID).andExpect(status().isNoContent)

            perform(MockMvcRequestBuilders.get("/api/bulletin-posts"), MEMBER_USER_ID)
                .andExpect(jsonPath("$.posts.length()").value(0))
            perform(MockMvcRequestBuilders.get("/api/bulletin-posts"), ADMIN_USER_ID)
                .andExpect(jsonPath("$.posts.length()").value(1))
                .andExpect(jsonPath("$.posts[0].deletedAt").isNotEmpty)
                .andExpect(jsonPath("$.posts[0].removedAt").isNotEmpty)

            perform(MockMvcRequestBuilders.post("/api/bulletin-posts/$id/restore"), ADMIN_USER_ID)
                .andExpect(status().isOk)
                .andExpect(jsonPath("$.markdown").value("Closed on Friday"))
            perform(MockMvcRequestBuilders.get("/api/bulletin-posts"), MEMBER_USER_ID)
                .andExpect(jsonPath("$.posts.length()").value(1))
        }

        test("a member may not delete or restore") {
            val id = createdId("Stays")
            perform(MockMvcRequestBuilders.delete("/api/bulletin-posts/$id"), MEMBER_USER_ID).andExpect(status().isForbidden)
            perform(MockMvcRequestBuilders.delete("/api/bulletin-posts/$id"), ADMIN_USER_ID).andExpect(status().isNoContent)
            perform(MockMvcRequestBuilders.post("/api/bulletin-posts/$id/restore"), MEMBER_USER_ID)
                .andExpect(status().isForbidden)
        }

        test("the removal takes posts deleted more than 14 days ago, with their edits, and keeps newer ones") {
            val old = createdId("Old notice")
            put(old, "Old notice, edited", ADMIN_USER_ID).andExpect(status().isOk)
            val recent = createdId("Recent notice")
            perform(MockMvcRequestBuilders.delete("/api/bulletin-posts/$old"), ADMIN_USER_ID).andExpect(status().isNoContent)
            perform(MockMvcRequestBuilders.delete("/api/bulletin-posts/$recent"), ADMIN_USER_ID).andExpect(status().isNoContent)
            jdbcTemplate.update(
                "UPDATE public.bulletin_posts SET deactivated_at = now() - interval '15 days' WHERE id = ?::uuid",
                old,
            )

            TenantContext.set("public")
            try {
                bulletinService.removeExpiredPosts()
            } finally {
                TenantContext.clear()
            }

            perform(MockMvcRequestBuilders.get("/api/bulletin-posts"), ADMIN_USER_ID)
                .andExpect(jsonPath("$.posts.length()").value(1))
                .andExpect(jsonPath("$.posts[0].id").value(recent))
            val edits = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM public.bulletin_post_edits WHERE post_id = ?::uuid",
                Int::class.java,
                old,
            )
            edits shouldBe 0
        }

        test("a pinned post comes first, and unpinning it is an edit") {
            val pinned = createdId("Ball bag rotation", pinned = true)
            createdId("Team dinner")

            perform(MockMvcRequestBuilders.get("/api/bulletin-posts"), MEMBER_USER_ID)
                .andExpect(jsonPath("$.posts[0].id").value(pinned))
                .andExpect(jsonPath("$.posts[0].pinned").value(true))
                .andExpect(jsonPath("$.posts[1].pinned").value(false))

            put(pinned, "Ball bag rotation", ADMIN_USER_ID, pinned = false)
                .andExpect(jsonPath("$.pinned").value(false))
                .andExpect(jsonPath("$.edits.length()").value(1))
            perform(MockMvcRequestBuilders.get("/api/bulletin-posts"), MEMBER_USER_ID)
                .andExpect(jsonPath("$.posts[1].id").value(pinned))
        }

        test("a post past its show-until is hidden from members and listed for admins") {
            val until = Instant.now().plus(Duration.ofDays(2)).truncatedTo(ChronoUnit.SECONDS)
            post("Clubhouse closed this week", ADMIN_USER_ID, showUntil = until)
                .andExpect(jsonPath("$.showUntil").value(until.toString()))
            post("Ended already", ADMIN_USER_ID, showUntil = Instant.now().minusSeconds(60))

            perform(MockMvcRequestBuilders.get("/api/bulletin-posts"), MEMBER_USER_ID)
                .andExpect(jsonPath("$.posts.length()").value(1))
                .andExpect(jsonPath("$.posts[0].markdown").value("Clubhouse closed this week"))
            perform(MockMvcRequestBuilders.get("/api/bulletin-posts"), ADMIN_USER_ID)
                .andExpect(jsonPath("$.posts.length()").value(2))
        }

        test("a blank post is refused") {
            post("   ", ADMIN_USER_ID).andExpect(status().isBadRequest)
        }
    }

    private fun post(markdown: String, asUser: String, pinned: Boolean = false, showUntil: Instant? = null) =
        perform(
            MockMvcRequestBuilders.post("/api/bulletin-posts")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """{"markdown": ${jsonString(markdown)}, "pinned": $pinned, "showUntil": ${showUntil?.let { "\"$it\"" }}}""",
                ),
            asUser,
        )

    private fun createdId(markdown: String, pinned: Boolean = false): String {
        val response = post(markdown, ADMIN_USER_ID, pinned).andExpect(status().isCreated).andReturn().response.contentAsString
        return Regex("\"id\"\\s*:\\s*\"([^\"]+)\"").find(response)!!.groupValues[1]
    }

    private fun put(id: String, markdown: String, asUser: String, pinned: Boolean = false) =
        perform(
            MockMvcRequestBuilders.put("/api/bulletin-posts/$id")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"markdown": ${jsonString(markdown)}, "pinned": $pinned}"""),
            asUser,
        )

    private fun jsonString(value: String) = "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + "\""

    private fun perform(builder: MockHttpServletRequestBuilder, userId: String) =
        mockMvc.perform(builder.with(loginAs(userId, tenant = "public")))
            .andExpect(MockMvcResultMatchers.request().asyncStarted())
            .andReturn()
            .let { mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(it)) }

    private fun seedTeam() {
        tenantSchemaAdapter.provisionPlatformSchema()
        tenantSchemaAdapter.provisionTenantSchema("public")
        jdbcTemplate.execute(
            """
            INSERT INTO public.teams (id, name, slug, schema_name)
            VALUES ('$TEAM_ID'::uuid, 'Test Team', 'test-team', 'public')
            ON CONFLICT DO NOTHING
            """,
        )
        seedMember(ADMIN_USER_ID, "bulletin-admin@test.com", role = "ADMIN")
        seedMember(MEMBER_USER_ID, "bulletin-member@test.com", role = "USER")
    }

    private fun seedMember(userId: String, email: String, role: String) {
        jdbcTemplate.execute(
            """
            INSERT INTO public.users (id, email, display_name)
            VALUES ('$userId'::uuid, '$email', '$email')
            ON CONFLICT DO NOTHING
            """,
        )
        jdbcTemplate.execute("SELECT public.tb_add_member('$TEAM_ID'::uuid, '$userId'::uuid, '$role', NULL)")
    }
}

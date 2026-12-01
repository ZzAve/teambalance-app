package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.infrastructure.multitenancy.TenantSchemaAdapter
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders
import org.springframework.test.web.servlet.result.MockMvcResultMatchers
import com.github.zzave.teambalance.api.infrastructure.identity.loginAs

private const val TEAM_ID = "a0000000-0000-0000-0000-000000000001"
private const val USER_ID = "b0000000-0000-0000-0000-000000000001"

@AutoConfigureMockMvc
class EventTypeControllerTest : TeamBalanceIT() {

    @Autowired
    lateinit var mockMvc: MockMvc

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    @Autowired
    lateinit var tenantSchemaAdapter: TenantSchemaAdapter

    init {
        test("GET /api/event-types returns each seeded type's name and colour verbatim") {
            tenantSchemaAdapter.provisionPlatformSchema()
            tenantSchemaAdapter.provisionTenantSchema("public")

            jdbcTemplate.execute(
                """
                INSERT INTO public.users (id, email, display_name)
                VALUES ('$USER_ID'::uuid, 'jan@test.com', 'Jan de Vries')
                ON CONFLICT DO NOTHING
            """
            )
            jdbcTemplate.execute(
                "SELECT public.tb_add_member('$TEAM_ID'::uuid, '$USER_ID'::uuid, 'ADMIN', 'Setter')"
            )

            val result = mockMvc.perform(
                MockMvcRequestBuilders.get("/api/event-types")
                    .with(loginAs(USER_ID, tenant = "public")),
            )
                .andExpect(MockMvcResultMatchers.request().asyncStarted())
                .andReturn()

            // Matched by name rather than by index: the seed's order is not part of the contract,
            // but the name/colour pairing is.
            mockMvc.perform(MockMvcRequestBuilders.asyncDispatch(result))
                .andExpect(MockMvcResultMatchers.status().isOk)
                .andExpect(MockMvcResultMatchers.jsonPath("$.eventTypes[?(@.name=='Training')].color").value("#249E6C"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.eventTypes[?(@.name=='Match')].color").value("#225C9C"))
                .andExpect(MockMvcResultMatchers.jsonPath("$.eventTypes[?(@.name=='Other')].color").value("#F4B400"))
        }
    }
}

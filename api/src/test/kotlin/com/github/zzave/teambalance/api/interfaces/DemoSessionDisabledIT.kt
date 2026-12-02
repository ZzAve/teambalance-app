package com.github.zzave.teambalance.api.interfaces

import com.github.zzave.teambalance.api.TeamBalanceIT
import com.github.zzave.teambalance.api.infrastructure.identity.SessionKeys
import io.kotest.matchers.shouldBe
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.mock.web.MockHttpServletResponse
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post

/**
 * With the demo switch off (the default, and prod's state) the guest login answers 404 and starts no session.
 * "No session" is checked in the session store, not by the absence of a SESSION cookie: in the shared context,
 * `loginAs` in other ITs swaps the CSRF repository for a session-backed test one, which can set that cookie.
 */
class DemoSessionDisabledIT : TeamBalanceIT() {

    @Autowired
    lateinit var mockMvc: MockMvc

    @Autowired
    lateinit var jdbcTemplate: JdbcTemplate

    init {
        test("the guest login answers 404 and starts no session while the demo switch is off") {
            val response = perform(
                post("/api/demo/session").contentType(MediaType.APPLICATION_JSON).content("""{"persona":"MEMBER"}"""),
            )

            response.status shouldBe 404
            jdbcTemplate.queryForObject(
                "SELECT count(*) FROM public.spring_session_attributes WHERE attribute_name = ?",
                Int::class.java,
                SessionKeys.USER_ID,
            ) shouldBe 0
        }
    }

    private fun perform(builder: MockHttpServletRequestBuilder): MockHttpServletResponse {
        val started = mockMvc.perform(builder).andReturn()
        return if (started.request.isAsyncStarted) {
            mockMvc.perform(asyncDispatch(started)).andReturn().response
        } else {
            started.response
        }
    }
}

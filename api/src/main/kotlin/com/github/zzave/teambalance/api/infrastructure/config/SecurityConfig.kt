package com.github.zzave.teambalance.api.infrastructure.config

import com.github.zzave.teambalance.api.infrastructure.identity.PasskeySignInFailureHandler
import com.github.zzave.teambalance.api.infrastructure.identity.PasskeySignInSuccessHandler
import com.github.zzave.teambalance.api.infrastructure.identity.ShortLivedChallengeRepositoryAdapter
import com.github.zzave.teambalance.api.infrastructure.identity.SessionUserContextFilter
import com.github.zzave.teambalance.api.infrastructure.multitenancy.CalendarFeedTenantFilter
import com.github.zzave.teambalance.api.infrastructure.multitenancy.SessionTenantContextFilter
import com.github.zzave.teambalance.api.infrastructure.ratelimit.RateLimitFilter
import jakarta.servlet.DispatcherType
import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.beans.factory.annotation.Value
import org.springframework.boot.web.servlet.FilterRegistrationBean
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.security.config.Customizer.withDefaults
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.config.annotation.web.configurers.AuthorizeHttpRequestsConfigurer
import org.springframework.security.web.SecurityFilterChain
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter
import org.springframework.security.web.authentication.HttpStatusEntryPoint
import org.springframework.security.web.context.RequestAttributeSecurityContextRepository
import org.springframework.security.web.webauthn.authentication.PublicKeyCredentialRequestOptionsFilter
import org.springframework.security.web.webauthn.authentication.WebAuthnAuthenticationFilter
import org.springframework.security.web.csrf.CookieCsrfTokenRepository
import org.springframework.security.web.csrf.CsrfFilter
import org.springframework.security.web.csrf.CsrfToken
import org.springframework.security.web.savedrequest.NullRequestCache
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher
import org.springframework.security.web.util.matcher.AndRequestMatcher
import org.springframework.security.web.util.matcher.OrRequestMatcher
import org.springframework.web.filter.OncePerRequestFilter
import java.net.URI

@Configuration
class SecurityConfig(
    @param:Value("\${teambalance.csrf.cookie-domain:}") private val csrfCookieDomain: String,
    @param:Value("\${server.servlet.session.cookie.secure:false}") private val secureCookie: Boolean,
    @param:Value("\${teambalance.csrf.cookie-name:XSRF-TOKEN}") private val csrfCookieName: String,
    @param:Value("\${teambalance.spa.static-location:}") private val spaStaticLocation: String,
    @param:Value("\${teambalance.frontend-base-url}") frontendBaseUrl: String,
    @param:Value("\${teambalance.passkeys.enabled:true}") private val passkeysEnabled: Boolean,
) {
    private val frontendUri = URI(frontendBaseUrl)


    @Bean
    @Suppress("LongParameterList")
    fun securityFilterChain(
        http: HttpSecurity,
        sessionUserContextFilter: SessionUserContextFilter,
        sessionTenantContextFilter: SessionTenantContextFilter,
        rateLimitFilter: RateLimitFilter,
        calendarFeedTenantFilter: CalendarFeedTenantFilter,
        passkeySignInSuccessHandler: PasskeySignInSuccessHandler,
    ): SecurityFilterChain = http
        .cors(withDefaults())
        .csrf {
            it.spa()
                .csrfTokenRepository(csrfTokenRepository())
                // A browser's first request to the API can be the magic-link request or verify (the
                // login and verify pages make no API call before it), so it has no XSRF-TOKEN cookie to
                // echo yet. JSON only: a cross-origin JSON request needs a CORS preflight, which an
                // untrusted origin fails, while a plain HTML form post would not, and would otherwise
                // sign the victim in as whoever's magic-link token it carries. See ADR-0012. The demo guest
                // login is the same: the /demo page makes no API call before it, and no victim data sits
                // behind a demo persona.
                .ignoringRequestMatchers(
                    AndRequestMatcher(
                        OrRequestMatcher(
                            post(MAGIC_LINK_REQUEST),
                            post(MAGIC_LINK_VERIFY),
                            post(DEMO_SESSION),
                            post(PASSKEY_AUTHENTICATE_OPTIONS),
                            post(PASSKEY_LOGIN),
                        ),
                        ::isJson,
                    ),
                )
        }
        .authorizeHttpRequests {
            it
                // An ASYNC dispatch (every suspend handler) or an ERROR dispatch belongs to a request
                // the REQUEST dispatch already authorized; the security context is not carried to it.
                .dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR).permitAll()
                .requestMatchers(*PUBLIC_PATHS).permitAll()
                .also { if (spaStaticLocation.isNotBlank()) permitSpaFiles(it) }
                .anyRequest().authenticated()
        }
        .exceptionHandling { it.authenticationEntryPoint(HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)) }
        .requestCache { it.requestCache(NullRequestCache()) }
        .logout { it.disable() }
        .addFilterBefore(sessionUserContextFilter, AnonymousAuthenticationFilter::class.java)
        .addFilterAfter(sessionTenantContextFilter, SessionUserContextFilter::class.java)
        .addFilterAfter(rateLimitFilter, SessionTenantContextFilter::class.java)
        .addFilterAfter(calendarFeedTenantFilter, RateLimitFilter::class.java)
        .addFilterAfter(CsrfCookieFilter(), CsrfFilter::class.java)
        .addFilterBefore(PasskeyRegistrationRefusalFilter(passkeysEnabled), CsrfFilter::class.java)
        .webAuthn {
            it.rpId(frontendUri.host)
                .rpName("TeamBalance")
                .allowedOrigins("${frontendUri.scheme}://${frontendUri.authority}")
                .disableDefaultRegistrationPage(true)
        }
        .build()
        .also { chain -> passkeySignIn(chain, passkeySignInSuccessHandler) }

    private fun permitSpaFiles(
        registry: AuthorizeHttpRequestsConfigurer<HttpSecurity>.AuthorizationManagerRequestMatcherRegistry,
    ) {
        registry.requestMatchers(HttpMethod.GET, "/api/**", "/internal/**").authenticated()
            .requestMatchers(HttpMethod.GET, "/**").permitAll()
    }

    private fun csrfTokenRepository() = CookieCsrfTokenRepository.withHttpOnlyFalse().apply {
        setCookieName(csrfCookieName)
        setCookieCustomizer { cookie ->
            cookie.secure(secureCookie).sameSite("Lax")
            if (csrfCookieDomain.isNotBlank()) cookie.domain(csrfCookieDomain)
        }
    }

    // These filters run inside the chain; without these, Boot would also register each one as a
    // servlet filter of its own and they would run twice.
    @Bean
    fun sessionUserContextFilterRegistration(filter: SessionUserContextFilter) = notAServletFilter(filter)

    @Bean
    fun sessionTenantContextFilterRegistration(filter: SessionTenantContextFilter) = notAServletFilter(filter)

    @Bean
    fun rateLimitFilterRegistration(filter: RateLimitFilter) = notAServletFilter(filter)

    @Bean
    fun calendarFeedTenantFilterRegistration(filter: CalendarFeedTenantFilter) = notAServletFilter(filter)

    private fun passkeySignIn(chain: SecurityFilterChain, successHandler: PasskeySignInSuccessHandler) {
        val challenges = ShortLivedChallengeRepositoryAdapter()
        chain.filters.filterIsInstance<WebAuthnAuthenticationFilter>().forEach {
            it.setAuthenticationSuccessHandler(successHandler)
            it.setAuthenticationFailureHandler(PasskeySignInFailureHandler())
            it.setSecurityContextRepository(RequestAttributeSecurityContextRepository())
            it.setRequestOptionsRepository(challenges)
        }
        chain.filters.filterIsInstance<PublicKeyCredentialRequestOptionsFilter>().forEach {
            it.setRequestOptionsRepository(challenges)
        }
    }

    private fun isJson(request: HttpServletRequest): Boolean =
        runCatching { MediaType.parseMediaType(request.contentType) }
            .getOrNull()
            ?.isCompatibleWith(MediaType.APPLICATION_JSON) == true

    private fun post(path: String) = PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.POST, path)

    private fun <T : OncePerRequestFilter> notAServletFilter(filter: T) =
        FilterRegistrationBean(filter).apply { isEnabled = false }

    /**
     * Issues the `XSRF-TOKEN` cookie on any response that does not carry one yet. The repository only
     * writes it when something reads the token, and a GET never does, so without this the SPA would
     * have no cookie to echo on its first mutating request after sign-in.
     */
    private class CsrfCookieFilter : OncePerRequestFilter() {
        override fun doFilterInternal(
            request: HttpServletRequest,
            response: HttpServletResponse,
            filterChain: FilterChain,
        ) {
            (request.getAttribute(CsrfToken::class.java.name) as? CsrfToken)?.token
            filterChain.doFilter(request, response)
        }
    }

    private class PasskeyRegistrationRefusalFilter(private val enabled: Boolean) : OncePerRequestFilter() {
        override fun doFilterInternal(request: HttpServletRequest, response: HttpServletResponse, filterChain: FilterChain) {
            if (!enabled && request.requestURI.startsWith("/webauthn/register")) {
                response.status = HttpServletResponse.SC_NOT_FOUND
            } else {
                filterChain.doFilter(request, response)
            }
        }
    }

    private companion object {
        const val MAGIC_LINK_REQUEST = "/api/auth/magic-link/request"
        const val MAGIC_LINK_VERIFY = "/api/auth/magic-link/verify"
        const val DEMO_SESSION = "/api/demo/session"
        const val PASSKEY_AUTHENTICATE_OPTIONS = "/webauthn/authenticate/options"
        const val PASSKEY_LOGIN = "/login/webauthn"

        val PUBLIC_PATHS = arrayOf(
            "/api/auth/**",
            "/api/ping",
            "/api/calendar/**",
            "/api/demo/**",
            "/api/bunq/oauth/callback",
            "/internal/actuator/**",
            "/internal/fake-bunq/**",
            "/internal/e2e/**",
        )
    }
}

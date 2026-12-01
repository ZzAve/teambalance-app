package com.github.zzave.teambalance.testroutes

import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.web.filter.OncePerRequestFilter

class FailingFilter : OncePerRequestFilter() {
    override fun doFilterInternal(request: HttpServletRequest, response: HttpServletResponse, chain: FilterChain) {
        if (request.requestURI == PATH) throw FilterFaultException("a fault in a filter")
        chain.doFilter(request, response)
    }

    companion object {
        const val PATH = "/api/test/filter-fault"
    }
}

class FilterFaultException(message: String) : RuntimeException(message)

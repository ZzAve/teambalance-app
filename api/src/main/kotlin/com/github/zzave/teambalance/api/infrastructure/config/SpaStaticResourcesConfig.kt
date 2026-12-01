package com.github.zzave.teambalance.api.infrastructure.config

import org.springframework.beans.factory.annotation.Value
import org.springframework.context.annotation.Configuration
import org.springframework.core.io.Resource
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer
import org.springframework.web.servlet.resource.PathResourceResolver

@Configuration
class SpaStaticResourcesConfig(
    @param:Value("\${teambalance.spa.static-location:}") private val location: String,
) : WebMvcConfigurer {

    // The resource handler does not take the empty path of "/".
    override fun addViewControllers(registry: ViewControllerRegistry) {
        if (location.isNotBlank()) registry.addViewController("/").setViewName("forward:/index.html")
    }

    override fun addResourceHandlers(registry: ResourceHandlerRegistry) {
        if (location.isBlank()) return
        registry.addResourceHandler("/**")
            .addResourceLocations(location)
            .resourceChain(true)
            .addResolver(SpaFallbackResolver)
    }

    private object SpaFallbackResolver : PathResourceResolver() {
        override fun getResource(resourcePath: String, location: Resource): Resource? =
            super.getResource(resourcePath, location)
                ?: if (isClientRoute(resourcePath)) location.createRelative("index.html") else null

        private fun isClientRoute(path: String) =
            '.' !in path.substringAfterLast('/') && path.substringBefore('/') !in setOf("api", "internal")
    }
}

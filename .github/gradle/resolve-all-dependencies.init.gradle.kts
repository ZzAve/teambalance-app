allprojects {
    tasks.register("resolveAllDependencies") {
        val resolvable = configurations.filter { it.isCanBeResolved }
        doLast {
            resolvable.forEach { configuration ->
                val artifacts = configuration.incoming.artifactView { isLenient = true }.artifacts
                artifacts.artifactFiles.files
                artifacts.failures.forEach { logger.warn("${configuration.name}: ${it.message}") }
            }
        }
    }
}

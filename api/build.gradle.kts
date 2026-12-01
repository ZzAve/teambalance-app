import community.flock.wirespec.integration.spring.extension.SpringMappingAnnotationsExtension
import community.flock.wirespec.plugin.gradle.CompileWirespecTask
import community.flock.wirespec.plugin.Language
import org.springframework.boot.gradle.tasks.aot.ProcessAot
import org.springframework.boot.gradle.tasks.bundling.BootJar
import org.springframework.boot.gradle.tasks.run.BootRun
import java.util.zip.ZipFile

val wirespecVersion = project.property("wirespecVersion") as String
val testcontainersVersion = project.property("testcontainersVersion") as String
val flockDetektVersion = project.property("flockDetektVersion") as String

plugins {
    kotlin("jvm")
    kotlin("plugin.spring")
    id("org.springframework.boot")
    // Spring AOT on the JVM (NOT native image): registers the `aot` source set + `processAot`
    // task and makes `bootJar` package the AOT-generated bean definitions. The artifact still
    // runs with `java -jar`; AOT is switched on at runtime via `-Dspring.aot.enabled=true`
    // (see api/Dockerfile). Startup-time optimization Phase 2.
    id("org.springframework.boot.aot")
    id("io.spring.dependency-management")
    id("community.flock.wirespec.plugin.gradle")
    id("dev.detekt")
}

dependencies {
    // Spring Boot
    implementation("org.springframework.boot:spring-boot-starter-web")
    // RestClient auto-configuration (the RestClient.Builder bean + spring.http.client.* timeouts).
    // Boot 4 split this out of starter-web; the prod ScalewayTemEmailAdapter needs the builder bean.
    implementation("org.springframework.boot:spring-boot-restclient")
    implementation("org.springframework.boot:spring-boot-starter-jooq")
    implementation("org.springframework.boot:spring-boot-starter-actuator")
    // Micrometer metrics pushed over OTLP (micrometer-registry-otlp) to Scaleway Cockpit.
    implementation("org.springframework.boot:spring-boot-starter-opentelemetry")
    // Error events to Bugsink (a Sentry-compatible receiver) through the official Sentry SDK: unhandled
    // request exceptions and ERROR log lines. Off unless SENTRY_DSN is set (application-prod.yml).
    val sentryVersion = project.property("sentryVersion") as String
    implementation("io.sentry:sentry-spring-boot-4-starter:$sentryVersion")
    implementation("io.sentry:sentry-logback:$sentryVersion")
    // One SecurityFilterChain around the session model: session-ID rotation on sign-in, CSRF, and the
    // authenticated-by-default rule (ADR-0012).
    implementation("org.springframework.boot:spring-boot-starter-security")
    // Passkeys (ADR-0045): Spring Security's WebAuthn module; pulls webauthn4j-core transitively.
    implementation("org.springframework.security:spring-security-webauthn")

    // Spring Session backed by JDBC (Postgres): keeps authenticated sessions out of the JVM heap so
    // they survive a container restart / cold start / redeploy on Scaleway Serverless (min-instances=0).
    // Boot 4 moved session auto-configuration out of spring-boot-autoconfigure into a dedicated module,
    // so the raw spring-session-jdbc lib is NOT auto-wired — this starter pulls the lib *and* the
    // spring-boot-session-jdbc auto-config that registers the session repository filter.
    implementation("org.springframework.boot:spring-boot-starter-session-jdbc")

    // Flyway
    implementation("org.flywaydb:flyway-core")
    implementation("org.flywaydb:flyway-database-postgresql")

    // Database
    runtimeOnly("org.postgresql:postgresql")

    // Kotlin
    implementation("org.jetbrains.kotlin:kotlin-reflect")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-core")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-reactor")
    implementation("com.fasterxml.jackson.module:jackson-module-kotlin")

    // Caching
    implementation("com.github.ben-manes.caffeine:caffeine")

    // Rate limiting — in-memory token-bucket algorithm (no external store). The jdk17 line is the
    // maintained Bucket4j artifact; buckets are held per-key in the Caffeine cache above. See ADR-0037.
    val bucket4jVersion = project.property("bucket4jVersion") as String
    implementation("com.bucket4j:bucket4j_jdk17-core:$bucket4jVersion")

    // Wirespec runtime
    implementation("community.flock.wirespec.integration:spring-jvm:$wirespecVersion")
    // Wirespec's Spring integration uses Jackson 3; Spring Boot ships Jackson 3
    // databind but not its Kotlin module, which WirespecJackson3Configuration requires.
    implementation("tools.jackson.module:jackson-module-kotlin")

    // Bunq SDK (OAuth code exchange and the signed API client), published on JitPack
    val bunqSdkVersion = project.property("bunqSdkVersion") as String
    implementation("com.github.flock-community.bunq-sdk:kotlin:$bunqSdkVersion")

    // Testing — Kotest
    val kotestVersion = project.property("kotestVersion") as String
    testImplementation("io.kotest:kotest-runner-junit5:$kotestVersion")
    testImplementation("io.kotest:kotest-assertions-core:$kotestVersion")
    // The OTLP registry and payload types, to read what the metrics push sends (OtlpMetricsExportIT).
    testImplementation("io.micrometer:micrometer-registry-otlp")
    val opentelemetryProtoVersion = project.property("opentelemetryProtoVersion") as String
    testImplementation("io.opentelemetry.proto:opentelemetry-proto:$opentelemetryProtoVersion")
    testImplementation("io.kotest:kotest-extensions-spring:$kotestVersion")

    // Testing — Spring + Testcontainers
    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation(platform("org.testcontainers:testcontainers-bom:$testcontainersVersion"))
    testImplementation("org.testcontainers:testcontainers-postgresql")
    testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
    testImplementation("org.springframework.security:spring-security-test")

    // Hexagonal-architecture rulesets for detekt (ADR-0018)
    detektPlugins("community.flock:hexagonal-detekt-rules:$flockDetektVersion")
}

// detekt analyses sources with its OWN embedded Kotlin compiler and refuses to start on any
// other version. io.spring.dependency-management force-aligns every kotlin-* artifact — including
// the ones on detekt's isolated `detekt` configuration — to the project's Kotlin, so without this
// the task dies with "detekt was compiled with Kotlin <x> but is currently running with <y>".
// getSupportedKotlinVersion() is the engine's own answer, so this stays correct across upgrades.
configurations.matching { it.name == "detekt" }.all {
    resolutionStrategy.eachDependency {
        if (requested.group == "org.jetbrains.kotlin") {
            useVersion(dev.detekt.gradle.plugin.getSupportedKotlinVersion())
        }
    }
}

java {
    toolchain {
        val javaVersion = project.property("javaVersion") as String
        languageVersion = JavaLanguageVersion.of(javaVersion)
    }
}
kotlin {
    compilerOptions {
        freeCompilerArgs.addAll("-Xjsr305=strict")
    }
}

tasks.withType<Test> {
    useJUnitPlatform()
    maxHeapSize = "1g"
    // Each fork starts its own Testcontainers Postgres (TeamBalanceIT's companion object) and its own
    // Spring context cache, so forks share no state. Half the cores: the forks' JVMs and their Postgres
    // containers share them, and on a 4-vCPU CI runner 2 forks measured faster than 3 or 4.
    maxParallelForks = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(1, 4)
}

// Spring AOT bean-definition generation must see the SAME bean set that prod runs with, because
// AOT freezes the profile-conditional bean graph at build time. Prod activates the @Profile("prod")
// `ScalewayTemEmailAdapter` (and drops the dev/test ConsoleEmailAdapter); without the prod profile
// active here, that bean definition would simply not be generated and prod boot would have no
// EmailGateway. So we run `processAot` under `spring.profiles.active=prod`.
//
// This is safe without prod secrets or a live DB: AOT runs `refreshForAotProcessing`, which only
// prepares/inspects bean *definitions* and evaluates auto-config conditions. It does NOT instantiate
// singletons, so it never resolves the @Value secrets (INVITATION_TOKEN_SALT, SCALEWAY_TEM_*),
// builds the RestClient, opens Hikari, or runs Flyway. `processAot` is a JavaExec task, so the
// profile is passed as an ordinary system property.
tasks.named<ProcessAot>("processAot") {
    systemProperty("spring.profiles.active", "prod")
}

// The ITs run without spring.aot.enabled, so the AOT code the plugin generates for every test context
// would only be compiled and never used. Generating it boots each test context once more (~45 s in CI).
tasks.named("processTestAot") { enabled = false }

// Applying the AOT plugin puts the `aot` source-set output on the main runtime classpath, which
// drags `processAot` (a prod-profile run) into `bootRun`'s task graph — so every local `make api`
// would pay AOT processing even though bootRun launches the plain (non-AOT) main classes under the
// dev profile. AOT is purely a packaging concern for us (bootJar → prod container), so strip the
// AOT output from the dev-run classpath to keep the inner loop fast and unmistakably non-AOT.
tasks.named<BootRun>("bootRun") {
    // Rebuild the run classpath from just the plain main output + resolved runtime dependencies.
    // (main.runtimeClasspath carries a task dependency on `processAot`, and FileCollection.minus
    // would keep that `builtBy` edge — so we reconstruct instead of subtract.)
    classpath = files(
        sourceSets.main.get().output,
        sourceSets["devSupport"].output,
        configurations.named("runtimeClasspath"),
    )
}

detekt {
    buildUponDefaultConfig = true
    config.setFrom(files("$projectDir/detekt.yml"))
    source.setFrom(
        "src/main/java",
        "src/main/kotlin",
        "src/devSupport/kotlin",
        "src/test/java",
        "src/test/kotlin",
        "src/jooqCodegen/kotlin",
    )
}

// Wirespec code generation
tasks.register<CompileWirespecTask>("wirespec-kotlin") {
    description = "Compile Wirespec to Kotlin"
    group = "wirespec"
    input = layout.projectDirectory.dir("src/main/wirespec")
    output = layout.buildDirectory.dir("generated/wirespec/kotlin")
    packageName.set("com.github.zzave.teambalance.api.interfaces.generated")
    languages.set(listOf(Language.Kotlin))
    extensionClasses.set(listOf(SpringMappingAnnotationsExtension::class.java))
    shared.set(false)
    strict.set(true)
}

tasks.register<CompileWirespecTask>("wirespec-typescript") {
    description = "Compile Wirespec to TypeScript"
    group = "wirespec"
    input = layout.projectDirectory.dir("src/main/wirespec")
    output = rootProject.layout.projectDirectory.dir("app/src/shared/api/generated")
    languages.set(listOf(Language.TypeScript))
    shared.set(true)
    strict.set(true)
}

val jooqGeneratedSources = layout.buildDirectory.dir("generated-src/jooq")
val migrationsDirectory = layout.projectDirectory.dir("src/main/resources/db")

sourceSets {
    create("jooqCodegen")
    // Dev/e2e-only beans (token endpoint, e2e seed and clock, fake Bunq approval page). On the bootRun and
    // test classpaths; never in bootJar, so the prod and demo images do not contain these classes at all.
    create("devSupport") {
        compileClasspath += main.get().output
        runtimeClasspath += main.get().output
    }
    main {
        kotlin {
            srcDir(layout.buildDirectory.dir("generated/wirespec/kotlin"))
        }
        java {
            srcDir(jooqGeneratedSources)
        }
    }
}

tasks.named("compileKotlin") {
    dependsOn("wirespec-kotlin", "jooqCodegen")
}

tasks.named("compileJava") {
    dependsOn("jooqCodegen")
}

// Regenerate the TypeScript client as part of the build so the frontend (app/) always
// compiles against the current contract — the generated sources are gitignored and not
// committed, so CI must produce them before `npm run build`.
tasks.named("build") {
    dependsOn("wirespec-typescript")
}

// jOOQ code generation at build time. The Flyway migrations are applied to an empty Postgres and read
// back. That Postgres is the one named by JOOQ_CODEGEN_JDBC_URL (+ _USER, _PASSWORD) when set (the
// Docker build stage has no Docker socket), otherwise a throwaway Testcontainers container.
val jooqCodegenImplementation = configurations.getByName("jooqCodegenImplementation")
val jooqCodegenRuntimeOnly = configurations.getByName("jooqCodegenRuntimeOnly")

dependencies {
    jooqCodegenImplementation(kotlin("stdlib"))
    jooqCodegenImplementation("org.jooq:jooq-codegen")
    jooqCodegenImplementation("org.flywaydb:flyway-core")
    jooqCodegenImplementation("org.flywaydb:flyway-database-postgresql")
    jooqCodegenImplementation(platform("org.testcontainers:testcontainers-bom:$testcontainersVersion"))
    jooqCodegenImplementation("org.testcontainers:testcontainers-postgresql")
    jooqCodegenRuntimeOnly("org.postgresql:postgresql")
}

tasks.register<JavaExec>("jooqCodegen") {
    description = "Generate the jOOQ classes from the Flyway migrations"
    group = "build"
    classpath = sourceSets["jooqCodegen"].runtimeClasspath
    mainClass = "com.github.zzave.teambalance.api.codegen.JooqCodegenKt"
    // Absolute paths go through an argument provider, which is not part of the build cache key.
    val migrationsPath = migrationsDirectory.asFile.absolutePath
    val outputPath = jooqGeneratedSources.get().asFile.absolutePath
    argumentProviders.add(CommandLineArgumentProvider { listOf(migrationsPath, outputPath) })
    listOf("JOOQ_CODEGEN_JDBC_URL", "JOOQ_CODEGEN_JDBC_USER", "JOOQ_CODEGEN_JDBC_PASSWORD").forEach { name ->
        providers.environmentVariable(name).orNull?.let { environment(name, it) }
    }
    inputs.dir(migrationsDirectory.dir("migration"))
        .withPathSensitivity(PathSensitivity.RELATIVE)
        .withPropertyName("platformMigrations")
    inputs.dir(migrationsDirectory.dir("tenant-migration"))
        .withPathSensitivity(PathSensitivity.RELATIVE)
        .withPropertyName("tenantMigrations")
    outputs.dir(jooqGeneratedSources)
    outputs.cacheIf { true }
}

// devSupport compiles against everything main does and is a separate Kotlin module, so it may use main's internals.
configurations["devSupportImplementation"].extendsFrom(configurations.implementation.get())
configurations["devSupportRuntimeOnly"].extendsFrom(configurations.runtimeOnly.get())
kotlin.target.compilations.named("devSupport") { associateWith(kotlin.target.compilations.getByName("main")) }
dependencies { testImplementation(sourceSets["devSupport"].output) }

// Proves the devSupport classes stay out of the prod jar: fails the build if bootJar packages any of them.
val verifyBootJarHasNoDevSupport by tasks.registering {
    description = "Fails if a devSupport class is packaged in bootJar"
    group = "verification"
    val jar = tasks.named<BootJar>("bootJar").flatMap { it.archiveFile }
    val devClassDirs = sourceSets["devSupport"].output.classesDirs
    inputs.file(jar)
    inputs.files(devClassDirs)
    doLast {
        val devClasses = devClassDirs.files.flatMap { dir ->
            dir.walk().filter { it.extension == "class" }
                .map { "BOOT-INF/classes/" + it.relativeTo(dir).invariantSeparatorsPath }.toList()
        }.toSet()
        check(devClasses.isNotEmpty()) { "No devSupport classes were compiled, so this check proves nothing" }
        val leaked = ZipFile(jar.get().asFile).use { zip -> zip.entries().asSequence().map { it.name }.filter { it in devClasses }.toList() }
        check(leaked.isEmpty()) { "bootJar contains devSupport classes: $leaked" }
    }
}
tasks.named("bootJar") { finalizedBy(verifyBootJarHasNoDevSupport) }
tasks.named("check") { dependsOn(verifyBootJarHasNoDevSupport) }

buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        classpath("com.android.tools.build:gradle:9.3.1")
        classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:2.2.10")
    }
}

allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

// Align the app and Tauri's Android libraries on the security-patched Jackson modules.
subprojects {
    listOf("com.android.application", "com.android.library").forEach { pluginId ->
        plugins.withId(pluginId) {
            dependencies.add("implementation", dependencies.enforcedPlatform("com.fasterxml.jackson:jackson-bom:2.18.11"))
        }
    }
}

tasks.register("clean").configure {
    delete("build")
}

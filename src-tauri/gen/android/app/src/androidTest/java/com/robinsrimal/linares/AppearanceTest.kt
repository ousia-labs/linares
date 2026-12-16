package com.robinsrimal.linares

import android.app.UiModeManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.Animatable
import android.os.Build
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.core.graphics.drawable.toBitmap
import androidx.core.view.WindowInsetsControllerCompat
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

@RunWith(AndroidJUnit4::class)
class AppearanceTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()

    private fun shell(command: String): String = ParcelFileDescriptor.AutoCloseInputStream(
        instrumentation.uiAutomation.executeShellCommand(command)
    ).bufferedReader().use { it.readText().trim() }

    private fun findWebView(view: View): WebView? {
        if (view is WebView) return view
        if (view is ViewGroup) for (index in 0 until view.childCount) findWebView(view.getChildAt(index))?.let { return it }
        return null
    }

    private fun evaluate(web: WebView, script: String): String {
        val result = LinkedBlockingQueue<String>()
        instrumentation.runOnMainSync { web.evaluateJavascript(script) { result.put(it) } }
        return requireNotNull(result.poll(15, TimeUnit.SECONDS)) { "WebView callback timed out" }
    }

    private fun waitFor(web: WebView, expression: String) {
        val deadline = SystemClock.elapsedRealtime() + 30000
        while (SystemClock.elapsedRealtime() < deadline) {
            if (evaluate(web, "Boolean($expression)") == "true") return
            SystemClock.sleep(100)
        }
        error("Appearance did not settle: $expression")
    }

    @Test fun followsSystemAfterOldOverrideAndWhileOpen() {
        val original = shell("cmd uimode night").substringAfter(": ")
        shell("cmd uimode night no")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            instrumentation.runOnMainSync {
                instrumentation.targetContext.getSystemService(UiModeManager::class.java)
                    .setApplicationNightMode(UiModeManager.MODE_NIGHT_YES)
            }
        }
        // Keep Tauri alive for the result: run with -e waitForActivitiesToComplete false.
        lateinit var web: WebView
        var savedAppearance: String? = null
        try {
            val scenario = ActivityScenario.launch(MainActivity::class.java)
            scenario.onActivity { web = requireNotNull(findWebView(it.window.decorView)) }
            for (dark in listOf(false, true, false)) {
                shell("cmd uimode night ${if (dark) "yes" else "no"}")
                val mode = if (dark) "dark" else "light"
                waitFor(web, "window.__LINARES_PLATFORM__ === 'android' && document.documentElement.dataset.appearance === '$mode' && !document.querySelector('.ios-app[inert]')")
                assertEquals(if (dark) "\"rgb(37, 36, 34)\"" else "\"rgb(247, 246, 240)\"",
                    evaluate(web, "getComputedStyle(document.querySelector('.ios-app')).backgroundColor"))
                assertEquals("0", evaluate(web, "document.querySelectorAll('.launch-splash, .motes').length"))
                scenario.onActivity { activity ->
                    assertFalse(web.settings.supportZoom())
                    assertEquals(dark, activity.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES)
                    assertEquals(if (dark) Color.rgb(37, 36, 34) else Color.rgb(247, 246, 240), activity.getColor(R.color.launch_canvas))
                    val logo = requireNotNull(activity.getDrawable(R.drawable.launch_logo))
                    assertFalse(logo is Animatable)
                    assertEquals(288f, logo.intrinsicWidth / activity.resources.displayMetrics.density, 1f)
                    val pixels = logo.toBitmap(288, 288)
                    val ink = if (dark) Color.rgb(255, 253, 246) else Color.rgb(35, 35, 32)
                    val accent = if (dark) Color.rgb(107, 200, 220) else Color.rgb(4, 124, 148)
                    assertEquals(ink, pixels.getPixel(122, 122))
                    assertEquals(ink, pixels.getPixel(166, 166))
                    assertEquals(accent, pixels.getPixel(122, 166))
                    assertEquals(Color.TRANSPARENT, pixels.getPixel(166, 122))
                    assertEquals(Color.TRANSPARENT, pixels.getPixel(144, 144))
                    val bars = WindowInsetsControllerCompat(activity.window, activity.window.decorView)
                    assertEquals(!dark, bars.isAppearanceLightStatusBars)
                    assertEquals(!dark, bars.isAppearanceLightNavigationBars)
                }
            }
            savedAppearance = evaluate(web, "localStorage.getItem('linares.appearance')")
            evaluate(web, "localStorage.setItem('linares.appearance', 'dark'); window.beforeAppearanceReload = true")
            instrumentation.runOnMainSync { web.reload() }
            waitFor(web, "!window.beforeAppearanceReload && document.documentElement.dataset.appearance === 'light' && !document.querySelector('.ios-app[inert]')")
            evaluate(web, "document.querySelector('button[aria-label=\"Settings\"]').click()")
            waitFor(web, "document.querySelector('.settings-dialog')")
            assertEquals("0", evaluate(web, "document.querySelectorAll('input[name=appearance]').length"))
            assertEquals("2", evaluate(web, "document.querySelectorAll('input[name=board-colour]').length"))
            evaluate(web, "window.appearanceCallDone = false; window.__TAURI_INTERNALS__.invoke('set_appearance', {dark: true}).then(() => window.appearanceCallDone = true)")
            waitFor(web, "window.appearanceCallDone")
            assertEquals("\"light\"", evaluate(web, "document.documentElement.dataset.appearance"))
        } finally {
            shell("cmd uimode night $original")
            savedAppearance?.let { saved ->
                evaluate(web, "const saved = $saved; saved === null ? localStorage.removeItem('linares.appearance') : localStorage.setItem('linares.appearance', saved)")
            }
        }
    }
}

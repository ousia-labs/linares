package com.robinsrimal.linares

import android.os.SystemClock
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.json.JSONTokener
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

@RunWith(AndroidJUnit4::class)
class EngineBridgeTest {
    private fun findWebView(view: View): WebView? {
        if (view is WebView) return view
        if (view is ViewGroup) for (index in 0 until view.childCount) {
            findWebView(view.getChildAt(index))?.let { return it }
        }
        return null
    }

    private fun evaluate(webview: WebView, script: String): String {
        val result = LinkedBlockingQueue<String>()
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            webview.evaluateJavascript(script) { result.put(it) }
        }
        return requireNotNull(result.poll(10, TimeUnit.SECONDS)) { "WebView callback timed out" }
    }

    private fun waitFor(webview: WebView, expression: String): String {
        val deadline = SystemClock.elapsedRealtime() + 30000
        while (SystemClock.elapsedRealtime() < deadline) {
            val result = evaluate(webview, expression)
            if (result != "null" && result != "false") return result
            SystemClock.sleep(100)
        }
        error("JavaScript promise timed out")
    }

    @Test fun realRustBridgeProvidesHintsVariationsAndCancellationWithoutAnAccount() {
        // Leave Tauri's activity open so teardown cannot kill the instrumentation result.
        ActivityScenario.launch(MainActivity::class.java).let { scenario ->
            lateinit var webview: WebView
            scenario.onActivity { webview = requireNotNull(findWebView(it.window.decorView)) }
            waitFor(webview, "Boolean(window.__TAURI_INTERNALS__ && window.__TAURI_INTERNALS__.invoke)")
            evaluate(webview, """
                window.__engineBoot = null;
                window.__TAURI_INTERNALS__.invoke('bootstrap').then(
                  boot => window.__engineBoot = boot,
                  error => window.__engineBoot = {error:String(error)});
            """.trimIndent())
            val boot = JSONObject(JSONTokener(waitFor(webview, "window.__engineBoot && JSON.stringify(window.__engineBoot)")).nextValue() as String)
            assertFalse(boot.toString(), boot.has("error"))
            val directory = InstrumentationRegistry.getInstrumentation().targetContext.noBackupFilesDir
            val network = requireNotNull(directory.listFiles()?.singleOrNull { it.extension == "nnue" })
            val held = File(directory, "${network.name}.test-backup")
            check(!held.exists() && network.renameTo(held))
            try {
                evaluate(webview, """
                    window.__engineRefresh = null;
                    Promise.all([window.__TAURI_INTERNALS__.invoke('bootstrap'), window.__TAURI_INTERNALS__.invoke('bootstrap')]).then(
                      () => window.__engineRefresh = 'ok',
                      error => window.__engineRefresh = String(error));
                """.trimIndent())
                assertEquals("\"ok\"", waitFor(webview, "window.__engineRefresh"))
                assertFalse("Library refresh must not prepare the network again", network.exists())
            } finally {
                android.system.Os.rename(held.path, network.path)
            }
            evaluate(webview, """
                window.__engineTest = null;
                (async () => {
                  const invoke = window.__TAURI_INTERNALS__.invoke;
                  const boot = await invoke('bootstrap');
                  const base = {fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',moves:[],searchMoves:[],timeMs:700,multiPv:1};
                  const hint = await invoke('analyze_position', {request:base,requestId:crypto.randomUUID()});
                  const variation = await invoke('analyze_position', {request:{...base,searchMoves:['e2e4','d2d4'],multiPv:2},requestId:crypto.randomUUID()});
                  const id = crypto.randomUUID();
                  const cancelled = invoke('analyze_position', {request:{...base,timeMs:30000},requestId:id}).then(() => 'not cancelled', error => String(error));
                  await new Promise(resolve => setTimeout(resolve,150));
                  await invoke('cancel_analysis', {requestId:id});
                  const cancellation = await cancelled;
                  const privateStorage = await invoke('plugin:android-services|credentials',{operation:'load'}).then(() => 'exposed', error => String(error));
                  window.__engineTest = {platform:boot.platform,available:boot.analysisAvailable,authError:boot.authError,hint,variation,cancellation,privateStorage};
                })().catch(error => {window.__engineTest = {error:String(error)};});
            """.trimIndent())
            val encoded = waitFor(webview, "window.__engineTest === null ? null : JSON.stringify(window.__engineTest)")
            val result = JSONObject(JSONTokener(encoded).nextValue() as String)
            assertFalse(result.toString(), result.has("error"))
            assertEquals("android", result.getString("platform"))
            assertTrue(result.getBoolean("available"))
            assertTrue(result.toString(), result.isNull("authError"))
            val hint = result.getJSONObject("hint")
            assertTrue(hint.getString("bestMove").matches(Regex("[a-h][1-8][a-h][1-8][qrbn]?")))
            assertTrue(hint.getJSONArray("lines").length() > 0)
            val variation = result.getJSONObject("variation")
            assertTrue(variation.getString("bestMove") in listOf("e2e4", "d2d4"))
            assertEquals(2, variation.getJSONArray("lines").length())
            assertEquals("Analysis cancelled.", result.getString("cancellation"))
            val denial = result.getString("privateStorage")
            assertTrue(denial, denial == "native_only" || denial == "android-services.credentials not allowed. Plugin not found")
        }
    }
}

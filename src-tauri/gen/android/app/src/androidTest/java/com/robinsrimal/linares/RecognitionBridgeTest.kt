package com.robinsrimal.linares

import android.os.SystemClock
import android.util.Base64
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

@RunWith(AndroidJUnit4::class)
class RecognitionBridgeTest {
    private fun findWebView(view: View): WebView? {
        if (view is WebView) return view
        if (view is ViewGroup) for (index in 0 until view.childCount) findWebView(view.getChildAt(index))?.let { return it }
        return null
    }

    private fun evaluate(webview: WebView, script: String): String {
        val result = LinkedBlockingQueue<String>()
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            webview.evaluateJavascript(script) { result.put(it) }
        }
        return requireNotNull(result.poll(15, TimeUnit.SECONDS)) { "WebView callback timed out" }
    }

    private fun waitFor(webview: WebView, expression: String): String {
        val deadline = SystemClock.elapsedRealtime() + 120000
        while (SystemClock.elapsedRealtime() < deadline) {
            val result = evaluate(webview, expression)
            if (result != "null" && result != "false") return result
            SystemClock.sleep(100)
        }
        error("Recognition timed out")
    }

    @Test fun bundledModelRecognizesRealPhotosThroughRustWithoutAnAccount() {
        val assets = InstrumentationRegistry.getInstrumentation().context.assets
        val samples = JSONArray(assets.open("recognition/samples.json").bufferedReader().use { it.readText() })
        // Run separately: closing a Tauri activity terminates the native instrumentation process.
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            lateinit var webview: WebView
            scenario.onActivity { webview = requireNotNull(findWebView(it.window.decorView)) }
            waitFor(webview, "Boolean(window.__TAURI_INTERNALS__ && window.__TAURI_INTERNALS__.invoke)")
            for (index in 0 until samples.length()) {
                val sample = samples.getJSONObject(index)
                val encoded = assets.open("recognition/" + sample.getString("image")).use { Base64.encodeToString(it.readBytes(), Base64.NO_WRAP) }
                evaluate(webview, """
                    (() => {
                    window.__photoTest = null;
                    window.__photoTicks = 0;
                    const ticker = setInterval(() => window.__photoTicks++, 20);
                    window.__TAURI_INTERNALS__.invoke('recognize_position', {image:${JSONObject.quote(encoded)}})
                      .then(result => {window.__photoTest = {result,ticks:window.__photoTicks};})
                      .catch(error => {window.__photoTest = {error:String(error)};})
                      .finally(() => clearInterval(ticker));
                    })();
                """.trimIndent())
                val response = JSONObject(JSONTokener(waitFor(webview, "window.__photoTest === null ? null : JSON.stringify(window.__photoTest)")).nextValue() as String)
                assertFalse(response.toString(), response.has("error"))
                val result = response.getJSONObject("result")
                assertEquals(sample.getString("placement"), result.getString("placement"))
                assertEquals(64, result.getJSONArray("squares").length())
                assertEquals(64, result.getJSONArray("scores").length())
                assertTrue("WebView must remain responsive during native recognition", response.getInt("ticks") > 0)
                Log.i("LinaresRecognitionTest", "${sample.getString("image")}: ${result.getLong("timeMs")} ms")
            }
            evaluate(webview, """
                window.__photoTest = null;
                window.__TAURI_INTERNALS__.invoke('recognize_position',{image:'not an image'})
                  .then(() => {window.__photoTest = {accepted:true};})
                  .catch(error => {window.__photoTest = {error:String(error)};});
            """.trimIndent())
            val invalid = JSONObject(JSONTokener(waitFor(webview, "window.__photoTest === null ? null : JSON.stringify(window.__photoTest)")).nextValue() as String)
            assertTrue(invalid.toString(), invalid.has("error"))
        }
    }
}

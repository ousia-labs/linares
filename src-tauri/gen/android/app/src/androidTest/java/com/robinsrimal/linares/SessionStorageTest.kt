package com.robinsrimal.linares

import android.app.Activity
import androidx.appcompat.app.AppCompatActivity
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.tauri.plugin.Invoke
import com.fasterxml.jackson.databind.ObjectMapper
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import java.security.KeyStore
import java.util.UUID
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

@RunWith(AndroidJUnit4::class)
class SessionStorageTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val namespace = "test-${UUID.randomUUID()}"
    private val vault = SessionVault(context, namespace)
    private val value = """{"refresh_token":"synthetic-refresh","subject":"synthetic-player"}"""

    private fun plugin(store: SessionVault = vault): AndroidServicesPlugin {
        lateinit var plugin: AndroidServicesPlugin
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            val activity = object : Activity() { init { attachBaseContext(this@SessionStorageTest.context) } }
            plugin = AndroidServicesPlugin(activity, store)
        }
        return plugin
    }

    @After fun cleanUp() {
        // Only remove this test's isolated record/key, never an actual sign-in.
        if (vault.record.temporary.isDirectory) vault.record.temporary.delete()
        vault.delete()
    }

    private fun call(plugin: AndroidServicesPlugin, operation: String, value: String? = null): JSONObject {
        val replies = LinkedBlockingQueue<String>()
        val request = JSONObject().put("operation", operation).put("value", value ?: JSONObject.NULL)
        plugin.credentials(Invoke(1, "credentials", 0, 1, { callback, payload ->
            assertEquals(0L, callback)
            replies.put(payload)
        }, request.toString(), ObjectMapper()))
        return JSONObject(requireNotNull(replies.poll(10, TimeUnit.SECONDS)))
    }

    @Test fun bridgeEncryptsRestoresAndDeletesWithoutExportingKey() {
        val plugin = plugin()
        assertTrue(call(plugin, "load").isNull("value"))
        assertEquals("ok", call(plugin, "save", value).getString("status"))
        val first = vault.record.file.readBytes()
        assertFalse(first.toString(Charsets.UTF_8).contains("synthetic-refresh"))
        val key = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.getKey(vault.alias, null)
        assertNull(key.encoded)
        assertEquals(context.noBackupFilesDir.canonicalPath, vault.record.file.parentFile!!.canonicalPath)
        val reopened = plugin(SessionVault(context, namespace))
        assertEquals(value, call(reopened, "load").getString("value"))
        assertEquals("ok", call(reopened, "save", value).getString("status"))
        assertFalse(first.contentEquals(vault.record.file.readBytes()))
        assertEquals("ok", call(reopened, "delete").getString("status"))
        assertTrue(call(plugin, "load").isNull("value"))
        assertFalse(KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.containsAlias(vault.alias))
    }

    @Test fun foregroundGateTracksResumeAndPauseWithoutAccessingCredentials() {
        val plugin = plugin()
        fun foreground(): Boolean {
            val replies = LinkedBlockingQueue<String>()
            plugin.isForeground(Invoke(1, "isForeground", 0, 1, { callback, payload ->
                assertEquals(0L, callback)
                replies.put(payload)
            }, "{}", ObjectMapper()))
            return JSONObject(requireNotNull(replies.poll(5, TimeUnit.SECONDS))).getBoolean("foreground")
        }
        assertFalse(foreground())
        InstrumentationRegistry.getInstrumentation().runOnMainSync { plugin.onResume(AppCompatActivity()) }
        assertTrue(foreground())
        InstrumentationRegistry.getInstrumentation().runOnMainSync { plugin.onPause(AppCompatActivity()) }
        assertFalse(foreground())
        InstrumentationRegistry.getInstrumentation().runOnMainSync { plugin.onResume(AppCompatActivity()) }
        assertTrue(foreground())
        assertNull(vault.load())
    }

    @Test fun tamperingMissingKeysAndOversizedRecordsFailClosed() {
        val plugin = plugin()
        for (damage in 0..3) {
            assertEquals("ok", call(plugin, "save", value).getString("status"))
            when (damage) {
                0 -> KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.deleteEntry(vault.alias)
                1 -> vault.record.file.writeBytes(vault.record.file.readBytes().also {
                    it[it.lastIndex] = (it.last().toInt() xor 1).toByte()
                })
                2 -> vault.record.file.writeBytes(byteArrayOf(99, 0))
                3 -> vault.record.file.writeBytes(ByteArray(SessionRecord.MAX_BYTES + 1))
            }
            val failure = call(plugin, "load")
            assertEquals("expired", failure.getString("status"))
            assertEquals(1, failure.length())
            assertFalse(vault.record.file.exists())
            assertTrue(call(plugin, "load").isNull("value"))
        }
        assertEquals("ok", call(plugin, "save", value).getString("status"))
        assertEquals(value, vault.load())
    }

    @Test fun interruptedAndFailedWritesPreserveTheCommittedSession() {
        vault.save(value)
        vault.record.temporary.writeBytes(byteArrayOf(1, 2, 3))
        assertEquals(value, SessionVault(context, namespace).load())
        vault.save(value)
        assertFalse(vault.record.temporary.exists())
        assertTrue(vault.record.temporary.mkdir())
        val plugin = plugin()
        val failure = call(plugin, "save", "replacement")
        assertEquals("unavailable", failure.getString("status"))
        assertEquals(1, failure.length())
        assertEquals(value, vault.load())
        assertEquals("unavailable", call(plugin, "delete").getString("status"))
        assertTrue(vault.record.temporary.delete())
        assertEquals("ok", call(plugin, "save", value).getString("status"))
    }
}

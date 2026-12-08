package com.robinsrimal.linares

import android.app.Activity
import android.os.Build
import androidx.appcompat.app.AppCompatActivity
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.util.concurrent.Executors

@TauriPlugin
class AndroidServicesPlugin internal constructor(activity: Activity, private val vault: SessionVault) : Plugin(activity) {
    constructor(activity: Activity) : this(activity, SessionVault(activity.applicationContext))
    private val context = activity.applicationContext
    private val host = activity
    private val worker = Executors.newSingleThreadExecutor()
    @Volatile private var foreground = false

    override fun onResume(activity: AppCompatActivity) { foreground = true }
    override fun onPause(activity: AppCompatActivity) { foreground = false }

    @Command
    fun isForeground(invoke: Invoke) {
        invoke.resolve(JSObject().put("foreground", foreground))
    }

    @Command
    fun credentials(invoke: Invoke) {
        worker.execute {
            val reply = JSObject()
            try {
                val args = invoke.getArgs()
                when (args.getString("operation")) {
                    "load" -> reply.put("value", vault.load() ?: org.json.JSONObject.NULL)
                    "save" -> vault.save(args.getString("value"))
                    "delete" -> vault.delete()
                    else -> throw IllegalArgumentException()
                }
                reply.put("status", "ok")
            } catch (_: UnusableSession) { reply.put("status", "expired")
            } catch (_: Exception) { reply.put("status", "unavailable") }
            invoke.resolve(reply)
        }
    }

    @Command
    fun finishLaunch(invoke: Invoke) {
        host.runOnUiThread {
            (host as MainActivity).finishLaunch()
            invoke.resolve()
        }
    }

    @Command
    fun prepareEngine(invoke: Invoke) {
        worker.execute {
            try {
                val (engine, network) = EngineFiles.prepare(context)
                invoke.resolve(JSObject().apply {
                    put("path", engine.path)
                    put("network", network.path)
                    put("nativeSplash", Build.VERSION.SDK_INT >= Build.VERSION_CODES.S)
                })
            } catch (_: Exception) { invoke.reject("Bundled engine could not be prepared.") }
        }
    }
}

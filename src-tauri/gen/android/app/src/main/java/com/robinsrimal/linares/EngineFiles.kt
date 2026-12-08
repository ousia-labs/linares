package com.robinsrimal.linares

import android.content.Context
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest

internal object EngineFiles {
    private const val NAME = "arasanv8-20261005.nnue"
    private const val HASH = "1f98bc6c1ac615646d66d409e138225c56765ad0c1065f1ce20a22a56c631927"
    fun prepare(context: Context): Pair<File, File> {
        val engine = File(context.applicationInfo.nativeLibraryDir, "libarasan.so")
        check(engine.isFile && engine.canExecute()) { "Bundled engine unavailable" }
        val network = File(context.noBackupFilesDir, NAME)
        fun valid(file: File): Boolean {
            if (!file.isFile || file.length() != 25024576L) return false
            val digest = MessageDigest.getInstance("SHA-256")
            file.inputStream().use { input ->
                val buffer = ByteArray(65536)
                while (true) { val count = input.read(buffer); if (count < 0) break; digest.update(buffer, 0, count) }
            }
            return digest.digest().joinToString("") { "%02x".format(it) } == HASH
        }
        if (!valid(network)) {
            val staging = File(context.noBackupFilesDir, "$NAME.pending")
            context.assets.open("arasan/$NAME").use { input ->
                FileOutputStream(staging).use { output -> input.copyTo(output); output.fd.sync() }
            }
            check(valid(staging)) { "Invalid bundled engine network" }
            android.system.Os.rename(staging.path, network.path)
        }
        return Pair(engine, network)
    }
}

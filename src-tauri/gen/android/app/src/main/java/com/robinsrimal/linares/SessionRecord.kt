package com.robinsrimal.linares

import android.system.ErrnoException
import android.system.Os
import android.system.OsConstants
import java.io.File
import java.io.ByteArrayOutputStream
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.io.IOException

// Adapted from 64x64: report write/delete durability failures rather than silently losing a session.
internal class SessionRecord(private val directory: File, name: String) {
    val file = File(directory, "$name.session")
    val temporary = File(directory, "$name.pending")

    fun read(): ByteArray? {
        ensureDirectory()
        return try {
            file.inputStream().use { input ->
                val bytes = ByteArrayOutputStream()
                val buffer = ByteArray(4096)
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    if (bytes.size() + count > MAX_BYTES) throw UnusableSession()
                    bytes.write(buffer, 0, count)
                }
                bytes.toByteArray()
            }
        } catch (error: FileNotFoundException) {
            try {
                Os.stat(file.path)
                throw error
            } catch (statError: ErrnoException) {
                if (statError.errno == OsConstants.ENOENT) null else throw error
            }
        }
    }

    fun write(bytes: ByteArray) {
        require(bytes.size <= MAX_BYTES)
        ensureDirectory()
        FileOutputStream(temporary).use { it.write(bytes); it.fd.sync() }
        Os.rename(temporary.path, file.path)
        syncDirectory()
    }

    fun delete() {
        ensureDirectory()
        for (entry in listOf(file, temporary)) {
            if (entry.isDirectory) throw IOException("storage_unavailable")
            try { Os.remove(entry.path) } catch (error: ErrnoException) {
                if (error.errno != OsConstants.ENOENT) throw error
            }
        }
        syncDirectory()
    }

    private fun ensureDirectory() {
        if (!directory.isDirectory && !directory.mkdirs()) throw IOException("storage_unavailable")
    }

    private fun syncDirectory() {
        val fd = Os.open(directory.path, OsConstants.O_RDONLY, 0)
        try { Os.fsync(fd) } finally { Os.close(fd) }
    }

    companion object { const val MAX_BYTES = 64 * 1024 }
}

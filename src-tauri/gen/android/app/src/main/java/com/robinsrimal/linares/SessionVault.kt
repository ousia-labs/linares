package com.robinsrimal.linares

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import java.security.KeyStore
import java.security.UnrecoverableKeyException
import javax.crypto.BadPaddingException
import javax.crypto.Cipher
import javax.crypto.IllegalBlockSizeException
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal class UnusableSession : Exception()

// Adapted from 64x64. One worker serializes all access; no credentials enter JavaScript.
internal class SessionVault(context: Context, namespace: String = "chatgpt") {
    init { require(namespace.matches(Regex("[a-zA-Z0-9-]{1,80}"))) }
    val alias = "${context.packageName}.session.$namespace"
    val record = SessionRecord(context.noBackupFilesDir, "auth-$namespace")
    private val aad = "$alias:v1".toByteArray(Charsets.UTF_8)

    fun load(): String? = try {
        val bytes = record.read()
        if (bytes == null) null else {
            if (bytes.size < 29 || bytes[0] != 1.toByte()) throw UnusableSession()
            val key = keyStore().getKey(alias, null) as? SecretKey ?: throw UnusableSession()
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, bytes.copyOfRange(1, 13)))
            cipher.updateAAD(aad)
            cipher.doFinal(bytes, 13, bytes.size - 13).toString(Charsets.UTF_8)
        }
    } catch (error: Exception) {
        when (error) {
            is UnusableSession, is KeyPermanentlyInvalidatedException, is UnrecoverableKeyException,
            is BadPaddingException, is IllegalBlockSizeException -> { delete(); throw UnusableSession() }
            else -> throw error
        }
    }

    fun save(value: String) {
        val plain = value.toByteArray(Charsets.UTF_8)
        require(plain.isNotEmpty() && plain.size <= SessionRecord.MAX_BYTES - 29)
        val key = (keyStore().getKey(alias, null) as? SecretKey) ?: KeyGenerator
            .getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
            .apply {
                init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setRandomizedEncryptionRequired(true).build())
            }.generateKey()
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key)
        check(cipher.iv.size == 12)
        cipher.updateAAD(aad)
        record.write(byteArrayOf(1) + cipher.iv + cipher.doFinal(plain))
    }

    fun delete() { record.delete(); keyStore().deleteEntry(alias) }
    private fun keyStore() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
}

package com.robinsrimal.linares

import com.fasterxml.jackson.core.JsonFactory
import com.fasterxml.jackson.core.JsonParseException
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.DataInput
import java.io.DataInputStream

class JacksonSecurityTest {
    @Test fun malformedDataInputTokensHaveBoundedErrorMessages() {
        // CVE-2026-89425: malformed input must not be copied wholesale into an exception.
        val input = DataInputStream(ByteArrayInputStream(("a".repeat(20_000) + " ").toByteArray()))
        try {
            JsonFactory().createParser(input as DataInput).use { it.nextToken() }
            fail("Malformed JSON was accepted")
        } catch (error: JsonParseException) {
            assertTrue("Unbounded parser error", error.originalMessage.length < 1024)
        }
    }
}

package io.github.ardiputracode.maindulu

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class ServerUrlTest {
    @Test
    fun addsHttpWhenSchemeIsMissing() {
        assertEquals("http://192.168.1.10:7777", ServerUrl.normalize("192.168.1.10:7777"))
    }

    @Test
    fun keepsHttps() {
        assertEquals("https://maindulu.example.id", ServerUrl.normalize("https://maindulu.example.id"))
    }

    @Test
    fun trimsWhitespaceAndTrailingSlash() {
        assertEquals("http://localhost:7777", ServerUrl.normalize("  http://localhost:7777/  "))
    }

    @Test
    fun lowercasesSchemeAndHost() {
        assertEquals("https://maindulu.example.id", ServerUrl.normalize("HTTPS://MainDulu.Example.ID"))
    }

    @Test
    fun keepsExplicitPort() {
        assertEquals("http://[::1]:7777", ServerUrl.normalize("http://[::1]:7777"))
    }

    @Test
    fun rejectsEmptyInput() {
        assertThrows(IllegalArgumentException::class.java) { ServerUrl.normalize("   ") }
    }

    @Test
    fun rejectsUnsupportedScheme() {
        assertThrows(IllegalArgumentException::class.java) {
            ServerUrl.normalize("ftp://maindulu.example.id")
        }
    }

    @Test
    fun rejectsPath() {
        assertThrows(IllegalArgumentException::class.java) {
            ServerUrl.normalize("https://maindulu.example.id/games")
        }
    }

    @Test
    fun rejectsQueryAndFragment() {
        assertThrows(IllegalArgumentException::class.java) {
            ServerUrl.normalize("https://maindulu.example.id?x=1")
        }
        assertThrows(IllegalArgumentException::class.java) {
            ServerUrl.normalize("https://maindulu.example.id#main")
        }
    }

    @Test
    fun rejectsCredentials() {
        assertThrows(IllegalArgumentException::class.java) {
            ServerUrl.normalize("https://user:secret@maindulu.example.id")
        }
    }

    @Test
    fun rejectsMissingHost() {
        assertThrows(IllegalArgumentException::class.java) { ServerUrl.normalize("https://") }
    }

    @Test
    fun rejectsInnerWhitespace() {
        assertThrows(IllegalArgumentException::class.java) {
            ServerUrl.normalize("http://main dulu.local")
        }
    }
}

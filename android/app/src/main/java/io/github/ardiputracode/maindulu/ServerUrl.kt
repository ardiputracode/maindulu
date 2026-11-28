package io.github.ardiputracode.maindulu

import java.net.URI
import java.net.URISyntaxException

/**
 * Normalisasi alamat server maindulu.
 *
 * maindulu memakai URL root-absolute, jadi alamat harus berupa origin tanpa
 * path, query, fragmen, atau kredensial. Skema yang didukung hanya http/https.
 */
object ServerUrl {
    const val ERROR_EMPTY = "Alamat server wajib diisi."
    const val ERROR_FORMAT = "Alamat server tidak valid."
    const val ERROR_SCHEME = "Gunakan alamat http:// atau https://."
    const val ERROR_HOST = "Alamat server harus memuat nama host atau IP."
    const val ERROR_PATH = "Gunakan alamat akar server tanpa path, query, atau fragmen."
    const val ERROR_CREDENTIALS = "Alamat server tidak boleh memuat kredensial."

    fun normalize(input: String): String {
        val trimmed = input.trim()
        require(trimmed.isNotEmpty()) { ERROR_EMPTY }
        require(trimmed.none { it.isWhitespace() }) { ERROR_FORMAT }

        val candidate = if ("://" in trimmed) trimmed else "http://$trimmed"
        val uri = try {
            URI(candidate)
        } catch (_: URISyntaxException) {
            throw IllegalArgumentException(ERROR_FORMAT)
        }

        val scheme = uri.scheme?.lowercase() ?: throw IllegalArgumentException(ERROR_SCHEME)
        require(scheme == "http" || scheme == "https") { ERROR_SCHEME }
        require(uri.rawUserInfo == null) { ERROR_CREDENTIALS }
        require(!uri.host.isNullOrBlank()) { ERROR_HOST }
        require(uri.rawQuery == null && uri.rawFragment == null) { ERROR_PATH }

        val path = uri.rawPath.orEmpty()
        require(path.isEmpty() || path == "/") { ERROR_PATH }

        val port = uri.port
        require(port == -1 || port in 1..65535) { ERROR_FORMAT }

        val authority = uri.rawAuthority ?: throw IllegalArgumentException(ERROR_FORMAT)
        return "$scheme://${authority.lowercase()}"
    }
}

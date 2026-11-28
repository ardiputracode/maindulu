package io.github.ardiputracode.maindulu

import android.content.Context

/** Alamat server terakhir dan daftar alamat yang pernah dipakai. */
class ServerPrefs(context: Context) {
    private val prefs = context.getSharedPreferences(NAME, Context.MODE_PRIVATE)

    fun serverUrl(): String? = prefs.getString(KEY_SERVER, null)?.takeIf { it.isNotBlank() }

    fun recent(): List<String> =
        prefs.getString(KEY_RECENT, null)
            ?.split('\n')
            ?.filter { it.isNotBlank() }
            ?.take(MAX_RECENT)
            .orEmpty()

    fun saveServerUrl(url: String) {
        val recent = (listOf(url) + recent().filterNot { it == url }).take(MAX_RECENT)
        prefs.edit()
            .putString(KEY_SERVER, url)
            .putString(KEY_RECENT, recent.joinToString("\n"))
            .apply()
    }

    companion object {
        private const val NAME = "maindulu"
        private const val KEY_SERVER = "server_url"
        private const val KEY_RECENT = "recent_urls"
        const val MAX_RECENT = 5
    }
}

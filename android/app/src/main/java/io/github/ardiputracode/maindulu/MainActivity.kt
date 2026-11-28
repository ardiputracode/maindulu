package io.github.ardiputracode.maindulu

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.util.TypedValue
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebStorage
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.ActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.view.updatePadding
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import io.github.ardiputracode.maindulu.databinding.ActivityMainBinding

class MainActivity : AppCompatActivity(), WebAppHost.Listener {
    private lateinit var binding: ActivityMainBinding
    private lateinit var prefs: ServerPrefs
    private var host: WebAppHost? = null
    private var serverUrl: String? = null
    private var currentScreen = Screen.SETUP
    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private enum class Screen { SETUP, WEB }

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = filePathCallback
            filePathCallback = null
            if (callback == null) return@registerForActivityResult
            callback.onReceiveValue(urisFrom(result))
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )

        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)
        prefs = ServerPrefs(this)

        applyInsets()
        setupToolbar()
        setupSetupScreen()
        setupDpadNavigation()
        setupWebView()
        setupBackHandler()

        val restoredScreen = savedInstanceState?.getString(KEY_SCREEN)
        val restoredUrl = savedInstanceState?.getString(KEY_URL)
        val initialUrl = when (restoredScreen) {
            Screen.SETUP.name -> null
            Screen.WEB.name -> restoredUrl ?: prefs.serverUrl()
            else -> prefs.serverUrl()
        }
        if (initialUrl != null) {
            openServer(initialUrl)
        } else {
            showSetup(prefill = restoredUrl ?: prefs.serverUrl())
        }
    }

    private fun applyInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(binding.root) { view, insets ->
            if (customView != null) {
                view.updatePadding(0, 0, 0, 0)
            } else {
                val bars = insets.getInsets(
                    WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
                )
                val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
                view.updatePadding(
                    left = bars.left,
                    top = bars.top,
                    right = bars.right,
                    bottom = maxOf(bars.bottom, ime.bottom),
                )
            }
            insets
        }
    }

    private fun setupToolbar() {
        binding.toolbar.setOnMenuItemClickListener { item ->
            when (item.itemId) {
                R.id.action_change_server -> {
                    showSetup(prefill = serverUrl)
                    true
                }

                R.id.action_clear_data -> {
                    confirmClearSiteData()
                    true
                }

                else -> false
            }
        }
    }

    private fun setupSetupScreen() {
        binding.connectButton.setOnClickListener {
            connect(binding.serverInput.text?.toString().orEmpty())
        }
        binding.serverInput.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_GO) {
                connect(binding.serverInput.text?.toString().orEmpty())
                true
            } else {
                false
            }
        }
        binding.cancelButton.setOnClickListener { showWeb() }
        binding.retryButton.setOnClickListener { retry() }
        binding.changeServerButton.setOnClickListener { showSetup(prefill = serverUrl) }
    }

    private fun setupDpadNavigation() {
        binding.root.setOnKeyListener { _, keyCode, event ->
            if (currentScreen != Screen.SETUP || event.action != KeyEvent.ACTION_DOWN) return@setOnKeyListener false
            val targetView = when (keyCode) {
                KeyEvent.KEYCODE_DPAD_UP -> binding.setupView.focusSearch(View.FOCUS_UP)
                KeyEvent.KEYCODE_DPAD_DOWN -> binding.setupView.focusSearch(View.FOCUS_DOWN)
                else -> null
            }
            if (targetView != null && targetView.isFocusable) {
                targetView.requestFocus()
                true
            } else {
                false
            }
        }
    }

    private fun setupWebView() {
        host = WebAppHost(this, binding.webView, { serverUrl }, this).also { it.configure() }
    }

    private fun setupBackHandler() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    customView != null -> exitFullscreen()
                    currentScreen == Screen.WEB && binding.webView.canGoBack() ->
                        binding.webView.goBack()

                    currentScreen == Screen.WEB -> confirmExit()
                    serverUrl != null -> showWeb()
                    else -> finish()
                }
            }
        })
    }

    private fun connect(raw: String) {
        val url = try {
            ServerUrl.normalize(raw)
        } catch (e: IllegalArgumentException) {
            showSetupError(e.message ?: getString(R.string.error_invalid_url))
            return
        }
        hideSetupError()
        openServer(url)
    }

    private fun openServer(url: String) {
        serverUrl = url
        currentScreen = Screen.WEB
        binding.setupView.visibility = View.GONE
        binding.webRoot.visibility = View.VISIBLE
        binding.cancelButton.visibility = View.GONE
        binding.errorView.visibility = View.GONE
        binding.webView.visibility = View.VISIBLE
        binding.progress.visibility = View.VISIBLE
        binding.progress.progress = 0
        binding.toolbar.subtitle = runCatching { Uri.parse(url).host }.getOrNull() ?: url
        host?.load(url)
    }

    private fun showWeb() {
        if (serverUrl == null) {
            finish()
            return
        }
        currentScreen = Screen.WEB
        binding.setupView.visibility = View.GONE
        binding.webRoot.visibility = View.VISIBLE
    }

    private fun showSetup(prefill: String?) {
        currentScreen = Screen.SETUP
        binding.webRoot.visibility = View.GONE
        binding.setupView.visibility = View.VISIBLE
        binding.serverInput.setText(prefill.orEmpty())
        binding.serverInput.setSelection(binding.serverInput.text?.length ?: 0)
        binding.cancelButton.visibility = if (serverUrl != null) View.VISIBLE else View.GONE
        hideSetupError()
        renderRecent()
    }

    private fun renderRecent() {
        binding.recentContainer.removeAllViews()
        val recent = prefs.recent()
        binding.recentTitle.visibility = if (recent.isEmpty()) View.GONE else View.VISIBLE
        recent.forEach { url ->
            binding.recentContainer.addView(TextView(this).apply {
                text = url
                textSize = 18f
                setTextColor(ContextCompat.getColor(context, R.color.maindulu_accent))
                setPadding(0, dp(14), 0, dp(14))
                val value = TypedValue()
                if (theme.resolveAttribute(android.R.attr.selectableItemBackground, value, true)) {
                    setBackgroundResource(value.resourceId)
                }
                isClickable = true
                isFocusable = true
                isFocusableInTouchMode = false
                setOnClickListener {
                    binding.serverInput.setText(url)
                    binding.serverInput.setSelection(url.length)
                    connect(url)
                }
            })
        }
    }

    private fun showSetupError(message: String) {
        binding.setupError.text = message
        binding.setupError.visibility = View.VISIBLE
    }

    private fun hideSetupError() {
        binding.setupError.visibility = View.GONE
    }

    private fun retry() {
        val url = serverUrl ?: return
        binding.errorView.visibility = View.GONE
        binding.webView.visibility = View.VISIBLE
        binding.progress.visibility = View.VISIBLE
        host?.load(url)
    }

    private fun confirmExit() {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.exit_title)
            .setMessage(R.string.exit_message)
            .setPositiveButton(R.string.exit_confirm) { _, _ -> finish() }
            .setNegativeButton(R.string.cancel, null)
            .show()
    }

    private fun confirmClearSiteData() {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.clear_data_title)
            .setMessage(R.string.clear_data_message)
            .setPositiveButton(R.string.clear_data_confirm) { _, _ -> clearSiteData() }
            .setNegativeButton(R.string.cancel, null)
            .show()
    }

    private fun clearSiteData() {
        CookieManager.getInstance().removeAllCookies {
            CookieManager.getInstance().flush()
            WebStorage.getInstance().deleteAllData()
            binding.webView.clearCache(true)
            binding.webView.clearFormData()
            binding.webView.clearHistory()
            runOnUiThread {
                Toast.makeText(this, R.string.clear_data_done, Toast.LENGTH_SHORT).show()
                retry()
            }
        }
    }

    private fun openExternal(url: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, R.string.error_no_browser, Toast.LENGTH_SHORT).show()
        }
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun urisFrom(result: ActivityResult): Array<Uri>? {
        if (result.resultCode != Activity.RESULT_OK) return null
        val data = result.data ?: return null
        val clip = data.clipData
        return when {
            clip != null && clip.itemCount > 0 -> Array(clip.itemCount) { clip.getItemAt(it).uri }
            data.data != null -> arrayOf(data.data!!)
            else -> null
        }
    }

    override fun onProgress(progress: Int) {
        binding.progress.progress = progress
        if (progress >= 100) binding.progress.visibility = View.GONE
    }

    override fun onPageStarted(url: String) {
        binding.progress.visibility = View.VISIBLE
        binding.errorView.visibility = View.GONE
        binding.webView.visibility = View.VISIBLE
    }

    override fun onPageFinished(url: String, failed: Boolean) {
        binding.progress.visibility = View.GONE
        if (!failed) {
            binding.errorView.visibility = View.GONE
            binding.webView.visibility = View.VISIBLE
            serverUrl?.let { prefs.saveServerUrl(it) }
        }
    }

    override fun onMainFrameError(message: String) {
        binding.progress.visibility = View.GONE
        binding.errorMessage.text = message
        binding.errorView.visibility = View.VISIBLE
    }

    override fun onExternalUrl(url: String) {
        openExternal(url)
    }

    override fun onFullscreen(view: View, callback: WebChromeClient.CustomViewCallback) {
        if (customView != null) {
            callback.onCustomViewHidden()
            return
        }
        customView = view
        customViewCallback = callback
        binding.fullscreenContainer.removeAllViews()
        binding.fullscreenContainer.addView(
            view,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT,
            ),
        )
        binding.fullscreenContainer.visibility = View.VISIBLE
        binding.root.updatePadding(0, 0, 0, 0)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }
    }

    override fun onExitFullscreen() {
        exitFullscreen()
    }

    private fun exitFullscreen() {
        val callback = customViewCallback
        customView = null
        customViewCallback = null
        binding.fullscreenContainer.removeAllViews()
        binding.fullscreenContainer.visibility = View.GONE
        callback?.onCustomViewHidden()
        WindowInsetsControllerCompat(window, window.decorView)
            .show(WindowInsetsCompat.Type.systemBars())
        ViewCompat.requestApplyInsets(binding.root)
    }

    override fun onFileChooser(
        callback: ValueCallback<Array<Uri>>,
        params: WebChromeClient.FileChooserParams,
    ): Boolean {
        filePathCallback?.onReceiveValue(null)
        filePathCallback = callback
        val mimes = params.acceptTypes
            .map { it.trim() }
            .filter { it.contains('/') }
            .distinct()
        val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = mimes.firstOrNull() ?: "*/*"
            if (mimes.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, mimes.toTypedArray())
            putExtra(
                Intent.EXTRA_ALLOW_MULTIPLE,
                params.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE,
            )
        }
        return try {
            fileChooserLauncher.launch(Intent.createChooser(intent, getString(R.string.choose_file)))
            true
        } catch (_: ActivityNotFoundException) {
            filePathCallback = null
            callback.onReceiveValue(null)
            false
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putString(KEY_SCREEN, currentScreen.name)
        outState.putString(KEY_URL, serverUrl)
        super.onSaveInstanceState(outState)
    }

    override fun onPause() {
        binding.webView.onPause()
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        binding.webView.onResume()
    }

    override fun onDestroy() {
        if (customView != null) exitFullscreen()
        binding.webView.stopLoading()
        binding.webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val KEY_SCREEN = "screen"
        private const val KEY_URL = "server_url"
    }
}

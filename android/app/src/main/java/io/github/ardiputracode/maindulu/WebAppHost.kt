package io.github.ardiputracode.maindulu

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.net.http.SslError
import android.view.View
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.SslErrorHandler
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import java.net.URI

/**
 * Pembungkus WebView: pengaturan, navigasi same-host, progres, galat, dan
 * fullscreen. Semua keputusan UI diteruskan ke [Listener] milik Activity.
 */
class WebAppHost(
    private val context: Context,
    private val webView: WebView,
    private val serverUrl: () -> String?,
    private val listener: Listener,
) {
    interface Listener {
        fun onProgress(progress: Int)
        fun onPageStarted(url: String)
        fun onPageFinished(url: String, failed: Boolean)
        fun onMainFrameError(message: String)
        fun onExternalUrl(url: String)
        fun onFullscreen(view: View, callback: WebChromeClient.CustomViewCallback)
        fun onExitFullscreen()
        fun onFileChooser(
            callback: ValueCallback<Array<Uri>>,
            params: WebChromeClient.FileChooserParams,
        ): Boolean
    }

    private var failed = false

    @SuppressLint("SetJavaScriptEnabled")
    fun configure() {
        with(webView.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            loadWithOverviewMode = true
            useWideViewPort = true
            builtInZoomControls = false
            displayZoomControls = false
            userAgentString = "$userAgentString MainduluAndroid/${BuildConfig.VERSION_NAME}"
        }

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, false)
        }

        webView.webViewClient = Client()
        webView.webChromeClient = Chrome()
        webView.setDownloadListener { url, _, _, _, _ ->
            if (url.startsWith("http://") || url.startsWith("https://")) {
                listener.onExternalUrl(url)
            }
        }
    }

    fun load(url: String) {
        failed = false
        webView.loadUrl(url)
    }

    fun reload() {
        failed = false
        webView.reload()
    }

    private fun isSameHost(url: Uri): Boolean {
        val base = serverUrl()?.let { runCatching { URI(it) }.getOrNull() } ?: return false
        return url.host?.equals(base.host, ignoreCase = true) == true
    }

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (!request.isForMainFrame) return false
            val url = request.url
            val scheme = url.scheme?.lowercase()
            if (scheme != "http" && scheme != "https") {
                listener.onExternalUrl(url.toString())
                return true
            }
            if (isSameHost(url)) return false
            listener.onExternalUrl(url.toString())
            return true
        }

        override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
            failed = false
            listener.onPageStarted(url)
        }

        override fun onPageFinished(view: WebView, url: String) {
            listener.onPageFinished(url, failed)
        }

        override fun onReceivedError(
            view: WebView,
            request: WebResourceRequest,
            error: WebResourceError,
        ) {
            if (!request.isForMainFrame) return
            if (error.errorCode == ERROR_UNKNOWN) return
            failed = true
            listener.onMainFrameError(
                context.getString(R.string.error_loading_server, error.description),
            )
        }

        override fun onReceivedHttpError(
            view: WebView,
            request: WebResourceRequest,
            response: WebResourceResponse,
        ) {
            if (!request.isForMainFrame) return
            if (response.statusCode < 400) return
            failed = true
            listener.onMainFrameError(
                context.getString(R.string.error_http_server, response.statusCode),
            )
        }

        override fun onReceivedSslError(
            view: WebView,
            handler: SslErrorHandler,
            error: SslError,
        ) {
            handler.cancel()
            failed = true
            listener.onMainFrameError(context.getString(R.string.error_ssl_server))
        }
    }

    private inner class Chrome : WebChromeClient() {
        override fun onProgressChanged(view: WebView, newProgress: Int) {
            listener.onProgress(newProgress)
        }

        override fun onShowCustomView(view: View, callback: CustomViewCallback) {
            listener.onFullscreen(view, callback)
        }

        override fun onHideCustomView() {
            listener.onExitFullscreen()
        }

        override fun onShowFileChooser(
            webView: WebView,
            filePathCallback: ValueCallback<Array<Uri>>,
            fileChooserParams: FileChooserParams,
        ): Boolean = listener.onFileChooser(filePathCallback, fileChooserParams)

        override fun onPermissionRequest(request: PermissionRequest) {
            request.deny()
        }
    }
}

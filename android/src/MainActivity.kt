package com.studio04.film

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import java.io.File
import java.io.IOException
import java.util.concurrent.CountDownLatch
import org.json.JSONObject

/** Shows the studio full screen. Files come from the version in use, then from the APK, under one fixed address so saved films stay readable. */
class MainActivity : Activity() {
    private lateinit var root: FrameLayout
    private var web: WebView? = null
    private var full: View? = null
    private var fullDone: WebChromeClient.CustomViewCallback? = null
    private var picking: ValueCallback<Array<Uri>>? = null
    private var mic: PermissionRequest? = null
    private var storage: CountDownLatch? = null
    lateinit var versions: Versions
        private set

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        @Suppress("DEPRECATION") val own = packageManager.getPackageInfo(packageName, 0)
        versions = Versions(File(filesDir, "versions"), "${own.versionName} ${own.lastUpdateTime}")
        root = FrameLayout(this)
        root.setBackgroundColor(0xFF131618.toInt())
        setContentView(root)
        // Leave room for the keyboard and for a camera cut-out.
        root.setOnApplyWindowInsetsListener { v, insets ->
            if (Build.VERSION.SDK_INT >= 30) {
                val i = insets.getInsets(WindowInsets.Type.ime() or WindowInsets.Type.displayCutout())
                v.setPadding(i.left, i.top, i.right, i.bottom)
                WindowInsets.CONSUMED
            } else {
                v.onApplyWindowInsets(insets)
            }
        }
        open(HOME)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun open(url: String) {
        val w = WebView(this)
        web = w
        w.setBackgroundColor(0xFF131618.toInt())
        w.overScrollMode = View.OVER_SCROLL_NEVER
        w.isVerticalScrollBarEnabled = false
        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = true
            textZoom = 100
            setSupportZoom(false)
        }
        w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true)
        w.addJavascriptInterface(Phone(this), "StudioPhone")
        w.webViewClient = Client()
        w.webChromeClient = Chrome()
        root.addView(w, 0, FrameLayout.LayoutParams(MATCH, MATCH))
        w.loadUrl(url)
    }

    /** Loads the page again, with the files of the version now in use. */
    fun restart() = runOnUiThread { web?.apply { clearCache(true); loadUrl(HOME) } }

    /** Hands an event to the page (src/update.js). */
    fun tell(event: JSONObject) = runOnUiThread { web?.evaluateJavascript("window.studioUpdate && studioUpdate($event)", null) }

    private inner class Client : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, req: WebResourceRequest): WebResourceResponse? {
            if (req.url.host != HOST) return null
            val path = (req.url.path ?: "/").trimStart('/').ifEmpty { "index.html" }
            return try {
                val type = TYPES[path.substringAfterLast('.', "")] ?: "application/octet-stream"
                val text = type.startsWith("text/") || type.endsWith("json") || type.endsWith("svg+xml")
                WebResourceResponse(type, if (text) "utf-8" else null, 200, "OK", mapOf("Cache-Control" to "no-cache"), versions.read(path) ?: assets.open("www/$path"))
            } catch (e: IOException) {
                WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), "".byteInputStream())
            }
        }

        override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
            if (req.url.host == HOST) return false
            try { startActivity(Intent(Intent.ACTION_VIEW, req.url)) } catch (e: ActivityNotFoundException) { note("لا يوجد تطبيق يفتح هذا الرابط") }
            return true
        }

        /** Android can stop the page when memory runs out. Films are saved as you work, so start again instead of closing. */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            root.removeView(view)
            view.destroy()
            web = null
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            note("امتلأت ذاكرة الهاتف فأعيد تشغيل الاستوديو. أفلامك محفوظة.")
            root.post { if (!isDestroyed) open(HOME) }
            return true
        }
    }

    private inner class Chrome : WebChromeClient() {
        override fun onShowFileChooser(view: WebView, done: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            picking?.onReceiveValue(null)
            picking = done
            // Phones do not know the types of 3D files, so all files are offered; the studio checks what was picked.
            val media = params.acceptTypes.filter { it.isNotBlank() }.flatMap { it.split(',') }.map { it.trim() }
            val type = media.singleOrNull()?.takeIf { it.contains('/') } ?: "*/*"
            val i = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type)
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
            return try {
                startActivityForResult(i, PICK)
                true
            } catch (e: ActivityNotFoundException) {
                picking = null
                note("لا يوجد تطبيق ملفات على الهاتف")
                false
            }
        }

        override fun onPermissionRequest(req: PermissionRequest) {
            runOnUiThread {
                if (req.origin.host != HOST || PermissionRequest.RESOURCE_AUDIO_CAPTURE !in req.resources) {
                    req.deny()
                } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    req.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                } else {
                    mic?.deny()
                    mic = req
                    requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MIC)
                }
            }
        }

        override fun onShowCustomView(view: View, done: CustomViewCallback) {
            if (full != null) return done.onCustomViewHidden()
            full = view
            fullDone = done
            root.addView(view, FrameLayout.LayoutParams(MATCH, MATCH))
            web?.visibility = View.INVISIBLE
        }

        override fun onHideCustomView() {
            full?.let { root.removeView(it) }
            full = null
            fullDone = null
            web?.visibility = View.VISIBLE
        }
    }

    @Deprecated("Platform callback")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        if (code != PICK) return super.onActivityResult(code, result, data)
        val clip = data?.clipData
        val got = when {
            result != RESULT_OK || data == null -> null
            clip != null -> Array(clip.itemCount) { clip.getItemAt(it).uri }
            else -> data.data?.let { arrayOf(it) }
        }
        picking?.onReceiveValue(got)
        picking = null
    }

    override fun onRequestPermissionsResult(code: Int, names: Array<String>, results: IntArray) {
        val ok = results.firstOrNull() == PackageManager.PERMISSION_GRANTED
        if (code == MIC) {
            if (ok) mic?.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else mic?.deny()
            mic = null
        } else if (code == STORAGE) {
            storage?.countDown()
        }
    }

    /** Android 9 and older ask before writing to the shared folders. Called off the main thread; waits for the answer. */
    fun mayWrite(): Boolean {
        if (Build.VERSION.SDK_INT >= 29) return true
        val name = Manifest.permission.WRITE_EXTERNAL_STORAGE
        if (checkSelfPermission(name) == PackageManager.PERMISSION_GRANTED) return true
        val wait = CountDownLatch(1)
        storage = wait
        runOnUiThread { requestPermissions(arrayOf(name), STORAGE) }
        wait.await()
        return checkSelfPermission(name) == PackageManager.PERMISSION_GRANTED
    }

    @Deprecated("Platform callback")
    override fun onBackPressed() {
        if (full != null) { fullDone?.onCustomViewHidden(); return }
        val w = web ?: return finish()
        w.evaluateJavascript("window.studioBack ? studioBack() : null") {
            when {
                it == "true" -> Unit
                it == "null" && w.canGoBack() -> w.goBack()
                else -> moveTaskToBack(true)
            }
        }
    }

    @Suppress("DEPRECATION")
    override fun onWindowFocusChanged(has: Boolean) {
        super.onWindowFocusChanged(has)
        if (!has) return
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.apply {
                hide(WindowInsets.Type.systemBars())
                systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
        }
    }

    override fun onPause() { super.onPause(); web?.onPause() }
    override fun onResume() { super.onResume(); web?.onResume() }
    override fun onDestroy() { storage?.countDown(); web?.let { root.removeView(it); it.destroy() }; web = null; super.onDestroy() }

    private fun note(text: String) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

    private companion object {
        /** The address Google reserves for files inside an app; it is a secure origin and never reaches the network. */
        const val HOST = "appassets.androidplatform.net"
        const val HOME = "https://$HOST/"
        const val PICK = 1
        const val MIC = 2
        const val STORAGE = 3
        const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
        val TYPES = mapOf(
            "html" to "text/html", "js" to "text/javascript", "css" to "text/css", "txt" to "text/plain", "json" to "application/json",
            "svg" to "image/svg+xml", "webp" to "image/webp", "png" to "image/png", "jpg" to "image/jpeg", "wasm" to "application/wasm",
            "glb" to "model/gltf-binary", "woff2" to "font/woff2", "woff" to "font/woff",
        )
    }
}

package com.studio04.film

import android.app.ActivityManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import android.provider.MediaStore
import android.util.Base64
import android.view.WindowManager
import android.webkit.JavascriptInterface
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import org.json.JSONArray
import org.json.JSONObject

/** What the studio page can ask of the phone (src/device.js). Calls arrive on a background thread. */
class Phone(private val app: MainActivity) {
    private class Out(val stream: OutputStream, val uri: Uri?, val file: File?, val type: String)

    private val open = ConcurrentHashMap<String, Out>()
    private val next = AtomicInteger()

    @JavascriptInterface
    fun info(): String {
        val m = ActivityManager.MemoryInfo()
        (app.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(m)
        return JSONObject().put("ram", m.totalMem / 1073741824.0).put("sdk", Build.VERSION.SDK_INT).put("model", Build.MODEL).put("turn", app.held).toString()
    }

    // ---------- versions (src/update.js) ----------
    @Volatile private var stopping = false
    @Volatile private var fetching = false

    @JavascriptInterface
    fun updates(): String {
        val p = app.own
        val u = app.updates
        return JSONObject().put("base", p.versionName).put("code", app.code).put("have", JSONArray(u.have())).put("index", u.index ?: JSONObject.NULL).toString()
    }

    /** Asks the project's releases for the list of versions. Answers with {k: "index"}. */
    @JavascriptInterface
    fun checkUpdates() {
        Thread {
            val say = JSONObject().put("k", "index")
            try {
                val t = app.updates.text("$RELEASES/latest/download/index.json")
                JSONObject(t).getJSONArray("versions")
                app.updates.index = t
                say.put("index", t)
            } catch (e: Exception) { say.put("error", e.message ?: "?") }
            app.tell(say)
        }.start()
    }

    /** Downloads one version: {version, url, sha256, size, patch?: {url, sha256, size}}. Answers with {k: "got"} many times, then "ready" or "error". */
    @JavascriptInterface
    fun getUpdate(what: String) {
        if (fetching) return
        fetching = true
        stopping = false
        Thread {
            val o = JSONObject(what)
            val version = o.getString("version")
            val say = { k: String -> JSONObject().put("k", k).put("version", version) }
            try {
                val from = { j: JSONObject ->
                    if (!j.getString("url").startsWith("$RELEASES/download/")) throw Exception("address")
                    Updates.Source(j.getString("url"), j.getString("sha256"), j.getLong("size"))
                }
                var last = 0L
                app.updates.fetch(version, from(o), o.optJSONObject("patch")?.let(from), { stopping }, { genuine(it) }) { n, all ->
                    val now = System.nanoTime()
                    if (n == 0L || n == all || now - last > 60_000_000) { last = now; app.tell(say("got").put("n", n).put("all", all)) }
                }
                app.tell(say("ready"))
            } catch (e: Exception) { app.tell(say("error").put("error", e.message ?: "?")) } finally { fetching = false }
        }.start()
    }

    /** Only a newer version of this very app, signed with its own key, is accepted. */
    @Suppress("DEPRECATION")
    private fun genuine(f: File): Boolean {
        val m = app.packageManager
        val own = m.getPackageInfo(app.packageName, PackageManager.GET_SIGNATURES).signatures
        val it = m.getPackageArchiveInfo(f.path, PackageManager.GET_SIGNATURES) ?: return false
        return it.packageName == app.packageName && !own.isNullOrEmpty() && !it.signatures.isNullOrEmpty() && own.toSet() == it.signatures.toSet()
    }

    @JavascriptInterface
    fun stopUpdate() { stopping = true }

    /** Hands a downloaded version to Android's installer: it replaces the app for good and keeps the films. */
    @JavascriptInterface
    fun installUpdate(version: String): Boolean {
        if (version !in app.updates.have()) return false
        val i = Intent(Intent.ACTION_VIEW).setDataAndType(ApkProvider.uri("$version.apk"), ApkProvider.TYPE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        return try { app.startActivity(i); true } catch (e: Exception) { false }
    }

    @JavascriptInterface
    fun dropUpdate(version: String) = app.updates.drop(version)

    /** Holds the screen: "lock" as it is, "land", "port", or "auto" to follow the phone. */
    @JavascriptInterface
    fun turn(way: String, keep: Boolean) = app.runOnUiThread { app.turn(way, keep) }

    @JavascriptInterface
    fun awake(on: Boolean) = app.runOnUiThread {
        val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        if (on) app.window.addFlags(flag) else app.window.clearFlags(flag)
        val power = app.getSystemService(Context.POWER_SERVICE) as PowerManager
        if (power.isSustainedPerformanceModeSupported) app.window.setSustainedPerformanceMode(on)
    }

    /** Starts a file in Movies, Pictures or Download. Returns its number, or "" when it cannot be made. */
    @JavascriptInterface
    fun begin(rawName: String, rawType: String): String = try {
        val name = rawName.replace(Regex("[\\\\/:*?\"<>|\\x00-\\x1f]"), "_").ifBlank { "film" }
        val type = rawType.substringBefore(';').trim().ifEmpty { "application/octet-stream" }
        val folder = when {
            type.startsWith("video/") -> Environment.DIRECTORY_MOVIES
            type.startsWith("image/") -> Environment.DIRECTORY_PICTURES
            else -> Environment.DIRECTORY_DOWNLOADS
        }
        if (Build.VERSION.SDK_INT >= 29) {
            val into = when (folder) {
                Environment.DIRECTORY_MOVIES -> MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                Environment.DIRECTORY_PICTURES -> MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                else -> MediaStore.Downloads.EXTERNAL_CONTENT_URI
            }
            val v = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, name)
                put(MediaStore.MediaColumns.MIME_TYPE, type)
                put(MediaStore.MediaColumns.RELATIVE_PATH, folder)
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val uri = app.contentResolver.insert(into, v)!!
            keep(Out(app.contentResolver.openOutputStream(uri)!!, uri, null, type))
        } else if (!app.mayWrite()) {
            ""
        } else {
            @Suppress("DEPRECATION") val dir = Environment.getExternalStoragePublicDirectory(folder).apply { mkdirs() }
            var f = File(dir, name)
            var n = 1
            while (f.exists()) f = File(dir, "${name.substringBeforeLast('.')} (${n++}).${name.substringAfterLast('.')}")
            keep(Out(FileOutputStream(f), null, f, type))
        }
    } catch (e: Exception) {
        ""
    }

    private fun keep(o: Out): String = next.incrementAndGet().toString().also { open[it] = o }

    @JavascriptInterface
    fun write(id: String, piece: String): Boolean = try {
        open.getValue(id).stream.write(Base64.decode(piece, Base64.DEFAULT))
        true
    } catch (e: Exception) {
        false
    }

    /** Finishes the file and returns its address for sharing, or "". */
    @JavascriptInterface
    fun end(id: String): String = try {
        val o = open.remove(id)!!
        o.stream.close()
        if (o.uri != null) {
            app.contentResolver.update(o.uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
            o.uri.toString()
        } else {
            val wait = CountDownLatch(1)
            var found: Uri? = null
            MediaScannerConnection.scanFile(app, arrayOf(o.file!!.path), arrayOf(o.type)) { _, uri -> found = uri; wait.countDown() }
            wait.await(10, TimeUnit.SECONDS)
            (found ?: Uri.fromFile(o.file)).toString()
        }
    } catch (e: Exception) {
        ""
    }

    @JavascriptInterface
    fun cancel(id: String) {
        val o = open.remove(id) ?: return
        try { o.stream.close() } catch (e: Exception) { /* the file is removed next */ }
        if (o.uri != null) app.contentResolver.delete(o.uri, null, null) else o.file?.delete()
    }

    @JavascriptInterface
    fun share(uri: String, type: String) = app.runOnUiThread {
        val send = Intent(Intent.ACTION_SEND).setType(type.substringBefore(';')).putExtra(Intent.EXTRA_STREAM, Uri.parse(uri)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        try { app.startActivity(Intent.createChooser(send, null)) } catch (e: Exception) { /* nothing on the phone can take it */ }
    }

    private companion object {
        const val RELEASES = "https://github.com/mimr5445-dev/game-s1/releases"
    }
}

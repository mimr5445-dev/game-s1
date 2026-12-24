package com.studio04.update

import android.app.Activity
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import java.io.File
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.zip.ZipFile
import org.json.JSONObject

/**
 * Lists the versions of the studio and puts the chosen one on the phone.
 * A version is a small package that Android adds to the installed studio, so its characters and places stay where they
 * are. The newest version known when this app was built travels inside it; later ones come from the project's page.
 */
class Updates : Activity() {
    private class Version(val name: String, val date: String, val base: Long, val size: Long, val sha: String, val notes: List<String>, val url: String?)

    private lateinit var list: LinearLayout
    private var versions = listOf<Version>()
    private var online = "يبحث عن إصدارات أحدث…"
    private var said = ""
    private var bad = false
    private var busy = false
    private var part = -1
    private var bar: ProgressBar? = null
    private var waiting: Version? = null
    private var going: Version? = null
    private var whole = false
    private var done = false

    private val answer = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            when (i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
                PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                    @Suppress("DEPRECATION") val ask = i.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                    try { startActivity(ask) } catch (e: Exception) { fail("تعذر فتح نافذة التثبيت: ${e.message}") }
                }
                PackageInstaller.STATUS_SUCCESS -> { busy = false; bad = false; done = true; said = "تم. الاستوديو الآن على الإصدار ${installedName()}."; draw() }
                PackageInstaller.STATUS_FAILURE_ABORTED -> fail("أُلغي التثبيت. الاستوديو كما كان.")
                else -> {
                    val why = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "سبب غير معروف"
                    // Some phones refuse a piece on its own; hand them the installed app together with the piece.
                    val v = going
                    if (!whole && v != null) put(v, true) else fail("رفض الهاتف التثبيت، والاستوديو كما كان. السبب: $why")
                }
            }
        }
    }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        window.decorView.layoutDirection = View.LAYOUT_DIRECTION_RTL
        list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(24), dp(20), dp(40)) }
        val mid = LinearLayout(this).apply { gravity = Gravity.CENTER_HORIZONTAL; addView(list, LinearLayout.LayoutParams(minOf(resources.displayMetrics.widthPixels, dp(560)), WRAP)) }
        setContentView(ScrollView(this).apply { fitsSystemWindows = true; addView(mid, ViewGroup.LayoutParams(MATCH, WRAP)) })
        val f = IntentFilter(DONE)
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(answer, f, RECEIVER_NOT_EXPORTED) else @Suppress("UnspecifiedRegisterReceiverFlag") registerReceiver(answer, f)
        versions = read(assets.open("index.json").text(), null)
        draw()
        look()
    }

    override fun onDestroy() { unregisterReceiver(answer); super.onDestroy() }

    override fun onResume() {
        super.onResume()
        val v = waiting
        if (v != null && packageManager.canRequestPackageInstalls()) { waiting = null; put(v, false) } else if (!busy) draw()
    }

    // ---------- what there is ----------
    private fun studio(): PackageInfo? = try { packageManager.getPackageInfo(STUDIO, 0) } catch (e: PackageManager.NameNotFoundException) { null }

    @Suppress("DEPRECATION")
    private fun number(p: PackageInfo) = if (Build.VERSION.SDK_INT >= 28) p.longVersionCode else p.versionCode.toLong()

    private fun piece(p: PackageInfo): String? { val at = p.splitNames?.indexOf(PIECE) ?: -1; return if (at < 0) null else p.applicationInfo?.splitSourceDirs?.getOrNull(at) }

    private fun installedName(): String {
        val p = studio() ?: return ""
        val own = piece(p) ?: return p.versionName ?: ""
        return try { ZipFile(own).use { z -> JSONObject(z.getInputStream(z.getEntry("assets/www/version.json")).text()).getString("version") } } catch (e: Exception) { p.versionName ?: "" }
    }

    private fun read(json: String, from: String?): List<Version> {
        val a = JSONObject(json).getJSONArray("versions")
        return (0 until a.length()).map { a.getJSONObject(it) }.map { o ->
            val n = o.getJSONArray("notes")
            Version(o.getString("version"), o.getString("date"), o.getLong("base"), o.getLong("size"), o.getString("sha256"), (0 until n.length()).map(n::getString), from?.let { it + o.getString("file") })
        }
    }

    private fun inside(v: Version) = try { assets.open("${v.name}.apk").close(); true } catch (e: Exception) { false }

    /** Asks the project's page for the list of versions. */
    private fun look() = Thread {
        var found = versions
        var reached = false
        for (place in PLACES) try {
            val got = read(net("$place/index.json").use { it.text() }, "$place/")
            reached = true
            found = found + got.filter { g -> found.none { it.name == g.name } }
        } catch (e: Exception) { /* not there, or no connection */ }
        runOnUiThread {
            versions = found.sortedByDescending { order(it.name) }
            online = if (reached) "" else "تعذر الوصول إلى صفحة الإصدارات. يمكنك تثبيت الإصدار المرفق بلا إنترنت."
            if (!isDestroyed && !busy) draw()
        }
    }.start()

    private fun order(v: String) = v.split('.').fold(0L) { a, x -> a * 1000 + (x.toLongOrNull() ?: 0) }

    private fun net(url: String): InputStream {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 15000
        c.readTimeout = 30000
        if (c.responseCode != 200) { c.disconnect(); throw java.io.IOException("HTTP ${c.responseCode}") }
        return c.inputStream
    }

    // ---------- putting a version on the phone ----------
    private fun start(v: Version) {
        done = false
        if (packageManager.canRequestPackageInstalls()) return put(v, false)
        waiting = v
        bad = false
        said = "اسمح لهذا التطبيق بالتثبيت، ثم ارجع إلى هنا وسيكمل وحده."
        draw()
        try { startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName"))) } catch (e: ActivityNotFoundException) { waiting = null; fail("افتح إعدادات الهاتف واسمح لهذا التطبيق بتثبيت التطبيقات.") }
    }

    /** `all`: hands over the installed app and the piece together instead of the piece alone. */
    private fun put(v: Version, all: Boolean) {
        busy = true; bad = false; whole = all; going = v; part = -1
        said = if (v.sha.isEmpty()) "يعيد الإصدار الأصلي…" else "يجهّز الإصدار ${v.name}…"
        draw()
        Thread {
            try {
                val p = studio() ?: throw Exception("الاستوديو غير مثبّت")
                val file = if (v.sha.isEmpty()) null else fetch(v)
                val pi = packageManager.packageInstaller
                pi.mySessions.forEach { try { pi.abandonSession(it.sessionId) } catch (e: Exception) { /* already finished */ } }
                val o = PackageInstaller.SessionParams(if (all) PackageInstaller.SessionParams.MODE_FULL_INSTALL else PackageInstaller.SessionParams.MODE_INHERIT_EXISTING)
                o.setAppPackageName(STUDIO)
                val id = pi.createSession(o)
                pi.openSession(id).use { s ->
                    val add = { f: File, name: String -> s.openWrite(name, 0, f.length()).use { w -> f.inputStream().use { it.copyTo(w, 1 shl 16) }; s.fsync(w) } }
                    if (all) add(File(p.applicationInfo!!.sourceDir), "base.apk")
                    if (file != null) add(file, "$PIECE.apk") else if (!all) s.removeSplit(PIECE)
                    val back = Intent(DONE).setPackage(packageName)
                    s.commit(PendingIntent.getBroadcast(this, id, back, PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0).intentSender)
                }
                file?.delete()
                runOnUiThread { said = "وافق على التثبيت في النافذة التي تظهر. أفلامك تبقى كما هي."; part = -1; draw() }
            } catch (e: Exception) {
                runOnUiThread { if (!all && file(v)) put(v, true) else fail("لم يكتمل التثبيت، والاستوديو كما كان. السبب: ${e.message}") }
            }
        }.start()
    }

    /** Whether handing over everything is worth a second try: only when the package itself is at hand. */
    private fun file(v: Version) = v.sha.isEmpty() || inside(v)

    private fun fetch(v: Version): File {
        val to = File(cacheDir, "${v.name}.apk")
        val sum = MessageDigest.getInstance("SHA-256")
        (if (inside(v)) assets.open("${v.name}.apk") else net(v.url!!)).use { from ->
            to.outputStream().use { w ->
                val b = ByteArray(1 shl 16)
                var n = 0L
                while (true) {
                    val k = from.read(b)
                    if (k < 0) break
                    w.write(b, 0, k); sum.update(b, 0, k); n += k
                    val f = (n * 100 / v.size.coerceAtLeast(1)).toInt()
                    if (f != part) runOnUiThread { part = f; bar?.let { it.isIndeterminate = false; it.progress = f } }
                }
            }
        }
        if (sum.digest().joinToString("") { "%02x".format(it) } != v.sha) { to.delete(); throw Exception("وصل الملف ناقصاً. حاول مرة أخرى.") }
        return to
    }

    private fun fail(why: String) { busy = false; bad = true; said = why; draw() }

    // ---------- the screen ----------
    private fun draw() {
        list.removeAllViews()
        val p = studio()
        val now = installedName()
        text("تحديثات ستوديو ٠٤", 24f, TEXT, bold = true)
        text(if (p == null) "الاستوديو غير مثبّت على هذا الهاتف" else "المثبّت الآن: الإصدار $now", 15f, DIM, top = 4)
        if (said.isNotEmpty()) text(said, 15f, if (bad) RED else MINT, top = 16)
        if (busy) bar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).also { it.isIndeterminate = part < 0; it.progress = part.coerceAtLeast(0); it.progressTintList = ColorStateList.valueOf(MINT); it.indeterminateTintList = ColorStateList.valueOf(MINT); list.addView(it, row(12)) }
        if (done) button("افتح الاستوديو", true, 16) { packageManager.getLaunchIntentForPackage(STUDIO)?.let(::startActivity) }
        if (p == null) {
            text("ثبّت التطبيق الأساسي مرة واحدة (٨٨ ميغابايت)، ثم تكفي هذه التحديثات الصغيرة.", 15f, TEXT, top = 20)
            button("نزّل التطبيق الأساسي", true, 14) { try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(BASE))) } catch (e: ActivityNotFoundException) { fail("لا يوجد متصفح على الهاتف") } }
            return
        }
        val fit = versions.filter { it.base == number(p) }
        fit.forEachIndexed { i, v -> card(v, now, i == 0) }
        if (fit.isEmpty()) text("لا توجد تحديثات لهذا الإصدار بعد.", 15f, TEXT, top = 20)
        if (piece(p) != null) {
            text("الإصدار الأصلي ${p.versionName}", 17f, TEXT, top = 28, bold = true)
            text("يزيل التحديث ويُبقي أفلامك. ما استخدمت فيه الميزات الجديدة سيظهر بدونها.", 14f, DIM, top = 4)
            button("ارجع إلى الإصدار الأصلي", false, 12) { start(Version(p.versionName ?: "", "", number(p), 0, "", emptyList(), null)) }
        }
        if (online.isNotEmpty()) text(online, 13f, DIM, top = 28)
    }

    private fun card(v: Version, now: String, first: Boolean) {
        val has = v.name == now
        text("الإصدار ${v.name}", if (first) 20f else 17f, TEXT, top = 28, bold = true)
        text("${v.date} · ${"%.1f".format(java.util.Locale.US, v.size / 1e6)} ميغابايت" + if (has) " · مثبّت" else "", 14f, if (has) MINT else DIM, top = 2)
        v.notes.forEach { text("•  $it", 15f, TEXT, top = 8) }
        if (!has) button(if (order(v.name) > order(now)) "ثبّت الإصدار ${v.name}" else "ارجع إلى ${v.name}", first, 16) { start(v) }
    }

    private fun text(s: String, size: Float, color: Int, top: Int = 0, bold: Boolean = false) = list.addView(TextView(this).apply {
        text = s; textSize = size; setTextColor(color); setLineSpacing(0f, 1.2f); textDirection = View.TEXT_DIRECTION_RTL; textAlignment = View.TEXT_ALIGNMENT_VIEW_START
        if (bold) typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
    }, row(top))

    private fun button(s: String, main: Boolean, top: Int, on: () -> Unit) = list.addView(Button(this).apply {
        text = s; textSize = 16f; isAllCaps = false; stateListAnimator = null; isEnabled = !busy; alpha = if (busy) 0.45f else 1f
        setTextColor(if (main) 0xFF10231A.toInt() else TEXT)
        background = RippleDrawable(ColorStateList.valueOf(0x33000000), GradientDrawable().apply { cornerRadius = dp(8).toFloat(); setColor(if (main) MINT else 0xFF293034.toInt()) }, null)
        minHeight = dp(50); setOnClickListener { on() }
    }, row(top))

    private fun row(top: Int) = LinearLayout.LayoutParams(MATCH, WRAP).apply { topMargin = dp(top) }
    private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()
    private fun InputStream.text() = use { it.readBytes().toString(Charsets.UTF_8) }

    private companion object {
        const val STUDIO = "com.studio04.film"
        const val PIECE = "update"
        const val DONE = "com.studio04.update.DONE"
        const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
        const val WRAP = ViewGroup.LayoutParams.WRAP_CONTENT
        const val TEXT = 0xFFE8ECEB.toInt()
        const val DIM = 0xFF9BA5A6.toInt()
        const val MINT = 0xFFB8EFCB.toInt()
        const val RED = 0xFFFFA69A.toInt()
        private const val REPO = "https://github.com/mimr5445-dev/game-s1/raw"
        /** Where versions are published: the main branch, and the branch they are prepared on. */
        val PLACES = listOf("$REPO/main/updates", "$REPO/arena/0278531c-game-s1/updates")
        const val BASE = "$REPO/arena/0278531c-game-s1/release/studio04.apk"
    }
}

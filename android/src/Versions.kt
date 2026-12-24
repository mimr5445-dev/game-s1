package com.studio04.film

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.zip.ZipFile

/**
 * The versions downloaded on top of the installed app. Each one is a small package with the files that changed; the
 * studio reads those first and everything else from the app itself. Plain Java, so android/test runs it on a computer.
 */
class Versions(private val dir: File, base: String) {
    private val chosen = File(dir, "active")
    private val trying = File(dir, "trying")
    private val list = File(dir, "index.json")
    @Volatile private var zip: ZipFile? = null

    /** The version in use, or "" for the installed app alone. */
    @Volatile var active = ""
        private set
    /** A version that did not start and was put aside, or "". */
    @Volatile var failed = ""
        private set

    init {
        dir.mkdirs()
        // Packages fit one installed app only; after a new full install they are of no use.
        val of = File(dir, "base")
        if (!of.exists() || of.readText() != base) { dir.listFiles()?.forEach { it.delete() }; of.writeText(base) }
        dir.listFiles()?.forEach { if (it.name.endsWith(".part.apk")) it.delete() }
        val want = if (chosen.exists()) chosen.readText() else ""
        if (want.isNotEmpty()) {
            val tries = if (trying.exists()) trying.readText().length else 0
            if (tries >= 2) { failed = want; choose("") } else if (!open(want)) { failed = want; choose("") } else if (trying.exists()) trying.appendText("x")
        }
    }

    private fun open(version: String): Boolean = try {
        val z = ZipFile(file(version))
        if (z.getEntry("assets/www/index.html") == null) { z.close(); false } else { zip = z; active = version; true }
    } catch (e: IOException) { false }

    private fun choose(version: String) { if (version.isEmpty()) { chosen.delete(); trying.delete() } else { trying.writeText("x"); chosen.writeText(version) } }

    private fun file(version: String): File { require(Regex("\\d+\\.\\d+\\.\\d+").matches(version)); return File(dir, "$version.apk") }

    /** A changed file of the version in use, or null when the installed app has the right one. */
    fun read(path: String): InputStream? { val z = zip ?: return null; return try { z.getEntry("assets/www/$path")?.let(z::getInputStream) } catch (e: IllegalStateException) { null } }

    fun have(): List<String> = dir.list().orEmpty().filter(Regex("\\d+\\.\\d+\\.\\d+\\.apk")::matches).map { it.removeSuffix(".apk") }.sorted()

    /** Switches to a downloaded version, or to the installed app with "". The page is loaded again afterwards. */
    fun use(version: String): Boolean {
        val old = zip
        val was = active
        if (version.isEmpty()) { zip = null; active = "" } else if (!open(version)) { zip = old; active = was; return false }
        choose(version)
        failed = ""
        if (old != null && old !== zip) try { old.close() } catch (e: IOException) { /* nothing is lost */ }
        return true
    }

    fun drop(version: String) { if (version != active) file(version).delete() }

    /** The page came up: the version in use works. */
    fun works() { trying.delete() }

    var index: String?
        get() = if (list.exists()) list.readText() else null
        set(v) { if (v == null) list.delete() else list.writeText(v) }

    /** Fetches a package, reporting bytes as they arrive. `check` decides whether it is genuine. */
    fun fetch(version: String, url: String, sha256: String, size: Long, stop: () -> Boolean, check: (File) -> Boolean, progress: (Long, Long) -> Unit) {
        val to = file(version)
        // Unfinished files have another name, so a broken download is never taken for a version.
        val part = File(dir, "$version.part.apk")
        val sum = MessageDigest.getInstance("SHA-256")
        try {
            get(url).let { c ->
                val all = c.contentLengthLong.takeIf { it > 0 } ?: size
                c.inputStream.use { from -> part.outputStream().use { w ->
                    val b = ByteArray(1 shl 15)
                    var n = 0L
                    progress(0, all)
                    while (true) {
                        if (stop()) throw IOException("stopped")
                        val k = from.read(b)
                        if (k < 0) break
                        w.write(b, 0, k); sum.update(b, 0, k); n += k
                        progress(n, all)
                    }
                } }
            }
            if (sum.digest().joinToString("") { "%02x".format(it) } != sha256.lowercase()) throw IOException("incomplete")
            if (!check(part)) throw IOException("signature")
            to.delete()
            if (!part.renameTo(to)) throw IOException("storage")
        } finally { part.delete() }
    }

    fun text(url: String): String = get(url).inputStream.use { it.readBytes().toString(Charsets.UTF_8) }

    private fun get(url: String): HttpURLConnection {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 20000
        c.readTimeout = 30000
        c.useCaches = false
        c.setRequestProperty("Accept-Encoding", "identity") // so the length is known and the progress is true
        if (c.responseCode != 200) { val n = c.responseCode; c.disconnect(); throw IOException("HTTP $n") }
        return c
    }
}

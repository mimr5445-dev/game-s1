package com.studio04.film

import java.io.DataInputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * Brings a new version as a complete, signed app, ready for Android's installer. What the installed app already has is
 * copied from it, so usually only a small patch is downloaded (android/patch.mjs describes the format). Once Android has
 * installed it, it is the app itself: nothing is left here to be cleaned away. Plain Java, so android/test runs it on a computer.
 */
class Updates(private val dir: File, private val own: File, installed: Long) {
    class Source(val url: String, val sha256: String, val size: Long)

    private val list = File(dir, "index.json")

    init {
        dir.mkdirs()
        have().filter { code(it) <= installed }.forEach(::drop) // installed: the file has done its work
    }

    fun file(version: String): File { require(NAME.matches(version)); return File(dir, "$version.apk") }
    fun have(): List<String> = dir.list().orEmpty().filter { it.endsWith(".apk") && NAME.matches(it.removeSuffix(".apk")) }.map { it.removeSuffix(".apk") }.sorted()
    fun drop(version: String) { file(version).delete() }

    var index: String?
        get() = if (list.exists()) list.readText() else null
        set(v) { if (v == null) list.delete() else list.writeText(v) }

    /** Makes the complete app of a version. `check` decides whether it is genuine. A stopped or broken download goes on from where it was. */
    fun fetch(version: String, whole: Source, patch: Source?, stop: () -> Boolean, check: (File) -> Boolean, progress: (Long, Long) -> Unit) {
        val to = file(version)
        dir.listFiles()?.forEach { if (it.name.endsWith(".part") && !it.name.startsWith(whole.sha256.take(16)) && !it.name.startsWith(patch?.sha256?.take(16) ?: "-")) it.delete() }
        val made = File(dir, "new.part.apk")
        try {
            if (dir.usableSpace < whole.size + (patch?.size ?: 0) + (8 shl 20)) throw IOException("storage")
            var done = false
            if (patch != null) {
                val p = load(patch, stop, progress)
                done = try { build(p, made, stop) == whole.sha256.lowercase() } catch (e: IOException) { if (stop()) throw e; false }
                p.delete()
            }
            // the installed app is not the one the patch was made for: take the complete one
            if (!done) { made.delete(); val p = load(whole, stop, progress); if (!p.renameTo(made)) throw IOException("storage") }
            if (!check(made)) throw IOException("signature")
            to.delete()
            if (!made.renameTo(to)) throw IOException("storage")
        } finally { made.delete() }
    }

    /** Puts the new app together: pieces of the installed one, and pieces the patch carries. Returns its fingerprint. */
    private fun build(patch: File, to: File, stop: () -> Boolean): String {
        val sum = MessageDigest.getInstance("SHA-256")
        val b = ByteArray(1 shl 17)
        RandomAccessFile(own, "r").use { old ->
            DataInputStream(patch.inputStream().buffered(1 shl 16)).use { p ->
                if (p.readInt() != MAGIC) throw IOException("patch")
                FileOutputStream(to).use { w ->
                    repeat(p.readInt()) {
                        val from = p.readLong()
                        var left = p.readLong()
                        if (from >= 0) old.seek(from)
                        while (left > 0) {
                            if (stop()) throw IOException("stopped")
                            val n = minOf(left, b.size.toLong()).toInt()
                            if (from >= 0) old.readFully(b, 0, n) else p.readFully(b, 0, n)
                            w.write(b, 0, n); sum.update(b, 0, n); left -= n
                        }
                    }
                    w.fd.sync()
                }
            }
        }
        return hex(sum)
    }

    private fun load(s: Source, stop: () -> Boolean, progress: (Long, Long) -> Unit): File {
        val f = File(dir, s.sha256.take(16) + ".part")
        var tries = 0
        while (f.length() < s.size) {
            val had = f.length()
            try {
                get(s.url, had).let { c ->
                    val go = c.responseCode == 206
                    c.inputStream.use { from -> FileOutputStream(f, go).use { w ->
                        val b = ByteArray(1 shl 15)
                        var n = if (go) had else 0L
                        progress(n, s.size)
                        while (true) {
                            if (stop()) throw IOException("stopped")
                            val k = from.read(b)
                            if (k < 0) break
                            w.write(b, 0, k); n += k
                            progress(minOf(n, s.size), s.size)
                        }
                    } }
                }
                if (f.length() < s.size && f.length() <= had && ++tries > 3) break
            } catch (e: IOException) {
                if (stop() || e.message?.startsWith("HTTP") == true || dir.usableSpace < (1 shl 20)) throw e
                if (f.length() > had) tries = 0 // it moved: a weak connection, not a dead one
                if (++tries > 3) throw e
                Thread.sleep(700L * tries)
            }
        }
        val sum = MessageDigest.getInstance("SHA-256")
        f.inputStream().use { i -> val b = ByteArray(1 shl 17); while (true) { val k = i.read(b); if (k < 0) break; sum.update(b, 0, k) } }
        if (hex(sum) != s.sha256.lowercase()) { f.delete(); throw IOException("incomplete") }
        return f
    }

    fun text(url: String): String = get(url, 0).inputStream.use { it.readBytes().toString(Charsets.UTF_8) }

    private fun get(url: String, from: Long): HttpURLConnection {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 20000
        c.readTimeout = 30000
        c.useCaches = false
        c.setRequestProperty("Accept-Encoding", "identity")
        if (from > 0) c.setRequestProperty("Range", "bytes=$from-")
        if (c.responseCode != 200 && c.responseCode != 206) { val n = c.responseCode; c.disconnect(); throw IOException("HTTP $n") }
        return c
    }

    private fun hex(d: MessageDigest) = d.digest().joinToString("") { "%02x".format(it) }

    companion object {
        private const val MAGIC = 0x53345031 // "S4P1"
        private val NAME = Regex("\\d+\\.\\d+\\.\\d+")
        /** The same number as in android/tools.mjs. */
        fun code(v: String): Long { val (a, b, c) = v.split('.').map { it.toLong() }; return a * 10000 + b * 100 + c }
    }
}

import com.studio04.film.Updates
import com.studio04.film.Updates.Source
import com.sun.net.httpserver.HttpServer
import java.io.File
import java.net.InetSocketAddress
import java.security.MessageDigest

fun ok(name: String, yes: Boolean) { println((if (yes) "ok   " else "FAIL ") + name); if (!yes) kotlin.system.exitProcess(1) }
fun fails(word: String, f: () -> Unit) = try { f(); false } catch (e: Exception) { e.message?.contains(word) == true }
fun sha(b: ByteArray) = MessageDigest.getInstance("SHA-256").digest(b).joinToString("") { "%02x".format(it) }

/** Runs the updater on this computer. Arguments: the installed app, a newer one, and the patch android/patch.mjs made between them. */
fun main(args: Array<String>) {
    val (old, now, patch) = args.map { File(it) }
    val a = now.readBytes(); val p = patch.readBytes(); val bad = p.copyOf().also { it[it.size - 1] = (it[it.size - 1] + 1).toByte() }
    val dir = File.createTempFile("updates", "").also { it.delete() }
    val sent = mutableMapOf<String, Long>(); val ranges = mutableListOf<String>(); var cuts = 0
    val s = HttpServer.create(InetSocketAddress(0), 0)
    for ((n, d) in mapOf("full" to a, "patch" to p, "bad" to bad, "weak" to a)) s.createContext("/$n") { x ->
        val r = x.requestHeaders.getFirst("Range"); val from = r?.removePrefix("bytes=")?.removeSuffix("-")?.toInt() ?: 0; if (r != null) ranges += r
        x.sendResponseHeaders(if (r != null) 206 else 200, (d.size - from).toLong())
        // a weak connection: it breaks twice on the way
        val end = if (n == "weak" && cuts < 2) { cuts++; from + (d.size - from) / 2 } else d.size
        try { x.responseBody.write(d, from, end - from); sent[n] = (sent[n] ?: 0) + end - from; x.responseBody.flush() } catch (e: Exception) { }
        x.close()
    }
    s.createContext("/moved") { x -> x.responseHeaders.add("Location", "/patch"); x.sendResponseHeaders(302, -1); x.close() }
    s.start()
    val at = "http://localhost:${s.address.port}"; val full = Source("$at/full", sha(a), a.size.toLong()); val small = Source("$at/moved", sha(p), p.size.toLong())
    val no = { _: Long, _: Long -> }
    val u = Updates(dir, old, 10500)
    ok("starts empty", u.have().isEmpty() && u.index == null)
    val seen = mutableListOf<Pair<Long, Long>>()
    u.fetch("1.5.1", full, small, { false }, { it.name.endsWith(".apk") && it.length() == a.size.toLong() }) { n, all -> seen += n to all }
    ok("the patch gives the signed app, byte for byte", u.have() == listOf("1.5.1") && u.file("1.5.1").readBytes().contentEquals(a))
    ok("only the patch was downloaded", sent["full"] == null && sent["patch"] == p.size.toLong())
    ok("progress goes from 0 to all", seen.first() == 0L to small.size && seen.last() == small.size to small.size)
    u.drop("1.5.1"); u.fetch("1.5.1", full, Source("$at/bad", sha(bad), bad.size.toLong()), { false }, { true }, no)
    ok("a patch that does not fit: the complete app instead", u.file("1.5.1").readBytes().contentEquals(a) && sent["full"] == a.size.toLong())
    u.drop("1.5.1"); u.fetch("1.5.1", Source("$at/weak", sha(a), a.size.toLong()), null, { false }, { true }, no)
    ok("a broken connection goes on from where it was", u.file("1.5.1").readBytes().contentEquals(a) && sent["weak"] == a.size.toLong() && ranges.size == 2)
    u.drop("1.5.1"); var n0 = 0L
    ok("stopping works", fails("stopped") { u.fetch("1.5.1", full, null, { n0 > a.size / 3 }, { true }) { n, _ -> n0 = n } }); ranges.clear(); sent.clear()
    Updates(dir, old, 10500).fetch("1.5.1", full, null, { false }, { true }, no)
    ok("and goes on later, after a restart too", ranges.size == 1 && u.file("1.5.1").readBytes().contentEquals(a))
    ok("foreign signature refused", fails("signature") { u.fetch("1.5.2", full, small, { false }, { false }, no) } && u.have() == listOf("1.5.1"))
    ok("wrong fingerprint refused", fails("incomplete") { u.fetch("1.5.2", Source("$at/full", sha(p), a.size.toLong()), null, { false }, { true }, no) })
    ok("missing file reported", fails("404") { u.fetch("1.5.2", Source("$at/none", sha(p), 9), null, { false }, { true }, no) })
    ok("strange names refused", fails("") { u.fetch("../x", full, small, { false }, { true }, no) })
    ok("nothing left of failed downloads", dir.list()!!.toList() == listOf("1.5.1.apk"))
    u.index = "{}"; val v = Updates(dir, old, 10501); ok("the file goes once the version is installed", v.have().isEmpty() && v.index == "{}")
    s.stop(0); dir.deleteRecursively(); println("all passed")
}

import com.studio04.film.Versions
import com.sun.net.httpserver.HttpServer
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.InetSocketAddress
import java.security.MessageDigest
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

fun ok(name: String, yes: Boolean) { println((if (yes) "ok   " else "FAIL ") + name); if (!yes) kotlin.system.exitProcess(1) }
fun fails(word: String, f: () -> Unit) = try { f(); false } catch (e: Exception) { e.message?.contains(word) == true }
fun pack(vararg files: Pair<String, String>) = ByteArrayOutputStream().also { o -> ZipOutputStream(o).use { z -> files.forEach { (n, t) -> z.putNextEntry(ZipEntry("assets/www/$n")); z.write(t.toByteArray()); z.closeEntry() } } }.toByteArray()
fun sha(b: ByteArray) = MessageDigest.getInstance("SHA-256").digest(b).joinToString("") { "%02x".format(it) }

/** Runs the version store of the app on this computer: downloads, switching, going back, and recovery from a bad version. */
fun main() {
    val dir = File.createTempFile("versions", "").also { it.delete() }
    val a = pack("index.html" to "A", "x.js" to "a".repeat(400000)); val b = pack("index.html" to "B"); val broken = pack("x.js" to "no page")
    val big = ByteArray(3_000_000) { (it * 31).toByte() }
    val s = HttpServer.create(InetSocketAddress(0), 0)
    for ((n, d) in mapOf("a" to a, "b" to b, "broken" to broken, "big" to big)) s.createContext("/$n") { x -> x.sendResponseHeaders(200, d.size.toLong()); try { x.responseBody.use { it.write(d) } } catch (e: Exception) { } }
    s.createContext("/moved") { x -> x.responseHeaders.add("Location", "/a"); x.sendResponseHeaders(302, -1); x.close() }
    s.start()
    val at = "http://localhost:${s.address.port}"
    val v = Versions(dir, "1")
    ok("starts empty", v.active == "" && v.have().isEmpty() && v.read("index.html") == null)
    val seen = mutableListOf<Pair<Long, Long>>()
    v.fetch("1.2.1", "$at/moved", sha(a), a.size.toLong(), { false }, { true }) { n, all -> seen += n to all }
    ok("download follows a redirect, progress goes from 0 to all", seen.first() == 0L to a.size.toLong() && seen.last() == a.size.toLong() to a.size.toLong() && seen.zipWithNext().all { (p, q) -> q.first >= p.first })
    val steps = mutableListOf<Long>(); try { v.fetch("9.9.9", "$at/big", sha(big), 1, { false }, { false }) { n, _ -> steps += n } } catch (e: Exception) { }
    ok("a large file reports many steps", steps.size > 20)
    ok("downloaded but not in use yet", v.have() == listOf("1.2.1") && v.active == "")
    ok("wrong fingerprint refused", fails("incomplete") { v.fetch("1.2.2", "$at/b", sha(a), 1, { false }, { true }) { _, _ -> } })
    ok("foreign signature refused", fails("signature") { v.fetch("1.2.2", "$at/b", sha(b), 1, { false }, { false }) { _, _ -> } })
    ok("missing file reported", fails("404") { v.fetch("1.2.2", "$at/none", sha(b), 1, { false }, { true }) { _, _ -> } })
    ok("stopping works", fails("stopped") { v.fetch("1.2.2", "$at/big", sha(big), 1, { true }, { true }) { _, _ -> } })
    ok("strange names refused", fails("") { v.fetch("../x", "$at/b", sha(b), 1, { false }, { true }) { _, _ -> } })
    ok("nothing left of failed downloads", dir.list()!!.none { it.contains("part") } && v.have() == listOf("1.2.1"))
    ok("switch", v.use("1.2.1") && v.active == "1.2.1" && v.read("index.html")!!.readBytes().toString(Charsets.UTF_8) == "A" && v.read("other.glb") == null)
    v.works()
    ok("stays after a restart", Versions(dir, "1").active == "1.2.1")
    v.fetch("1.2.2", "$at/b", sha(b), 1, { false }, { true }) { _, _ -> }
    ok("second version", v.use("1.2.2") && v.read("index.html")!!.readBytes().toString(Charsets.UTF_8) == "B")
    ok("first restart tries again", Versions(dir, "1").active == "1.2.2")
    val r = Versions(dir, "1")
    ok("a version that never starts is put aside", r.active == "" && r.failed == "1.2.2" && Versions(dir, "1").active == "")
    ok("back to an older version", r.use("1.2.1") && r.active == "1.2.1"); r.works()
    r.drop("1.2.1"); ok("the version in use cannot be deleted", "1.2.1" in r.have())
    r.drop("1.2.2"); ok("others can", r.have() == listOf("1.2.1"))
    v.fetch("1.2.3", "$at/broken", sha(broken), 1, { false }, { true }) { _, _ -> }
    ok("a package without a page is refused", !r.use("1.2.3") && r.active == "1.2.1" && r.read("index.html") != null)
    ok("back to the installed app", r.use("") && r.active == "" && r.read("index.html") == null && Versions(dir, "1").active == "")
    r.index = "{}"; r.use("1.2.1")
    val n = Versions(dir, "2"); ok("a new full install starts clean", n.active == "" && n.have().isEmpty() && n.index == null)
    s.stop(0); dir.deleteRecursively(); println("all passed")
}

// Tools shared by the Android builds: finds them, compiles, signs. With the SDK installed set ANDROID_HOME; otherwise
// point each tool at a file: AAPT2, ZIPALIGN, APKSIGNER_JAR, R8_JAR, ANDROID_JAR, JAVA, KOTLIN_CP.
// ANDROID_HOME; otherwise point each tool at a file: AAPT2, ZIPALIGN, APKSIGNER_JAR, R8_JAR, ANDROID_JAR, JAVA, KOTLIN_CP.
import { execFileSync } from 'node:child_process'; import { randomBytes } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path';
export const here = path.dirname(new URL(import.meta.url).pathname), out = path.join(here, 'out'), E = process.env;
const newest = (d) => { try { return path.join(d, fs.readdirSync(d).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop()); } catch { return ''; } };
const bt = E.ANDROID_HOME ? newest(path.join(E.ANDROID_HOME, 'build-tools')) : '', need = (n, v) => { if (!v || !fs.existsSync(v)) throw new Error(`${n} not found; set ${n}`); return v; };
export const aapt2 = need('AAPT2', E.AAPT2 || path.join(bt, 'aapt2')), zipalign = need('ZIPALIGN', E.ZIPALIGN || path.join(bt, 'zipalign')), signer = need('APKSIGNER_JAR', E.APKSIGNER_JAR || path.join(bt, 'lib/apksigner.jar')), r8 = need('R8_JAR', E.R8_JAR || path.join(bt, 'lib/d8.jar')), platform = need('ANDROID_JAR', E.ANDROID_JAR || path.join(E.ANDROID_HOME || '', 'platforms/android-34/android.jar'));
export const java = E.JAVA || 'java', keytool = E.JAVA ? path.join(path.dirname(E.JAVA), 'keytool') : 'keytool';
export const run = (c, ...a) => execFileSync(c, a, { stdio: ['ignore', 'inherit', 'inherit'] }), kcp = E.KOTLIN_CP, stdlib = kcp && kcp.split(':').find((x) => /kotlin-stdlib-\d/.test(x)); if (!stdlib) throw new Error('set KOTLIN_CP to the Kotlin compiler jars, kotlin-stdlib included');
export const { version } = JSON.parse(fs.readFileSync(path.join(here, '../package.json'))); export const code = (v) => { const [a, b, c] = v.split('.').map(Number); return a * 10000 + b * 100 + c; };

/** Packs a manifest, resources and files into an unsigned APK. `keep`: file types stored as they are. */
export function link(to, { manifest, res, assets, code, name }) {
  if (res) run(aapt2, 'compile', '--dir', res, '-o', to + '.res.zip');
  run(aapt2, 'link', '-o', to, '-I', platform, '--manifest', manifest, ...(assets ? ['-A', assets] : []), '--min-sdk-version', '26', '--target-sdk-version', '34', '--version-code', String(code), '--version-name', name, ...['webp', 'woff2', 'woff', 'apk'].flatMap((x) => ['-0', x]), ...(res ? [to + '.res.zip'] : []));
}
/** Compiles Kotlin sources and adds them to an APK. */
export function code2dex(apk, src) {
  const jar = apk + '.jar', dex = apk + '.dex'; fs.mkdirSync(dex, { recursive: true });
  run(java, '-cp', kcp, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-jdk', '-no-stdlib', '-no-reflect', '-jvm-target', '1.8', '-cp', `${platform}:${stdlib}`, '-d', jar, src);
  run(java, '-cp', r8, 'com.android.tools.r8.R8', '--release', '--min-api', '26', '--lib', platform, '--pg-conf', path.join(here, 'keep.pro'), '--output', dex, jar, stdlib);
  run('python3', '-c', 'import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1],"a",zipfile.ZIP_DEFLATED)\nz.write(sys.argv[2],"classes.dex")\nz.close()', apk, path.join(dex, 'classes.dex'));
}
// The signing key. Phones accept an update only when it is signed with the same key, so keep both files safe; Git ignores them.
const ks = path.join(here, 'studio.keystore'), pw = path.join(here, 'studio.keystore.pass');
export function sign(from, to, fresh = false) {
  if (!fs.existsSync(ks)) { if (!fresh) throw new Error('android/studio.keystore is missing: an update must be signed with the key of the installed app'); fs.writeFileSync(pw, randomBytes(18).toString('hex'), { mode: 0o600 }); run(keytool, '-genkeypair', '-keystore', ks, '-storetype', 'PKCS12', '-storepass:file', pw, '-alias', 'studio', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '14000', '-dname', 'CN=Studio 04'); }
  run(zipalign, '-f', '-p', '4', from, from + '.al'); fs.mkdirSync(path.dirname(to), { recursive: true });
  run(java, '-jar', signer, 'sign', '--ks', ks, '--ks-pass', `file:${pw}`, '--ks-key-alias', 'studio', '--min-sdk-version', '26', '--out', to, from + '.al'); run(java, '-jar', signer, 'verify', '--min-sdk-version', '26', to); fs.rmSync(to + '.idsig', { force: true });
}

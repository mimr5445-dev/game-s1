// Builds the Android app: node android/build.mjs   ->  release/studio04.apk
// Needs a JDK/JRE, the Kotlin compiler, and Android's build tools and platform. With the SDK installed set
// ANDROID_HOME; otherwise point each tool at a file: AAPT2, ZIPALIGN, APKSIGNER_JAR, R8_JAR, ANDROID_JAR, JAVA, KOTLIN_CP.
import { execFileSync } from 'node:child_process'; import { randomBytes } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), out = path.join(here, 'out'), E = process.env;
const newest = (d) => { try { return path.join(d, fs.readdirSync(d).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop()); } catch { return ''; } };
const bt = E.ANDROID_HOME ? newest(path.join(E.ANDROID_HOME, 'build-tools')) : '', need = (n, v) => { if (!v || !fs.existsSync(v)) throw new Error(`${n} not found; set ${n}`); return v; };
const aapt2 = need('AAPT2', E.AAPT2 || path.join(bt, 'aapt2')), zipalign = need('ZIPALIGN', E.ZIPALIGN || path.join(bt, 'zipalign')), signer = need('APKSIGNER_JAR', E.APKSIGNER_JAR || path.join(bt, 'lib/apksigner.jar')), r8 = need('R8_JAR', E.R8_JAR || path.join(bt, 'lib/d8.jar')), platform = need('ANDROID_JAR', E.ANDROID_JAR || path.join(E.ANDROID_HOME || '', 'platforms/android-34/android.jar'));
const java = E.JAVA || 'java', keytool = E.JAVA ? path.join(path.dirname(E.JAVA), 'keytool') : 'keytool';
const run = (c, ...a) => execFileSync(c, a, { stdio: ['ignore', 'inherit', 'inherit'] }), kcp = E.KOTLIN_CP, stdlib = kcp && kcp.split(':').find((x) => /kotlin-stdlib-\d/.test(x)); if (!stdlib) throw new Error('set KOTLIN_CP to the Kotlin compiler jars, kotlin-stdlib included');
const { version } = JSON.parse(fs.readFileSync(path.join(here, '../package.json'))); const [a, b, c] = version.split('.').map(Number);

fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
execFileSync('npm', ['run', 'build'], { cwd: path.join(here, '..'), stdio: 'inherit' });
fs.cpSync(path.join(here, '../dist'), path.join(out, 'assets/www'), { recursive: true }); for (const f of ['sw.js', 'media.json']) fs.rmSync(path.join(out, 'assets/www', f), { force: true }); // only browsers need these
run(aapt2, 'compile', '--dir', path.join(here, 'res'), '-o', path.join(out, 'res.zip'));
run(aapt2, 'link', '-o', path.join(out, 'raw.apk'), '-I', platform, '--manifest', path.join(here, 'AndroidManifest.xml'), '-A', path.join(out, 'assets'), '--min-sdk-version', '26', '--target-sdk-version', '34', '--version-code', String(a * 10000 + b * 100 + c), '--version-name', version, ...['glb', 'webp', 'woff2', 'woff', 'wasm'].flatMap((x) => ['-0', x]), path.join(out, 'res.zip'));
run(java, '-cp', kcp, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-jdk', '-no-stdlib', '-no-reflect', '-jvm-target', '1.8', '-cp', `${platform}:${stdlib}`, '-d', path.join(out, 'classes.jar'), path.join(here, 'src'));
fs.mkdirSync(path.join(out, 'dex')); run(java, '-cp', r8, 'com.android.tools.r8.R8', '--release', '--min-api', '26', '--lib', platform, '--pg-conf', path.join(here, 'keep.pro'), '--output', path.join(out, 'dex'), path.join(out, 'classes.jar'), stdlib);
run('python3', '-c', 'import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1],"a",zipfile.ZIP_DEFLATED)\nz.write(sys.argv[2],"classes.dex")\nz.close()', path.join(out, 'raw.apk'), path.join(out, 'dex/classes.dex'));
run(zipalign, '-f', '-p', '4', path.join(out, 'raw.apk'), path.join(out, 'aligned.apk'));

// The signing key. Phones accept an update only when it is signed with the same key, so keep both files safe; Git ignores them.
const ks = path.join(here, 'studio.keystore'), pw = path.join(here, 'studio.keystore.pass');
if (!fs.existsSync(ks)) { fs.writeFileSync(pw, randomBytes(18).toString('hex'), { mode: 0o600 }); run(keytool, '-genkeypair', '-keystore', ks, '-storetype', 'PKCS12', '-storepass:file', pw, '-alias', 'studio', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '14000', '-dname', 'CN=Studio 04'); }
const apk = path.join(here, '../release/studio04.apk'); fs.mkdirSync(path.dirname(apk), { recursive: true }); run(java, '-jar', signer, 'sign', '--ks', ks, '--ks-pass', `file:${pw}`, '--ks-key-alias', 'studio', '--min-sdk-version', '26', '--out', apk, path.join(out, 'aligned.apk')); run(java, '-jar', signer, 'verify', '--verbose', '--min-sdk-version', '26', apk);
fs.rmSync(out, { recursive: true, force: true }); fs.rmSync(apk + '.idsig', { force: true });
console.log(apk, (fs.statSync(apk).size / 1e6).toFixed(1) + ' MB');

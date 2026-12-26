// Tools shared by the Android builds: finds them, compiles, signs. With the SDK installed set ANDROID_HOME; otherwise
// point each tool at a file: AAPT2, ZIPALIGN, APKSIGNER_JAR, R8_JAR, ANDROID_JAR, JAVA, KOTLIN_CP.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
export const here = path.dirname(new URL(import.meta.url).pathname), out = path.join(here, 'out'), E = process.env;
const newest = (d) => { try { return path.join(d, fs.readdirSync(d).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop()); } catch { return ''; } };
const bt = E.ANDROID_HOME ? newest(path.join(E.ANDROID_HOME, 'build-tools')) : '', need = (n, v) => { if (!v || !fs.existsSync(v)) throw new Error(`${n} not found; set ${n}`); return v; };
export const aapt2 = need('AAPT2', E.AAPT2 || path.join(bt, 'aapt2')), zipalign = need('ZIPALIGN', E.ZIPALIGN || path.join(bt, 'zipalign')), signer = need('APKSIGNER_JAR', E.APKSIGNER_JAR || path.join(bt, 'lib/apksigner.jar')), r8 = need('R8_JAR', E.R8_JAR || path.join(bt, 'lib/d8.jar')), platform = need('ANDROID_JAR', E.ANDROID_JAR || path.join(E.ANDROID_HOME || '', 'platforms/android-34/android.jar'));
export const java = E.JAVA || 'java';
export const run = (c, ...a) => execFileSync(c, a, { stdio: ['ignore', 'inherit', 'inherit'] }), kcp = E.KOTLIN_CP, stdlib = kcp && kcp.split(':').find((x) => /kotlin-stdlib(-\d[^/]*)?\.jar$/.test(x)); if (!stdlib) throw new Error('set KOTLIN_CP to the Kotlin compiler jars, kotlin-stdlib included');
export const { version } = JSON.parse(fs.readFileSync(path.join(here, '../package.json'))); export const code = (v) => { const [a, b, c] = v.split('.').map(Number); return a * 10000 + b * 100 + c; };

/** Packs a manifest, resources and files into an unsigned APK. `stored`: file types kept as they are, not compressed. */
export function link(to, { manifest, res, assets, code, name, stored }) {
  if (res) run(aapt2, 'compile', '--dir', res, '-o', to + '.res.zip');
  run(aapt2, 'link', '-o', to, '-I', platform, '--manifest', manifest, ...(assets ? ['-A', assets] : []), '--min-sdk-version', '26', '--target-sdk-version', '34', '--version-code', String(code), '--version-name', name, ...(stored || []).flatMap((x) => ['-0', x]), ...(res ? [to + '.res.zip'] : []));
}
/** Compiles Kotlin sources and adds them to an APK. */
export function code2dex(apk, src) {
  const jar = apk + '.jar', dex = apk + '.dex'; fs.mkdirSync(dex, { recursive: true });
  run(java, '-cp', kcp, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-jdk', '-no-stdlib', '-no-reflect', '-jvm-target', '1.8', '-cp', `${platform}:${stdlib}`, '-d', jar, src);
  run(java, '-cp', r8, 'com.android.tools.r8.R8', '--release', '--min-api', '26', '--lib', platform, '--pg-conf', path.join(here, 'keep.pro'), '--output', dex, jar, stdlib);
  run('python3', '-c', 'import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1],"a",zipfile.ZIP_DEFLATED)\nz.write(sys.argv[2],"classes.dex")\nz.close()', apk, path.join(dex, 'classes.dex'));
}
/** Turns Kotlin sources into a jar for this computer, for tests. */
export const jar = (to, ...src) => { run(java, '-cp', kcp, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-reflect', '-nowarn', '-cp', stdlib, '-d', to, ...src); return stdlib; };

// The permanent signing key. It lives in the repository's Actions secrets and nowhere else: phones accept a new version only
// when it carries the same signature. The workflow writes the key to KEYSTORE_FILE and passes the rest as variables.
export function sign(from, to) {
  const { KEYSTORE_FILE: ks, KEYSTORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD } = E; for (const n of ['KEYSTORE_FILE', 'KEYSTORE_PASSWORD', 'KEY_ALIAS']) if (!E[n]) throw new Error(`${n} is not set; releases are signed by the workflow (.github/workflows/release.yml)`);
  run(zipalign, '-f', '-p', '4', from, from + '.al'); fs.mkdirSync(path.dirname(to), { recursive: true });
  run(java, '-jar', signer, 'sign', '--ks', ks, '--ks-pass', 'env:KEYSTORE_PASSWORD', '--ks-key-alias', KEY_ALIAS, ...(KEY_PASSWORD ? ['--key-pass', 'env:KEY_PASSWORD'] : []), '--min-sdk-version', '26', '--out', to, from + '.al'); fs.rmSync(to + '.idsig', { force: true });
}
/** Fingerprint of the certificate an APK is signed with. */
export function signerOf(apk) { const t = execFileSync(java, ['-jar', signer, 'verify', '--print-certs', '--min-sdk-version', '26', apk], { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); const m = /SHA-256 digest: ([0-9a-f]{64})/.exec(t); if (!m) throw new Error('not signed: ' + apk); return m[1]; }

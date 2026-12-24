// Runs the app's updater on this computer: node android/test.mjs [installed.apk newer.apk]. Without files it makes two small ones.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { here, jar, java, run } from './tools.mjs'; import { make, apply } from './patch.mjs';
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ut')); let [a, b] = process.argv.slice(2);
if (!a) { a = path.join(d, 'a.apk'); b = path.join(d, 'b.apk'); run('python3', '-c', `import zipfile,random,sys
r=random.Random(4); F={f'assets/{i}.glb':r.randbytes(200000) for i in range(12)}
def w(p,F):
  z=zipfile.ZipFile(p,'w')
  for n,x in F.items(): z.writestr(n,x,zipfile.ZIP_STORED if n.endswith('glb') else zipfile.ZIP_DEFLATED)
  z.close()
w(sys.argv[1],{**F,'www/index.html':'old '*900}); w(sys.argv[2],{'www/new.js':'x=1;'*5000,**{k:v for k,v in list(F.items())[::-1] if k!='assets/3.glb'},'www/index.html':'new '*900})`, a, b); }
const old = fs.readFileSync(a), now = fs.readFileSync(b), p = make(old, now), f = path.join(d, 'p'); if (!apply(old, p).equals(now)) throw new Error('patch'); fs.writeFileSync(f, p); console.log(`patch ${(p.length / 1e6).toFixed(2)} of ${(now.length / 1e6).toFixed(2)} MB`);
const j = path.join(d, 't.jar'), lib = jar(j, path.join(here, 'src/Updates.kt'), path.join(here, 'test/UpdatesTest.kt')); run(java, '-cp', `${j}:${lib}`, 'UpdatesTestKt', a, b, f); fs.rmSync(d, { recursive: true });

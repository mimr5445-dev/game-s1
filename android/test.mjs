// Runs the app's version store on this computer: node android/test.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { here, jar, java, run } from './tools.mjs';
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vt')), j = path.join(d, 't.jar'), lib = jar(j, path.join(here, 'src/Versions.kt'), path.join(here, 'test/VersionsTest.kt')); run(java, '-cp', `${j}:${lib}`, 'VersionsTestKt'); fs.rmSync(d, { recursive: true });

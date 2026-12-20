// Shared headless-Chromium launcher for render.mjs and validate.mjs.
// Prefers Playwright's own downloaded Chromium; falls back to the
// npm-packaged @sparticuz/chromium (for sandboxes where the Playwright CDN
// is unreachable). On Debian-like systems without system libnss3, the
// AL2023 compatibility libs shipped inside @sparticuz/chromium are extracted
// to /tmp/al2023 and exposed through LD_LIBRARY_PATH.
import { existsSync } from 'node:fs';
import { chromium as pw } from 'playwright';
import sparticuz from '@sparticuz/chromium';

export async function launchBrowser() {
  try {
    return await pw.launch({ headless: true });
  } catch {
    // fall through to npm-packaged chromium
  }
  const libDir = '/tmp/al2023/lib';
  if (!existsSync(libDir)) {
    const tar = new URL('../node_modules/@sparticuz/chromium/bin/al2023.tar.br', import.meta.url);
    const { inflate } = await import('@sparticuz/chromium');
    await inflate(tar.pathname);
  }
  const exe = await sparticuz.executablePath();
  return pw.launch({
    executablePath: exe,
    args: sparticuz.args,
    headless: true,
    env: { ...process.env, LD_LIBRARY_PATH: `${libDir}:${process.env.LD_LIBRARY_PATH || ''}` }
  });
}

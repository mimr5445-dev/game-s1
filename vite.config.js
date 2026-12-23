import { defineConfig } from 'vite';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Decoders for compressed models (Draco, KTX2) that users import.
const lib = 'node_modules/three/examples/jsm/libs';
for (const [from, to] of [[`${lib}/draco/gltf`, 'public/decoders/draco'], [`${lib}/basis`, 'public/decoders/basis']]) {
  if (existsSync(from) && !existsSync(to)) { mkdirSync(to, { recursive: true }); cpSync(from, to, { recursive: true }); }
}

// List of the large files with their fingerprints, so browsers keep them and fetch only what changed (src/preload.js).
const media = {};
for (const dir of ['anims', 'characters', 'thumbs', 'props', 'hdri', 'textures', 'places']) for (const f of readdirSync('public/assets/' + dir).sort()) { const b = readFileSync(`public/assets/${dir}/${f}`); media[`assets/${dir}/${f}`] = [createHash('md5').update(b).digest('hex').slice(0, 10), b.length]; }
writeFileSync('public/media.json', JSON.stringify(media));

export default defineConfig({
  server: { host: '0.0.0.0', allowedHosts: true },
  preview: { host: '0.0.0.0', allowedHosts: true },
  build: { target: ['chrome107', 'safari16.4', 'firefox115'], chunkSizeWarningLimit: 3000, rollupOptions: { input: { main: 'index.html', classic: 'classic.html' } } },
});

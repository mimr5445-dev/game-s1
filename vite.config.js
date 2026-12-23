import { defineConfig } from 'vite';
import { cpSync, existsSync, mkdirSync } from 'node:fs';

// Decoders for compressed models (Draco, KTX2) that users import.
const lib = 'node_modules/three/examples/jsm/libs';
for (const [from, to] of [[`${lib}/draco/gltf`, 'public/decoders/draco'], [`${lib}/basis`, 'public/decoders/basis']]) {
  if (existsSync(from) && !existsSync(to)) { mkdirSync(to, { recursive: true }); cpSync(from, to, { recursive: true }); }
}

export default defineConfig({
  server: { host: '0.0.0.0', allowedHosts: true },
  preview: { host: '0.0.0.0', allowedHosts: true },
  build: { target: 'esnext', chunkSizeWarningLimit: 3000, rollupOptions: { input: { main: 'index.html', classic: 'classic.html' } } },
});

import * as THREE from 'three';
import { WIDTH, HEIGHT } from './config.js';
import { SceneManager } from './SceneManager.js';

// ── Deterministic frame renderer (browser + headless share this path) ─────
export function createFilmRenderer(canvas, context) {
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace; else renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const manager = new SceneManager(renderer);
  return { renderer, manager, renderFrame: f => manager.renderFrame(f) };
}

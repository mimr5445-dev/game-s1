import * as THREE from 'three';
import { buildEnvironment } from './EnvironmentSystem.js';
import { buildLighting, updateLighting } from './LightingSystem.js';
import { buildSoldier } from './CharacterSystem.js';
import { poseSoldier } from './AnimationSystem.js';
import { CHARACTERS, charState } from './TimelineController.js';
import { buildVFX, updateVFX } from './VFXSystem.js';
import { updatePhysics } from './PhysicsSystem.js';
import { directCamera } from './CameraDirector.js';

// ── Assembles every system and advances the whole film to a given frame.
// renderFrame(f) is a pure seek: all subsystem updates are analytic in f.
export class SceneManager {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x191b1e);
    this.scene.fog = new THREE.Fog(0x191b1e, 500, 1100);
    this.camera = new THREE.PerspectiveCamera(52, 16 / 9, .5, 1600);
    this.env = buildEnvironment(this.scene);
    this.lights = buildLighting(this.scene);
    this.vfx = buildVFX(this.scene);
    this.soldiers = CHARACTERS.map((c, i) => { const s = buildSoldier(c.team, c.role, i); this.scene.add(s); return s; });
    // Remember when each casualty starts falling (for the fall blend).
    this.fallStarts = CHARACTERS.map(c => { const k = c.keys.find(k => k[3] === 'fall'); return k ? k[0] : null; });
    this.states = CHARACTERS.map(c => charState(c, 0));
  }
  renderFrame(f) {
    this.states = CHARACTERS.map(c => charState(c, f));
    this.soldiers.forEach((s, i) => {
      const st = this.states[i];
      s.position.set(st.x, 0, st.z);
      s.rotation.y = st.heading;
      poseSoldier(s, st, f, this.fallStarts[i]);
    });
    updatePhysics(this.env, f);
    updateLighting(this.lights, this.env, f);
    updateVFX(this.vfx, f, this.states);
    const shot = directCamera(this.camera, f, this.states);
    this.renderer.render(this.scene, this.camera);
    return shot;
  }
}

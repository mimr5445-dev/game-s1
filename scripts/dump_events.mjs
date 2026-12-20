// Dumps the film's combat schedule for the audio renderer (single source of
// truth: src/film/TimelineController.js).
import { EXPLOSIONS, SHOTS, CHARACTERS, charState } from '../src/film/TimelineController.js';
import { writeFileSync } from 'node:fs';
const shots = SHOTS.map(s => {
  const a = charState(CHARACTERS[s.from], s.f), b = charState(CHARACTERS[s.to], s.f);
  return { f: s.f, dist: Math.hypot(a.x - b.x, a.z - b.z) };
});
writeFileSync(new URL('../render/events.json', import.meta.url), JSON.stringify({ explosions: EXPLOSIONS, shots }));
console.log(`events: ${EXPLOSIONS.length} explosions, ${shots.length} shots`);

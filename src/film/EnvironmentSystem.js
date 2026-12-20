import * as THREE from 'three';
import { ROOM } from './config.js';

// ── The giant bedroom (400 × 500 × 280 cm) ─────────────────────────────────
// Built from shared materials; every prop is sized for real life, so the
// 10 cm soldiers read as miniatures. South wall is omitted (camera side).
const M = (c, r = .92, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
const mats = {
  floor: M(0x8a6b4a, .8), wall: M(0xb9b3a4), wall2: M(0xa8a294), wood: M(0x6e4f30, .75),
  woodLight: M(0x9a744c, .8), fabric: M(0x7a4a56, .98), fabric2: M(0x4a5a74, .98),
  white: M(0xece8dd, .95), paper: M(0xf4f1e6), metal: M(0x555a5e, .45, { metalness: .6 }),
  glass: M(0xbfd9e8, .15, { metalness: .1, transparent: true, opacity: .5 }),
  dark: M(0x33363a, .85), rug: M(0x74505a, 1), rug2: M(0x8a6270, 1),
};
function box(parent, w, h, d, x, y, z, mat, cast = true, recv = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; parent.add(m); return m;
}
function cyl(parent, rt, rb, h, x, y, z, mat, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}

export function buildEnvironment(scene) {
  const g = new THREE.Group(); scene.add(g);
  const { w, d, h } = ROOM;
  // Floor with plank seams, walls, skirting, ceiling.
  const floor = box(g, w, 2, d, 0, -1, 0, mats.floor, false);
  for (let i = -4; i <= 4; i++) box(g, 1.2, .25, d, i * 44, .12, 0, mats.wood, false);
  box(g, w, h, 4, 0, h / 2, -d / 2, mats.wall, false);
  box(g, 4, h, d, -w / 2, h / 2, 0, mats.wall2, false);
  box(g, 4, h, d * .42, w / 2, h / 2, -d * .29, mats.wall2, false);
  box(g, w, 3, d, 0, h + 1.5, 0, mats.white, false);
  box(g, w, 7, 2, 0, 3.5, -d / 2 + 3, mats.white, false);
  box(g, 2, 7, d, -w / 2 + 3, 3.5, 0, mats.white, false);
  // Picture frame + door suggestion on back wall.
  box(g, 62, 44, 2, 105, 165, -247, mats.wood); box(g, 54, 36, 1, 105, 165, -245.8, mats.fabric2, false);
  box(g, 72, 170, 3, -150, 85, -247, mats.woodLight); cyl(g, 2.4, 2.4, 2, -118, 85, -244, mats.metal);

  // ── Giant bed (west) — mattress top at y≈63 ──
  const bed = new THREE.Group(); bed.position.set(-72, 0, -85); g.add(bed);
  box(bed, 190, 22, 235, 0, 26, 0, mats.wood);
  box(bed, 196, 24, 240, 0, 49, 0, mats.white);
  box(bed, 200, 78, 9, 0, 80, -118, mats.wood);
  for (const x of [-84, 84]) for (const z of [-106, 106]) box(bed, 10, 30, 10, x, 13, z, mats.wood);
  const quiltGeo = new THREE.PlaneGeometry(180, 175, 30, 30); quiltGeo.rotateX(-Math.PI / 2);
  { const p = quiltGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, 1.6 + 1.25 * Math.sin(x * .055 + z * .02) + .8 * Math.sin(z * .07 - x * .017) + .3 * Math.cos(x * .13)); } quiltGeo.computeVertexNormals(); }
  const quilt = new THREE.Mesh(quiltGeo, mats.fabric); quilt.position.set(0, 61.5, 8); quilt.castShadow = quilt.receiveShadow = true; bed.add(quilt);
  const drape = new THREE.Mesh(new THREE.PlaneGeometry(180, 26, 30, 4), mats.fabric);
  { const p = drape.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * .11) * 1.6); drape.geometry.computeVertexNormals(); }
  drape.position.set(0, 48, 96.5); drape.castShadow = true; bed.add(drape);
  for (const x of [-38, 42]) { const pil = box(bed, 66, 10, 40, x, 66, -88, mats.white); pil.rotation.x = -.06; }

  // ── Rug (centre-south) — the main arena ──
  const rug = new THREE.Group(); rug.position.set(15, 0, 105); g.add(rug);
  box(rug, 165, 2.2, 195, 0, 1.1, 0, mats.rug, false);
  box(rug, 150, .8, 180, 0, 2.4, 0, mats.rug2, false);
  for (let i = 0; i < 9; i++) box(rug, 150, .3, 2, 0, 2.9, -80 + i * 20, mats.rug, false, false);

  // ── Wardrobe, desk + chair (east) ──
  const ward = new THREE.Group(); ward.position.set(168, 0, -185); g.add(ward);
  box(ward, 55, 200, 110, 0, 100, 0, mats.wood);
  box(ward, 2, 180, 50, -28.5, 95, -26, mats.woodLight); box(ward, 2, 180, 50, -28.5, 95, 26, mats.woodLight);
  cyl(ward, 1.6, 1.6, 14, -30, 95, -4, mats.metal); cyl(ward, 1.6, 1.6, 14, -30, 95, 4, mats.metal);
  const desk = new THREE.Group(); desk.position.set(105, 0, -150); g.add(desk);
  box(desk, 150, 5, 70, 0, 74, 0, mats.woodLight);
  for (const x of [-68, 68]) for (const z of [-28, 28]) box(desk, 6, 74, 6, x, 37, z, mats.wood);
  box(desk, 40, 28, 60, -48, 58, 0, mats.wood);
  // Books, paper stacks, mug, pencil on the desk.
  const bookCols = [0x7e3a2e, 0x2e4a7e, 0x3f6034, 0x77622a];
  bookCols.forEach((c, i) => { const b = box(desk, 26, 4.5, 34, -20 + i * 1.5, 79 + i * 4.6, -12, M(c, .85)); b.rotation.y = i * .16; });
  box(desk, 22, 30, 3, 42, 91, -22, M(0x2e4a7e, .85)).rotation.z = .1;
  const mug = cyl(desk, 5, 4.2, 11, 20, 82, 12, M(0xb8452e, .6));
  const chair = new THREE.Group(); chair.position.set(105, 0, -95); chair.rotation.y = .5; g.add(chair);
  box(chair, 48, 5, 46, 0, 46, 0, mats.dark); box(chair, 48, 55, 5, 0, 78, -22, mats.dark);
  for (const x of [-20, 20]) for (const z of [-18, 18]) cyl(chair, 1.8, 1.8, 46, x, 23, z, mats.metal);
  // Bedside table + lamp (west of bed)
  box(g, 44, 40, 36, -168, 20, 40, mats.wood);
  cyl(g, 2, 3, 26, -168, 53, 40, mats.metal);
  const shade = cyl(g, 9, 13, 14, -168, 72, 40, M(0xe8d9b0, .9, { emissive: 0xffca7a, emissiveIntensity: .55 }));
  // Floor props: giant obstacles at soldier scale.
  const pencil = new THREE.Group(); pencil.position.set(-15, 3, 48); pencil.rotation.y = .7; g.add(pencil);
  cyl(pencil, 2.6, 2.6, 42, 0, 0, 0, M(0xd8a02a, .6)).rotation.z = Math.PI / 2;
  const tipCone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 7, 12), mats.white); tipCone.rotation.z = -Math.PI / 2; tipCone.position.x = 24.5; tipCone.castShadow = true; pencil.add(tipCone);
  const cup = cyl(g, 11, 8, 20, 62, 10, -28, M(0x3a6ea8, .5)); cup.rotation.z = .35;
  box(g, 34, 24, 5, 130, 12, 60, M(0x2e4a7e, .85)).rotation.y = -.4;         // fallen book = wall
  box(g, 28, 20, 4, -95, 10, -15, M(0x7e3a2e, .85)).rotation.y = .9;          // fallen book west
  const cable = new THREE.Mesh(new THREE.TorusGeometry(16, 1.6, 8, 32, Math.PI * 1.5), mats.dark);
  cable.rotation.x = Math.PI / 2; cable.position.set(80, 1.6, 130); cable.castShadow = true; g.add(cable);
  const phone = box(g, 9, 1.6, 18, -40, 1, 165, mats.dark); phone.rotation.y = .5;
  const shoe = new THREE.Group(); shoe.position.set(-120, 0, 200); shoe.rotation.y = -.6; g.add(shoe);
  box(shoe, 13, 8, 32, 0, 4, 0, M(0xdedbd2, .85)); box(shoe, 13, 11, 12, 0, 5.5, -13, M(0xdedbd2, .85));

  // ── Window (right wall) with curtains ──
  const win = new THREE.Group(); win.position.set(196, 150, 60); win.rotation.y = -Math.PI / 2; g.add(win);
  box(win, 130, 6, 4, 0, 72, 0, mats.white, false); box(win, 130, 6, 4, 0, -72, 0, mats.white, false);
  box(win, 6, 150, 4, -62, 0, 0, mats.white, false); box(win, 6, 150, 4, 62, 0, 0, mats.white, false);
  const glassP = box(win, 112, 132, 1, 0, 0, 2, mats.glass, false);
  box(win, 4, 132, 2, 0, 0, 2.5, mats.white, false); box(win, 112, 4, 2, 0, 0, 2.5, mats.white, false);
  const curtainMat = M(0x90a4b8, .98, { side: THREE.DoubleSide });
  const mkCurtain = side => {
    const geo = new THREE.PlaneGeometry(34, 165, 10, 22); const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * .5) * 2.2);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, curtainMat); m.position.set(side * 52, -4, 7); m.castShadow = true; win.add(m); return m;
  };
  const curtains = [mkCurtain(-1), mkCurtain(1)];
  cyl(win, 1.4, 1.4, 150, 0, 82, 7, mats.metal).rotation.z = Math.PI / 2;
  // Cool daylight shaft from the window.
  const shaft = new THREE.Mesh(new THREE.PlaneGeometry(150, 120),
    new THREE.MeshBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: .07, side: THREE.DoubleSide, depthWrite: false }));
  shaft.position.set(120, 130, 60); shaft.rotation.set(.4, .9, .2); g.add(shaft);

  // Scattered papers on the floor near the desk (animated by PhysicsSystem).
  const papers = [];
  for (let i = 0; i < 7; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(21, 29), mats.paper);
    p.rotation.x = -Math.PI / 2; p.rotation.z = i * .8;
    p.position.set(55 + (i % 3) * 22, .6 + i * .12, -55 + Math.floor(i / 3) * 26);
    p.receiveShadow = true; p.castShadow = true; g.add(p); papers.push(p);
  }
  // Ceiling lamp fixture.
  const lampG = new THREE.Group(); lampG.position.set(10, ROOM.h, -40); g.add(lampG);
  cyl(lampG, 1.4, 1.4, 16, 0, -8, 0, mats.metal);
  const lampShade = cyl(lampG, 11, 24, 15, 0, -22, 0, M(0xe8e2d2, .85));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(4.5, 12, 9), M(0xfff2cf, .4, { emissive: 0xffdf9e, emissiveIntensity: 2.2 }));
  bulb.position.y = -31; lampG.add(bulb);
  return { papers, curtains, bulb, shaft, bedTopY: 61, deskTopY: 76.5 };
}

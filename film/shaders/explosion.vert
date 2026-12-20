// SANDS AND IRON — explosion particle vertex shader
// 3-phase lifecycle driven by uAge (seconds since detonation):
//   flash    0.00 - 0.10s : huge white core, bloom target
//   fireball 0.10 - 0.70s : orange #FFB000 expanding sphere
//   smoke    0.70 - 4.70s : grey, slow rise, fading
// Displacement uses seeded simplex noise (snoise) so every frame is
// a pure function of (aSeed, uAge) — no CPU integration, fully deterministic.

uniform float uAge;
uniform float uScale;
uniform float uPixelRatio;

attribute float aSeed;
attribute float aKind; // 0 = fire particle, 1 = smoke particle

varying float vPhase;   // 0 flash, 1 fireball, 2 smoke
varying float vLife;    // 0..1 within phase
varying float vSeed;

// --- Simplex noise 3D (Gustavson / Stefan Gustavson public domain style) ---
vec3 mod289(vec3 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
vec4 mod289(vec4 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
vec4 permute(vec4 x){ return mod289(((x*34.0)+1.0)*x); }
vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472090914 * r; }

float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}

void main(){
  vSeed = aSeed;
  vec3 dir = normalize(position);           // seeded unit-sphere direction
  float r  = length(position);              // seeded radius 0..1
  float age = uAge;

  // Phase selection. Smoke particles only exist in phase 2.
  float isSmoke = aKind;
  vPhase = age < 0.1 ? 0.0 : (age < 0.7 ? 1.0 : 2.0);
  if (isSmoke > 0.5 && age < 0.7) vPhase = -1.0; // hidden until smoke phase

  float tFlash = clamp(age / 0.1, 0.0, 1.0);
  float tFire  = clamp((age - 0.1) / 0.6, 0.0, 1.0);
  float tSmoke = clamp((age - 0.7) / 4.0, 0.0, 1.0);
  vLife = vPhase < 0.5 ? tFlash : (vPhase < 1.5 ? tFire : tSmoke);

  // Radial velocity with simplex-noise displacement (deterministic).
  float n = snoise(dir * 3.0 + aSeed * 17.0 + vec3(age * 0.35));
  float burst = 1.0 + 0.55 * n;

  float radius;
  vec3 offset = vec3(0.0);
  if (vPhase < 0.5) {
    radius = mix(0.1, 0.9, tFlash) * burst;                  // flash: tight white core
  } else if (vPhase < 1.5) {
    radius = mix(0.7, 2.4, tFire) * burst;                   // fireball: expansion
    offset.y = tFire * 0.25;                                 // slight buoyant rise
  } else {
    radius = mix(2.6, 4.6, tSmoke) * (0.8 + 0.4 * n);        // smoke: slow billow
    offset.y = tSmoke * 2.2;                                 // smoke column rises
  }

  vec3 world = dir * (r * radius * uScale) + offset * uScale;
  vec4 mv = modelViewMatrix * vec4(world, 1.0);

  float size = (vPhase < 0.5) ? 480.0 : (vPhase < 1.5 ? 260.0 : 300.0);
  gl_PointSize = size * uScale * (1.0 / -mv.z) * uPixelRatio;
  gl_Position = projectionMatrix * mv;
}

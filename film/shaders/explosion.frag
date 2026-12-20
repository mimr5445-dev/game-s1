// SANDS AND IRON — explosion particle fragment shader
// flash: pure white #FFFFFF (bloom target, only on the flash frames)
// fireball: #FFB000 -> deep orange falloff
// smoke: flat grey, normal blending, fading out

precision highp float;

varying float vPhase;
varying float vLife;
varying float vSeed;

void main(){
  if (vPhase < -0.5) discard; // smoke particle before its phase

  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv) * 2.0;
  float falloff = smoothstep(1.0, 0.15, d); // soft circular sprite
  if (falloff <= 0.001) discard;

  vec3 col;
  float alpha;
  if (vPhase < 0.5) {
    // FLASH — pure white, full alpha. Bloom picks this up.
    col = vec3(1.0);
    alpha = falloff * (1.0 - vLife * 0.35);
  } else if (vPhase < 1.5) {
    // FIREBALL — #FFB000 core cooling to ember
    vec3 hot  = vec3(1.0, 0.69, 0.0);   // #FFB000
    vec3 cool = vec3(0.55, 0.18, 0.03); // ember
    col = mix(hot, cool, vLife * (0.6 + 0.4 * vSeed));
    alpha = falloff * (1.0 - vLife) * 0.95;
  } else {
    // SMOKE — flat grey, gentle fade (kept thin so hundreds of overlapping
    // sprites never saturate into a white balloon)
    col = vec3(0.42, 0.42, 0.42);
    alpha = falloff * (1.0 - vLife) * 0.15;
  }

  gl_FragColor = vec4(col, alpha);
}

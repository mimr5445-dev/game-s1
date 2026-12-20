// SANDS AND IRON — vignette + color-stage tone + fade pass (final pass)
// Subtle vignette only. Also applies the per-shot ColorStage tone
// (uniform uToneColor, strength <= 0.15) and global fades:
//   uFadeBlack  0..1  fade to black (act breaks, 5B)
//   uWhiteFlash 0..1  mix to pure #FFFFFF (0B end: 3 frames, 3A impact: 2 frames)

uniform sampler2D tDiffuse;
uniform float uVignette;    // 0.28 — subtle
uniform vec3  uToneColor;   // current ColorStage color
uniform float uToneStrength;// 0.12
uniform float uFadeBlack;
uniform float uWhiteFlash;

varying vec2 vUv;

void main(){
  vec4 color = texture2D(tDiffuse, vUv);

  // Color-stage tone: gentle multiply toward the era color.
  color.rgb = mix(color.rgb, color.rgb * uToneColor * 1.6, uToneStrength);

  // Vignette: darkened corners, max ~28% at the extreme corners.
  float dist = distance(vUv, vec2(0.5));
  float vig = smoothstep(0.95, 0.35, dist);
  color.rgb *= mix(1.0 - uVignette, 1.0, vig);

  // Linear -> sRGB for screen output (EffectComposer has no OutputPass here;
  // authored palette colors were decoded to linear when written). pow(1/2.2)
  // leaves pure white and pure black exact, so flash/black frames stay true.
  color.rgb = pow(max(color.rgb, 0.0), vec3(1.0 / 2.2));

  // Global fades (applied last so flash/fade frames are exact).
  color.rgb = mix(color.rgb, vec3(0.0), uFadeBlack);
  color.rgb = mix(color.rgb, vec3(1.0), uWhiteFlash);

  gl_FragColor = color;
}

// SANDS AND IRON — chromatic aberration pass
// uAmount is 0.0 for the entire film EXCEPT exactly 4 frames at the
// 2A impact (frames 4248-4251), where it is 0.002 (the brief's maximum).

uniform sampler2D tDiffuse;
uniform float uAmount; // 0.0 normally, 0.002 on the 4 impact frames

varying vec2 vUv;

void main(){
  if (uAmount <= 0.0) {
    gl_FragColor = texture2D(tDiffuse, vUv);
    return;
  }
  vec2 dir = vUv - 0.5;
  float r = texture2D(tDiffuse, vUv + dir * uAmount).r;
  float g = texture2D(tDiffuse, vUv).g;
  float b = texture2D(tDiffuse, vUv - dir * uAmount).b;
  gl_FragColor = vec4(r, g, b, 1.0);
}

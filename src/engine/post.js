// Camera pipeline: HDR frame -> ambient occlusion -> lens depth of field -> bloom -> film grade.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { LOOKS } from './catalog.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mat = (uniforms, fs, defines = {}) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, defines });
const DEPTH = `uniform sampler2D tDepth; uniform float near, far; uniform vec2 proj;
float viewZ(vec2 uv){ float d=texture2D(tDepth,uv).x; return near*far/((far-near)*d-far); }
vec3 viewPos(vec2 uv){ float z=viewZ(uv); return vec3((uv*2.-1.)*proj*-z,z); }`;

export class Post {
  constructor(renderer) {
    this.r = renderer; this.fsq = new FullScreenQuad(); const H = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.a = new THREE.WebGLRenderTarget(4, 4, H); this.b = new THREE.WebGLRenderTarget(4, 4, H); this.ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.ao2 = this.ao.clone(); this.mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, H)); this.ups = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, H));
    this.mAO = mat({ tDepth: null, near: 0.1, far: 100, proj: new THREE.Vector2(), px: new THREE.Vector2(), radius: 0.45, frame: 0 }, `varying vec2 vUv; uniform vec2 px; uniform float radius; ${DEPTH}
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 C=(floor(vUv/px+.25)+.5)*px; vec3 P=viewPos(C); if(-P.z>far*.6){ gl_FragColor=vec4(1.); return; }
        vec3 r=viewPos(C+vec2(px.x,0.)),l=viewPos(C-vec2(px.x,0.)),u=viewPos(C+vec2(0.,px.y)),d=viewPos(C-vec2(0.,px.y));
        vec3 dx=abs(r.z-P.z)<abs(l.z-P.z)?r-P:P-l, dy=abs(u.z-P.z)<abs(d.z-P.z)?u-P:P-d; vec3 N=normalize(cross(dx,dy)); float rs=min(.12,radius/(-P.z*proj.y*2.)); float a0=h(gl_FragCoord.xy)*6.283, o=0.;
        for(int i=0;i<14;i++){ float f=(float(i)+.5)/14.; float a=a0+float(i)*2.39996; vec2 q=(floor((C+vec2(cos(a)*proj.y/proj.x,sin(a))*rs*f)/px)+.5)*px; if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) continue; vec3 v=viewPos(q)-P; float dd=length(v); o+=max(0.,dot(N,v)/dd-.12)*(1.-smoothstep(radius*.4,radius,dd)); }
        gl_FragColor=vec4(vec3(clamp(1.-o/14.*2.6,0.,1.)),1.); }`);
    this.mBlur = mat({ tAO: null, tDepth: null, near: 0.1, far: 100, proj: new THREE.Vector2(), dir: new THREE.Vector2() }, `varying vec2 vUv; uniform sampler2D tAO; uniform vec2 dir; ${DEPTH} void main(){ float z=viewZ(vUv),s=0.,w=0.; for(int i=-3;i<=3;i++){ vec2 q=vUv+dir*float(i); float k=exp(-float(i*i)*.12)*max(0.001,1.-abs(viewZ(q)-z)/(.02*-z+.05)); k=max(k,0.); s+=texture2D(tAO,q).r*k; w+=k; } gl_FragColor=vec4(vec3(w>0.?s/w:1.),1.); }`);
    this.mDof = mat({ tC: null, tAO: null, tDepth: null, near: 0.1, far: 100, proj: new THREE.Vector2(), focus: 4, coc: 0, asp: 1.7, maxR: 0.02, aoI: 1 }, `varying vec2 vUv; uniform sampler2D tC,tAO; uniform float focus,coc,asp,maxR,aoI; ${DEPTH}
      vec3 src(vec2 q){ return min(texture2D(tC,q).rgb,vec3(60.))*mix(1.,texture2D(tAO,q).r,aoI); }
      float cz(float z){ return clamp(coc*(1.-focus/z),-maxR,maxR); }
      void main(){ float z=-viewZ(vUv); vec3 c=src(vUv); if(coc<=0.){ gl_FragColor=vec4(c,1.); return; } float c0=abs(cz(z)); vec3 acc=c; float tot=1.; float ang=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283;
        float R=c0; for(int i=0;i<10;i++){ float a=float(i)*.628+.3; vec2 q=vUv+vec2(cos(a)/asp,sin(a))*maxR*(mod(float(i),2.)<.5?.9:.45); float zq=-viewZ(q); if(zq<z*.97) R=max(R,abs(cz(zq))); } if(R<.0007){ gl_FragColor=vec4(c,1.); return; }
        for(int i=1;i<TAPS;i++){ float f=sqrt(float(i)/float(TAPS)); float a=ang+float(i)*2.39996; vec2 q=vUv+vec2(cos(a)/asp,sin(a))*f*R; float zq=-viewZ(q), cq=abs(cz(zq)); float r=f*R; float reach=zq>z*1.02?min(cq,c0):cq; float w=smoothstep(r-R*.15-.0004,r+.0002,reach); vec3 k=src(q); acc+=k*w; tot+=w; }
        gl_FragColor=vec4(acc/tot,1.); }`, { TAPS: 40 });
    this.mDown = mat({ t: null, px: new THREE.Vector2(), thr: 0 }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float thr; vec3 s(vec2 o){ vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(40.)); return thr>0.?c*smoothstep(thr*.6,thr*1.6,max(c.r,max(c.g,c.b))):c; } void main(){ gl_FragColor=vec4((s(vec2(0.))*4.+s(vec2(1.))+s(vec2(-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.)))/8.,1.); }`);
    this.mUp = mat({ t: null, tB: null, px: new THREE.Vector2() }, `varying vec2 vUv; uniform sampler2D t,tB; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){ float w=(x==0?2.:1.)*(y==0?2.:1.)/16.; c+=texture2D(t,vUv+vec2(x,y)*px).rgb*w; } gl_FragColor=vec4(texture2D(tB,vUv).rgb+c,1.); }`);
    this.mOut = mat({ t: null, tBloom: null, bloom: 0.05, exposure: 1, con: 1, sat: 1, temp: 0, tint: new THREE.Vector3(1, 1, 1), shadow: new THREE.Vector3(1, 1, 1), lift: 0, vig: 0.2, grain: 0.03, seed: 0, fade: 1, bars: 0, res: new THREE.Vector2() }, `varying vec2 vUv; uniform sampler2D t,tBloom; uniform float bloom,exposure,con,sat,temp,lift,vig,grain,seed,fade,bars; uniform vec3 tint,shadow; uniform vec2 res;
      const mat3 IN=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859);
      const mat3 OUTM=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405);
      vec3 curve(vec3 x){ vec3 a=x*x,b=a*a; return 15.5*b*a-40.14*b*x+31.96*b-6.868*a*x+.4298*a+.1191*x-.00232; }
      const mat3 R1=mat3(.6274,.0691,.0164,.3293,.9195,.0880,.0433,.0113,.8956), R2=mat3(1.6605,-.1246,-.0182,-.5876,1.1329,-.1006,-.0728,-.0083,1.1187);
      vec3 agx(vec3 c){ c=R1*c; c=IN*c; c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.); c=curve(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(1.18)); l=dot(c,vec3(.2126,.7152,.0722)); c=l+(c-l)*1.22; c=OUTM*c; c=pow(max(vec3(0.),c),vec3(2.2)); return clamp(R2*c,0.,1.); }
      vec3 srgb(vec3 c){ return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); }
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031+seed*.071); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec3 c=mix(texture2D(t,vUv).rgb,texture2D(tBloom,vUv).rgb*.2,bloom); vec2 d=(vUv-.5)*vec2(1.,.8); c*=mix(1.,1.-smoothstep(.12,.62,dot(d,d)*2.2),vig); c*=exposure*tint*vec3(1.+temp*.5,1.,1.-temp*.6);
        c=srgb(agx(c)); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,sat); c=mix(c*shadow,c,smoothstep(0.,.6,l)); c=(c-.42)*con+.42+lift; c+=(h(gl_FragCoord.xy)-.5)*grain*(1.-.5*l); c*=fade; if(abs(vUv.y-.5)>.5-bars) c=vec3(0.); gl_FragColor=vec4(clamp(c,0.,1.),1.); }`);
    this.size(1280, 720);
  }
  size(w, h, samples = 4, taps = 40) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (this.w === w && this.h === h && this.main.samples === samples && this.mDof.defines.TAPS === taps) return; if (this.main.samples !== samples) { this.main.samples = samples; this.main.dispose(); } if (this.mDof.defines.TAPS !== taps) { this.mDof.defines.TAPS = taps; this.mDof.needsUpdate = true; } this.w = w; this.h = h;
    this.main.setSize(w, h); this.a.setSize(w, h); this.b.setSize(w, h); this.ao.setSize(w >> 1, h >> 1); this.ao2.setSize(w >> 1, h >> 1); let x = w >> 1, y = h >> 1; this.mips.forEach((m, i) => { m.setSize(Math.max(2, x), Math.max(2, y)); this.ups[i].setSize(Math.max(2, x), Math.max(2, y)); x >>= 1; y >>= 1; });
  }
  pass(m, target) { this.fsq.material = m; this.r.setRenderTarget(target); this.fsq.render(this.r); }
  /** `o`: {focus, coc (fraction of frame height), look, exposure, vignette, grain, bloom, ao, fade, bars, seed} */
  render(scene, camera, o, target = null) {
    const r = this.r; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    const proj = this._p ||= new THREE.Vector2(); proj.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]); const D = this.main.depthTexture;
    for (const m of [this.mAO, this.mBlur, this.mDof]) { m.uniforms.tDepth.value = D; m.uniforms.near.value = camera.near; m.uniforms.far.value = camera.far; m.uniforms.proj.value.copy(proj); }
    if (o.ao !== false) { this.mAO.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.mAO, this.ao); this.mBlur.uniforms.tAO.value = this.ao.texture; this.mBlur.uniforms.dir.value.set(2 / this.w, 0); this.pass(this.mBlur, this.ao2); this.mBlur.uniforms.tAO.value = this.ao2.texture; this.mBlur.uniforms.dir.value.set(0, 2 / this.h); this.pass(this.mBlur, this.ao); }
    const u = this.mDof.uniforms; u.tC.value = this.main.texture; u.tAO.value = this.ao.texture; u.aoI.value = o.ao === false ? 0 : o.aoI ?? 0.85; u.focus.value = o.focus || 4; u.coc.value = o.coc || 0; u.asp.value = this.w / this.h; u.maxR.value = 0.024; this.pass(this.mDof, this.a);
    let t = this.a; this.mips.forEach((m, i) => { this.mDown.uniforms.t.value = t.texture; this.mDown.uniforms.px.value.set(1 / t.width, 1 / t.height); this.mDown.uniforms.thr.value = i ? 0 : 0.9; this.pass(this.mDown, m); t = m; });
    let up = this.mips[4]; for (let i = 3; i >= 0; i--) { this.mUp.uniforms.t.value = up.texture; this.mUp.uniforms.tB.value = this.mips[i].texture; this.mUp.uniforms.px.value.set(1 / up.width, 1 / up.height); this.pass(this.mUp, this.ups[i]); up = this.ups[i]; }
    const L = LOOKS[o.look] || LOOKS.natural, q = this.mOut.uniforms; q.t.value = this.a.texture; q.tBloom.value = up.texture; q.bloom.value = (o.bloom ?? 0.35) * 0.3; q.exposure.value = o.exposure ?? 1; q.con.value = L.con; q.sat.value = L.sat; q.temp.value = L.temp + (o.temp || 0); q.tint.value.fromArray(L.tint); q.shadow.value.fromArray(L.shadow || [1, 1, 1]); q.lift.value = L.lift; q.vig.value = o.vignette ?? 0.25; q.grain.value = o.grain ?? 0.03; q.seed.value = o.seed || 0; q.fade.value = o.fade ?? 1; q.bars.value = o.bars || 0; this.pass(this.mOut, target); r.setRenderTarget(null);
  }
}

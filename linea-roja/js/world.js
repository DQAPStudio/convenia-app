/* Línea Roja · mundo 3D: una vuelta nocturna a un circuito inventado.
   Three.js r149 (UMD). Todo es procedural salvo las fotos de las pantallas. */
(function () {
  'use strict';
  const T = window.THREE;
  if (!T) return;

  const UP = new T.Vector3(0, 1, 0);
  const RAW = [[-150,0],[150,0],[330,0],[390,12],[410,55],[385,95],[330,120],[290,150],[300,200],[345,245],[420,270],[490,310],[505,380],[470,440],[390,460],[200,470],[40,470],[-30,455],[-55,415],[-20,380],[60,370],[110,345],[120,300],[95,255],[30,230],[-40,235],[-110,220],[-180,170],[-215,100],[-205,40],[-175,8]];
  const SCALE = 1.55, N = 3000, HW = 6.5;

  // Pantallas gigantes junto a la pista, una por capítulo.
  const SCREENS = [
    { img: 'img/pista.jpg',   ar: 16 / 9, u: 0.020, side: 1,  lat: 15, y: 6,   h: 9.5, view: -0.006, glow: 0xbcd4ff },
    { img: 'img/grada.jpg',   ar: 16 / 9, u: 0.212, side: -1, lat: 26, y: 7,   h: 12,  view: 0.150,  glow: 0xe8eeff },
    { img: 'img/piloto.jpg',  ar: 0.8,    u: 0.352, side: 1,  lat: 20, y: 5,   h: 13,  view: 0.300,  glow: 0xffffff },
    { img: 'img/corte.jpg',   ar: 1600 / 576, u: 0.655, side: -1, lat: 28, y: 6, h: 10, view: 0.580, glow: 0xff3322 },
    { img: 'img/barrido.jpg', ar: 16 / 9, u: 0.800, side: 1,  lat: 20, y: 5.5, h: 10,  view: 0.745,  glow: 0xffd9a8 },
    { img: 'img/niebla.jpg',  ar: 16 / 9, u: 0.968, side: -1, lat: 24, y: 6,   h: 11,  view: 0.915,  glow: 0x7fb4ff }
  ];

  function elev(u) { const t = Math.PI * 2 * u; return 4.5 * Math.sin(t + 0.6) + 2.4 * Math.sin(3 * t + 1.3) + 1.0 * Math.sin(7 * t + 0.2); }
  function smooth(a, r) { const n = a.length, o = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = -r; k <= r; k++) s += a[(i + k + n) % n]; o[i] = s / (2 * r + 1); } return o; }

  // ---------- Trazado (también lo usan el mapa y el minimapa) ----------
  let TRACK = null;
  function trackData() {
    if (TRACK) return TRACK;
    const curve = new T.CatmullRomCurve3(RAW.map(p => new T.Vector3(p[0] * SCALE, 0, p[1] * SCALE)), true, 'centripetal');
    const sp = curve.getSpacedPoints(N), P = [], Tg = [], R = [];
    for (let i = 0; i < N; i++) { const p = sp[i].clone(); p.y = elev(i / N); P.push(p); }
    let L = 0; for (let i = 0; i < N; i++) L += P[i].distanceTo(P[(i + 1) % N]);
    const ds = L / N;
    for (let i = 0; i < N; i++) {
      const t = P[(i + 1) % N].clone().sub(P[(i - 1 + N) % N]).normalize();
      Tg.push(t); R.push(new T.Vector3().crossVectors(t, UP).normalize());
    }
    const K = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = Tg[(i - 4 + N) % N], b = Tg[(i + 4) % N];
      K[i] = Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z) / (8 * ds);
    }
    const Ks = smooth(K, 30);
    // Curvas: tramos con radio < 320 m; el vértice es el punto de más curvatura.
    const TH = 1 / 320, corners = [];
    let start = 0; while (Math.abs(Ks[start]) > TH && start < N - 1) start++;
    let i0 = -1;
    for (let a = 0; a <= N; a++) {
      const i = (start + a) % N, inC = a < N && Math.abs(Ks[i]) > TH;
      if (inC && i0 < 0) i0 = a;
      if (!inC && i0 >= 0) {
        let best = -1, bi = 0;
        for (let b = i0; b < a; b++) { const j = (start + b) % N; if (Math.abs(Ks[j]) > best) { best = Math.abs(Ks[j]); bi = j; } }
        if ((a - i0) * ds > 25) corners.push({ i: bi, u: bi / N, sign: Math.sign(Ks[bi]), r: 1 / best });
        i0 = -1;
      }
    }
    corners.sort((x, y) => x.u - y.u);
    let run = 0, best = 0;
    for (let a = 0; a < N * 2; a++) { const i = (start + a) % N; if (Math.abs(Ks[i]) < 1 / 700) { run++; if (run > best) best = run; } else run = 0; }
    let ymin = 1e9, ymax = -1e9; P.forEach(p => { if (p.y < ymin) ymin = p.y; if (p.y > ymax) ymax = p.y; });
    const pts2d = []; for (let i = 0; i < N; i += 6) pts2d.push([P[i].x, P[i].z]);
    TRACK = { P, Tg, R, Ks, L, ds, corners, straight: Math.min(best, N) * ds, elev: ymax - ymin, pts2d, N, screens: SCREENS.map(s => s.u) };
    return TRACK;
  }

  function sample(u, o) {
    const tr = TRACK, f = (((u % 1) + 1) % 1) * N, i0 = Math.floor(f) % N, i1 = (i0 + 1) % N, t = f - Math.floor(f);
    o.p.lerpVectors(tr.P[i0], tr.P[i1], t);
    o.t.lerpVectors(tr.Tg[i0], tr.Tg[i1], t).normalize();
    o.r.lerpVectors(tr.R[i0], tr.R[i1], t).normalize();
    o.k = tr.Ks[i0] * (1 - t) + tr.Ks[i1] * t;
    return o;
  }

  // ---------- GLSL común ----------
  const COMMON = `
uniform float uTime; uniform float uPower; uniform vec3 uCam; uniform vec3 uDir; uniform float uHead;
uniform vec3 uFogC; uniform float uFogD; uniform float uLen;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float headl(vec3 w){ vec3 r = w - uCam; float a = dot(r.xz, uDir.xz); float l = dot(r.xz, vec2(-uDir.z, uDir.x));
  float sp = 1.5 + max(a, 0.0)*0.30; return uHead*smoothstep(0.5, 6.0, a)*exp(-max(a, 0.0)/60.0)*exp(-(l*l)/(sp*sp)); }
float powerOn(float t0){ float x = clamp((uPower - t0)/0.28, 0.0, 1.0);
  float fl = step(0.42, hash(vec2(t0*13.1, floor(uPower*26.0)))); return x >= 1.0 ? 1.0 : x*fl; }
vec3 fogit(vec3 c, float d){ return mix(c, uFogC, 1.0 - exp(-d*uFogD)); }
`;

  const SURF_VS = `
attribute float aLight; attribute float aT0;
varying vec2 vUv; varying vec3 vW; varying float vL; varying float vD;
${COMMON}
void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position, 1.0); vW = w.xyz;
  vL = aLight*powerOn(aT0); vec4 mv = viewMatrix*w; vD = -mv.z; gl_Position = projectionMatrix*mv; }`;

  const SURF_HEAD = `varying vec2 vUv; varying vec3 vW; varying float vL; varying float vD;\n${COMMON}\n`;

  const TRACK_FS = SURF_HEAD + `
void main(){
  float lat = vUv.x, s = vUv.y;
  float far = smoothstep(5.0, 28.0, vD);
  float n = noise(vW.xz*0.7)*0.5 + mix(noise(vW.xz*3.7), 0.5, far*0.7)*0.32 + mix(hash(floor(vW.xz*14.0)), 0.5, far)*0.18;
  vec3 asph = vec3(0.040, 0.042, 0.048)*(0.74 + n*0.5);
  float rub = exp(-pow((lat - 0.5)/0.16, 2.0));
  asph *= 1.0 - rub*0.18;
  float w = 0.0155;
  float e = 1.0 - smoothstep(0.0, w*0.5, abs(lat - 0.035) - w*0.5);
  e = max(e, 1.0 - smoothstep(0.0, w*0.5, abs(lat - 0.965) - w*0.5));
  vec3 paint = vec3(0.40, 0.40, 0.39);
  vec3 col = mix(asph, paint, e);
  float dS = min(s, uLen - s);
  if (dS < 1.6) { float ch = mod(floor(lat*13.0/0.8) + floor(s/0.8), 2.0); col = mix(asph*0.5, paint*1.15, ch); }
  float bh = uLen - s;
  if (bh > 5.0 && bh < 64.0) {
    float k = mod(bh, 8.0), sd = mod(floor(bh/8.0), 2.0), cx = sd < 0.5 ? 0.30 : 0.70;
    float bar = step(k, 0.2)*step(abs(lat - cx), 0.11);
    float leg = step(k, 1.5)*step(abs(abs(lat - cx) - 0.11), 0.012);
    col = mix(col, paint, max(bar, leg));
  }
  float h = headl(vW);
  vec3 lit = col*(0.045 + vL*vec3(3.0, 3.15, 3.45) + h*vec3(5.6, 5.3, 4.8));
  float g = pow(noise(vW.xz*9.0 + 3.1), 10.0)*(1.0 - far*0.85);
  lit += (vec3(0.8, 0.86, 1.0)*vL*0.16 + vec3(1.0, 0.95, 0.85)*h*0.14)*g;
  gl_FragColor = vec4(fogit(lit, vD), 1.0);
}`;

  const KERB_FS = SURF_HEAD + `
void main(){
  float st = mod(floor(vUv.y/2.2), 2.0);
  vec3 c = st < 0.5 ? vec3(0.62, 0.045, 0.03) : vec3(0.55, 0.55, 0.53);
  c *= 0.7 + 0.3*(1.0 - smoothstep(0.25, 1.0, vUv.x));
  float h = headl(vW);
  gl_FragColor = vec4(fogit(c*(0.06 + vL*3.6 + h*6.0), vD), 1.0);
}`;

  const GRASS_FS = SURF_HEAD + `
void main(){
  float n = noise(vW.xz*0.35)*0.6 + noise(vW.xz*2.3)*0.4;
  vec3 c = vec3(0.020, 0.031, 0.022)*(0.7 + n*0.6);
  float h = headl(vW);
  vec3 lit = c*(0.16 + vL*4.2 + h*4.6);
  lit = mix(lit, uFogC, smoothstep(0.55, 1.0, vUv.x));
  gl_FragColor = vec4(fogit(lit, vD), 1.0);
}`;

  const WALL_FS = SURF_HEAD + `
void main(){
  float y = vUv.x;
  vec3 c = vec3(0.05, 0.05, 0.056);
  float band = smoothstep(0.40, 0.45, y)*(1.0 - smoothstep(0.82, 0.87, y));
  c = mix(c, vec3(0.17, 0.18, 0.19), band);
  c *= 1.0 - step(mod(vUv.y, 4.0), 0.14)*0.45;
  float h = headl(vW)*1.3;
  vec3 lit = c*(0.08 + vL*2.6 + h*4.6) + vec3(1.0)*band*h*h*0.3;
  gl_FragColor = vec4(fogit(lit, vD), 1.0);
}`;

  const BASIC_VS = `varying vec2 vUv; varying float vD; varying vec3 vW;
void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix*w; vD = -mv.z; gl_Position = projectionMatrix*mv; }`;

  const DARK_FS = `uniform vec3 uColor; varying vec2 vUv; varying float vD; varying vec3 vW;\n${COMMON}
void main(){ vec3 c = uColor*(0.8 + 0.4*noise(vW.xz*0.3 + vW.y*0.5)); gl_FragColor = vec4(fogit(c, vD), 1.0); }`;

  const HEAD_VS = `attribute float aT0; varying float vOn; varying float vD;\n${COMMON}
void main(){ vOn = powerOn(aT0); vec4 mv = modelViewMatrix*vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix*mv; }`;
  const HEAD_FS = `uniform vec3 uColor; varying float vOn; varying float vD;\n${COMMON}
void main(){ gl_FragColor = vec4(fogit(mix(vec3(0.03), uColor, vOn), vD*0.4), 1.0); }`;

  const GLOW_VS = `attribute float aT0; attribute float aSize; attribute vec3 aColor; uniform float uScale; uniform float uMaxPt;
varying vec3 vC;\n${COMMON}
void main(){ float on = aT0 < 0.0 ? 1.0 : powerOn(aT0); vec4 mv = modelViewMatrix*vec4(position, 1.0); float d = max(-mv.z, 0.5);
  vC = aColor*on*exp(-d*uFogD*0.55); gl_PointSize = clamp(aSize*uScale/d, 1.0, uMaxPt); gl_Position = projectionMatrix*mv; }`;
  const GLOW_FS = `varying vec3 vC;
void main(){ vec2 q = gl_PointCoord - 0.5; float d2 = dot(q, q)*4.0; float a = exp(-d2*5.0)*0.5 + exp(-d2*40.0)*0.9;
  gl_FragColor = vec4(vC*a, 1.0); }`;

  const CONE_VS = `attribute float aT0; attribute float aAlong;
varying float vOn; varying float vA; varying vec3 vN; varying vec3 vW; varying float vD;\n${COMMON}
void main(){ vOn = powerOn(aT0); vA = aAlong; vN = normalize(mat3(modelMatrix)*normal);
  vec4 w = modelMatrix*vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix*w; vD = -mv.z; gl_Position = projectionMatrix*mv; }`;
  const CONE_FS = `uniform vec3 uColor; uniform float uStr;
varying float vOn; varying float vA; varying vec3 vN; varying vec3 vW; varying float vD;\n${COMMON}
void main(){ vec3 V = normalize(uCam - vW); float ndv = abs(dot(normalize(vN), V));
  float i = pow(ndv, 2.2)*pow(1.0 - vA, 0.35)*(1.0 - smoothstep(0.65, 1.0, vA));
  i *= smoothstep(2.0, 14.0, vD)*exp(-vD*uFogD*0.7);
  float dust = 0.7 + 0.3*noise(vW.xz*0.12 + vec2(vW.y*0.2, uTime*0.07));
  gl_FragColor = vec4(uColor*i*uStr*vOn*dust, 1.0); }`;

  const TRAIL_FS = `uniform vec3 uColor; uniform float uSpeed; uniform float uOff; uniform float uBase; uniform float uShow;
varying vec2 vUv; varying float vD; varying vec3 vW;\n${COMMON}
void main(){ float pr = sin(3.14159*vUv.x); pr *= pr; float s = vUv.y, tot = 0.0;
  for (int k = 0; k < 5; k++) { float hd = mod(uOff + float(k)*uLen/5.0 + uTime*uSpeed, uLen); float dd = mod(hd - s + uLen, uLen); tot += exp(-dd/48.0); }
  float b = uBase + tot*1.7;
  float f = smoothstep(4.0, 22.0, vD)*exp(-vD*uFogD*0.75);
  gl_FragColor = vec4(uColor*b*pr*f*uShow, 1.0); }`;

  const SCREEN_FS = `uniform sampler2D uMap; uniform float uOn; uniform vec2 uGrid;
varying vec2 vUv; varying float vD; varying vec3 vW;\n${COMMON}
void main(){ vec3 c = texture2D(uMap, vUv).rgb;
  vec2 g = fract(vUv*uGrid); float led = smoothstep(0.0, 0.2, g.x)*(1.0 - smoothstep(0.8, 1.0, g.x))*smoothstep(0.0, 0.2, g.y)*(1.0 - smoothstep(0.8, 1.0, g.y));
  float near = 1.0 - smoothstep(14.0, 70.0, vD);
  c *= mix(1.0, 0.55 + 0.65*led, near*0.55);
  c *= (0.965 + 0.035*sin(vUv.y*700.0 + uTime*3.0))*1.18;
  vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q)*0.45;
  c = mix(vec3(0.012), c, uOn);
  c = mix(c, uFogC, (1.0 - exp(-vD*uFogD))*0.3);
  gl_FragColor = vec4(c, 1.0); }`;

  const HALO_FS = `uniform vec3 uColor; uniform float uOn; uniform float uStr; varying vec2 vUv; varying float vD; varying vec3 vW;\n${COMMON}
void main(){ vec2 q = (vUv - 0.5)*2.0; float r = length(q*vec2(1.0, 1.15)); float a = exp(-r*r*2.6)*(1.0 - smoothstep(0.8, 1.0, r));
  gl_FragColor = vec4(uColor*a*uOn*uStr*exp(-vD*uFogD*0.5), 1.0); }`;

  const FACADE_FS = `varying vec2 vUv; varying float vD; varying vec3 vW; uniform vec2 uSize;\n${COMMON}
void main(){ vec2 p = vUv*uSize; float cell = floor(p.x/13.0); float cx = mod(p.x, 13.0);
  vec3 c = vec3(0.035, 0.036, 0.04);
  float door = step(1.2, cx)*step(cx, 11.8)*step(p.y, 4.6);
  float lit = step(0.32, hash(vec2(cell, 3.7)));
  vec3 inside = mix(vec3(0.95, 0.9, 0.8), vec3(0.72, 0.82, 1.0), hash(vec2(cell, 9.1)))*(0.35 + 0.65*(1.0 - p.y/4.6));
  inside *= 0.55 + 0.45*smoothstep(0.0, 1.2, cx)*(1.0 - smoothstep(11.8, 13.0, cx));
  c = mix(c, mix(vec3(0.02), inside*0.95, lit), door);
  float wx = mod(p.x, 2.6), wy = p.y;
  float win = step(0.25, wx)*step(wx, 2.35)*step(6.0, wy)*step(wy, 8.2);
  float wl = step(0.45, hash(vec2(floor(p.x/2.6), 1.3)));
  c = mix(c, vec3(0.85, 0.9, 1.0)*0.55*wl + vec3(0.02)*(1.0 - wl), win);
  float strip = step(9.2, wy)*step(wy, 9.55);
  c = mix(c, vec3(1.6, 0.12, 0.08), strip);
  float on = clamp(uPower - 0.3, 0.0, 1.0);
  c = mix(vec3(0.03)*(door + win), c, on);
  gl_FragColor = vec4(fogit(c, vD), 1.0); }`;

  const STAND_FS = `varying vec2 vUv; varying float vD; varying vec3 vW; uniform float uTop; uniform float uBase;\n${COMMON}
void main(){ float t = clamp((vW.y - uBase)/uTop, 0.0, 1.0);
  vec3 c = vec3(0.028, 0.030, 0.036) + vec3(0.30, 0.33, 0.40)*pow(t, 3.0)*clamp(uPower - 0.6, 0.0, 1.0)*0.35;
  c *= 0.8 + 0.4*noise(vW.xz*0.7);
  gl_FragColor = vec4(fogit(c, vD), 1.0); }`;

  const LAMP_VS = `attribute float aIdx; uniform float uLit; uniform float uOut; varying float vOn; varying float vD;
void main(){ vOn = step(aIdx + 0.5, uLit)*(1.0 - uOut); vec4 mv = modelViewMatrix*vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix*mv; }`;
  const LAMP_FS = `varying float vOn; varying float vD;
void main(){ gl_FragColor = vec4(mix(vec3(0.09, 0.012, 0.01), vec3(3.4, 0.14, 0.07), vOn), 1.0); }`;
  const LAMPGLOW_VS = `attribute float aIdx; uniform float uLit; uniform float uOut; uniform float uScale; uniform float uMaxPt; varying vec3 vC;
void main(){ float on = step(aIdx + 0.5, uLit)*(1.0 - uOut); vec4 mv = modelViewMatrix*vec4(position, 1.0); float d = max(-mv.z, 0.5);
  vC = vec3(1.0, 0.07, 0.03)*on*1.4; gl_PointSize = clamp(2.6*uScale/d, 1.0, uMaxPt); gl_Position = projectionMatrix*mv; }`;

  const SKY_VS = `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }`;
  const SKY_FS = `varying vec3 vP; uniform vec3 uCity;
void main(){ vec3 d = normalize(vP); float e = d.y;
  vec3 c = mix(vec3(0.040, 0.045, 0.064), vec3(0.008, 0.010, 0.020), smoothstep(-0.04, 0.5, e));
  vec2 h = d.xz/max(length(d.xz), 1e-4);
  float city = pow(max(dot(h, normalize(uCity.xz)), 0.0), 8.0)*exp(-max(e, 0.0)*16.0);
  c += vec3(0.22, 0.10, 0.05)*city*0.5;
  c += vec3(0.05, 0.06, 0.09)*exp(-abs(e)*28.0)*0.5;
  c = mix(c, vec3(0.006, 0.007, 0.010), 1.0 - smoothstep(-0.1, 0.0, e));
  gl_FragColor = vec4(c, 1.0); }`;
  const HILL_FS = `varying vec2 vUv; varying float vD; varying vec3 vW; uniform vec3 uCenter;
void main(){ vec2 r = vW.xz - uCenter.xz; float a = atan(r.y, r.x);
  float h = 0.24 + 0.09*sin(a*3.0 + 1.0) + 0.05*sin(a*7.0 + 2.3) + 0.025*sin(a*17.0 + 0.4) + 0.012*sin(a*43.0);
  if (vUv.y > h) discard;
  vec3 c = mix(vec3(0.007, 0.008, 0.011), vec3(0.016, 0.018, 0.026), smoothstep(0.55, 1.0, vUv.y/h));
  gl_FragColor = vec4(c, 1.0); }`;
  const STAR_VS = `attribute float aSize; attribute float aPh; uniform float uTime; uniform float uMaxPt; varying float vB;
void main(){ vB = 0.55 + 0.45*sin(uTime*(0.8 + aPh*2.0) + aPh*40.0); vec4 mv = modelViewMatrix*vec4(position, 1.0);
  gl_PointSize = clamp(aSize, 1.0, uMaxPt); gl_Position = projectionMatrix*mv; }`;
  const STAR_FS = `varying float vB; void main(){ vec2 q = gl_PointCoord - 0.5; float a = exp(-dot(q, q)*24.0); gl_FragColor = vec4(vec3(0.78, 0.84, 1.0)*a*vB*0.85, 1.0); }`;
  const MOON_FS = `void main(){ vec2 q = (gl_PointCoord - 0.5)*2.0; float d = length(q); float disc = 1.0 - smoothstep(0.40, 0.42, d);
  float cut = smoothstep(0.40, 0.42, length(q - vec2(0.17, -0.10))); float halo = exp(-d*d*3.0)*0.12;
  gl_FragColor = vec4(vec3(0.95, 0.93, 0.88)*(disc*cut*1.1 + halo), 1.0); }`;
  const DUST_VS = `uniform float uScale; varying float vB;\n${COMMON}
void main(){ vec3 p = mod(position - uCam + 35.0, 70.0) - 35.0 + uCam; vec4 mv = viewMatrix*vec4(p, 1.0); float d = max(-mv.z, 0.5);
  vB = (0.03 + headl(p)*0.9)*exp(-d*0.045); gl_PointSize = clamp(0.06*uScale/d, 1.0, 6.0); gl_Position = projectionMatrix*mv; }`;
  const DUST_FS = `varying float vB; void main(){ vec2 q = gl_PointCoord - 0.5; float a = exp(-dot(q, q)*12.0); gl_FragColor = vec4(vec3(0.9, 0.92, 1.0)*vB*a, 1.0); }`;

  const POST_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const BRIGHT_FS = `uniform sampler2D tMap; uniform vec2 uTex; varying vec2 vUv;
void main(){ vec3 c = (texture2D(tMap, vUv + uTex*vec2(-1.0, -1.0)).rgb + texture2D(tMap, vUv + uTex*vec2(1.0, -1.0)).rgb
  + texture2D(tMap, vUv + uTex*vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + uTex*vec2(1.0, 1.0)).rgb)*0.25;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor = vec4(c*smoothstep(0.42, 0.95, l), 1.0); }`;
  const BLUR_FS = `uniform sampler2D tMap; uniform vec2 uDirT; varying vec2 vUv;
void main(){ vec3 c = texture2D(tMap, vUv).rgb*0.227;
  c += (texture2D(tMap, vUv + uDirT*1.38).rgb + texture2D(tMap, vUv - uDirT*1.38).rgb)*0.316;
  c += (texture2D(tMap, vUv + uDirT*3.23).rgb + texture2D(tMap, vUv - uDirT*3.23).rgb)*0.070;
  gl_FragColor = vec4(c, 1.0); }`;
  const FINAL_FS = `uniform sampler2D tScene; uniform sampler2D tBloom; uniform vec2 uRes; uniform float uTime; uniform float uSpeed;
uniform float uFlash; uniform float uFade; uniform float uBloom; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453); }
void main(){ vec2 c = vUv - 0.5; float r = length(c); vec2 dir = c/max(r, 1e-4);
  float ca = (0.0009 + uSpeed*0.0055)*r;
  vec3 col = vec3(texture2D(tScene, vUv - dir*ca).r, texture2D(tScene, vUv).g, texture2D(tScene, vUv + dir*ca).b);
  if (uSpeed > 0.04) { vec3 acc = col; float k = uSpeed*0.016*smoothstep(0.12, 0.7, r);
    for (int i = 1; i < 6; i++) { acc += texture2D(tScene, 0.5 + c*(1.0 - float(i)*k)).rgb; }
    col = mix(col, acc/6.0, smoothstep(0.08, 0.5, r)); }
  col += texture2D(tBloom, vUv).rgb*uBloom;
  col *= mix(1.0, 1.0 - smoothstep(0.22, 0.92, r), 0.6);
  col += (h(vUv*uRes + fract(uTime)*91.7) - 0.5)*0.032;
  col += vec3(1.0, 0.25, 0.18)*uFlash*0.55;
  gl_FragColor = vec4(col*uFade, 1.0); }`;

  // ---------- Utilidades de geometría ----------
  function mat(vs, fs, uniforms, o) { return new T.ShaderMaterial(Object.assign({ vertexShader: vs, fragmentShader: fs, uniforms }, o || {})); }
  const ADD = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };

  function merge(parts, extras) {
    let count = 0;
    parts.forEach(p => { p.g = p.geo.index ? p.geo.toNonIndexed() : p.geo; count += p.g.attributes.position.count; });
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uvs = new Float32Array(count * 2), ex = {};
    (extras || []).forEach(e => { ex[e] = new Float32Array(count); });
    const v = new T.Vector3(), n = new T.Vector3(), nm = new T.Matrix3();
    let o = 0;
    parts.forEach(p => {
      const P = p.g.attributes.position, Nn = p.g.attributes.normal, Uv = p.g.attributes.uv;
      nm.getNormalMatrix(p.m);
      for (let k = 0; k < P.count; k++, o++) {
        v.fromBufferAttribute(P, k);
        (extras || []).forEach(e => { ex[e][o] = typeof p.a[e] === 'function' ? p.a[e](v) : p.a[e]; });
        v.applyMatrix4(p.m); pos[o * 3] = v.x; pos[o * 3 + 1] = v.y; pos[o * 3 + 2] = v.z;
        if (Nn) { n.fromBufferAttribute(Nn, k).applyMatrix3(nm).normalize(); nor[o * 3] = n.x; nor[o * 3 + 1] = n.y; nor[o * 3 + 2] = n.z; }
        if (Uv) { uvs[o * 2] = Uv.getX(k); uvs[o * 2 + 1] = Uv.getY(k); }
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.BufferAttribute(uvs, 2));
    Object.keys(ex).forEach(e => g.setAttribute(e, new T.BufferAttribute(ex[e], 1)));
    return g;
  }

  function points(list) {
    const n = list.length, pos = new Float32Array(n * 3), t0 = new Float32Array(n), sz = new Float32Array(n), col = new Float32Array(n * 3);
    list.forEach((q, i) => { pos.set([q.p.x, q.p.y, q.p.z], i * 3); t0[i] = q.t0 == null ? -1 : q.t0; sz[i] = q.s; col.set([q.c.r, q.c.g, q.c.b], i * 3); });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('aT0', new T.BufferAttribute(t0, 1));
    g.setAttribute('aSize', new T.BufferAttribute(sz, 1));
    g.setAttribute('aColor', new T.BufferAttribute(col, 3));
    return g;
  }

  // ---------- Creación del mundo ----------
  function create(canvas, opts) {
    opts = opts || {};
    const tr = trackData(), low = !!opts.low;
    let renderer;
    try { renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' }); }
    catch (e) { return null; }
    const gl = renderer.getContext();
    if (!gl) return null;
    const maxPt = Math.max(16, Math.min(512, (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || [1, 64])[1] || 64));
    const dprMax = low ? 1.25 : 1.75, adaptive = !opts.fixedDpr;
    let dpr = opts.fixedDpr || Math.min(window.devicePixelRatio || 1, dprMax);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x05060a, 1);
    renderer.autoClear = true;

    const scene = new T.Scene();
    const cam = new T.PerspectiveCamera(62, 1, 0.5, 7000);
    scene.add(cam);

    const U = {
      uTime: { value: 0 }, uPower: { value: 0 }, uCam: { value: new T.Vector3() }, uDir: { value: new T.Vector3(1, 0, 0) },
      uHead: { value: 1 }, uFogC: { value: new T.Color(0.030, 0.033, 0.046) }, uFogD: { value: 0.0040 }, uLen: { value: tr.L },
      uScale: { value: 500 }, uMaxPt: { value: maxPt }
    };
    const withU = extra => Object.assign({}, U, extra || {});

    // Focos: posiciones y luz horneada en los vértices
    const towers = [];
    for (let d = 26, k = 0; d < tr.L - 20; d += 52, k++) {
      const i = Math.round(d / tr.ds) % N, u = i / N;
      let side = k % 2 ? 1 : -1;
      if (Math.abs(tr.Ks[i]) > 1 / 260) side = -Math.sign(tr.Ks[i]);
      const base = tr.P[i].clone().addScaledVector(tr.R[i], side * (HW + 11.5));
      const target = tr.P[i].clone().addScaledVector(tr.R[i], side * -1.5);
      towers.push({ base, head: base.clone().setY(base.y + 24), target, t0: 0.45 + Math.min(u, 1 - u) * 5.2, cx: target.x, cz: target.z });
    }
    function lightAt(x, z) {
      let I = 0, best = 0, t0 = 9;
      for (let k = 0; k < towers.length; k++) {
        const w = towers[k], dx = x - w.cx, dz = z - w.cz, d2 = dx * dx + dz * dz;
        if (d2 > 4200) continue;
        const f = Math.exp(-d2 / 360);
        I += f; if (f > best) { best = f; t0 = w.t0; }
      }
      return [Math.min(I, 1.3), t0];
    }

    // Cinta genérica a lo largo de la pista
    function ribbon(rows, cols, fn) {
      const nv = rows.length * cols, pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), li = new Float32Array(nv), t0 = new Float32Array(nv);
      let v = 0;
      rows.forEach(rw => {
        for (let c = 0; c < cols; c++, v++) {
          const o = fn(rw.i, c / (cols - 1), rw.s);
          pos[v * 3] = o[0]; pos[v * 3 + 1] = o[1]; pos[v * 3 + 2] = o[2]; uv[v * 2] = o[3]; uv[v * 2 + 1] = o[4];
          const l = lightAt(o[0], o[2]); li[v] = l[0]; t0[v] = l[1];
        }
      });
      const idx = [];
      for (let a = 0; a < rows.length - 1; a++) for (let c = 0; c < cols - 1; c++) {
        const p0 = a * cols + c, p1 = (a + 1) * cols + c, p2 = p1 + 1, p3 = p0 + 1;
        idx.push(p0, p2, p1, p0, p3, p2);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.BufferAttribute(uv, 2));
      g.setAttribute('aLight', new T.BufferAttribute(li, 1));
      g.setAttribute('aT0', new T.BufferAttribute(t0, 1));
      g.setIndex(new T.BufferAttribute(new Uint32Array(idx), 1));
      return g;
    }
    const loop = []; for (let a = 0; a <= N; a++) loop.push({ i: a % N, s: a * tr.ds });
    const at = (i, lat, dy) => { const p = tr.P[i], r = tr.R[i]; return [p.x + r.x * lat, p.y + (dy || 0), p.z + r.z * lat]; };

    // Asfalto
    const surfOpts = { side: T.DoubleSide };
    scene.add(new T.Mesh(ribbon(loop, 5, (i, f, s) => { const q = at(i, (-1 + 2 * f) * HW, 0); return [q[0], q[1], q[2], f, s]; }),
      mat(SURF_VS, TRACK_FS, withU(), surfOpts)));
    // Hierba
    const apron = side => ribbon(loop, 4, (i, f, s) => {
      const off = [HW - 0.1, HW + 3, HW + 18, HW + 75][Math.round(f * 3)];
      const q = at(i, side * off, -0.06 - f * 0.5); return [q[0], q[1], q[2], f, s];
    });
    const grassMat = mat(SURF_VS, GRASS_FS, withU(), surfOpts);
    scene.add(new T.Mesh(apron(1), grassMat), new T.Mesh(apron(-1), grassMat));
    // Muros con bionda
    const wallMat = mat(SURF_VS, WALL_FS, withU(), surfOpts);
    [1, -1].forEach(side => {
      scene.add(new T.Mesh(ribbon(loop, 2, (i, f, s) => { const q = at(i, side * (HW + 10), f * 1.1 - 0.05); return [q[0], q[1], q[2], f, s]; }), wallMat));
    });
    // Pianos en las curvas
    const kerbFlag = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (Math.abs(tr.Ks[i]) > 1 / 170) for (let k = -14; k <= 14; k++) kerbFlag[(i + k + N) % N] = 1;
    const kerbMat = mat(SURF_VS, KERB_FS, withU(), surfOpts);
    let i0 = -1;
    for (let a = 0; a <= N; a++) {
      const on = a < N && kerbFlag[a];
      if (on && i0 < 0) i0 = a;
      if (!on && i0 >= 0) {
        const rows = []; for (let b = i0; b < a; b++) rows.push({ i: b, s: b * tr.ds });
        [1, -1].forEach(side => scene.add(new T.Mesh(ribbon(rows, 2, (i, f, s) => { const q = at(i, side * (HW + f * 1.5), 0.05 - f * 0.04); return [q[0], q[1], q[2], f, s]; }), kerbMat)));
        i0 = -1;
      }
    }

    // Estelas de luz (exposición larga de otros coches)
    const trailDefs = [
      { lat: -2.4, y: 0.5, c: new T.Color(1.0, 0.07, 0.04), sp: 64, off: 0, base: 0.42 },
      { lat: 2.1, y: 0.55, c: new T.Color(1.0, 0.10, 0.05), sp: 58, off: 900, base: 0.32 },
      { lat: 4.3, y: 0.62, c: new T.Color(0.75, 0.85, 1.0), sp: 71, off: 1900, base: 0.22 }
    ];
    const trailMats = [];
    trailDefs.forEach(td => {
      const g = ribbon(loop, 2, (i, f, s) => { const q = at(i, td.lat, td.y + f * 0.2); return [q[0], q[1], q[2], f, s]; });
      const m = mat(BASIC_VS, TRAIL_FS, withU({ uColor: { value: td.c }, uSpeed: { value: td.sp }, uOff: { value: td.off }, uBase: { value: td.base }, uShow: { value: 0 } }), Object.assign({ side: T.DoubleSide }, ADD));
      trailMats.push(m); scene.add(new T.Mesh(g, m));
      // Reflejo en el asfalto mojado: una franja suave pegada al suelo
      const gr = ribbon(loop, 2, (i, f, s) => { const q = at(i, td.lat + (f - 0.5) * 2.2, 0.02); return [q[0], q[1], q[2], f, s]; });
      const mr = mat(BASIC_VS, TRAIL_FS, withU({ uColor: { value: td.c.clone().multiplyScalar(0.32) }, uSpeed: m.uniforms.uSpeed, uOff: m.uniforms.uOff, uBase: m.uniforms.uBase, uShow: m.uniforms.uShow }), Object.assign({ side: T.DoubleSide }, ADD));
      scene.add(new T.Mesh(gr, mr));
    });

    // Catadióptricos en los muros
    const refl = [];
    for (let d = 0; d < tr.L; d += 6) {
      const i = Math.round(d / tr.ds) % N;
      [1, -1].forEach(side => { const q = at(i, side * (HW + 9.85), 0.72); refl.push({ p: new T.Vector3(q[0], q[1], q[2]), side }); });
    }
    {
      const g = new T.BufferGeometry(), pos = new Float32Array(refl.length * 3), sd = new Float32Array(refl.length), li = new Float32Array(refl.length);
      refl.forEach((r, k) => { pos.set([r.p.x, r.p.y, r.p.z], k * 3); sd[k] = r.side > 0 ? 1 : 0; li[k] = lightAt(r.p.x, r.p.z)[0]; });
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aSide', new T.BufferAttribute(sd, 1)); g.setAttribute('aLight', new T.BufferAttribute(li, 1));
      const vs = `attribute float aSide; attribute float aLight; varying vec3 vC;\n${COMMON}\nuniform float uScale;
void main(){ vec4 w = modelMatrix*vec4(position, 1.0); vec4 mv = viewMatrix*w; float d = max(-mv.z, 0.5); float h = headl(w.xyz);
  vec3 c = aSide > 0.5 ? vec3(1.0, 0.16, 0.08) : vec3(0.85, 0.92, 1.0);
  vC = c*(0.05 + h*5.0 + aLight*0.25*clamp(uPower - 1.0, 0.0, 1.0))*exp(-d*uFogD*0.8);
  gl_PointSize = clamp(0.32*uScale/d, 1.4, 20.0); gl_Position = projectionMatrix*mv; }`;
      scene.add(new T.Points(g, mat(vs, GLOW_FS, withU(), ADD)));
    }

    // Torres de focos
    {
      const poles = [], heads = [], cones = [], glows = [];
      const pole = new T.CylinderGeometry(0.22, 0.34, 24, 6), headG = new T.BoxGeometry(3.4, 1.2, 0.5);
      const led = new T.Color(1.0, 0.98, 0.94);
      towers.forEach(w => {
        poles.push({ geo: pole, m: new T.Matrix4().makeTranslation(w.base.x, w.base.y + 12, w.base.z), a: {} });
        const hm = new T.Matrix4().lookAt(w.head, w.target, UP).setPosition(w.head);
        heads.push({ geo: headG, m: hm, a: { aT0: w.t0 } });
        const dir = w.head.clone().sub(w.target), len = dir.length(); dir.normalize();
        const cg = new T.ConeGeometry(13, len, 22, 1, true);
        const cm = new T.Matrix4().compose(w.head.clone().add(w.target).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(UP, dir), new T.Vector3(1, 1, 1));
        cones.push({ geo: cg, m: cm, a: { aT0: w.t0, aAlong: v => (len / 2 - v.y) / len } });
        glows.push({ p: w.head.clone().addScaledVector(dir, -0.6), s: 10, c: led, t0: w.t0 });
      });
      scene.add(new T.Mesh(merge(poles), mat(BASIC_VS, DARK_FS, withU({ uColor: { value: new T.Color(0.05, 0.052, 0.06) } }))));
      scene.add(new T.Mesh(merge(heads, ['aT0']), mat(HEAD_VS, HEAD_FS, withU({ uColor: { value: new T.Color(2.6, 2.55, 2.45) } }))));
      scene.add(new T.Mesh(merge(cones, ['aT0', 'aAlong']), mat(CONE_VS, CONE_FS, withU({ uColor: { value: new T.Color(0.78, 0.86, 1.0) }, uStr: { value: low ? 0.10 : 0.12 } }), Object.assign({ side: T.DoubleSide }, ADD))));
      scene.add(new T.Points(points(glows), mat(GLOW_VS, GLOW_FS, withU(), ADD)));
    }

    // Marco local (a lo largo de la pista en el índice i)
    function frame(i, lat, side) {
      const p = tr.P[i], t = tr.Tg[i].clone().setY(0).normalize(), r = new T.Vector3().crossVectors(t, UP).normalize();
      const o = p.clone().addScaledVector(r, lat * side);
      const zAway = r.clone().multiplyScalar(side);
      return { o, x: t, z: zAway, m: (x, y, z) => new T.Matrix4().makeBasis(t, UP, zAway).setPosition(o.x + t.x * x + zAway.x * z, o.y + y, o.z + t.z * x + zAway.z * z) };
    }

    // Tribuna principal (lado izquierdo de la recta)
    {
      const f = frame(Math.round(0.07 * N), HW + 22, -1), parts = [], Lg = 330, tiers = 12;
      for (let k = 0; k < tiers; k++) parts.push({ geo: new T.BoxGeometry(Lg, 0.86, 2.4), m: f.m(0, k * 0.86 + 0.43, k * 2.4 + 1.2), a: {} });
      parts.push({ geo: new T.BoxGeometry(Lg + 12, 0.5, 31), m: f.m(0, tiers * 0.86 + 5.2, 12.5), a: {} });
      for (let x = -Lg / 2; x <= Lg / 2; x += 33) parts.push({ geo: new T.BoxGeometry(0.5, tiers * 0.86 + 5, 0.5), m: f.m(x, (tiers * 0.86 + 5) / 2, 27), a: {} });
      scene.add(new T.Mesh(merge(parts), mat(BASIC_VS, STAND_FS, withU({ uTop: { value: tiers * 0.86 + 5 }, uBase: { value: f.o.y } }))));
      const strip = new T.Mesh(new T.PlaneGeometry(Lg, 0.9), mat(BASIC_VS, `uniform vec3 uColor; varying vec2 vUv; varying float vD; varying vec3 vW;\n${COMMON}\nvoid main(){ gl_FragColor = vec4(fogit(uColor*clamp(uPower - 0.6, 0.0, 1.0), vD*0.35), 1.0); }`, withU({ uColor: { value: new T.Color(2.2, 2.3, 2.6) } }), { side: T.DoubleSide }));
      strip.applyMatrix4(f.m(0, tiers * 0.86 + 4.85, 0.6).multiply(new T.Matrix4().makeRotationX(Math.PI / 2)));
      scene.add(strip);
      const crowd = [], rnd = mulberry(7);
      for (let n = 0; n < (low ? 500 : 1100); n++) {
        const k = Math.floor(rnd() * tiers), x = (rnd() - 0.5) * Lg;
        const p = new T.Vector3(); p.copy(f.o).addScaledVector(f.x, x).addScaledVector(f.z, k * 2.4 + 1.4); p.y += k * 0.86 + 1.3;
        const warm = rnd() < 0.6;
        crowd.push({ p, s: 0.22, c: warm ? new T.Color(1.0, 0.8, 0.55).multiplyScalar(0.6) : new T.Color(0.7, 0.8, 1.0).multiplyScalar(0.8), t0: 0.9 + rnd() * 2.0 });
      }
      for (let x = -Lg / 2; x <= Lg / 2; x += 6) {
        const p = new T.Vector3(); p.copy(f.o).addScaledVector(f.x, x).addScaledVector(f.z, 0.6); p.y += tiers * 0.86 + 4.7;
        crowd.push({ p, s: 2.2, c: new T.Color(0.55, 0.6, 0.75), t0: 0.7 });
      }
      scene.add(new T.Points(points(crowd), mat(GLOW_VS, GLOW_FS, withU(), ADD)));
    }

    // Edificio de boxes (lado derecho de la recta)
    {
      const f = frame(Math.round(0.038 * N), HW + 21, 1), Lb = 260, Hb = 10;
      scene.add(new T.Mesh(new T.BoxGeometry(Lb, Hb, 16).applyMatrix4(f.m(0, Hb / 2, 8)), mat(BASIC_VS, DARK_FS, withU({ uColor: { value: new T.Color(0.03, 0.031, 0.036) } }))));
      const fac = new T.Mesh(new T.PlaneGeometry(Lb, Hb), mat(BASIC_VS, FACADE_FS, withU({ uSize: { value: new T.Vector2(Lb, Hb) } })));
      fac.applyMatrix4(f.m(0, Hb / 2, -0.06).multiply(new T.Matrix4().makeRotationY(Math.PI)));
      scene.add(fac);
    }

    // Pórtico de salida con los cinco semáforos
    const lampU = { uLit: { value: 0 }, uOut: { value: 0 } };
    {
      const f = frame(0, 0, 1), parts = [];
      [-1, 1].forEach(s => parts.push({ geo: new T.BoxGeometry(0.7, 8.4, 0.7), m: f.m(0, 4.2, s * (HW + 1.4)), a: {} }));
      parts.push({ geo: new T.BoxGeometry(0.8, 1.4, HW * 2 + 3.6), m: f.m(0, 7.6, 0), a: {} });
      parts.push({ geo: new T.BoxGeometry(0.4, 1.3, 5.8), m: f.m(-0.5, 7.6, 0), a: {} });
      scene.add(new T.Mesh(merge(parts), mat(BASIC_VS, DARK_FS, withU({ uColor: { value: new T.Color(0.06, 0.062, 0.07) } }))));
      const disc = new T.CircleGeometry(0.24, 18), lamps = [], gl2 = [];
      for (let c = 0; c < 5; c++) for (let r = 0; r < 2; r++) {
        const lat = (c - 2) * 1.05, y = 7.6 + (r ? 0.27 : -0.27);
        const m = f.m(-0.72, y, lat).multiply(new T.Matrix4().makeRotationY(-Math.PI / 2));
        lamps.push({ geo: disc, m, a: { aIdx: c } });
        const p = new T.Vector3(); p.copy(f.o).addScaledVector(f.x, -0.8).addScaledVector(f.z, lat); p.y += y;
        gl2.push({ p, i: c });
      }
      scene.add(new T.Mesh(merge(lamps, ['aIdx']), mat(LAMP_VS, LAMP_FS, lampU, { side: T.DoubleSide })));
      const gg = new T.BufferGeometry(), pp = new Float32Array(gl2.length * 3), ii = new Float32Array(gl2.length);
      gl2.forEach((q, k) => { pp.set([q.p.x, q.p.y, q.p.z], k * 3); ii[k] = q.i; });
      gg.setAttribute('position', new T.BufferAttribute(pp, 3)); gg.setAttribute('aIdx', new T.BufferAttribute(ii, 1));
      scene.add(new T.Points(gg, mat(LAMPGLOW_VS, GLOW_FS, Object.assign({ uScale: U.uScale, uMaxPt: U.uMaxPt }, lampU), ADD)));
    }

    // Pantallas con las fotos reales
    const screenMats = [], loader = new T.TextureLoader();
    const black = new T.DataTexture(new Uint8Array([3, 3, 4, 255]), 1, 1); black.needsUpdate = true;
    SCREENS.forEach((sc, n) => {
      const w = sc.h * sc.ar, i = Math.round(sc.u * N) % N;
      const center = new T.Vector3(...at(i, sc.side * (HW + sc.lat), 0)); center.y += sc.y + sc.h / 2;
      const vi = Math.round((((sc.view % 1) + 1) % 1) * N) % N, viewP = tr.P[vi].clone(); viewP.y += 1.2;
      const g = new T.Group(); g.position.copy(center); g.lookAt(viewP.x, center.y - 1, viewP.z);
      const sm = mat(BASIC_VS, SCREEN_FS, withU({ uMap: { value: black }, uOn: { value: 0 }, uGrid: { value: new T.Vector2(w * 7, sc.h * 7) } }));
      g.add(new T.Mesh(new T.PlaneGeometry(w, sc.h), sm));
      const frameMat = mat(BASIC_VS, DARK_FS, withU({ uColor: { value: new T.Color(0.035, 0.036, 0.04) } }));
      const fr = new T.Mesh(new T.BoxGeometry(w + 0.8, sc.h + 0.8, 0.7), frameMat); fr.position.z = -0.6; g.add(fr);
      [-1, 1].forEach(s => { const leg = new T.Mesh(new T.BoxGeometry(0.6, sc.y + 0.5, 0.6), frameMat); leg.position.set(s * w * 0.32, -sc.h / 2 - sc.y / 2, -0.8); g.add(leg); });
      const hm = mat(BASIC_VS, HALO_FS, withU({ uColor: { value: new T.Color(sc.glow) }, uOn: { value: 0 }, uStr: { value: 0.22 } }), ADD);
      const halo = new T.Mesh(new T.PlaneGeometry(w * 2.1, sc.h * 2.4), hm); halo.position.z = -1.2; g.add(halo);
      const spill = new T.Mesh(new T.PlaneGeometry(w * 1.8, 34), mat(BASIC_VS, HALO_FS, withU({ uColor: { value: new T.Color(sc.glow) }, uOn: { value: 0 }, uStr: { value: 0.16 } }), ADD));
      spill.rotation.x = -Math.PI / 2; spill.position.set(0, -sc.h / 2 - sc.y + 0.08, 14); g.add(spill);
      scene.add(g);
      screenMats.push({ sm, hm, spill: spill.material, loaded: false, t0: 0.6 + n * 0.25 });
      loader.load(sc.img, tex => {
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        sm.uniforms.uMap.value = tex; screenMats[n].loaded = true;
      });
    });

    // Cielo, colinas, estrellas, luna y ciudad
    const sky = new T.Group(); scene.add(sky);
    const cityDir = new T.Vector3(-0.55, 0, 0.83);
    const skyM = new T.Mesh(new T.SphereGeometry(5200, 32, 18), mat(SKY_VS, SKY_FS, { uCity: { value: cityDir } }, { side: T.BackSide, depthWrite: false }));
    skyM.renderOrder = -10; sky.add(skyM);
    {
      const rnd = mulberry(3), n = low ? 700 : 1500, pos = new Float32Array(n * 3), sz = new Float32Array(n), ph = new Float32Array(n);
      for (let k = 0; k < n; k++) {
        const th = rnd() * Math.PI * 2, y = 0.04 + Math.pow(rnd(), 0.8) * 0.96, r = Math.sqrt(1 - y * y);
        pos.set([Math.cos(th) * r * 4800, y * 4800, Math.sin(th) * r * 4800], k * 3);
        sz[k] = 1 + Math.pow(rnd(), 6) * 2.6; ph[k] = rnd();
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aSize', new T.BufferAttribute(sz, 1)); g.setAttribute('aPh', new T.BufferAttribute(ph, 1));
      const st = new T.Points(g, mat(STAR_VS, STAR_FS, { uTime: U.uTime, uMaxPt: U.uMaxPt }, ADD)); st.renderOrder = -9; sky.add(st);
      const mg = new T.BufferGeometry(); mg.setAttribute('position', new T.BufferAttribute(new Float32Array([0.42 * 4700, 0.30 * 4700, -0.86 * 4700]), 3));
      const moon = new T.Points(mg, mat(`uniform float uS; void main(){ gl_PointSize = uS; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }`, MOON_FS, { uS: { value: 60 } }, ADD));
      moon.renderOrder = -9; sky.add(moon); sky.userData.moon = moon;
    }
    const hills = new T.Mesh(new T.CylinderGeometry(3000, 3000, 700, 160, 1, true), mat(BASIC_VS, HILL_FS, { uCenter: { value: new T.Vector3() } }, { side: T.BackSide }));
    hills.position.y = 310; hills.renderOrder = -8; scene.add(hills);
    {
      const rnd = mulberry(11), list = [], a0 = Math.atan2(cityDir.z, cityDir.x);
      for (let k = 0; k < (low ? 400 : 900); k++) {
        const a = a0 + (rnd() - 0.5) * (rnd() < 0.7 ? 0.5 : 1.2), r = 2300 + rnd() * 500;
        const p = new T.Vector3(Math.cos(a) * r, -18 + Math.pow(rnd(), 3) * 40, Math.sin(a) * r);
        const c = rnd() < 0.75 ? new T.Color(1.0, 0.72, 0.42) : new T.Color(0.75, 0.85, 1.0);
        list.push({ p, s: 2.2 + rnd() * 3, c: c.multiplyScalar(0.55 + rnd() * 0.6), t0: 1.2 + rnd() * 1.5 });
      }
      const cm = mat(GLOW_VS, GLOW_FS, withU({ uFogD: { value: 0.00012 } }), ADD);
      scene.add(new T.Points(points(list), cm));
    }

    // Suelo lejano: mismo color que la niebla, para que no se vea el borde de la hierba
    let ymin = 1e9; tr.P.forEach(p => { if (p.y < ymin) ymin = p.y; });
    const ground = new T.Mesh(new T.CircleGeometry(2950, 48), mat(BASIC_VS, `uniform vec3 uFogC; void main(){ gl_FragColor = vec4(uFogC, 1.0); }`, { uFogC: U.uFogC }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = ymin - 2.5; ground.renderOrder = -7; scene.add(ground);

    // Polvo en suspensión
    {
      const rnd = mulberry(5), n = low ? 350 : 800, pos = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) pos.set([rnd() * 70, rnd() * 18 - 3, rnd() * 70], k * 3);
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
      const dust = new T.Points(g, mat(DUST_VS, DUST_FS, withU(), ADD)); dust.frustumCulled = false; scene.add(dust);
    }

    // Líneas de velocidad (en el espacio de la cámara)
    const SL = low ? 70 : 140, slPos = new Float32Array(SL * 6), slData = [];
    let speedLines = null;
    {
      const rnd = mulberry(9);
      for (let k = 0; k < SL; k++) { const a = rnd() * Math.PI * 2, r = 2.5 + rnd() * 9; slData.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.55 + 0.4, z: -rnd() * 120 }); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(slPos, 3));
      const lm = new T.LineBasicMaterial({ color: 0xbfd2ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
      const lines = new T.LineSegments(g, lm); lines.frustumCulled = false; cam.add(lines);
      speedLines = { g, lm };
    }

    // ---------- Posproceso: bloom barato + aberración + grano ----------
    const rtOpts = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
    // stencilBuffer: true fuerza profundidad de 24 bits (con 16 bits la foto parpadea contra su marco)
    const rtMain = new T.WebGLRenderTarget(4, 4, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, samples: low ? 0 : 4, stencilBuffer: true });
    const rtA = new T.WebGLRenderTarget(4, 4, rtOpts), rtB = new T.WebGLRenderTarget(4, 4, rtOpts);
    const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadScene = new T.Scene();
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);
    const brightM = mat(POST_VS, BRIGHT_FS, { tMap: { value: null }, uTex: { value: new T.Vector2() } }, { depthTest: false, depthWrite: false });
    const blurM = mat(POST_VS, BLUR_FS, { tMap: { value: null }, uDirT: { value: new T.Vector2() } }, { depthTest: false, depthWrite: false });
    const finalM = mat(POST_VS, FINAL_FS, { tScene: { value: rtMain.texture }, tBloom: { value: rtA.texture }, uRes: { value: new T.Vector2() }, uTime: U.uTime,
      uSpeed: { value: 0 }, uFlash: { value: 0 }, uFade: { value: 0 }, uBloom: { value: 1.25 } }, { depthTest: false, depthWrite: false });
    function pass(m, target) { quad.material = m; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); }

    let W = 2, H = 2;
    function resize() {
      W = Math.max(2, canvas.clientWidth); H = Math.max(2, canvas.clientHeight);
      renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
      const pw = Math.floor(W * dpr), ph = Math.floor(H * dpr);
      rtMain.setSize(pw, ph); rtA.setSize(Math.max(2, pw >> 2), Math.max(2, ph >> 2)); rtB.setSize(Math.max(2, pw >> 2), Math.max(2, ph >> 2));
      finalM.uniforms.uRes.value.set(pw, ph);
      cam.aspect = W / H; cam.updateProjectionMatrix();
    }

    // ---------- Estado de la cámara ----------
    const S0 = { p: new T.Vector3(), t: new T.Vector3(), r: new T.Vector3(), k: 0 }, S1 = { p: new T.Vector3(), t: new T.Vector3(), r: new T.Vector3(), k: 0 };
    const st = { u: -0.006, speed: 0, mx: 0, my: 0, smx: 0, smy: 0, lat: 0, roll: 0, flash: 0, power: opts.power0 || 0, shake: 0, nudge: 0, fov: 62 };
    const look = new T.Vector3(), tmp = new T.Vector3();

    function placeCamera(dt, time) {
      sample(st.u, S0);
      const kAhead = sample(st.u + 30 / tr.L, S1).k;
      const latT = Math.max(-3.6, Math.min(3.6, -kAhead * 260));
      st.lat += (latT - st.lat) * Math.min(1, dt * 1.6);
      const pos = tmp.copy(S0.p).addScaledVector(S0.r, st.lat); pos.y += 1.18;
      const ahead = 16 + st.speed * 14;
      sample(st.u + ahead / tr.L, S1);
      look.copy(S1.p).addScaledVector(S1.r, st.lat * 0.6); look.y += 1.0;
      const sh = (st.speed * st.speed * 0.05 + st.shake * 0.04);
      pos.x += (Math.sin(time * 37.0) + Math.sin(time * 23.0)) * sh * 0.5; pos.y += Math.sin(time * 41.0) * sh * 0.6 + st.nudge * 0.06;
      cam.position.copy(pos); cam.lookAt(look);
      st.smx += (st.mx - st.smx) * Math.min(1, dt * 3); st.smy += (st.my - st.smy) * Math.min(1, dt * 3);
      const rollT = Math.max(-0.07, Math.min(0.07, S0.k * 9 * (0.3 + st.speed)));
      st.roll += (rollT - st.roll) * Math.min(1, dt * 2.5);
      cam.rotateY(-st.smx * 0.10); cam.rotateX(-st.smy * 0.05); cam.rotateZ(st.roll);
      // En vertical, en la parrilla la cámara baja la vista: los semáforos suben al cielo libre sobre el título
      if (cam.aspect < 1) {
        const k0 = 1 - Math.min(1, Math.max(0, (st.u + 0.006) / 0.008));
        if (k0 > 0) cam.rotateX(-k0 * k0 * (3 - 2 * k0) * (1 - cam.aspect) * 0.42);
      }
      const aspectBoost = cam.aspect < 1 ? (1 - cam.aspect) * 26 : 0;
      const fovT = 60 + st.speed * 15 + aspectBoost;
      st.fov += (fovT - st.fov) * Math.min(1, dt * 3);
      if (Math.abs(cam.fov - st.fov) > 0.01) { cam.fov = st.fov; cam.updateProjectionMatrix(); }
      U.uCam.value.copy(cam.position);
      tmp.set(look.x - cam.position.x, 0, look.z - cam.position.z).normalize(); U.uDir.value.copy(tmp);
      sky.position.copy(cam.position); hills.position.x = cam.position.x; hills.position.z = cam.position.z;
      ground.position.x = cam.position.x; ground.position.z = cam.position.z;
      hills.material.uniforms.uCenter.value.copy(cam.position);
    }

    function updateSpeedLines(dt) {
      const s = st.speed, a = slPos;
      speedLines.lm.opacity = Math.max(0, (s - 0.25) * 0.9);
      if (speedLines.lm.opacity <= 0) return;
      const v = 40 + s * 260, len = 2 + s * 16;
      slData.forEach((d, k) => {
        d.z += v * dt; if (d.z > -1) d.z -= 120;
        a[k * 6] = d.x; a[k * 6 + 1] = d.y; a[k * 6 + 2] = d.z; a[k * 6 + 3] = d.x; a[k * 6 + 4] = d.y; a[k * 6 + 5] = d.z - len;
      });
      speedLines.g.attributes.position.needsUpdate = true;
    }

    // ---------- Render ----------
    let active = true, frames = 0, slow = 0;
    function render(dt, time) {
      if (!active) return;
      U.uTime.value = time;
      st.power += dt; U.uPower.value = st.power;
      const show = Math.min(1, Math.max(0, st.power - 2.4));
      trailMats.forEach(m => { m.uniforms.uShow.value = show; });
      screenMats.forEach(s => {
        const on = s.loaded ? Math.min(1, Math.max(0, (st.power - s.t0) * 1.6)) : 0;
        s.sm.uniforms.uOn.value = on; s.hm.uniforms.uOn.value = on; s.spill.uniforms.uOn.value = on;
      });
      placeCamera(dt, time);
      updateSpeedLines(dt);
      U.uScale.value = (H * dpr) / (2 * Math.tan(cam.fov * Math.PI / 360));
      sky.userData.moon.material.uniforms.uS.value = 70 * dpr;
      st.flash = Math.max(0, st.flash - dt * 2.2); st.nudge *= Math.exp(-dt * 6);
      finalM.uniforms.uFlash.value = st.flash; finalM.uniforms.uSpeed.value = st.speed;
      finalM.uniforms.uFade.value = Math.min(1, st.power / 1.4);

      renderer.setRenderTarget(rtMain); renderer.render(scene, cam);
      brightM.uniforms.tMap.value = rtMain.texture; brightM.uniforms.uTex.value.set(1 / rtMain.width, 1 / rtMain.height); pass(brightM, rtA);
      const tx = 1 / rtA.width, ty = 1 / rtA.height;
      blurM.uniforms.tMap.value = rtA.texture; blurM.uniforms.uDirT.value.set(tx, 0); pass(blurM, rtB);
      blurM.uniforms.tMap.value = rtB.texture; blurM.uniforms.uDirT.value.set(0, ty); pass(blurM, rtA);
      blurM.uniforms.tMap.value = rtA.texture; blurM.uniforms.uDirT.value.set(tx * 2.2, 0); pass(blurM, rtB);
      blurM.uniforms.tMap.value = rtB.texture; blurM.uniforms.uDirT.value.set(0, ty * 2.2); pass(blurM, rtA);
      pass(finalM, null);

      // Calidad adaptativa: si va lento, baja la resolución
      frames++;
      if (dt > 0.028) slow++;
      if (frames >= 90) {
        if (adaptive && slow > 45 && dpr > 0.75) { dpr = Math.max(0.75, dpr * 0.82); resize(); }
        frames = 0; slow = 0;
      }
    }

    resize();
    return {
      track: tr,
      dbg: opts.debug ? { scene, cam, screens: screenMats, T } : null,
      setProgressU(u) { st.u = u; },
      setSpeed(s) { st.speed = Math.max(0, Math.min(1, s)); },
      setPointer(x, y) { st.mx = x; st.my = y; },
      setShake(v) { st.shake = v; },
      nudge() { st.nudge = 1; },
      flash(v) { st.flash = Math.max(st.flash, v == null ? 1 : v); },
      setLamps(lit, out) { lampU.uLit.value = lit; lampU.uOut.value = out ? 1 : 0; },
      powered() { return st.power; },
      setActive(a) { active = a; },
      render, resize
    };
  }

  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  window.LR_World = { create, trackData };
})();

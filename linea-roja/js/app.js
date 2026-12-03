/* Línea Roja · lógica de la página: scroll, coche virtual, HUD, sonido, semáforos y secciones. */
(function () {
  'use strict';
  const root = document.documentElement;
  root.classList.add('js');

  // ---------- 1. Utilidades ----------
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento: no pasa nada */ } }
  };
  const OPTS = window.LR_OPTS || {};
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(pointer: fine)').matches;
  const low = !finePointer || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  const pad2 = n => String(n).padStart(2, '0');
  function fmtLap(s) {
    if (!(s > 0)) return '—';
    const ms = Math.round(s * 1000), m = Math.floor(ms / 60000), sec = Math.floor(ms / 1000) % 60;
    return m + ':' + pad2(sec) + '.' + String(ms % 1000).padStart(3, '0');
  }
  const fmtEur = n => new Intl.NumberFormat('es-ES').format(n) + ' €';
  const scrollY = () => window.scrollY || window.pageYOffset || 0;

  // ---------- 2. Aparición de secciones (primero, por si algo falla después) ----------
  const hasIO = 'IntersectionObserver' in window;
  const revealObs = hasIO ? new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) { en.target.classList.add('in'); revealObs.unobserve(en.target); }
  }), { rootMargin: '0px 0px -8% 0px' }) : null;
  $$('.reveal').forEach(el => (revealObs ? revealObs.observe(el) : el.classList.add('in')));

  // ---------- 3. Datos del circuito ----------
  const W = window.LR_World;
  let TR = null;
  try { TR = W ? W.trackData() : null; } catch (e) { TR = null; }
  const U0 = -0.006, UK = 1.012 / 0.965, KMH_PER_P = 5200;
  const uOf = p => U0 + p * UK;
  // El coche virtual va en «tiempo de circuito»; la pantalla lo reproduce más rápido.
  const TIME_K = TR ? (TR.L * UK * 3.6) / KMH_PER_P : 2.84;
  const U_END = uOf(0.996);
  const NAMES = ['La Primera', 'El Molino', 'La Larga', 'La Horquilla', 'Las Bodegas', 'Pinar', 'Pinar Alto', 'El Faro'];
  const corners = TR ? TR.corners.map((c, k) => ({ u: c.u, i: c.i, sign: c.sign, name: NAMES[k] || 'Curva ' + (k + 1) })) : [];
  const towersCount = TR ? Math.floor((TR.L - 46 - 1e-6) / 52) + 1 : 75;

  // Velocidad máxima en cada punto: paso por curva + frenada anticipada
  const A_LAT = 17.5, A_BRK = 13.5, V_TOP = 320 / 3.6;
  let VLIM = null;
  if (TR) {
    const N = TR.N; VLIM = new Float32Array(N);
    for (let i = 0; i < N; i++) VLIM[i] = Math.min(V_TOP, Math.sqrt(A_LAT / Math.max(Math.abs(TR.Ks[i]), 1e-6)));
    for (let k = 0; k < 2; k++) for (let i = N - 1; i >= 0; i--) { const j = (i + 1) % N; VLIM[i] = Math.min(VLIM[i], Math.sqrt(VLIM[j] * VLIM[j] + 2 * A_BRK * TR.ds)); }
  }
  function idxOf(u) { const N = TR.N; return ((Math.floor(u * N) % N) + N) % N; }
  function vlimAt(u) {
    let v = VLIM[idxOf(u)];
    if (u > 1) v = Math.min(v, Math.sqrt(Math.max(0, 2 * 6 * (U_END - u) * TR.L)));
    return v;
  }
  function sectorName(u) {
    if (u < 0) return 'Parrilla';
    if (u >= 1) return 'Recta de meta';
    for (const c of corners) { let d = u - c.u; d -= Math.round(d); if (Math.abs(d) * TR.L < 85) return c.name; }
    if (u > 0.44 && u < 0.66) return 'Recta de atrás';
    if (u < 0.2) return 'Recta de meta';
    const next = corners.find(c => c.u > u) || corners[0];
    return 'Hacia ' + next.name;
  }

  // ---------- 4. Mundo 3D o modo estático ----------
  const canvas = $('#world'), stage = $('#stage'), flight = $('#vuelta');
  let world = null;
  if (root.classList.contains('is3d') && TR && canvas) {
    try { world = W.create(canvas, Object.assign({ low }, OPTS)); } catch (e) { world = null; }
  }
  const chapters = $$('.chapter').map(el => ({ el, w: (el.dataset.win || '0,0,9,9').split(',').map(Number), e: -1 }));
  function goStatic() {
    world = null;
    root.classList.remove('is3d');
    chapters.forEach(c => { c.el.removeAttribute('style'); c.el.querySelectorAll('[tabindex]').forEach(x => x.removeAttribute('tabindex')); });
    measure();
  }
  if (!world) root.classList.remove('is3d');
  if (canvas) canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); goStatic(); }, false);

  // ---------- 5. Scroll suave ----------
  let lenis = null, jumping = false, jumpT = 0;
  if (window.Lenis && !reduce) {
    try { lenis = new window.Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.95 }); } catch (e) { lenis = null; }
  }
  function scrollToY(y, immediate) {
    if (lenis) lenis.scrollTo(y, { immediate: !!immediate });
    else window.scrollTo({ top: y, behavior: immediate || reduce ? 'auto' : 'smooth' });
  }
  function jumpTo(el) {
    const y = el.id === 'vuelta' ? 0 : el.getBoundingClientRect().top + scrollY();
    jumping = true; clearTimeout(jumpT);
    press(false); car.coast = false;
    const done = () => { jumping = false; };
    jumpT = setTimeout(done, 2600);
    if (lenis) lenis.scrollTo(y, { duration: 1.6, onComplete: () => { clearTimeout(jumpT); done(); } });
    else { window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' }); }
  }
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href').slice(1), el = id && document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    if (a.dataset.pick) pickExp(a.dataset.pick);
    jumpTo(el);
  }));

  // ---------- 6. Medidas ----------
  let fTop = 0, fLen = 1, docMax = 1;
  function measure() {
    if (flight && stage) {
      fTop = flight.getBoundingClientRect().top + scrollY();
      fLen = Math.max(1, flight.offsetHeight - stage.offsetHeight);
    }
    docMax = Math.max(1, root.scrollHeight - window.innerHeight);
  }

  // ---------- 7. HUD: cuentavueltas y minimapa ----------
  const ui = {
    tach: $('.tach'), fill: null, speed: $('#speed'), gear: $('#gear'), shift: $$('#shift i'), shiftBox: $('#shift'),
    lapNow: $('#lapNow'), lapBest: $('#lapBest'), corner: $('#corner'), lapResult: $('#lapResult'),
    pedal: $('.pedal'), pedalBtn: $('#pedal'), pedalLabel: $('#pedalLabel'), pedalHint: $('#pedalHint'),
    sound: $('#soundBtn'), progress: $('#progress')
  };
  function buildTach() {
    const svg = $('#tachSvg'); if (!svg) return;
    const ang = rpm => 135 + (rpm / 9000) * 270;
    const pt = (a, r) => { const t = (a * Math.PI) / 180; return [100 + Math.cos(t) * r, 100 + Math.sin(t) * r]; };
    const arc = (r, a0, a1) => { const p0 = pt(a0, r), p1 = pt(a1, r); return `M${p0[0].toFixed(2)} ${p0[1].toFixed(2)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${p1[0].toFixed(2)} ${p1[1].toFixed(2)}`; };
    let h = `<path class="t-track" d="${arc(86, 135, 405)}"/><path class="t-red" d="${arc(86, ang(7500), 405)}"/><path class="t-fill" id="tFill" pathLength="1000" d="${arc(86, 135, 405)}"/>`;
    for (let k = 0; k <= 18; k++) {
      const a = ang(k * 500), major = k % 2 === 0, p0 = pt(a, major ? 69 : 72), p1 = pt(a, 77);
      h += `<line class="t-tick${major ? ' major' : ''}${k >= 15 ? ' red' : ''}" x1="${p0[0].toFixed(2)}" y1="${p0[1].toFixed(2)}" x2="${p1[0].toFixed(2)}" y2="${p1[1].toFixed(2)}"/>`;
      if (major && k > 0) { const q = pt(a, 57); h += `<text class="t-num" x="${q[0].toFixed(1)}" y="${q[1].toFixed(1)}">${k / 2}</text>`; }
    }
    svg.innerHTML = h;
    ui.fill = $('#tFill');
  }
  function mapGeom(width, pad) {
    const pts = TR.pts2d; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    pts.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); });
    const s = (width - pad * 2) / (x1 - x0), h = (z1 - z0) * s + pad * 2;
    const tf = (x, z) => [pad + (x - x0) * s, pad + (z - z0) * s];
    let d = '';
    pts.forEach((p, i) => { const q = tf(p[0], p[1]); d += (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); });
    const sf = m => { const p = TR.P[0], r = TR.R[0], a = tf(p.x - r.x * m, p.z - r.z * m), b = tf(p.x + r.x * m, p.z + r.z * m); return `x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}"`; };
    return { d: d + 'Z', w: width, h, tf, s, sf };
  }
  let mini = null;
  function buildMini() {
    const svg = $('#minimap'); if (!svg || !TR) return;
    const g = mapGeom(160, 6);
    svg.setAttribute('viewBox', `0 0 ${g.w} ${g.h.toFixed(1)}`);
    svg.innerHTML = `<path class="trk" d="${g.d}"/><path class="run" id="miniRun" pathLength="1000" stroke-dasharray="0 1000" d="${g.d}"/><line class="sf" ${g.sf(7 / g.s)}/><circle class="car" id="miniCar" r="3.8" cx="-20" cy="-20"/>`;
    mini = { g, run: $('#miniRun'), car: $('#miniCar') };
  }

  // Simulación de la vuelta rápida (para el punto que recorre el plano)
  function simLap() {
    const N = TR.N, times = new Float32Array(N + 1); let v = 0, t = 0;
    for (let lapN = 0; lapN < 2; lapN++) {
      t = 0;
      for (let i = 0; i < N; i++) {
        const a = Math.min(10.5, 360 / Math.max(v, 1)) - 0.000468 * v * v;
        const vn = Math.min(VLIM[(i + 1) % N], Math.sqrt(Math.max(0, v * v + 2 * Math.max(0, a) * TR.ds)), 84.9);
        t += TR.ds / Math.max(1, (v + vn) / 2); v = vn; times[i + 1] = t;
      }
    }
    return { times, total: t };
  }
  function buildBigMap() {
    const svg = $('#bigmap'), fig = $('.map');
    if (!svg || !TR) { if (fig) fig.hidden = true; return; }
    const g = mapGeom(640, 36);
    svg.setAttribute('viewBox', `0 0 ${g.w} ${g.h.toFixed(1)}`);
    let h = `<path class="base" d="${g.d}"/><path class="mid" d="${g.d}"/><path class="red" pathLength="1000" d="${g.d}"/><line class="sf" ${g.sf(11 / g.s)}/>`;
    const p0 = g.tf(TR.P[0].x, TR.P[0].z);
    h += `<text class="lbl-sf" x="${(p0[0] - 6).toFixed(1)}" y="${(p0[1] - 22).toFixed(1)}">Salida</text>`;
    corners.forEach((c, k) => {
      const p = TR.P[c.i], r = TR.R[c.i], m = 27 / g.s, q = g.tf(p.x - c.sign * r.x * m, p.z - c.sign * r.z * m);
      h += `<g class="cn"><circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="12"/><text x="${q[0].toFixed(1)}" y="${q[1].toFixed(1)}">${k + 1}</text></g>`;
    });
    if (!reduce) {
      const sim = simLap(), K = 120, kp = [], kt = [];
      for (let k = 0; k <= K; k++) { const i = Math.round((k / K) * TR.N); kp.push((k / K).toFixed(4)); kt.push((sim.times[i] / sim.total).toFixed(4)); }
      h += `<circle class="dot" r="5.5"><animateMotion dur="${(sim.total / 7).toFixed(1)}s" repeatCount="indefinite" calcMode="linear" keyPoints="${kp.join(';')}" keyTimes="${kt.join(';')}" path="${g.d}"/></circle>`;
    }
    svg.innerHTML = h;
    const legend = $('#legend');
    if (legend) legend.innerHTML = corners.map(c => `<li>${c.name}</li>`).join('');
  }
  function fillStats() {
    if (!TR) return;
    const b = $$('#stats b');
    if (b.length >= 5) {
      b[0].dataset.count = (TR.L / 1000).toFixed(2); b[0].textContent = (TR.L / 1000).toFixed(2).replace('.', ',');
      b[1].dataset.count = corners.length; b[1].textContent = corners.length;
      b[2].dataset.count = Math.round(TR.straight / 10) * 10; b[2].textContent = Math.round(TR.straight / 10) * 10;
      b[3].dataset.count = Math.round(TR.elev); b[3].textContent = Math.round(TR.elev);
      b[4].dataset.count = towersCount; b[4].textContent = towersCount;
    }
    $$('[data-stat="lenText"]').forEach(el => { el.textContent = (TR.L / 1000).toFixed(1).replace('.', ',') + ' km'; });
    const svg = $('#bigmap'); if (svg) svg.setAttribute('aria-label', `Plano del circuito: ${(TR.L / 1000).toFixed(2).replace('.', ',')} km y ${corners.length} curvas`);
  }
  function animateCount(el) {
    const to = parseFloat(el.dataset.count), dec = +(el.dataset.dec || 0);
    if (!isFinite(to)) return;
    const show = v => { el.textContent = v.toFixed(dec).replace('.', ','); };
    if (reduce) { show(to); return; }
    const t0 = performance.now(), dur = 1300;
    const step = now => { const k = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - k, 3); show(to * e); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  // ---------- 8. Motor, botón de arranque y acelerador ----------
  const TOPS = [62, 104, 148, 194, 240, 300], IDLE = 950, LIMIT = 7950, LAUNCH = 6200;
  const V_MAX = (LIMIT / 7800) * TOPS[5] / 3.6;
  const car = { kmh: 0, v: 0, gear: 0, rpm: 0, thr: 0, free: 0, flare: -1, limT: 0, lim: false, held: false, coast: false, cutT: 0, blipT: 0, shake: 0, mode: 'idle', gearFlashT: 0, drove: false };
  let engine = null, eng = 'off', soundOn = store.get('lr-sound') !== '0', pointerHeld = false;

  function setSoundUI() { if (ui.sound) ui.sound.setAttribute('aria-pressed', String(eng !== 'off' && soundOn)); }
  function startEngine() {
    if (eng !== 'off') return;
    eng = 'crank';
    if (ui.pedal) ui.pedal.classList.add('cranking');
    if (ui.pedalLabel) ui.pedalLabel.textContent = 'Arrancando…';
    if (!engine && window.LR_Engine) engine = window.LR_Engine.create();
    if (engine) { engine.setMuted(!soundOn); engine.start(onCatch); } else setTimeout(onCatch, 880);
    setSoundUI();
  }
  function onCatch() {
    eng = 'on'; car.flare = 0; car.shake = 0.9;
    if (world) { world.nudge(); world.flash(0.12); }
    if (ui.pedal) { ui.pedal.classList.remove('cranking'); ui.pedal.classList.add('running'); }
    if (ui.pedalLabel) ui.pedalLabel.textContent = 'Acelerar';
    if (ui.pedalHint) ui.pedalHint.textContent = finePointer ? 'Mantén pulsado o la barra espaciadora' : 'Mantén pulsado';
    setSoundUI();
  }
  function press(on) {
    if (eng !== 'on') { car.held = false; if (ui.pedal) ui.pedal.classList.remove('held'); return; }
    if (!on && car.held && race.state === 'go') car.coast = true;
    car.held = on;
    if (on) { car.coast = false; if (engine) engine.resume(); }
    if (ui.pedal) ui.pedal.classList.toggle('held', on);
  }
  if (ui.pedalBtn) {
    const b = ui.pedalBtn;
    b.addEventListener('click', () => { if (eng === 'off') startEngine(); });
    b.addEventListener('pointerdown', e => {
      if (eng !== 'on' || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault(); pointerHeld = true;
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
      press(true);
    });
    const up = () => { if (pointerHeld) { pointerHeld = false; press(false); } };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  if (ui.sound) ui.sound.addEventListener('click', () => {
    if (eng === 'off') { soundOn = true; store.set('lr-sound', '1'); startEngine(); return; }
    soundOn = !soundOn; store.set('lr-sound', soundOn ? '1' : '0');
    if (engine) { engine.resume(); engine.setMuted(!soundOn); }
    setSoundUI();
  });
  const typing = el => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  addEventListener('keydown', e => {
    if (e.code !== 'Space' || !world || eng !== 'on' || !stageActive || typing(e.target)) return;
    e.preventDefault();
    if (!e.repeat) press(true);
  });
  addEventListener('keyup', e => { if (e.code === 'Space' && car.held && !pointerHeld) press(false); });
  addEventListener('blur', () => { pointerHeld = false; press(false); });
  const takeOver = () => { if (!car.held) car.coast = false; };
  addEventListener('wheel', takeOver, { passive: true });
  addEventListener('touchstart', takeOver, { passive: true });

  // ---------- 9. Semáforos de salida ----------
  const race = { state: 'idle', lit: 0, t: 0, wait: 0, delay: 1 };
  function lightsOut() {
    if (race.state === 'go') return;
    race.state = 'go'; race.lit = 0;
    if (world) { world.setLamps(5, true); world.flash(0.32); world.nudge(); }
    car.shake = Math.max(car.shake, 0.8);
  }
  function updateRace(dt, p) {
    if (race.state === 'go') return;
    if (p > 0.003) { lightsOut(); return; }
    if (race.state === 'idle' && world.powered() > 3.2) { race.state = 'lighting'; race.t = 0; }
    if (race.state === 'lighting') {
      race.t += dt; race.lit = Math.min(5, 1 + Math.floor(race.t / 0.8));
      if (race.t > 3.6) { race.state = 'armed'; race.delay = 0.6 + Math.random() * 1.3; }
    }
    if (race.state === 'armed') {
      if (car.held) { race.wait += dt; if (race.wait > race.delay) { lightsOut(); return; } } else race.wait = 0;
    }
    world.setLamps(race.lit, false);
  }

  // ---------- 10. Cronómetro ----------
  let best = parseFloat(store.get('lr-best')); if (!(best > 0)) best = 0;
  const lap = { state: 'idle', t: 0, last: 0, pb: false };
  function showLapResult() {
    const el = ui.lapResult; if (!el) return;
    let h = `Tu vuelta: <b>${fmtLap(lap.last)}</b>`;
    if (lap.pb && best) h += ' · tu mejor vuelta';
    else if (best) h += ` · Mejor: <b>${fmtLap(best)}</b>`;
    if (!car.drove) h += '<br>' + (eng === 'off' ? 'Arranca el motor en la parrilla y mantén Acelerar.' : 'Mantén Acelerar desde la parrilla: frena solo en cada curva.');
    el.innerHTML = h; el.hidden = false;
  }
  function updateLap(dt, u) {
    if (race.state !== 'go') return;
    if (lap.state === 'idle' && u >= 0 && u < 0.02) { lap.state = 'run'; lap.t = 0; car.drove = false; }
    if (lap.state === 'run') {
      if (jumping) lap.state = 'void';
      else {
        lap.t += dt * TIME_K;
        if (car.held) car.drove = true;
        if (u < -0.0015) lap.state = 'idle';
        else if (u >= 1) {
          lap.state = 'done'; lap.last = lap.t; lap.pb = !best || lap.t < best;
          if (lap.pb) { best = lap.t; store.set('lr-best', best.toFixed(3)); }
          showLapResult();
        }
      }
    }
    if ((lap.state === 'done' || lap.state === 'void') && u < -0.0015) lap.state = 'idle';
  }

  // ---------- 11. Coche virtual ----------
  function stepDrive(dt, u) {
    const dtv = dt * TIME_K, lim = vlimAt(u);
    let v = car.v;
    if (car.held) {
      if (v < lim - 0.25) {
        const a = car.cutT > 0 ? 0 : Math.min(10.5, 360 / Math.max(v, 1)) - 0.000468 * v * v;
        v = Math.min(lim, v + Math.max(0, a) * dtv); car.mode = 'acc';
      } else if (v > lim + 0.25) { v = Math.max(lim, v - A_BRK * dtv); car.mode = 'brk'; }
      else { v = lim; car.mode = 'hold'; }
      if (v >= V_MAX) { v = V_MAX; car.mode = 'acc'; }
    } else {
      v = Math.max(0, v - (1.6 + 0.000468 * v * v) * dtv);
      car.mode = 'coast';
      if (v < 0.3) { v = 0; car.coast = false; }
    }
    car.v = v;
    return v * 3.6;
  }
  function updateCar(dt, t, target, driving, canMove) {
    if (driving) car.kmh = target;
    else { car.kmh += (target - car.kmh) * Math.min(1, dt * (target > car.kmh ? 2.4 : 1.6)); car.v = car.kmh / 3.6; }
    if (car.kmh < 0.05) car.kmh = 0;
    const k = car.kmh;
    let g = car.gear;
    if (k < 1.5) g = 0;
    else {
      if (g === 0) g = 1;
      while (g < 6 && k > TOPS[g - 1] * 0.985) g++;
      while (g > 1 && k < TOPS[g - 2] * 0.8) g--;
    }
    if (g > car.gear && car.gear > 0) { car.cutT = 0.07; car.gearFlashT = 0.18; if (engine && eng === 'on') engine.shift(); }
    else if (g < car.gear && g > 0) { car.blipT = 0.12; car.gearFlashT = 0.18; if (engine && eng === 'on') engine.blip(); }
    car.gear = g;
    car.cutT = Math.max(0, car.cutT - dt); car.gearFlashT = Math.max(0, car.gearFlashT - dt);

    let thr;
    if (driving) thr = car.mode === 'acc' ? (car.cutT > 0 ? 0.2 : 1) : car.mode === 'hold' ? 0.5 : 0;
    else if (target > k + 2) thr = clamp(0.3 + (target - k) * 0.03, 0, 1);
    else if (target < k - 3) thr = 0;
    else thr = k > 2 ? 0.28 : 0;
    if (car.held && !canMove) thr = 1;
    car.thr += (thr - car.thr) * Math.min(1, dt * 14);

    let rpm = g ? (k * 7800) / TOPS[g - 1] : 0;
    if (g && k < 18) rpm = Math.max(rpm, 1150 + car.thr * 3400 * (1 - k / 18));
    if (eng === 'on') {
      const cap = race.state === 'go' ? LIMIT : LAUNCH;
      if (car.held && !canMove) car.free = Math.min(cap, car.free + 9500 * dt); else car.free = Math.max(0, car.free - 7000 * dt);
      rpm = Math.max(rpm, car.free, IDLE + Math.sin(t * 1.7) * 14 + Math.sin(t * 5.3) * 9);
      if (car.flare >= 0) { car.flare += dt; const f = car.flare; rpm += 2200 * (f < 0.12 ? f / 0.12 : Math.exp(-(f - 0.12) / 0.33)); if (f > 2.6) car.flare = -1; }
      if (car.blipT > 0) { rpm += 700 * (car.blipT / 0.12); car.blipT -= dt; }
      if (rpm >= cap - 2) {
        car.limT += dt;
        if (car.limT > 0.085) { car.limT = 0; if (engine) engine.limiter(); car.free = Math.min(car.free, cap - 320); }
        rpm = cap - 190 * (car.limT / 0.085); car.lim = true;
      } else { car.lim = false; car.limT = 0; }
    } else {
      car.free = 0; car.lim = rpm >= LIMIT; rpm = Math.min(rpm, LIMIT);
    }
    car.rpm = rpm;
    car.shake = Math.max(0, car.shake - dt * 1.3);
    if (engine && eng === 'on') engine.update(rpm, car.thr, Math.min(1, k / 316));
  }

  // ---------- 12. Capítulos sobre el vuelo ----------
  function updateChapters(p) {
    chapters.forEach(c => {
      const w = c.w;
      let e = (p < w[1] ? smooth(w[0], w[1], p) : 1) * (1 - smooth(w[2], w[3], p));
      if (w[0] < 0 && p <= 0) e = 1;
      e = Math.round(e * 400) / 400;
      if (e === c.e) return;
      c.e = e;
      const s = c.el.style, y = (p > w[1] ? -1 : 1) * (1 - e) * 30;
      s.opacity = e;
      s.transform = e >= 1 ? 'none' : `translate3d(0, ${y.toFixed(1)}px, 0)`;
      s.filter = e >= 1 || e <= 0 ? 'none' : `blur(${((1 - e) * 8).toFixed(2)}px)`;
      const on = e > 0.5;
      if (on !== c.on) { c.on = on; c.el.querySelectorAll('a, button').forEach(x => { if (on) x.removeAttribute('tabindex'); else x.setAttribute('tabindex', '-1'); }); }
      c.el.classList.toggle('on', on);
    });
  }

  // ---------- 13. HUD ----------
  const last = { r: -1, s: -1, g: '', n: -1, b: null, lap: '', best: '', sec: '', u: -9, hud: null, lapOn: null };
  function updateHud(u, p) {
    const rpm = car.rpm, r = Math.round(rpm / 10);
    if (r !== last.r && ui.fill) {
      last.r = r;
      ui.fill.style.strokeDasharray = `${(clamp(rpm, 0, 9000) / 9).toFixed(1)} 1000`;
      ui.tach.classList.toggle('hot', rpm > 7500);
      const n = rpm < 5200 ? 0 : Math.min(10, 1 + Math.floor((rpm - 5200) / 250));
      if (n !== last.n) { last.n = n; ui.shift.forEach((el, i) => el.classList.toggle('on', i < n)); }
    }
    const blink = car.lim || rpm >= 7700;
    if (blink !== last.b) { last.b = blink; ui.shiftBox.classList.toggle('blink', blink); }
    const s = Math.round(car.kmh);
    if (s !== last.s) { last.s = s; ui.speed.textContent = s; }
    const gt = car.gear ? String(car.gear) : 'N';
    if (gt !== last.g) { last.g = gt; ui.gear.textContent = gt; }
    ui.gear.classList.toggle('flash', car.gearFlashT > 0);
    const lt = lap.state === 'run' ? fmtLap(lap.t) : lap.state === 'done' ? fmtLap(lap.last) : '0:00.000';
    if (lt !== last.lap) { last.lap = lt; ui.lapNow.textContent = lt; }
    const bt = fmtLap(best);
    if (bt !== last.best) { last.best = bt; ui.lapBest.textContent = bt; }
    if (mini && Math.abs(u - last.u) > 0.0004) {
      last.u = u;
      const P = TR.P[idxOf(Math.min(u, 0.99999))], q = mini.g.tf(P.x, P.z);
      mini.car.setAttribute('cx', q[0].toFixed(1)); mini.car.setAttribute('cy', q[1].toFixed(1));
      mini.run.setAttribute('stroke-dasharray', `${(clamp(u, 0, 1) * 1000).toFixed(1)} 1000`);
    }
    const sec = sectorName(u);
    if (sec !== last.sec) { last.sec = sec; ui.corner.textContent = sec; }
    const hudOn = eng !== 'off' || p > 0.03, lapOn = race.state === 'go' && p > 0.03;
    if (hudOn !== last.hud) { last.hud = hudOn; stage.classList.toggle('hud-on', hudOn); }
    if (lapOn !== last.lapOn) { last.lapOn = lapOn; stage.classList.toggle('lap-on', lapOn); }
  }

  // ---------- 14. Bucle principal ----------
  let pPrev = 0, pNow = 0, vel = 0, stageActive = true, mx = 0, my = 0;
  if (finePointer) addEventListener('pointermove', e => { mx = (e.clientX / innerWidth - 0.5) * 2; my = (e.clientY / innerHeight - 0.5) * 2; }, { passive: true });

  function tick(dt, t) {
    let p = clamp((scrollY() - fTop) / fLen, 0, 1);
    const canMove = race.state === 'go' && p < 0.995;
    const driving = canMove && eng === 'on' && stageActive && !jumping && (car.held || car.coast);
    let target;
    if (driving) {
      target = stepDrive(dt, uOf(p));
      p = Math.min(0.999, p + (target / KMH_PER_P) * dt);
      scrollToY(fTop + p * fLen, true);
    } else {
      const raw = (p - pPrev) / dt;
      vel += (raw - vel) * Math.min(1, dt * 8);
      target = Math.min(316, Math.abs(vel) * KMH_PER_P);
      if (jumping) target = Math.min(target, 120);
    }
    pNow = p;
    const u = uOf(p);
    updateRace(dt, p);
    updateCar(dt, t, target, driving, canMove);
    updateLap(dt, u);
    world.setProgressU(u);
    world.setSpeed(car.kmh / 316);
    const launch = race.state !== 'go' && car.held ? (car.free / LAUNCH) * 0.22 : 0;
    world.setShake(Math.max(car.shake, car.lim ? 0.3 : 0) + launch);
    world.setPointer(mx, my);
    world.render(dt, t);
    updateChapters(p);
    updateHud(u, p);
    pPrev = p;
  }
  const parallaxEls = finePointer && !reduce ? $$('[data-parallax]') : [];
  function parallax() {
    const vh = window.innerHeight;
    parallaxEls.forEach(img => {
      const r = img.parentElement.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      const off = ((r.top + r.height / 2) - vh / 2) * -0.07;
      img.style.transform = `translate3d(0, ${off.toFixed(1)}px, 0)`;
    });
  }
  let lastT = performance.now(), lastProg = -1;
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    if (lenis) lenis.raf(now);
    if (world && stageActive) tick(dt, now / 1000);
    else if (world) { pPrev = clamp((scrollY() - fTop) / fLen, 0, 1); if (car.held) press(false); }
    const pr = Math.round((scrollY() / docMax) * 1000) / 1000;
    if (pr !== lastProg && ui.progress) { lastProg = pr; ui.progress.style.transform = `scaleX(${clamp(pr, 0, 1)})`; }
    if (parallaxEls.length) parallax();
    requestAnimationFrame(frame);
  }

  // ---------- 15. Observadores ----------
  if (hasIO && flight) {
    const stageObs = new IntersectionObserver(es => es.forEach(en => {
      stageActive = en.isIntersecting;
      if (world) world.setActive(stageActive);
      if (engine) engine.setVolume(stageActive ? 0.62 : 0);
    }), { threshold: 0 });
    stageObs.observe(flight);
  }
  if (hasIO) {
    const countObs = new IntersectionObserver(es => es.forEach(en => {
      if (!en.isIntersecting) return;
      countObs.unobserve(en.target);
      $$('[data-count]', en.target).forEach(animateCount);
    }), { threshold: 0.35 });
    const stats = $('#stats'); if (stats) countObs.observe(stats);

    const mapObs = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('drawn'); mapObs.unobserve(en.target); }
    }), { threshold: 0.3 });
    const mapFig = $('.map'); if (mapFig) mapObs.observe(mapFig);

    const nightImgs = $$('.night-photo img'), nightItems = $$('#timeline li');
    const nightObs = new IntersectionObserver(es => es.forEach(en => {
      if (!en.isIntersecting) return;
      const k = nightItems.indexOf(en.target);
      nightItems.forEach((li, j) => li.classList.toggle('on', j === k));
      nightImgs.forEach((im, j) => im.classList.toggle('on', j === k));
    }), { rootMargin: '-45% 0px -45% 0px' });
    nightItems.forEach(li => nightObs.observe(li));
  } else {
    $$('#timeline li').forEach(li => li.classList.add('on'));
    const mapFig = $('.map'); if (mapFig) mapFig.classList.add('drawn');
  }
  document.addEventListener('visibilitychange', () => {
    if (!engine) return;
    if (document.hidden) { press(false); engine.suspend(); } else if (eng === 'on') engine.resume();
  });

  // ---------- 16. Reserva y pase de boxes ----------
  const EXPS = {
    noche: { name: 'Noche en pista', price: 290, time: '20:30', days: [5, 6], legend: 'Noche' },
    puerto: { name: 'Amanecer de puerto', price: 340, time: '6:15', days: [6, 0], legend: 'Mañana' },
    resistencia: { name: 'Resistencia', price: 690, time: '19:30', days: [5, 6], legend: 'Noche' }
  };
  const EXTRAS = { video: { name: 'Vídeo a bordo', price: 49 }, pasajero: { name: 'Pasajero', price: 60 }, telemetria: { name: 'Telemetría', price: 29 } };
  const TANDA = 65;
  const WD = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], MO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const form = $('#bookForm'), passEl = $('#pass');
  const saved = (() => { try { return JSON.parse(store.get('lr-book') || '{}') || {}; } catch (e) { return {}; } })();
  const book = {
    exp: EXPS[saved.exp] ? saved.exp : 'noche',
    date: typeof saved.date === 'string' ? saved.date : '',
    tandas: clamp(parseInt(saved.tandas, 10) || 0, 0, 3),
    x: Array.isArray(saved.x) ? saved.x.filter(k => EXTRAS[k]) : [],
    name: typeof saved.name === 'string' ? saved.name.slice(0, 26) : '',
    gift: !!saved.gift
  };
  const iso = x => x.getFullYear() + '-' + pad2(x.getMonth() + 1) + '-' + pad2(x.getDate());
  function nextDates(days) {
    const out = [], d = new Date(); d.setHours(12, 0, 0, 0);
    for (let k = 1; k <= 35 && out.length < 6; k++) { const x = new Date(d); x.setDate(d.getDate() + k); if (days.indexOf(x.getDay()) >= 0) out.push(x); }
    return out;
  }
  let dateList = [];
  function renderDates() {
    const e = EXPS[book.exp], box = $('#dates'); if (!box) return;
    dateList = nextDates(e.days);
    const full = iso(dateList[1]);
    if (!dateList.some(x => iso(x) === book.date) || book.date === full) book.date = iso(dateList[0]);
    $('#dateLegend').textContent = e.legend;
    box.innerHTML = dateList.map(x => {
      const v = iso(x), dis = v === full;
      return `<label class="date"><input type="radio" name="date" value="${v}"${v === book.date ? ' checked' : ''}${dis ? ' disabled' : ''}><span><small>${WD[x.getDay()]}</small><b>${x.getDate()} ${MO[x.getMonth()]}</b><small>${dis ? 'Completo' : e.time}</small></span></label>`;
    }).join('');
  }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function drawBarcode(seed) {
    let a = seed || 1, x = 0, h = '';
    const rnd = () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; };
    while (x < 236) { const w = 1 + Math.floor(rnd() * 3); h += `<rect x="${x}" y="0" width="${w}" height="46"/>`; x += w + 1 + Math.floor(rnd() * 3); }
    $('#barcode').innerHTML = h;
  }
  function renderPass() {
    if (!form || !passEl) return;
    const e = EXPS[book.exp];
    let total = e.price + book.tandas * TANDA;
    book.x.forEach(k => { total += EXTRAS[k].price; });
    $('#total').textContent = fmtEur(total);
    $('#tandas').textContent = book.tandas;
    const nm = book.name.trim();
    $('#passName').textContent = nm || 'Tu nombre';
    $('#passLbl').textContent = book.gift ? 'Regalo para' : 'Piloto';
    $('#passExp').textContent = e.name;
    const d = dateList.find(x => iso(x) === book.date);
    $('#passDate').textContent = d ? `${WD[d.getDay()]} ${d.getDate()} ${MO[d.getMonth()]} · ${e.time}` : '—';
    const items = [];
    if (book.tandas) items.push(`+${book.tandas} ${book.tandas > 1 ? 'tandas' : 'tanda'}`);
    book.x.forEach(k => items.push(EXTRAS[k].name));
    if (book.gift) items.push('Regalo · 12 meses');
    $('#passExtras').innerHTML = items.map(t => `<li>${t}</li>`).join('');
    passEl.classList.toggle('gift', book.gift);
    passEl.classList.remove('stamped');
    const hs = hash(nm.toLowerCase() + '|' + book.exp + '|' + book.date);
    drawBarcode(hs);
    $('#passNo').textContent = 'LR-' + String(1000 + (hs % 9000));
    store.set('lr-book', JSON.stringify(book));
  }
  function syncForm() {
    if (!form) return;
    $$('input[name="exp"]', form).forEach(i => { i.checked = i.value === book.exp; });
    $$('input[name="x"]', form).forEach(i => { i.checked = book.x.indexOf(i.value) >= 0; });
    $('#nameIn').value = book.name;
    $('#giftIn').checked = book.gift;
  }
  function pickExp(k) {
    if (!EXPS[k]) return;
    book.exp = k; syncForm(); renderDates(); renderPass();
  }
  if (form) {
    syncForm(); renderDates(); renderPass();
    form.addEventListener('change', e => {
      const t = e.target;
      if (t.name === 'exp') { book.exp = t.value; renderDates(); }
      else if (t.name === 'date') book.date = t.value;
      else if (t.name === 'x') book.x = $$('input[name="x"]:checked', form).map(i => i.value);
      else if (t.name === 'gift') book.gift = t.checked;
      renderPass();
    });
    $('#nameIn').addEventListener('input', e => { book.name = e.target.value.slice(0, 26); renderPass(); });
    $$('[data-step]', form).forEach(b => b.addEventListener('click', () => { book.tandas = clamp(book.tandas + Number(b.dataset.step), 0, 3); renderPass(); }));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const note = $('#formNote');
      if (!book.name.trim()) {
        note.textContent = 'Escribe el nombre que irá en el pase.'; note.className = 'form-note err';
        $('#nameIn').focus();
        return;
      }
      note.textContent = 'Demo: no se ha enviado nada. Aquí iría la pasarela de pago.'; note.className = 'form-note';
      passEl.classList.add('stamped');
    });
  }
  const passWrap = $('#passWrap');
  if (passWrap && passEl && finePointer && !reduce) {
    passWrap.addEventListener('pointermove', e => {
      const r = passEl.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      passEl.style.setProperty('--ry', (x * 14).toFixed(2) + 'deg');
      passEl.style.setProperty('--rx', (-y * 12).toFixed(2) + 'deg');
      passEl.style.setProperty('--sx', (50 + x * 90).toFixed(1) + '%');
      passEl.style.setProperty('--sy', (50 + y * 90).toFixed(1) + '%');
    });
    passWrap.addEventListener('pointerleave', () => { passEl.style.setProperty('--rx', '0deg'); passEl.style.setProperty('--ry', '0deg'); });
  }

  // ---------- 17. Arranque ----------
  buildTach(); buildMini(); buildBigMap(); fillStats();
  measure();
  if (world) world.resize();
  let rzT = 0;
  addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { measure(); if (world) world.resize(); }, 120); });
  addEventListener('load', measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  if (location.hash.length > 1) {
    const el = document.getElementById(location.hash.slice(1));
    if (el) setTimeout(() => { measure(); scrollToY(el.getBoundingClientRect().top + scrollY(), true); }, 60);
  }
  if (OPTS.debug) window.__LR = { race, car, lap, get world() { return world; }, press, startEngine, settle() { vel = 0; car.kmh = 0; car.v = 0; }, get p() { return pNow; }, fTop: () => fTop, fLen: () => fLen };
  requestAnimationFrame(frame);
})();

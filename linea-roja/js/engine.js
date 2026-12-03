/* Línea Roja · motor V8 sintetizado con Web Audio. Sin archivos de audio.
   V8 de cigüeñal cruzado: 4 explosiones por vuelta del cigüeñal. */
(function () {
  'use strict';

  function shaperCurve(k) {
    const n = 2048, c = new Float32Array(n), t = Math.tanh(k);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / t; }
    return c;
  }

  function pinkNoise(ctx, sec) {
    const len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
    return buf;
  }

  function create() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    let ctx;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return null; }
    const G = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const now = () => ctx.currentTime;

    // Salida: compresor suave para que nada sature
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -15; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    const master = G(0);
    master.connect(comp); comp.connect(ctx.destination);

    // Voz del motor: osciladores → modulación de ralentí → saturación → filtros
    const mix = G(1), lope = G(1), shaper = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), body = ctx.createBiquadFilter(), cut = G(1), eng = G(0);
    shaper.curve = shaperCurve(2.2); shaper.oversample = '2x';
    lp.type = 'lowpass'; lp.Q.value = 0.85; lp.frequency.value = 700;
    body.type = 'peaking'; body.frequency.value = 160; body.gain.value = 5; body.Q.value = 0.9;
    mix.connect(lope); lope.connect(shaper); shaper.connect(lp); lp.connect(body); body.connect(cut); cut.connect(eng); eng.connect(master);
    const voices = [['sawtooth', 1, 0.30], ['square', 0.5, 0.16], ['sawtooth', 1.5, 0.07], ['sine', 0.25, 0.35]].map(v => {
      const o = ctx.createOscillator(); o.type = v[0]; o.frequency.value = 63 * v[1];
      const g = G(v[2]); o.connect(g); g.connect(mix); o.start();
      return { o, mul: v[1] };
    });
    const lfo = ctx.createOscillator(), lfoDepth = G(0);
    lfo.type = 'sine'; lfo.frequency.value = 8; lfo.connect(lfoDepth); lfoDepth.connect(lope.gain); lfo.start();

    // Admisión y viento: el mismo ruido rosa, dos filtros
    const noise = pinkNoise(ctx, 2.5);
    const ns = ctx.createBufferSource(); ns.buffer = noise; ns.loop = true;
    const intake = ctx.createBiquadFilter(), intakeG = G(0), windF = ctx.createBiquadFilter(), windG = G(0);
    intake.type = 'bandpass'; intake.Q.value = 1.4;
    windF.type = 'lowpass'; windF.frequency.value = 500;
    ns.connect(intake); intake.connect(intakeG); intakeG.connect(master);
    ns.connect(windF); windF.connect(windG); windG.connect(master);
    ns.start();

    let running = false, vol = 0.62, muted = false, armed = false, lastPop = 0, lastCut = 0;

    function pop(t, a) {
      const s = ctx.createBufferSource(); s.buffer = noise;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700 + Math.random() * 1700; bp.Q.value = 0.7;
      const g = G(0); s.connect(bp); bp.connect(g); g.connect(master);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.003); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05 + Math.random() * 0.06);
      s.start(t, Math.random() * 2, 0.14);
      const o = ctx.createOscillator(), og = G(0); o.type = 'sine';
      o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.09);
      o.connect(og); og.connect(master);
      og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(a * 0.7, t + 0.004); og.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.start(t); o.stop(t + 0.14);
    }
    function pops() {
      const t = now(); if (t - lastPop < 1.2) return; lastPop = t;
      const n = 3 + Math.floor(Math.random() * 4);
      for (let k = 0; k < n; k++) pop(t + 0.05 + Math.random() * 0.85, 0.35 + Math.random() * 0.55);
    }
    function dip(ms, depth) {
      const t = now(); if (t - lastCut < 0.03) return; lastCut = t;
      cut.gain.cancelScheduledValues(t); cut.gain.setValueAtTime(cut.gain.value, t);
      cut.gain.linearRampToValueAtTime(depth, t + 0.008); cut.gain.linearRampToValueAtTime(1, t + ms / 1000);
    }

    // Motor de arranque: compresiones a 15–18 Hz durante 0,85 s
    function crank(t, dur) {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), am = ctx.createOscillator(), amG = G(0.5), g = G(0.5), env = G(0);
      o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t); o.frequency.linearRampToValueAtTime(150, t + dur);
      am.type = 'square'; am.frequency.setValueAtTime(15, t); am.frequency.linearRampToValueAtTime(18, t + dur);
      f.type = 'lowpass'; f.frequency.value = 900;
      am.connect(amG); amG.connect(g.gain);
      o.connect(f); f.connect(g); g.connect(env); env.connect(master);
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(0.5, t + 0.05); env.gain.setValueAtTime(0.5, t + dur - 0.05); env.gain.linearRampToValueAtTime(0, t + dur + 0.03);
      const w = ctx.createOscillator(), wg = G(0); w.type = 'triangle'; w.frequency.setValueAtTime(1650, t); w.frequency.linearRampToValueAtTime(1900, t + dur);
      w.connect(wg); wg.connect(master);
      wg.gain.setValueAtTime(0, t); wg.gain.linearRampToValueAtTime(0.025, t + 0.08); wg.gain.linearRampToValueAtTime(0, t + dur);
      [o, am, w].forEach(x => { x.start(t); x.stop(t + dur + 0.1); });
    }

    const api = {
      get running() { return running; },
      // Llamar dentro de un clic: el navegador solo deja sonar audio tras un gesto
      start(onCatch) {
        if (ctx.state !== 'running') ctx.resume();
        const t = now() + 0.05, dur = 0.85;
        master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(muted ? 0 : vol, t);
        crank(t, dur);
        setTimeout(() => {
          running = true;
          const c = now(); eng.gain.cancelScheduledValues(c); eng.gain.setValueAtTime(0, c); eng.gain.linearRampToValueAtTime(1, c + 0.06);
          if (onCatch) onCatch();
        }, (dur + 0.03) * 1000);
      },
      update(rpm, thr, spd) {
        if (ctx.state !== 'running') return;
        const t = now(), f = (rpm / 60) * 4, low = Math.max(0, 1 - (rpm - 900) / 1700);
        const jit = 1 + (Math.random() - 0.5) * 0.014 * low;
        voices.forEach(v => v.o.frequency.setTargetAtTime(f * v.mul * jit, t, 0.012));
        lfo.frequency.setTargetAtTime(f / 8, t, 0.03);
        lfoDepth.gain.setTargetAtTime(0.3 * low, t, 0.05);
        lp.frequency.setTargetAtTime(250 + rpm * 0.45 + thr * 1600, t, 0.03);
        intake.frequency.setTargetAtTime(f * 2.2, t, 0.03);
        intakeG.gain.setTargetAtTime(running ? (0.02 + thr * 0.1) * (0.4 + rpm / 9000) : 0, t, 0.04);
        eng.gain.setTargetAtTime(running ? (0.5 + thr * 0.5) * (0.72 + rpm / 26000) : 0, t, 0.04);
        windF.frequency.setTargetAtTime(380 + spd * 1500, t, 0.12);
        windG.gain.setTargetAtTime(spd * spd * 0.26, t, 0.12);
        if (thr > 0.55 && rpm > 3600) armed = true;
        if (armed && thr < 0.12) { armed = false; if (rpm > 3200 && running) pops(); }
      },
      shift() { dip(70, 0.12); },
      limiter() { dip(38, 0.05); },
      blip() { dip(30, 0.5); },
      setVolume(v) { vol = v; if (!muted) master.gain.setTargetAtTime(v, now(), 0.15); },
      setMuted(m) { muted = m; master.gain.setTargetAtTime(m ? 0 : vol, now(), 0.12); },
      suspend() { if (ctx.state === 'running') ctx.suspend(); },
      resume() { if (ctx.state !== 'running') ctx.resume(); }
    };
    return api;
  }

  window.LR_Engine = { create };
})();

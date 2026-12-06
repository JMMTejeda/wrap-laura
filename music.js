/* Música chiptune original estilo Game Boy (composición propia, sin samples ni melodías de terceros).
   Cuatro canales como la consola: pulso 50 %, pulso 25 %, onda (bajo) y ruido (batería). */
(function (global) {
  'use strict';

  const BPM = 150;
  const S = 60 / BPM / 4; // duración de una semicorchea (s)
  const SEMI = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  function hz(n) {
    const m = /^([A-G][#b]?)(-?\d)$/.exec(n);
    const midi = (+m[2] + 1) * 12 + SEMI[m[1]];
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // ---- Partitura (cada compás suma 16 semicorcheas) ----
  const LEAD = [
    // A
    'E5:2 G5:2 C6:4 B5:2 G5:2 E5:4',
    'D5:2 G5:2 B5:4 A5:2 G5:2 D5:4',
    'C5:2 E5:2 A5:4 G5:2 E5:2 C5:2 E5:2',
    'F5:3 E5:1 F5:2 A5:2 G5:8',
    'E5:2 G5:2 C6:4 D6:2 C6:2 G5:4',
    'B5:2 A5:2 G5:2 D5:2 G5:4 B5:4',
    'A5:2 C6:2 F6:4 E6:2 D6:2 C6:4',
    'D6:6 B5:2 G5:4 R:4',
    // B
    'A5:4 C6:4 E6:4 D6:2 C6:2',
    'A5:4 F5:4 C6:6 A5:2',
    'G5:4 E5:4 G5:2 A5:2 G5:2 E5:2',
    'D5:6 G5:2 B5:8',
    'C6:2 B5:2 A5:4 E5:4 A5:2 B5:2',
    'C6:4 A5:2 F5:2 A5:4 C6:4',
    'F#5:4 A5:4 D6:4 C6:2 A5:2',
    'B5:2 A5:2 G5:2 F#5:2 G5:2 A5:2 B5:2 D6:2',
    // C
    'C6:6 A5:2 F5:4 A5:4',
    'B5:6 G5:2 D5:4 G5:4',
    'E5:4 G5:4 B5:4 E6:4',
    'C6:8 B5:4 A5:4',
    'A5:2 C6:2 A5:2 F5:2 A5:4 C6:4',
    'D6:2 B5:2 G5:2 D5:2 G5:4 B5:4',
    'C6:4 G5:4 E5:4 G5:4',
    'B5:2 D6:2 F6:4 D6:4 B5:4'
  ];
  const CHORDS = ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G',
                  'Am', 'F', 'C', 'G', 'Am', 'F', 'D', 'G',
                  'F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'G7'];
  const VOICING = { C: ['C4', 'E4', 'G4'], G: ['B3', 'D4', 'G4'], Am: ['C4', 'E4', 'A4'], F: ['C4', 'F4', 'A4'],
                    D: ['D4', 'F#4', 'A4'], Em: ['E4', 'G4', 'B4'], G7: ['D4', 'F4', 'B4'] };
  const ROOT = { C: 'C3', G: 'G2', Am: 'A2', F: 'F2', D: 'D3', Em: 'E3', G7: 'G2' };
  const BARS = LEAD.length;
  const LOOP = BARS * 16; // semicorcheas por vuelta

  function up(note) { const m = /^([A-G][#b]?)(-?\d)$/.exec(note); return m[1] + (+m[2] + 1); }

  // Construye la lista de eventos de una vuelta: {t (semicorcheas), d, ch, f}
  function buildEvents() {
    const ev = [];
    LEAD.forEach((bar, b) => {
      let t = b * 16;
      bar.split(/\s+/).forEach(tok => {
        const [n, len] = tok.split(':');
        const d = +len;
        if (n !== 'R') ev.push({ t, d, ch: 'lead', f: hz(n) });
        t += d;
      });
      if (t !== (b + 1) * 16) throw new Error('Compás ' + (b + 1) + ' mal medido');
    });
    CHORDS.forEach((c, b) => {
      const v = VOICING[c], r = ROOT[c];
      const arp = [v[0], v[1], v[2], v[1], v[0], v[1], v[2], v[1]];
      arp.forEach((n, i) => ev.push({ t: b * 16 + i * 2, d: 2, ch: 'harm', f: hz(n) }));
      const bass = [r, up(r), r, up(r), r, up(r), r, up(r)];
      bass.forEach((n, i) => ev.push({ t: b * 16 + i * 2, d: 2, ch: 'bass', f: hz(n) }));
      const fill = (b % 8) === 7;
      [0, 8, 10].forEach(p => ev.push({ t: b * 16 + p, ch: 'kick' }));
      (fill ? [4, 12, 13, 14, 15] : [4, 12]).forEach(p => ev.push({ t: b * 16 + p, ch: 'snare' }));
      for (let p = 0; p < 16; p += 2) ev.push({ t: b * 16 + p, ch: 'hat', open: p === 14 });
    });
    ev.sort((a, b) => a.t - b.t);
    return ev;
  }
  const EVENTS = buildEvents();

  function pulseWave(ctx, duty) {
    const N = 64, re = new Float32Array(N), im = new Float32Array(N);
    for (let n = 1; n < N; n++) re[n] = (4 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
    return ctx.createPeriodicWave(re, im);
  }
  function noiseBuffer(ctx) {
    const len = Math.floor(ctx.sampleRate * 0.5), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    // ruido tipo LFSR de 15 bits, como el canal 4 de la consola
    let lfsr = 0x7fff, hold = 0, val = 1;
    const step = Math.max(1, Math.round(ctx.sampleRate / 24000));
    for (let i = 0; i < len; i++) {
      if (hold-- <= 0) { const bit = (lfsr ^ (lfsr >> 1)) & 1; lfsr = (lfsr >> 1) | (bit << 14); val = (lfsr & 1) ? 1 : -1; hold = step; }
      d[i] = val;
    }
    return buf;
  }

  // Programa un evento en el contexto dado
  function voice(ctx, out, res, e, when) {
    const dur = (e.d || 1) * S;
    if (e.ch === 'lead' || e.ch === 'harm' || e.ch === 'bass') {
      const o = ctx.createOscillator(), g = ctx.createGain();
      if (e.ch === 'lead') o.setPeriodicWave(res.p50);
      else if (e.ch === 'harm') o.setPeriodicWave(res.p25);
      else o.type = 'triangle';
      o.frequency.setValueAtTime(e.f, when);
      const peak = e.ch === 'lead' ? 0.20 : e.ch === 'harm' ? 0.07 : 0.34;
      const len = e.ch === 'lead' ? dur * 0.92 : dur * 0.7;
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(peak, when + 0.004);
      g.gain.setTargetAtTime(peak * (e.ch === 'lead' ? 0.6 : 0.35), when + 0.01, 0.12);
      g.gain.setTargetAtTime(0, when + len, 0.012);
      if (e.ch === 'lead' && e.d >= 4) { // vibrato suave en notas largas
        const lfo = ctx.createOscillator(), lg = ctx.createGain();
        lfo.frequency.value = 5.5; lg.gain.setValueAtTime(0, when); lg.gain.linearRampToValueAtTime(e.f * 0.006, when + dur * 0.6);
        lfo.connect(lg).connect(o.frequency); lfo.start(when); lfo.stop(when + dur + 0.05);
      }
      o.connect(g).connect(out);
      o.start(when); o.stop(when + len + 0.08);
    } else if (e.ch === 'kick') {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(160, when);
      o.frequency.exponentialRampToValueAtTime(45, when + 0.11);
      g.gain.setValueAtTime(0.55, when);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.14);
      o.connect(g).connect(out); o.start(when); o.stop(when + 0.16);
    } else {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = res.noise;
      const snare = e.ch === 'snare';
      f.type = snare ? 'bandpass' : 'highpass';
      f.frequency.value = snare ? 2200 : 7500;
      const len = snare ? 0.13 : (e.open ? 0.09 : 0.03);
      g.gain.setValueAtTime(snare ? 0.16 : 0.045, when);
      g.gain.exponentialRampToValueAtTime(0.001, when + len);
      src.connect(f).connect(g).connect(out);
      src.start(when, Math.random() * 0.3); src.stop(when + len + 0.02);
    }
  }

  function makeChain(ctx, dest) {
    const master = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 9000;
    master.connect(lp).connect(dest);
    return { master, res: { p50: pulseWave(ctx, 0.5), p25: pulseWave(ctx, 0.25), noise: noiseBuffer(ctx) } };
  }

  // Sonido de encendido: arpegio corto ascendente
  function jingle(ctx, out, res, when) {
    ['C5', 'E5', 'G5', 'C6', 'E6'].forEach((n, i) => voice(ctx, out, res, { ch: 'lead', d: i === 4 ? 4 : 1, f: hz(n) }, when + i * S));
    return 8 * S;
  }

  // ---- Reproductor en tiempo real ----
  let ctx = null, chain = null, timer = null, nextTime = 0, idx = 0, loopStart = 0, playing = false;
  const VOL = 0.42;

  function tick() {
    const horizon = ctx.currentTime + 0.25;
    while (true) {
      if (idx >= EVENTS.length) { idx = 0; loopStart += LOOP * S; }
      const e = EVENTS[idx];
      const when = loopStart + e.t * S;
      if (when > horizon) break;
      if (when >= ctx.currentTime - 0.01) voice(ctx, chain.master, chain.res, e, when);
      idx++;
    }
  }

  const ChipMusic = {
    get playing() { return playing; },
    async start() {
      if (!ctx) {
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) {}
        const AC = global.AudioContext || global.webkitAudioContext;
        ctx = new AC();
        chain = makeChain(ctx, ctx.destination);
        chain.master.gain.value = VOL;
        await ctx.resume();
        const t0 = ctx.currentTime + 0.05;
        const jl = jingle(ctx, chain.master, chain.res, t0);
        loopStart = t0 + jl; idx = 0;
      } else {
        await ctx.resume();
        chain.master.gain.setTargetAtTime(VOL, ctx.currentTime, 0.05);
      }
      if (!timer) timer = setInterval(tick, 40);
      tick();
      playing = true;
    },
    async stop() {
      if (!ctx) return;
      playing = false;
      chain.master.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      setTimeout(() => { if (!playing && ctx) ctx.suspend(); }, 150);
    },
    toggle() { return playing ? this.stop() : this.start(); },
    // Renderiza N vueltas sin conexión (para pruebas/vista previa)
    async renderOffline(loops = 1, rate = 44100) {
      const secs = 8 * S + LOOP * S * loops + 0.5;
      const oc = new OfflineAudioContext(1, Math.ceil(secs * rate), rate);
      const ch = makeChain(oc, oc.destination); ch.master.gain.value = VOL;
      const start = jingle(oc, ch.master, ch.res, 0.02) + 0.02;
      for (let l = 0; l < loops; l++) EVENTS.forEach(e => voice(oc, ch.master, ch.res, e, start + (l * LOOP + e.t) * S));
      return oc.startRendering();
    },
    loopSeconds: LOOP * S
  };

  // Pausa si la pestaña se oculta y reanuda al volver
  let resumeOnShow = false;
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { resumeOnShow = playing; if (playing) ctx.suspend(); }
    else if (resumeOnShow) { ctx.resume(); }
  });

  global.ChipMusic = ChipMusic;
})(window);

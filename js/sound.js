/* Sound: a quiet pad and water-drop effects, all made in the browser (no audio files).
   Off until the visitor turns it on; the choice is kept while they move between the pages. */
(() => {
  const btn = document.getElementById('sound-btn');
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!btn || !AC) return;
  btn.hidden = false;

  const store = {
    get: () => { try { return localStorage.getItem('mh-sound'); } catch (_) { return null; } },
    set: (v) => { try { localStorage.setItem('mh-sound', v); } catch (_) {} },
  };
  const SCALE = [523.25, 587.33, 659.25, 783.99, 880];            // C major pentatonic: any two notes fit together
  const CHORDS = [[130.81, 196, 246.94, 329.63], [110, 164.81, 261.63, 392], [87.31, 174.61, 220, 329.63], [98, 146.83, 246.94, 293.66]];
  const BAR = 11;                                                 // seconds per chord
  const LEVEL = { pad: 0.5, fx: 0.55 };
  let on = false, ctx, out, pad, fx, room, barTimer, dripTimer, bar = 0, quiet = false, off;

  // The whole instrument for one audio context
  const build = (c) => {
    out = c.createGain(); out.gain.value = 0;
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6;
    out.connect(limit).connect(c.destination);
    // A soft room, drawn as fading noise
    const len = Math.round(c.sampleRate * 2.6), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
    room = c.createConvolver(); room.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.32; room.connect(wet).connect(out);
    pad = c.createGain(); pad.gain.value = LEVEL.pad;
    const soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 780; soft.Q.value = 0.3;
    pad.connect(soft); soft.connect(out); soft.connect(room);
    fx = c.createGain(); fx.gain.value = LEVEL.fx; fx.connect(out); fx.connect(room);
  };

  const pads = new Set();
  const chord = (c, notes, t) => notes.forEach((f, i) => {
    [-3, 3].forEach((cents) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = i > 1 ? 'sine' : 'triangle'; o.frequency.value = f; o.detune.value = cents;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.075 / (1 + i * 0.35), t + 4.5);
      g.gain.setValueAtTime(0.075 / (1 + i * 0.35), t + BAR - 1);
      g.gain.linearRampToValueAtTime(0, t + BAR + 4);
      o.connect(g).connect(pad); o.start(t); o.stop(t + BAR + 4.1);
      pads.add(o); o.onended = () => pads.delete(o);
    });
  });
  // One water drop: the pitch jumps up as the bubble closes
  const drop = (c, t, f, gain, dur = 0.16) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f * 0.55, t); o.frequency.exponentialRampToValueAtTime(f, t + dur * 0.45);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(fx); o.start(t); o.stop(t + dur + 0.02);
  };
  const note = () => SCALE[Math.floor(Math.random() * SCALE.length)];
  const play = {
    hover: (c, t) => drop(c, t, 1760, 0.035, 0.06),
    tap: (c, t) => drop(c, t, note(), 0.3),
    slide: (c, t, v = 0.5) => drop(c, t, 600 + v * 900, 0.05, 0.07),
    open: (c, t) => [0, 2, 4].forEach((i, k) => drop(c, t + k * 0.07, SCALE[i], 0.2, 0.24)),
    close: (c, t) => [3, 0].forEach((i, k) => drop(c, t + k * 0.08, SCALE[i] / 2, 0.22, 0.22)),
    drip: (c, t) => drop(c, t, note() * (Math.random() < 0.5 ? 1 : 2), 0.045, 0.3),
  };
  const fire = (name, v) => { if (on && !quiet && ctx && ctx.state === 'running') play[name](ctx, ctx.currentTime + 0.005, v); };

  const nextBar = () => { chord(ctx, CHORDS[bar % CHORDS.length], ctx.currentTime + 0.05); bar += 1; barTimer = setTimeout(nextBar, BAR * 1000); };
  const nextDrip = () => { dripTimer = setTimeout(() => { fire('drip'); nextDrip(); }, 2600 + Math.random() * 5200); };
  const fade = (to, s) => { const g = out.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + s); };
  const wake = () => {
    if (!on || document.hidden) return;
    clearTimeout(off);
    if (!ctx) { ctx = new AC(); build(ctx); }
    ctx.resume().then(() => {
      if (!on || quiet || document.hidden) { if (!on || document.hidden) return; ctx.suspend(); return; }
      if (!barTimer) { nextBar(); nextDrip(); }
      fade(1, 1.2);
    }).catch(() => {});
  };
  const rest = (s = 0.35) => {
    if (!ctx) return;
    fade(0, s);
    pads.forEach((o) => o.stop(ctx.currentTime + s + 0.04)); pads.clear();   // or the old chords would pile up on the next start
    clearTimeout(barTimer); clearTimeout(dripTimer); barTimer = dripTimer = 0;
    clearTimeout(off); off = setTimeout(() => ctx.suspend(), s * 1000 + 60);
  };
  const set = (value) => {
    on = value;
    btn.setAttribute('aria-pressed', String(on));
    if (on) wake(); else rest();
  };

  btn.addEventListener('click', () => {
    set(!on);
    store.set(on ? 'on' : 'off');
    if (on) setTimeout(() => fire('open'), 120);
  });
  if (store.get() === 'on') {
    set(true);
    // Browsers allow sound only after a finished tap or a key press; keep trying until it runs
    const tries = ['pointerdown', 'pointerup', 'keydown'];
    const first = () => {
      wake();
      setTimeout(() => { if (!on || (ctx && ctx.state === 'running')) tries.forEach((e) => window.removeEventListener(e, first)); }, 120);
    };
    tries.forEach((e) => window.addEventListener(e, first));
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(0.1); else wake(); });
  window.addEventListener('pagehide', () => rest(0.05));
  window.addEventListener('pageshow', (e) => { if (e.persisted) set(store.get() === 'on'); });

  // --- What makes a sound ---
  const HOT = 'a, button, input[type="range"]';
  let lastHot = null, lastHover = 0, lastSlide = 0;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || !on) return;
    const hot = e.target.closest(HOT);
    if (hot && hot !== lastHot && e.timeStamp - lastHover > 90) { lastHover = e.timeStamp; fire('hover'); }
    lastHot = hot;
  }, { passive: true });
  document.addEventListener('click', (e) => {
    if (e.target.closest('#sound-btn')) return;
    if (e.target.closest(HOT)) fire('tap');
  });
  document.addEventListener('input', (e) => {
    if (e.target.type !== 'range' || e.timeStamp - lastSlide < 70) return;
    lastSlide = e.timeStamp;
    fire('slide', (e.target.value - e.target.min) / (e.target.max - e.target.min || 1));
  });
  document.querySelectorAll('dialog').forEach((d) => new MutationObserver(() => fire(d.open ? 'open' : 'close')).observe(d, { attributes: true, attributeFilter: ['open'] }));
  // The clip has its own sound: the page goes quiet while it plays
  document.querySelectorAll('video').forEach((v) => {
    v.addEventListener('play', () => { quiet = true; rest(0.3); });
    ['pause', 'ended', 'emptied'].forEach((n) => v.addEventListener(n, () => { if (quiet) { quiet = false; wake(); } }));
  });
})();

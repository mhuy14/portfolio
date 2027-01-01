/* Sound: felt piano over a thin pad, and short notes on soft wood, all made in the browser (no audio files).
   Where the page turns dark the music gains a warm electric piano. Off until the visitor turns it on; the choice is kept between the pages. */
(() => {
  const btn = document.getElementById('sound-btn');
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!btn || !AC) return;
  btn.hidden = false;

  const store = {
    get: () => { try { return localStorage.getItem('mh-sound'); } catch (_) { return null; } },
    set: (v) => { try { localStorage.setItem('mh-sound', v); } catch (_) {} },
  };
  const root = document.documentElement;
  const CHORDS = [[130.81, 196, 246.94, 329.63, 293.66], [110, 164.81, 261.63, 392, 246.94], [87.31, 174.61, 220, 329.63, 392], [98, 146.83, 246.94, 293.66, 440]];
  const BEAT = 0.9, BAR = BEAT * 8;                               // seconds
  const LEVEL = { all: 0.9, fx: 0.8, day: 1.1, dusk: 0.75, night: 0.95 };
  let on = false, ctx, out, fx, day, night, room, noise, barTimer, bar = 0, chord = CHORDS[0], quiet = false, off;
  const isDark = () => root.classList.contains('is-dusk') || root.classList.contains('is-dark');

  // The whole instrument for one audio context
  const build = (c) => {
    out = c.createGain(); out.gain.value = 0;
    const top = c.createBiquadFilter(); top.type = 'lowpass'; top.frequency.value = 7000; top.Q.value = 0.3;
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -12; limit.ratio.value = 4;
    out.connect(top).connect(limit).connect(c.destination);
    const rate = c.sampleRate, len = rate * 2, ir = c.createBuffer(2, len, rate);      // a soft room, drawn as fading noise
    for (let ch = 0; ch < 2; ch += 1) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.5; }
    room = c.createConvolver(); room.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.26; room.connect(wet).connect(out);
    noise = c.createBuffer(1, len, rate); const n = noise.getChannelData(0); for (let i = 0; i < len; i += 1) n[i] = Math.random() * 2 - 1;
    const bus = (g) => { const b = c.createGain(); b.gain.value = g; b.connect(out); b.connect(room); return b; };
    fx = c.createGain(); fx.gain.value = LEVEL.fx; fx.connect(top); fx.connect(room);   // not through the music's fade, so a pop-up can sound as soon as a page opens
    day = bus(isDark() ? LEVEL.dusk : LEVEL.day); night = bus(isDark() ? LEVEL.night : 0);
  };

  // ---------- voices
  const live = new Set();   // the music that is sounding or waiting, so it can be stopped at once
  const run = (src, t, d, music) => { src.start(t); src.stop(t + d); if (music) { live.add(src); src.addEventListener('ended', () => live.delete(src)); } };
  const tone = (t, f, d, g, { type = 'sine', attack = 0.006, from = f, bend = 0.45, low = 0, to = fx } = {}) => {
    const o = ctx.createOscillator(), e = ctx.createGain(); let end = o;
    o.type = type; o.frequency.setValueAtTime(from, t); if (from !== f) o.frequency.exponentialRampToValueAtTime(f, t + d * bend);
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + attack); e.gain.exponentialRampToValueAtTime(0.0001, t + d);
    if (low) { end = ctx.createBiquadFilter(); end.type = 'lowpass'; end.frequency.value = low; o.connect(end); }
    end.connect(e).connect(to); run(o, t, d + 0.03, to !== fx);
  };
  const air = (t, d, g, from, to, bus = fx) => {
    const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), e = ctx.createGain();
    s.buffer = noise; b.type = 'bandpass'; b.Q.value = 0.6; b.frequency.setValueAtTime(from, t); b.frequency.linearRampToValueAtTime(to, t + d);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + d * 0.45); e.gain.linearRampToValueAtTime(0, t + d);
    s.connect(b).connect(e).connect(bus); run(s, t, d + 0.02, bus !== fx);
  };
  const wood = (t, f, g, d = 0.17) => { tone(t, f, d, g, { attack: 0.003, low: 3600 }); tone(t, f * 3.98, 0.045, g * 0.11, { attack: 0.002 }); };
  const felt = (t, f, g) => { tone(t, f, 3, g, { type: 'triangle', attack: 0.014, low: 1100, to: day }); tone(t, f * 2, 1.5, g * 0.22, { attack: 0.01, to: day }); air(t, 0.03, g * 0.12, 700, 500, day); };
  const pad = (t, notes) => notes.forEach((f, i) => [-3, 3].forEach((cents) => {
    const o = ctx.createOscillator(), e = ctx.createGain(), g = 0.02 / (1 + i * 0.35);
    o.frequency.value = f; o.detune.value = cents;
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 2); e.gain.setValueAtTime(g, t + BAR - 0.5); e.gain.linearRampToValueAtTime(0, t + BAR + 2);
    o.connect(e).connect(day); run(o, t, BAR + 2.1, true);
  }));
  const keys = (t, f, g) => {   // electric piano: one wave bends the other
    const o = ctx.createOscillator(), m = ctx.createOscillator(), i = ctx.createGain(), e = ctx.createGain(), d = BEAT * 7.4;
    o.frequency.value = f; m.frequency.value = f * 2; i.gain.setValueAtTime(f * 0.9, t); i.gain.exponentialRampToValueAtTime(f * 0.12, t + 0.9); m.connect(i).connect(o.frequency);
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.02); e.gain.exponentialRampToValueAtTime(g * 0.3, t + d * 0.6); e.gain.linearRampToValueAtTime(0, t + d);
    o.connect(e).connect(night); run(o, t, d, true); run(m, t, d, true);
  };

  // ---------- what each action sounds like: always notes of the chord that is playing
  const near = (i, low = 523) => { let f = chord[i]; while (f < low) f *= 2; while (f >= low * 2) f /= 2; return f; };
  const play = {
    hover: (t) => tone(t, near(2, 784), 0.032, 0.03, { attack: 0.004 }),
    tap: (t) => wood(t, near(Math.floor(Math.random() * 3)), 0.24),
    next: (t) => { wood(t, near(1), 0.19); wood(t + 0.085, near(2, 660), 0.2); },
    slide: (t, v = 0.5) => tone(t, near(0, 392) * 2 ** v, 0.05, 0.05, { attack: 0.004 }),
    open: (t) => { const f = near(0, 340); air(t, 0.17, 0.1, 420, 1150); wood(t + 0.09, f, 0.2, 0.22); wood(t + 0.235, f * 1.5, 0.24, 0.34); },   // the second note falls as the picture lands
    leave: (t) => { air(t, 0.17, 0.1, 420, 1150); wood(t + 0.06, near(0, 340), 0.2, 0.15); },   // a card on the home page: short, because the page is about to change
    land: (t) => wood(t, near(0, 340) * 1.5, 0.24, 0.34),                                              // its second note, when the pop-up is there
    close: (t) => { const f = near(0, 196); tone(t, f, 0.15, 0.2, { from: f * 1.5, bend: 0.7, low: 1400 }); wood(t + 0.03, f * 2, 0.1, 0.14); },
  };
  const fire = (name, v) => { if (on && !quiet && ctx && ctx.state === 'running') play[name](ctx.currentTime + 0.005, v); };

  // ---------- music
  const nextBar = () => {
    const t = ctx.currentTime + 0.06, notes = CHORDS[bar % CHORDS.length]; chord = notes; bar += 1;
    pad(t, notes.slice(0, 3)); felt(t, notes[0], 0.19); felt(t + 0.02, notes[1], 0.09);
    [[1, 2], [2, 3], [3.5, 4], [5, 2], [6.5, 3]].forEach(([beat, i]) => { if (Math.random() < 0.8) felt(t + beat * BEAT + Math.random() * 0.04, notes[i] * (i === 4 ? 2 : 1), 0.1 + Math.random() * 0.045); });
    notes.slice(0, 4).forEach((f, i) => keys(t + i * 0.02, f, i ? 0.07 : 0.1));
    barTimer = setTimeout(nextBar, BAR * 1000);
  };
  const ramp = (param, to, s) => { const t = ctx.currentTime, v = param.value; param.cancelScheduledValues(t); param.setValueAtTime(v, t); param.linearRampToValueAtTime(to, t + s); };
  const light = () => { if (!ctx) return; const d = isDark(); ramp(day.gain, d ? LEVEL.dusk : LEVEL.day, 1.8); ramp(night.gain, d ? LEVEL.night : 0, 1.8); };
  let wasDark = isDark();
  new MutationObserver(() => { if (isDark() !== wasDark) { wasDark = !wasDark; light(); } }).observe(root, { attributes: true, attributeFilter: ['class'] });

  const wake = () => {
    if (!on || document.hidden) return;
    clearTimeout(off);
    if (!ctx) { ctx = new AC(); build(ctx); }
    ctx.resume().then(() => {
      if (!on || quiet || document.hidden) { if (!on || document.hidden) return; ctx.suspend(); return; }
      if (!barTimer) nextBar();
      ramp(out.gain, LEVEL.all, 0.8);
    }).catch(() => {});
  };
  const rest = (s = 0.35) => {
    if (!ctx) return;
    ramp(out.gain, 0, s);
    live.forEach((o) => o.stop(ctx.currentTime + s + 0.04)); live.clear();   // or the old chords would pile up on the next start
    clearTimeout(barTimer); barTimer = 0;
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
  // Browsers allow sound only after a finished tap or a key press; keep trying until it runs
  const tries = ['pointerdown', 'pointerup', 'keydown'];
  const first = () => {
    wake();
    setTimeout(() => { if (!on || (ctx && ctx.state === 'running')) tries.forEach((e) => window.removeEventListener(e, first)); }, 120);
  };
  const resume = () => { set(true); tries.forEach((e) => window.addEventListener(e, first)); };
  if (store.get() === 'on') resume();
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(0.1); else wake(); });
  window.addEventListener('pagehide', () => rest(0.05));
  window.addEventListener('pageshow', (e) => { if (!e.persisted) return; if (store.get() === 'on') resume(); else set(false); });   // back button: the page may have slept with another choice

  // ---------- what makes a sound
  const CARDS = '.best, .door, .pick, .zoom, .hero-cta, .next-main, .clip-open, .embed-facade';   // works and main buttons: small links stay silent under the pointer
  let lastHot = null, lastHover = 0, lastSlide = 0, lastCut = -1, tapTimer = 0;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || !on) return;
    const hot = e.target.closest(CARDS);
    if (hot && hot !== lastHot && e.timeStamp - lastHover > 90) { lastHover = e.timeStamp; fire('hover'); }
    lastHot = hot;
  }, { passive: true });
  document.addEventListener('click', (e) => {
    const hot = e.target.closest('a, button');
    if (!hot || hot.id === 'sound-btn') return;
    if (hot.matches('.best') && !(e.ctrlKey || e.metaKey || e.shiftKey)) fire('leave');
    else if (hot.matches('.best-arrow, .deck-arrow, .lb-step')) { if (hot.getAttribute('aria-disabled') !== 'true') fire('next'); }
    else { clearTimeout(tapTimer); tapTimer = setTimeout(() => fire('tap'), 20); }   // a pop-up that opens or closes takes this moment for its own sound
  });
  const slide = (e, v) => { if (e.timeStamp - lastSlide < 70 || v === lastCut) return; lastSlide = e.timeStamp; lastCut = v; fire('slide', v); };
  document.addEventListener('input', (e) => { if (e.target.type === 'range') slide(e, (e.target.value - e.target.min) / (e.target.max - e.target.min || 1)); });
  document.addEventListener('mh:slide', (e) => slide(e, e.detail));
  document.querySelectorAll('dialog').forEach((d) => new MutationObserver(() => {
    clearTimeout(tapTimer);
    const landing = d.open && root.classList.contains('poster-in');   // coming from the home page, where the first note was played
    if (landing && !(ctx && ctx.state === 'running')) setTimeout(() => fire('land'), 90); else fire(landing ? 'land' : d.open ? 'open' : 'close');
  }).observe(d, { attributes: true, attributeFilter: ['open'] }));
  // The clip has its own sound: the page goes quiet while it plays
  document.querySelectorAll('video').forEach((v) => {
    v.addEventListener('play', () => { quiet = true; rest(0.3); });
    ['pause', 'ended', 'emptied'].forEach((n) => v.addEventListener(n, () => { if (quiet) { quiet = false; wake(); } }));
  });
})();

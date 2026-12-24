(() => {
  'use strict';

  // --- Motion preference: follow the device, unless the visitor chose otherwise on this site ---
  const deviceCalm = !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const readMotion = () => {
    try { const v = localStorage.getItem('mh-motion'); if (v) return v; } catch (_) {}
    return (window.name.match(/^mh-motion:(on|off)$/) || [])[1] || '';
  };
  const motionChoice = readMotion();
  const reduce = motionChoice ? motionChoice === 'off' : deviceCalm;
  if (reduce !== deviceCalm) {
    // Make the CSS media rules agree with the choice
    const yes = '(min-width: 0px)', no = '(max-width: 0px)';
    [...document.styleSheets].forEach((sheet) => {
      let rules = [];
      try { rules = [...sheet.cssRules]; } catch (_) { return; }
      rules.forEach((rule) => {
        if (!rule.media || !rule.media.mediaText.includes('prefers-reduced-motion')) return;
        rule.media.mediaText = rule.media.mediaText
          .replace(/\(prefers-reduced-motion:\s*reduce\)/g, reduce ? yes : no)
          .replace(/\(prefers-reduced-motion:\s*no-preference\)/g, reduce ? no : yes);
      });
    });
  }
  const setMotion = (value) => {
    try { localStorage.setItem('mh-motion', value); } catch (_) {}
    window.name = `mh-motion:${value}`;
    window.location.reload();
  };
  const motionBtn = document.getElementById('motion-btn');
  const motionAsk = document.getElementById('motion-ask');
  if (motionBtn) {
    motionBtn.setAttribute('aria-pressed', String(!reduce));
    motionBtn.addEventListener('click', () => setMotion(reduce ? 'on' : 'off'));
  }
  if (motionAsk && deviceCalm && !motionChoice) {
    motionAsk.hidden = false;
    motionAsk.querySelector('.motion-yes').addEventListener('click', () => setMotion('on'));
    motionAsk.querySelector('.motion-no').addEventListener('click', () => {
      try { localStorage.setItem('mh-motion', 'off'); } catch (_) {}
      motionAsk.hidden = true;
    });
  }
  const finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const animate = !reduce && 'IntersectionObserver' in window;   // scroll-triggered motion
  const isVi = () => document.documentElement.lang === 'vi';

  // Everything that follows the scroll runs here, at most once per frame
  const scrollJobs = [];
  let queued = false;
  const onScrollOrResize = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; scrollJobs.forEach((job) => job()); });
  };
  window.addEventListener('scroll', onScrollOrResize, { passive: true });
  window.addEventListener('resize', onScrollOrResize, { passive: true });

  // --- Pointer effects: at most once per frame, and never after the pointer has left ---
  const onPointer = (el, move, leave) => {
    let frame = 0, last = null;
    el.addEventListener('pointermove', (e) => {
      last = e;
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; move(last); });
    }, { passive: true });
    el.addEventListener('pointerleave', () => {
      cancelAnimationFrame(frame);
      frame = 0;
      if (leave) leave();
    });
  };

  // Show a revealed element, then drop the reveal classes so its own hover effects work again
  // Items that arrive together follow each other in order, whatever the number of columns
  const settle = (el, i = 0) => {
    el.style.setProperty('--delay', `${Math.min(i * 75, 375)}ms`);
    el.classList.add('is-in');
    clearTimeout(el.settleTimer);
    el.settleTimer = setTimeout(() => el.classList.remove('reveal', 'reveal-img', 'reveal-card', 'is-in', 'from-top'), 1900);
  };

  // --- Toast helper ---
  const toastEl = document.querySelector('.toast');
  let toastTimer;
  const showToast = (msg) => {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 2200);
  };

  // --- Lightbox ---
  const box = document.querySelector('.lightbox');
  const big = box.querySelector('img');
  const cap = document.getElementById('lightbox-cap');
  const enlarge = (img) => {
    if (!img || !img.src) return;
    if (typeof box.showModal !== 'function') { window.open(img.src, '_blank', 'noopener'); return; }
    big.src = img.src;
    big.alt = img.alt || '';
    if (cap) cap.textContent = img.alt || '';
    box.showModal();
  };

  // --- The clip plays here, with sound; the file is only fetched when someone asks for it ---
  const clipBox = document.getElementById('clip-box');
  const clipVideo = document.getElementById('clip-video');
  const clipOpen = document.getElementById('clip-open');
  if (clipBox && clipVideo && clipOpen && typeof clipBox.showModal === 'function') {
    clipOpen.addEventListener('click', () => {
      if (!clipVideo.src) clipVideo.src = clipVideo.dataset.src;
      clipBox.showModal();
      const playing = clipVideo.play();
      if (playing) playing.catch(() => {});   // the browser may ask for one more press on play
    });
    clipBox.addEventListener('close', () => clipVideo.pause());
    clipBox.querySelector('.close').addEventListener('click', () => clipBox.close());
    clipBox.addEventListener('click', (e) => { if (e.target === clipBox) clipBox.close(); });
  }
  box.querySelector('.close').addEventListener('click', () => box.close());
  box.addEventListener('click', (e) => { if (e.target === box || e.target.classList.contains('lightbox-frame')) box.close(); });
  document.querySelectorAll('.zoom').forEach((btn) => {
    btn.addEventListener('click', () => enlarge(btn.querySelector('img')));
  });
  document.querySelectorAll('.sheet-btn').forEach((btn) => {
    btn.addEventListener('click', () => enlarge({ src: btn.dataset.src, alt: isVi() ? `Bảng đầy đủ: ${btn.closest('.model').querySelector('h4').textContent}` : btn.dataset.alt || '' }));
  });

  // --- Smooth EN / VI switch (fade out -> swap -> fade back in) ---
  const langItems = [...document.querySelectorAll('[data-vi]')];
  langItems.forEach((el) => { el.dataset.en = el.innerHTML; });
  const langBtns = document.querySelectorAll('.lang button');
  // Picture descriptions, control labels and the tab title follow the language too
  const altItems = [...document.querySelectorAll('img[data-cap-vi]')];
  altItems.forEach((img) => { img.dataset.capEn = img.alt; });
  const labelItems = [...document.querySelectorAll('[data-label-vi]')];
  labelItems.forEach((el) => { el.dataset.labelEn = el.getAttribute('aria-label'); });
  const titleEn = document.title;
  // The block being read stays where it is when the text gets longer or shorter
  const readingSpot = () => {
    const line = (document.querySelector('.nav')?.offsetHeight || 60) + 40;
    const blocks = [...document.querySelectorAll('main section, main article, .env-item, .model, .project-media, .timeline')];
    const el = blocks.filter((b) => { const q = b.getBoundingClientRect(); return q.top <= line && q.bottom > line; }).pop();
    return el && window.scrollY > 40 ? { el, top: el.getBoundingClientRect().top } : null;
  };
  const applyLang = (lang, fade = true) => {
    const swap = () => {
      const spot = readingSpot();
      langItems.forEach((el) => { el.innerHTML = lang === 'vi' ? el.dataset.vi : el.dataset.en; });
      altItems.forEach((img) => { img.alt = lang === 'vi' ? img.dataset.capVi : img.dataset.capEn; });
      labelItems.forEach((el) => el.setAttribute('aria-label', lang === 'vi' ? el.dataset.labelVi : el.dataset.labelEn));
      document.title = lang === 'vi' ? titleEn.replace('Nguyen Minh Huy', 'Nguyễn Minh Huy') : titleEn;
      document.documentElement.lang = lang;
      langBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
      try { localStorage.setItem('mh-lang', lang); } catch (_) {}
      document.dispatchEvent(new CustomEvent('mh:langchange', { detail: lang }));
      if (spot) window.scrollBy({ top: spot.el.getBoundingClientRect().top - spot.top, behavior: 'instant' });
    };
    if (!fade || reduce) { swap(); return; }
    document.body.classList.add('lang-switching');
    setTimeout(() => {
      swap();
      requestAnimationFrame(() => document.body.classList.remove('lang-switching'));
    }, 150);
  };
  langBtns.forEach((b) => b.addEventListener('click', () => {
    if (b.getAttribute('aria-pressed') === 'true') return;
    applyLang(b.dataset.lang);
  }));
  let savedLang = 'en';
  try { savedLang = localStorage.getItem('mh-lang') || 'en'; } catch (_) {}
  if (savedLang === 'vi') applyLang('vi', false);

  // --- Header border state + active nav indicator + scroll progress fallback ---
  const nav = document.querySelector('.nav');
  const navLinks = [...document.querySelectorAll('.nav nav a[href^="#"]')];
  const progressBar = document.querySelector('.scroll-progress');
  const hasNativeScrollTimeline = window.CSS && CSS.supports('(animation-timeline: scroll()) and (animation-range: entry)');

  // Lights off from Art & Sketch (04) to the end of the page
  const darkFrom = document.querySelector('#art');
  const updateRoom = () => {
    if (!darkFrom) return;
    const line = window.innerHeight * 0.55;
    const dark = darkFrom.getBoundingClientRect().top < line;
    document.documentElement.classList.toggle('is-dark', dark);
  };

  const updateScroll = () => {
    updateRoom();
    const y = window.scrollY;
    if (progressBar && (!hasNativeScrollTimeline || reduce)) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progressBar.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, y / max)) : 0})`;
    }
  };
  scrollJobs.push(updateScroll);
  updateScroll();

  // Glass lens under the menu: follows the pointer or focus, then goes back to the current section
  // Idea from Liquid Dock in Fragma UI (MIT, (c) 2026 Fragma UI contributors), rewritten here
  const lens = document.querySelector('.nav-lens');
  let lensHover = null;
  const moveLens = () => {
    if (!lens) return;
    const to = lensHover || navLinks.find((a) => a.classList.contains('is-active'));
    if (!to) { lens.classList.remove('is-on'); return; }
    const pad = window.innerWidth <= 640 ? 9 : 13;
    const wasOn = lens.classList.contains('is-on');
    if (!wasOn) lens.classList.remove('is-ready');   // appear in place, slide only between links
    lens.style.width = `${to.offsetWidth + pad * 2}px`;
    lens.style.transform = `translate(${to.offsetLeft - pad}px, ${to.offsetTop + (to.offsetHeight - 34) / 2}px)`;
    if (!wasOn) void lens.offsetWidth;
    lens.classList.add('is-on', 'is-ready');
  };
  navLinks.forEach((a) => {
    a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { lensHover = a; moveLens(); } });
    a.addEventListener('focus', () => { if (a.matches(':focus-visible')) { lensHover = a; moveLens(); } });
    a.addEventListener('blur', () => { lensHover = null; moveLens(); });
  });
  const menu = document.querySelector('.nav nav');
  if (menu) menu.addEventListener('pointerleave', () => { lensHover = null; moveLens(); });
  document.addEventListener('mh:langchange', moveLens);
  window.addEventListener('resize', moveLens, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveLens);

  // Helix of every project: winds down on its own and with the page scroll, only while on screen.
  // Point at a picture to pick it out; press it and the helix spins until that picture stands in the middle,
  // and only then does it open at full quality.
  // The same pictures are in the projects below, so the helix stays out of the Tab order.
  const ring = document.getElementById('ring-stage');
  const ringBox = document.getElementById('ring-box');
  if (ring) {
    const spin = ring.querySelector('.ring-spin');
    const cards = [...spin.children];
    cards.forEach((card) => card.append(card.firstElementChild.cloneNode()));   // the same picture on the back
    const total = cards.length, half = total / 2, step = 720 / total;           // always two turns
    const lift = cards.map(() => 0);
    let unit = 0, turned = half, speed = 1, dim = 0, level = 0, last = 0, frame = 0, seen = false, parked = false;
    const lean = () => [-7 * (1 - level), -9 * (1 - level)];   // the tilt of the helix; level = 1 stands it upright
    let picked = null, shown = null, turn = null;
    let cancel = () => {};   // drops a click whose picture has not opened yet
    const drift = () => (reduce ? 0 : window.scrollY * total / 5200);
    const seat = (i, moved) => (((i + turned + moved) % total) + total) % total - half;   // -half (top) .. half (bottom), 0 is front and centre

    // Where a picture sits on the helix right now
    const pose = (i, moved = drift()) => {
      const u = seat(i, moved);
      const angle = -u * step;
      const front = (Math.cos(angle * Math.PI / 180) + 1) / 2;
      const edge = Math.min(1, Math.max(reduce ? 0.4 : 0, (half - Math.abs(u)) / (total / 8)));   // standing still, every picture shows
      return { angle, y: u * unit * 3.8 / total, z: unit * 2.35, see: edge * (0.3 + 0.7 * front) };
    };
    const draw = () => {
      const [rz, rx] = lean(), moved = drift();   // read the scroll once, before anything is written
      spin.style.transform = `rotateZ(${rz.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
      cards.forEach((card, i) => {
        const p = pose(i, moved), up = lift[i];
        card.style.transform = `translateY(${p.y.toFixed(1)}px) rotateY(${p.angle.toFixed(2)}deg) translateZ(${p.z.toFixed(1)}px) scale(${(1 + up * 0.14).toFixed(3)})`;
        // on the pictures, not the card: opacity on the card would flatten its two faces
        const o = Math.max(up, p.see * (1 - 0.16 * dim * (1 - up))).toFixed(2), hit = p.see < 0.1 ? 'none' : '';
        if (o !== card.o) { card.o = o; card.style.setProperty('--o', o); }
        if (hit !== card.hit) { card.hit = hit; card.style.pointerEvents = hit; }
      });
    };
    const tick = (now) => {
      const dt = last ? Math.min(now - last, 60) : 0;
      const ease = 1 - Math.exp(-dt / 110);
      last = now;
      speed += ((picked || shown ? 0 : 1) - speed) * ease;
      dim += ((picked ? 1 : 0) - dim) * ease;
      cards.forEach((card, i) => { lift[i] += ((card === picked ? 1 : 0) - lift[i]) * ease; });
      if (turn && Math.abs(window.scrollY - turn.at) > 24) cancel();   // the visitor is on the way elsewhere
      if (turn) {
        turn.t = Math.min(1, turn.t + dt / turn.time);
        const e = turn.t < 0.5 ? 4 * turn.t ** 3 : 1 - (2 - 2 * turn.t) ** 3 / 2;
        if (turn.scroll) { window.scrollTo({ top: turn.top + turn.scroll * e, behavior: 'instant' }); turn.at = window.scrollY; }
        turned = turn.from + turn.by * e - drift();
        level = turn.tilt + (1 - turn.tilt) * e;      // upright by the time it stops, so the picture is dead centre
        if (turn.t === 1) { const { done } = turn; turn = null; done(); }
      } else {
        turned += dt * speed * total / 52000;
        if (!shown) level *= Math.exp(-dt / 260);
      }
      draw();
      frame = requestAnimationFrame(tick);
    };
    const run = () => {
      cancelAnimationFrame(frame); last = 0;
      if (seen && !parked && !reduce && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const size = () => { unit = cards[0].offsetWidth; draw(); };

    // The full-quality file is asked for once the pointer rests on a picture, so it is ready by the click
    const warm = (card) => {
      if (!card.full) { card.full = new Image(); card.full.src = card.dataset.full; }
      return card.full;
    };
    const pick = (card) => {
      clearTimeout(pick.off);
      if (card === picked) return;
      picked = card;
      clearTimeout(warm.wait);
      if (card) warm.wait = setTimeout(warm, 90, card);
      if (reduce) {
        dim = card ? 1 : 0;
        cards.forEach((c, i) => { lift[i] = c === card ? 1 : 0; });
        draw();
      }
    };
    // Spin the short way round until this picture is in front, halfway up; further away means faster, not much longer
    const bring = (card) => new Promise((done) => {
      const u = seat(cards.indexOf(card), drift());
      const r = ring.getBoundingClientRect(), H = window.innerHeight, off = r.top + r.height / 2 - H / 2;
      const scroll = Math.abs(off) > H * 0.2 ? off : 0;   // the middle of the helix has to be on screen
      if (reduce) {
        turned -= u;
        level = 1;
        if (scroll) window.scrollBy({ top: scroll, behavior: 'instant' });
        draw();
        done();
        return;
      }
      turn = { t: 0, time: 340 + 46 * Math.abs(u), from: turned + drift(), by: -u, tilt: level, top: window.scrollY, at: window.scrollY, scroll, done };
    });
    let mx = -1, my = -1;
    ring.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || shown) return;
      if (e.clientX === mx && e.clientY === my) return;   // the page moved, not the hand
      mx = e.clientX; my = e.clientY;
      const card = e.target.closest('.ring-card');
      if (card) pick(card);
      else if (picked) { clearTimeout(pick.off); pick.off = setTimeout(pick, 160, null); }
    });
    ring.addEventListener('pointerdown', (e) => { const card = e.target.closest('.ring-card'); if (card && e.pointerType !== 'touch') warm(card); });   // a finger may only be scrolling
    ring.addEventListener('pointerleave', () => { if (!shown) pick(null); });
    ring.addEventListener('dragstart', (e) => e.preventDefault());   // a click with a slight slip is still a click
    window.addEventListener('scroll', () => { if (picked && !shown) pick(null); }, { passive: true });
    window.addEventListener('resize', size, { passive: true });
    document.addEventListener('visibilitychange', run);
    size();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => { seen = entries[entries.length - 1].isIntersecting; if (!seen) cancel(); run(); }).observe(ring);
    }

    // --- From the middle of the helix to full size, and back ---
    if (ringBox && typeof ringBox.showModal === 'function' && ringBox.animate) {
      const fly = ringBox.querySelector('.ring-fly');
      const low = ringBox.querySelector('.ring-low'), high = ringBox.querySelector('.ring-high');
      const note = ringBox.querySelector('.lightbox-cap'), closeBtn = ringBox.querySelector('.close');
      const px = (n) => `${n.toFixed(2)}px`, pc = (n) => `${(n * 100).toFixed(2)}%`;
      let state = 'shut', now = null, since = 0, flight = 0, tiny = false;   // flight numbers each opening; tiny: only the small copy arrived

      // The moments of the flight (inMiddle only while a slow picture is still loading).
      // The transform lists match, so each moment blends into the next.
      const plan = (card) => {
        const i = cards.indexOf(card), p = pose(i), r = ring.getBoundingClientRect();
        const W = ringBox.clientWidth || window.innerWidth, H = ringBox.clientHeight || window.innerHeight;
        const [nw, nh] = tiny ? [360, 480] : card.dataset.size.split('x').map(Number);
        const [cx, cy, cw, ch] = tiny ? [0, 0, 1, 1] : card.dataset.crop.split(' ').map(Number);   // the part of the picture the card shows
        const fit = Math.min(W * 0.94 / nw, (H - 116) / nh, 1.4);
        const w = nw * fit, h = nh * fit, x = (W - w) / 2, y = (H - h) / 2 - 8;
        const ox = (cx + cw / 2) * w, oy = (cy + ch / 2) * h;
        const sx = r.left + r.width / 2, sy = r.top + r.height / 2;
        const facing = ((p.angle % 360) + 540) % 360 - 180;
        const back = Math.abs(facing) > 90;                                  // on the far side the card shows its back
        const home = back ? Math.sign(facing) * 180 : 0;
        const at = (dx, dy, rz, rx, ty, ry, tz, k) => `translate3d(${px(dx)}, ${px(dy)}, 0px) rotateZ(${rz}deg) rotateX(${rx}deg) translateY(${px(ty)}) rotateY(${ry.toFixed(2)}deg) translateZ(${px(tz)}) rotateY(${back ? 180 : 0}deg) scale(${k.toFixed(4)})`;
        return {
          x, y, w, h, ox, oy, sx, sy, cx, cy, cw, ch, see: Math.max(p.see, lift[i]),
          inRing: at(sx - x - ox, sy - y - oy, ...lean(), p.y, facing, p.z, unit * (1 + lift[i] * 0.14) / (cw * w)),
          inMiddle: at(W / 2 - x - ox, H / 2 - y - oy, 0, 0, 0, home, 0, Math.min(0.82, H * 0.5 / (ch * h))),
          atRest: at(0, 0, 0, 0, 0, home, 0, 1),
          cut: `inset(${pc(cy)} ${pc(1 - cx - cw)} ${pc(1 - cy - ch)} ${pc(cx)} round ${px(0.09 * cw * w)})`,
          whole: 'inset(0% 0% 0% 0% round 22px)'
        };
      };
      const lay = (p) => {
        Object.assign(ringBox.style, { perspective: px(unit * 9), perspectiveOrigin: `${px(p.sx)} ${px(p.sy)}` });
        Object.assign(fly.style, { left: px(p.x), top: px(p.y), width: px(p.w), height: px(p.h), transformOrigin: `${px(p.ox)} ${px(p.oy)}` });
        Object.assign(low.style, { left: pc(p.cx), top: pc(p.cy), width: pc(p.cw), height: pc(p.ch) });
        note.style.top = px(p.y + p.h + 12);
        Object.assign(closeBtn.style, { right: 'auto', top: px(Math.max(8, p.y - 16)), left: px(Math.min(ringBox.clientWidth - 48, p.x + p.w - 24)) });
      };
      const pause = (ms) => new Promise((go) => setTimeout(go, ms));
      const still = () => fly.getAnimations().forEach((a) => a.cancel());
      const move = (frames, duration, easing) => fly.animate(frames, { duration, easing, fill: 'forwards' }).finished.catch(() => {});
      const hold = (step) => { still(); fly.animate([step, step], { duration: 1, fill: 'forwards' }); };
      const away = () => {   // whatever way the box was closed
        flight += 1;
        still();
        ringBox.classList.remove('is-open', 'is-shutting');
        fly.classList.remove('is-waiting');
        high.classList.remove('is-ready');
        if (shown) shown.style.visibility = '';
        shown = null; turn = null; tiny = false; state = 'shut';
        if (parked) { parked = false; run(); }
        if (reduce) { level = 0; draw(); }
      };

      cancel = () => { if (state === 'turning') { away(); pick(null); } };

      const open = async (card) => {
        if (state !== 'shut') return;
        const mine = flight += 1, gone = () => mine !== flight;
        state = 'turning'; shown = card;
        let loaded = false;
        low.src = card.firstElementChild.src;
        high.src = warm(card).src;
        const ready = high.decode().then(() => { if (!gone()) { high.classList.add('is-ready'); loaded = true; } return true; }, () => false);
        pick(card);                                    // stays lit while it travels
        await bring(card);
        if (gone()) return;
        const rest = window.scrollY;
        if (!reduce) await Promise.all([pause(110), Promise.race([ready, pause(170)])]);   // a beat in the middle
        if (gone()) return;
        if (Math.abs(window.scrollY - rest) > 24) { cancel(); return; }
        state = 'opening'; since = performance.now();
        high.alt = note.textContent = (isVi() && card.dataset.nameVi) || card.dataset.name;
        ringBox.showModal();
        now = plan(card);
        lay(now);
        pick(null);
        card.style.visibility = 'hidden';
        // nothing moves behind the open box, so the helix rests until it closes
        parked = true; cancelAnimationFrame(frame);
        lift.fill(0); dim = 0; speed = 0;
        draw();
        if (!reduce) {
          let from = now.inRing;
          if (!loaded) {
            await move([{ transform: from, clipPath: now.cut }, { transform: now.inMiddle, clipPath: now.cut }], 420, 'cubic-bezier(.5, 0, .2, 1)');
            if (gone()) return;
            hold({ transform: now.inMiddle, clipPath: now.cut });
            fly.classList.add('is-waiting');
            const ok = await ready;
            if (gone()) return;
            fly.classList.remove('is-waiting');
            if (!ok) { tiny = true; now = plan(card); lay(now); }
            from = now.inMiddle;
          }
          await move([{ transform: from, clipPath: now.cut }, { transform: now.atRest, clipPath: now.whole }], 720, 'cubic-bezier(.45, 0, .1, 1)');
          if (gone()) return;
          still();
        } else if (!loaded && !(await ready) && !gone()) {
          tiny = true; now = plan(card); lay(now);
        }
        if (gone()) return;
        state = 'open';
        ringBox.classList.add('is-open');
      };

      const shut = async () => {
        if (state !== 'opening' && state !== 'open') return;
        const mine = flight += 1;                      // an opening still under way stops here
        const css = getComputedStyle(fly);
        const from = state === 'open'
          ? { transform: now.atRest, clipPath: now.whole, opacity: 1 }
          : { transform: css.transform, clipPath: css.clipPath, opacity: 1 };
        state = 'shutting';
        ringBox.classList.remove('is-open');
        ringBox.classList.add('is-shutting');
        const r = ring.getBoundingClientRect();
        if (!reduce && r.bottom > 0 && r.top < window.innerHeight) {
          const home = plan(shown);
          await move([from, { opacity: 1, offset: 0.7 }, { transform: home.inRing, clipPath: home.cut, opacity: home.see }], 520, 'cubic-bezier(.5, 0, .2, 1)');
        }
        if (mine !== flight) return;
        away();
        ringBox.close();
      };

      ring.addEventListener('click', (e) => { const card = e.target.closest('.ring-card'); if (card) open(card); });
      closeBtn.addEventListener('click', shut);
      // a double click must not open and close it in one go
      ringBox.addEventListener('click', (e) => { if (e.target === ringBox && performance.now() - since > 450) shut(); });
      ringBox.addEventListener('cancel', (e) => { e.preventDefault(); shut(); });
      ringBox.addEventListener('close', () => { if (!ringBox.open && state !== 'shut' && state !== 'turning') away(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cancel(); });
      // Scrolling while the helix still spins means the visitor has changed their mind
      window.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > 2) cancel(); }, { passive: true });
      window.addEventListener('touchmove', () => cancel(), { passive: true });
      // The page behind stays where it is; two fingers still zoom into the picture
      ringBox.addEventListener('wheel', (e) => { if (!e.ctrlKey) e.preventDefault(); }, { passive: false });
      ringBox.addEventListener('touchmove', (e) => { if (e.touches.length < 2) e.preventDefault(); }, { passive: false });
      ringBox.addEventListener('keydown', (e) => {
        const onButton = e.target === closeBtn && e.key === ' ';
        if (!onButton && [' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.preventDefault();
      });
      // A turned phone or a resized window: measure again, and finish the move that was under way
      window.addEventListener('resize', () => {
        if (state !== 'opening' && state !== 'open') return;
        now = plan(shown);
        lay(now);
        if (fly.classList.contains('is-waiting')) hold({ transform: now.inMiddle, clipPath: now.cut });
        else fly.getAnimations().forEach((a) => a.finish());
      }, { passive: true });
    } else {
      ring.addEventListener('click', (e) => { const card = e.target.closest('.ring-card'); if (card) window.open(card.dataset.full, '_blank', 'noopener'); });
    }
  }


  if ('IntersectionObserver' in window) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = `#${entry.target.id}`;
        navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === id));
        moveLens();
      });
    }, { rootMargin: '-35% 0px -55% 0px' });
    document.querySelectorAll('#about, #work, #skills, #contact').forEach((s) => spy.observe(s));
  }

  // --- Smooth internal anchor jump + highlight flash ---
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const id = link.getAttribute('href');
      if (!id || id === '#') return;
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      if (id === '#top') {
        window.scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' });
        return;
      }
      const navH = nav ? nav.getBoundingClientRect().height + 16 : 72;
      // Layout position, not the drawn one: a card still waiting for its entrance is shifted by the motion
      let pos = 0;
      for (let el = target; el; el = el.offsetParent) pos += el.offsetTop;
      const top = Math.max(0, pos - navH);
      window.scrollTo({ top, behavior: reduce ? 'instant' : 'smooth' });
      // Move keyboard focus with the jump, so Tab continues from the section
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
      try { history.pushState(null, '', id); } catch (_) {}
      if (!reduce) {
        setTimeout(() => {
          target.classList.remove('is-targeted');
          void target.offsetWidth;
          target.classList.add('is-targeted');
          target.querySelectorAll('.reveal, .reveal-img, .reveal-card').forEach(settle);
        }, 300);
      }
    });
  });

  // --- Hero accordion subtle pointer parallax ---
  if (finePointer && !reduce) {
    document.querySelectorAll('.strip li').forEach((li) => {
      onPointer(li, (e) => {
        const r = li.getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width - 0.5) * -14;
        const py = ((e.clientY - r.top) / r.height - 0.5) * -10;
        li.style.setProperty('--px', `${px.toFixed(1)}px`);
        li.style.setProperty('--py', `${py.toFixed(1)}px`);
      }, () => {
        li.style.setProperty('--px', '0px');
        li.style.setProperty('--py', '0px');
      });
    });
  }

  // --- Project text columns: tell the CSS how tall each one is, so it can stay in view while its work scrolls ---
  if ('ResizeObserver' in window) {
    const textSize = new ResizeObserver((entries) => entries.forEach(({ target }) => {
      target.style.setProperty('--text-h', `${target.offsetHeight}px`);
    }));
    document.querySelectorAll('.project-text').forEach((el) => textSize.observe(el));
  }

  // --- 01 Posters: 3D tilt + gloss sheen + click-to-inspect/enlarge ---
  {
    const picks = document.querySelectorAll('#posters .pick');
    const panels = document.querySelectorAll('#posters .poster-panel');
    const grid = document.querySelector('.poster-grid');
    const info = document.querySelector('.poster-info');
    const home = document.createComment('poster-info');
    info.before(home);
    const narrow = window.matchMedia('(max-width: 960px)');
    // Narrow screens: keep the details right under the row of the selected poster
    const put = (node) => { if (node.nextSibling !== info) node.after(info); };
    const placeInfo = () => {
      if (!narrow.matches) { put(home); return; }
      const list = [...picks];
      const at = list.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
      const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      const rowEnd = Math.min(list.length - 1, at + (cols - 1 - (at % cols)));
      put(list[rowEnd]);
    };
    placeInfo();
    window.addEventListener('resize', placeInfo);
    picks.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.getAttribute('aria-pressed') === 'true') {
          enlarge(btn.querySelector('img'));
          return;
        }
        picks.forEach((b) => {
          const active = b === btn;
          b.setAttribute('aria-pressed', String(active));
          b.dataset.cursor = active ? 'VIEW' : 'INFO';
        });
        const before = btn.getBoundingClientRect().top;
        panels.forEach((p) => { p.hidden = p.dataset.panel !== btn.dataset.i; });
        placeInfo();
        const shift = btn.getBoundingClientRect().top - before;
        if (narrow.matches && Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: 'instant' });
      });

      if (finePointer && !reduce) {
        onPointer(btn, (e) => {
          const r = btn.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width;
          const y = (e.clientY - r.top) / r.height;
          btn.style.setProperty('--ry', `${((x - 0.5) * 9).toFixed(2)}deg`);
          btn.style.setProperty('--rx', `${((0.5 - y) * 9).toFixed(2)}deg`);
          btn.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
          btn.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
        }, () => {
          btn.style.setProperty('--rx', '0deg');
          btn.style.setProperty('--ry', '0deg');
        });
      }
    });
  }

  // --- 02 Chocofruit: Single-stage interactive slide deck + overview grid ---
  {
    const grid = document.getElementById('deck-grid');
    const stageOnly = document.getElementById('deck-stage-only');
    const stageBtn = document.getElementById('deck-stage-btn');
    const stageImg = document.getElementById('deck-stage-img');
    const thumbsWrap = document.getElementById('deck-thumbs');
    const counter = document.getElementById('deck-counter');
    const caption = document.getElementById('deck-caption');
    const fill = document.getElementById('deck-progress-fill');
    const prevBtn = document.getElementById('deck-prev');
    const nextBtn = document.getElementById('deck-next');
    const restartBtn = document.getElementById('deck-restart');
    const viewBtn = document.getElementById('deck-view-btn');

    if (grid && stageImg && thumbsWrap) {
      const slides = [...grid.querySelectorAll('img')].map((img) => ({
        src: img.getAttribute('src'),
        small: (img.getAttribute('srcset') || img.getAttribute('src')).split(' ')[0],   // the first copy is the smallest
        alt: img.dataset.capEn || img.getAttribute('alt') || '',
        vi: img.dataset.capVi || ''
      }));
      const label = (s) => (isVi() && s.vi) || s.alt;
      let idx = 0;
      const total = slides.length;
      const pad = (n) => String(n).padStart(2, '0');

      // Build thumbnails dynamically from slides
      const thumbBtns = slides.map((s, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'deck-thumb';
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-label', `Slide ${i + 1}: ${s.alt}`);
        b.setAttribute('aria-selected', String(i === 0));
        b.setAttribute('aria-controls', 'deck-panel');
        b.tabIndex = i === 0 ? 0 : -1;   // one Tab stop; the arrow keys move between slides
        const im = document.createElement('img');
        im.decoding = 'async';
        im.loading = 'lazy';   // before src, or the browser fetches it at once
        im.src = s.small;
        im.alt = '';
        b.appendChild(im);
        b.addEventListener('click', () => go(i));
        thumbsWrap.appendChild(b);
        return b;
      });

      const go = (nextIdx) => {
        if (nextIdx < 0 || nextIdx >= total) return;
        const had = document.activeElement;
        idx = nextIdx;
        // No left arrow on the first slide; the last one offers a way back instead of a right arrow
        const first = idx === 0, lastOne = idx === total - 1;
        prevBtn.hidden = first;
        nextBtn.hidden = lastOne;
        restartBtn.hidden = !lastOne;
        if (had && had.hidden) (lastOne ? restartBtn : nextBtn).focus({ preventScroll: true });
        const s = slides[idx];
        counter.textContent = `${pad(idx + 1)} / ${pad(total)}`;
        caption.textContent = label(s);
        fill.style.transform = `scaleX(${(idx + 1) / total})`;
        const fromThumbs = thumbsWrap.contains(had);
        thumbBtns.forEach((b, i) => {
          b.setAttribute('aria-selected', String(i === idx));
          b.tabIndex = i === idx ? 0 : -1;
        });
        if (fromThumbs) thumbBtns[idx].focus({ preventScroll: true });
        thumbBtns[idx].scrollIntoView({ behavior: reduce ? 'instant' : 'smooth', inline: 'center', block: 'nearest' });

        if (reduce) {
          stageImg.src = s.src;
          stageImg.alt = label(s);
          return;
        }
        stageBtn.classList.add('is-swapping');
        setTimeout(() => {
          stageImg.src = s.src;
          stageImg.alt = label(s);
          requestAnimationFrame(() => stageBtn.classList.remove('is-swapping'));
        }, 120);
      };

      prevBtn.addEventListener('click', () => go(idx - 1));
      nextBtn.addEventListener('click', () => go(idx + 1));
      restartBtn.addEventListener('click', () => go(0));
      stageBtn.addEventListener('click', () => enlarge(stageImg));

      // Keyboard navigation when focused inside deck
      document.getElementById('choco-deck').addEventListener('keydown', (e) => {
        if (grid.hidden === false) return;
        if (e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); }
      });

      // Toggle Stage Deck <-> Overview Grid
      const syncViewLabel = () => {
        const isGrid = !grid.hidden;
        viewBtn.setAttribute('aria-pressed', String(isGrid));
        viewBtn.textContent = isGrid
          ? (isVi() ? 'Xem từng trang lớn' : 'Single slide view')
          : (isVi() ? 'Xem dạng lưới' : 'Overview grid');
      };
      viewBtn.addEventListener('click', () => {
        const showGrid = grid.hidden;
        grid.hidden = !showGrid;
        stageOnly.hidden = showGrid;
        syncViewLabel();
      });
      document.addEventListener('mh:langchange', () => {
        syncViewLabel();
        caption.textContent = label(slides[idx]);
        stageImg.alt = label(slides[idx]);
        thumbBtns.forEach((b, i) => b.setAttribute('aria-label', `Slide ${i + 1}: ${label(slides[i])}`));
      });
      if (isVi()) { syncViewLabel(); caption.textContent = label(slides[0]); stageImg.alt = label(slides[0]); }

      // Initialize counter & progress bar accurately from DOM count
      counter.textContent = `01 / ${pad(total)}`;
      fill.style.transform = `scaleX(${1 / total})`;
    }
  }

  // --- 05 3D environments: drag the handle to compare the final render with the blockout ---
  // Idea from Iris Compare in Fragma UI (MIT, (c) 2026 Fragma UI contributors), rewritten here
  document.querySelectorAll('.env-item').forEach((item) => {
    const stage = item.querySelector('.env-stage');
    const split = item.querySelector('.env-split');
    const range = item.querySelector('.env-range');
    const btns = [...item.querySelectorAll('.mode-switch button')];
    if (!stage || !split || !range) return;
    const badge = stage.querySelector('.env-badge:not(.is-blockout)');
    const badgeB = stage.querySelector('.env-badge.is-blockout');
    const layers = { final: stage.querySelector('.env-layer.final'), blockout: stage.querySelector('.env-layer.blockout') };
    let touched = false;

    const setCut = (value) => {
      const cut = Math.min(100, Math.max(0, Math.round(value)));
      const view = cut >= 98 ? 'final' : cut <= 2 ? 'blockout' : 'split';
      stage.style.setProperty('--cut', `${cut}%`);
      stage.dataset.view = view;
      range.value = String(cut);
      btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === view)));
      layers.final.tabIndex = view === 'blockout' ? -1 : 0;
      layers.blockout.tabIndex = view === 'final' ? -1 : 0;
    };
    const syncText = () => {
      badge.textContent = isVi() ? 'TOON RENDER HOÀN THIỆN' : 'FINAL TOON RENDER';
      badgeB.textContent = isVi() ? 'BẢN DỰNG KHỐI' : 'BLENDER BLOCKOUT';
    };

    stage.classList.add('is-live');
    syncText();
    document.addEventListener('mh:langchange', syncText);
    btns.forEach((btn) => btn.addEventListener('click', () => { touched = true; setCut(btn.dataset.mode === 'final' ? 100 : 0); }));
    range.addEventListener('input', () => { touched = true; setCut(Number(range.value)); });
    Object.values(layers).forEach((layer) => layer.addEventListener('click', () => enlarge(layer.querySelector('img'))));

    let grab = 0;
    stage.addEventListener('dragstart', (e) => e.preventDefault());   // a quick flick would drag the picture instead of the handle
    split.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      const r = split.getBoundingClientRect();
      grab = e.clientX - (r.left + r.width / 2);
      touched = true;
      split.setPointerCapture(e.pointerId);
      stage.classList.add('is-dragging');
    });
    split.addEventListener('pointermove', (e) => {
      if (!split.hasPointerCapture(e.pointerId)) return;
      const r = stage.getBoundingClientRect();
      setCut(((e.clientX - grab - r.left) / r.width) * 100);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => {
      split.addEventListener(type, () => stage.classList.remove('is-dragging'));
    });

    // First time on screen: start from the blockout, then wipe to a split that invites a drag
    if (!animate) { setCut(60); return; }
    new IntersectionObserver((entries, obs) => {
      if (!entries.some((en) => en.isIntersecting)) return;
      obs.disconnect();
      if (touched) return;
      setCut(0);
      setTimeout(() => { if (!touched) setCut(60); }, 900);
    }, { threshold: 0.35 }).observe(item);
  });

  // --- 06 From sketch to 3D: the next step wipes across the one before ---
  const proc = document.getElementById('proc');
  if (proc) {
    const stage = document.getElementById('proc-stage');
    const stepBadge = document.getElementById('proc-step-badge');
    const who = [...proc.querySelectorAll('[data-who]')];
    const steps = [...proc.querySelectorAll('[data-step]')];
    const press = (list, on) => list.forEach((b) => b.setAttribute('aria-pressed', String(b === on)));
    const pressed = (list) => list.find((b) => b.getAttribute('aria-pressed') === 'true');
    const file = (person, step) => `images/proc-${person.dataset.who}-${step.dataset.step}.webp`;
    let turn = 0;
    const syncStepBadge = () => {
      if (!stepBadge) return;
      const idx = Math.max(0, steps.indexOf(pressed(steps)));
      stepBadge.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(steps.length).padStart(2, '0')}`;
    };
    const show = async (back) => {
      const person = pressed(who), step = pressed(steps), mine = ++turn;
      syncStepBadge();
      const img = new Image(1600, 900);
      img.src = file(person, step);
      img.alt = `${person.textContent}, ${step.querySelector('b').textContent}`;
      try { await img.decode(); } catch (_) {}
      if (mine !== turn) return;      // a newer click came first
      const clear = () => [...stage.children].forEach((el) => { if (el !== img) el.remove(); });
      stage.append(img);
      if (reduce || !img.animate) { clear(); return; }
      img.animate(
        [{ clipPath: back ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }],
        { duration: 700, easing: 'cubic-bezier(.16, 1, .3, 1)' }
      ).finished.then(() => { if (mine === turn) clear(); }, () => {});
    };
    const preload = () => steps.forEach((s) => { new Image().src = file(pressed(who), s); });
    who.forEach((btn) => btn.addEventListener('click', () => {
      if (btn === pressed(who)) return;
      press(who, btn);
      who.forEach((b) => b.classList.toggle('is-active', b === btn));
      show(false);
      preload();
    }));
    steps.forEach((btn, i) => btn.addEventListener('click', () => {
      const from = steps.indexOf(pressed(steps));
      if (i === from) return;
      press(steps, btn);
      show(i < from);
    }));
    stage.addEventListener('click', () => enlarge(stage.lastElementChild));
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries, obs) => {
        if (!entries.some((en) => en.isIntersecting)) return;
        obs.disconnect();
        preload();
      }, { rootMargin: '200px 0px' }).observe(stage);
    }
  }

  // --- Click-to-load Sketchfab embeds ---
  document.querySelectorAll('[data-embed-src]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slot = btn.closest('.slot');
      if (!slot) return;
      const iframe = document.createElement('iframe');
      iframe.title = btn.dataset.embedTitle || '3D model';
      iframe.src = `${btn.dataset.embedSrc}?autostart=1`;   // the visitor already pressed play here
      iframe.allow = 'autoplay; fullscreen; xr-spatial-tracking';
      iframe.setAttribute('allowfullscreen', '');
      slot.innerHTML = '';
      slot.appendChild(iframe);
    });
  });

  // --- Visit count in the footer: shown from SHOW_VIEWS_FROM visits up ---
  const SHOW_VIEWS_FROM = 1;
  const viewsEl = document.getElementById('views');
  if (viewsEl && location.hostname === 'mhuy14.github.io') {
    fetch('https://mhuy14.goatcounter.com/counter/TOTAL.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const total = data ? Number(String(data.count).replace(/\D/g, '')) : 0;
        if (total < SHOW_VIEWS_FROM) return;
        const write = () => {
          viewsEl.textContent = isVi() ? ` · ${total.toLocaleString('vi-VN')} lượt xem` : ` · ${total.toLocaleString('en-US')} ${total === 1 ? 'view' : 'views'}`;
        };
        write();
        viewsEl.hidden = false;
        document.addEventListener('mh:langchange', write);
      })
      .catch(() => {});   // blocked or offline: the footer simply shows no number
  }

  // --- One-click copy email ---
  const copyBtn = document.getElementById('copy-email');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const email = copyBtn.dataset.email;
      try {
        await navigator.clipboard.writeText(email);
        showToast(isVi() ? `Đã sao chép: ${email}` : `Copied: ${email}`);
      } catch (_) {
        showToast(email);
      }
    });
  }

  // --- Scroll-triggered reveals (staggered IntersectionObserver) ---
  if (animate) {
    document.documentElement.classList.add('js-anim');
    const io = new IntersectionObserver((entries) => {
      const arriving = entries.filter((entry) => entry.isIntersecting).map((entry) => entry.target);
      if (arriving.length && arriving.every((el) => el.classList.contains('from-top'))) arriving.reverse();
      arriving.forEach(settle);
    }, { threshold: 0.08, rootMargin: '0px 0px -32px 0px' });
    // Out of sight: get ready to come in again, from the side the visitor will return from
    const rearm = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const el = entry.target;
        if (entry.isIntersecting || !entry.rootBounds || el.querySelector('iframe')) return;
        clearTimeout(el.settleTimer);
        el.classList.remove('is-in');
        el.classList.add(el.dataset.reveal);
        el.classList.toggle('from-top', entry.boundingClientRect.top < 0);
      });
    });

    const add = (sel, cls) => document.querySelectorAll(sel).forEach((el) => {
      el.classList.add(cls);
      el.dataset.reveal = cls;
      io.observe(el);
      rearm.observe(el);
    });
    add('.env-item, .proc-steps > button, .contact-chamber', 'reveal');
    add('.project-media > button, .poster-grid > button', 'reveal-img');
    add('.model, .skills > div', 'reveal-card');
  }

  // --- Text arrives as you scroll: titles word by word, the rest line after line ---
  if (animate) {
    const splitTitle = (el) => {
      if (el.children.length) return;
      const words = el.textContent.trim().split(/\s+/);
      el.innerHTML = words.map((w, i) => `<span class="tw"><span style="--w:${i}">${w.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span></span>`).join(' ');
      el.classList.add('tx-title');
    };
    const titles = document.querySelectorAll('.section-head h2, .project-text h3, .env-item h4, .proc h4, .skills h3');
    const lines = document.querySelectorAll([
      '.section-head .link', '.about h2', '.about .lead', '.stat-row > div', '.about .sub', '.timeline li', '.awards li',
      '.project-text > p', '.project-text > .case > dt', '.project-text > .case > dd', '.poster-info', '.project-text .env-nav', '.clip-card',
      '.proc-head > div > p', '.proc-who', '.proc-stage', '.skills .what', '.skills .tools', '.skills-ai li', '.contact-title', '.contact-row', '.contact-links'
    ].join(','));
    titles.forEach(splitTitle);
    // A language change replaces the words, so split the titles again
    document.addEventListener('mh:langchange', () => {
      titles.forEach((el) => {
        const waiting = el.classList.contains('tx-title');
        splitTitle(el);
        if (!waiting) el.classList.remove('tx-title');
      });
    });
    lines.forEach((el) => el.classList.add('tx'));

    let lastY = window.scrollY, goingUp = false;
    scrollJobs.push(() => {
      if (window.scrollY !== lastY) { goingUp = window.scrollY < lastY; lastY = window.scrollY; }
    });
    const textObs = new IntersectionObserver((entries) => {
      const arriving = entries.filter((en) => en.isIntersecting && (en.target.matches('.tx, .tx-title')) && !en.target.classList.contains('is-in'));
      if (goingUp) arriving.reverse();   // the line nearest the edge comes first
      let inProc = 0;
      arriving.forEach(({ target: el }, i) => {
        // Lines follow each other, but a big batch (fast scroll) never waits longer than 300 ms
        // The sketch-to-3D block keeps its own count: title, text, names, picture
        const wait = el.closest('.proc') ? Math.min(inProc++ * 110, 440) : Math.min(i * 60, 300);
        el.style.setProperty('--tx-delay', `${wait}ms`);
        el.classList.add('is-in');
        // Hand the element back to its normal styles afterwards
        clearTimeout(el.txTimer);
        el.txTimer = setTimeout(() => el.classList.remove('tx', 'tx-title', 'is-in', 'from-top'), 1000 + wait + el.querySelectorAll('.tw').length * 80);
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -9% 0px' });
    // Once fully out of sight, wait above or below for the next visit
    const textAway = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting || !en.rootBounds) return;
        const el = en.target;
        clearTimeout(el.txTimer);
        el.classList.remove('is-in');
        el.classList.add(el.dataset.tx);
        el.classList.toggle('from-top', en.boundingClientRect.top < 0);
      });
    });
    titles.forEach((el) => { el.dataset.tx = 'tx-title'; });
    lines.forEach((el) => { el.dataset.tx = 'tx'; });
    [...titles, ...lines].forEach((el) => { textObs.observe(el); textAway.observe(el); });
  }

  // --- Custom Contextual Cursor + Magnetic CTA (pointer-fine desktop only) ---
  if (finePointer && !reduce) {
    const pill = document.querySelector('.cursor-pill');
    if (pill) {
      let mx = -100, my = -100, cx = -100, cy = -100;
      let active = false, following = false;
      // Runs only until the label has caught up with the pointer
      const tick = () => {
        cx += (mx - cx) * 0.22;
        cy += (my - cy) * 0.22;
        pill.style.transform = `translate3d(${(cx + 16).toFixed(1)}px, ${(cy + 16).toFixed(1)}px, 0)`;
        following = Math.abs(mx - cx) > 0.1 || Math.abs(my - cy) > 0.1;
        if (following) requestAnimationFrame(tick);
      };

      document.addEventListener('pointermove', (e) => {
        mx = e.clientX;
        my = e.clientY;
        if (!following) { following = true; requestAnimationFrame(tick); }
        if (!active) { active = true; pill.classList.add('is-visible'); }
        const hit = e.target.closest('[data-cursor]');
        const label = hit ? hit.dataset.cursor : '';
        if (label) {
          if (pill.textContent !== label) pill.textContent = label;
          pill.classList.add('has-label');
        } else {
          pill.textContent = '';
          pill.classList.remove('has-label');
        }
      }, { passive: true });
      const hide = () => {
        pill.textContent = '';
        pill.classList.remove('has-label', 'is-visible');
        active = false;
      };
      window.addEventListener('scroll', hide, { passive: true });
      document.addEventListener('pointerleave', hide);
    }

    // Magnetic pull: free on the big email link, a few pixels at most on the buttons
    const magnet = (sel, kx, ky, maxX = Infinity, maxY = Infinity) => document.querySelectorAll(sel).forEach((el) => {
      const cap = (v, max) => Math.max(-max, Math.min(max, v));
      onPointer(el, (e) => {
        const r = el.getBoundingClientRect();
        const x = cap((e.clientX - r.left - r.width / 2) * kx, maxX);
        const y = cap((e.clientY - r.top - r.height / 2) * ky, maxY);
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      }, () => { el.style.transform = ''; });
    });
    magnet('.magnetic', 0.08, 0.14);
    magnet('.magnetic-soft', 0.12, 0.16, 5, 4);
  }

  // --- Written phrases in the hero and hello lines ---
  // Each phrase writes itself when it is on screen, and again after a language change
  const writeIn = (el) => {
    el.classList.remove('is-waiting');
    el.classList.add('is-writing');
    el.addEventListener('animationend', (e) => {
      if (e.target === el && !e.pseudoElement) el.classList.remove('is-writing');
    });
  };
  let writeObs = null;
  const triggerWriteIn = () => {
    if (!animate) return;
    if (writeObs) writeObs.disconnect();
    writeObs = new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        obs.unobserve(entry.target);
        writeIn(entry.target.querySelector('i'));
      });
    }, { threshold: 0.9, rootMargin: '0px 0px -12% 0px' });
    document.querySelectorAll('.hero h1, #about h2').forEach((title) => {
      const el = title.querySelector('i');
      if (!el) return;
      el.classList.add('write-in', 'is-waiting');
      writeObs.observe(title);
    });
  };
  triggerWriteIn();

  // --- About: words light up as you scroll, numbers count up once ---
  const leadEl = document.querySelector('#about .lead');
  let leadWords = [];
  const buildLeadWords = () => {
    if (!leadEl || reduce) return;
    const text = leadEl.textContent.trim();
    if (!text) return;
    leadEl.innerHTML = text.split(/(\s+)/).map((part) => {
      if (!part.trim()) return part;
      return `<span class="lead-word">${part}</span>`;
    }).join('');
    leadWords = [...leadEl.querySelectorAll('.lead-word')];
    updateLeadReveal();
  };
  const updateLeadReveal = () => {
    if (!leadWords.length) return;
    const r = leadEl.getBoundingClientRect();
    const vh = window.innerHeight || 800;
    const start = vh * 0.88;
    const end = vh * 0.36;
    const p = Math.max(0, Math.min(1, (start - r.top) / Math.max(1, start - end)));
    const litCount = Math.round(p * leadWords.length);
    leadWords.forEach((w, i) => w.classList.toggle('is-lit', i < litCount));
  };
  scrollJobs.push(updateLeadReveal);
  buildLeadWords();

  // Keep both write-in and word reveal in sync on EN <-> VI language toggle
  document.addEventListener('mh:langchange', () => {
    triggerWriteIn();
    buildLeadWords();
  });

  const statRow = document.querySelector('#about .stat-row');
  if (statRow && animate) {
    const statNums = [...statRow.querySelectorAll('b')].map((el) => ({
      el,
      target: parseInt(el.textContent.trim(), 10)
    })).filter((item) => !Number.isNaN(item.target));
    const statObs = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      statObs.disconnect();
      const dur = 900;
      const t0 = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - t0) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        statNums.forEach(({ el, target }) => {
          el.textContent = String(Math.round(eased * target));
        });
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, { threshold: 0.45 });
    statObs.observe(statRow);
  }

  // --- Clip card: the picture shifts a little with the pointer ---
  const clipCard = document.getElementById('clip-card');
  if (clipCard && finePointer && !reduce) {
    const clipImg = clipCard.querySelector('img');
    onPointer(clipCard, (e) => {
      const r = clipCard.getBoundingClientRect();
      clipImg.style.setProperty('--px', `${((0.5 - (e.clientX - r.left) / r.width) * 5).toFixed(2)}%`);
      clipImg.style.setProperty('--py', `${((0.5 - (e.clientY - r.top) / r.height) * 5).toFixed(2)}%`);
    }, () => {
      clipImg.style.removeProperty('--px');
      clipImg.style.removeProperty('--py');
    });
  }

  // --- Universal Scroll Parallax + Scroll-Velocity Marquee Skew ---
  if (!reduce) {
    const heroEl = document.getElementById('hero');
    const heroInner = heroEl ? heroEl.querySelector('.hero-inner') : null;
    const stripWrap = heroEl ? heroEl.querySelector('.strip-wrap') : null;
    const tickerRows = document.querySelector('.ticker-rows');
    const posterGrid = document.querySelector('.poster-grid');

    let prevScrollY = window.scrollY;
    let currentSkew = 0;
    let skewRaf = null;

    const decaySkew = () => {
      currentSkew *= 0.86;
      if (Math.abs(currentSkew) < 0.08) currentSkew = 0;
      if (tickerRows) tickerRows.style.setProperty('--ticker-skew', `${currentSkew.toFixed(2)}deg`);
      if (currentSkew !== 0) {
        skewRaf = requestAnimationFrame(decaySkew);
      } else {
        skewRaf = null;
      }
    };

    let tickerSeen = true;   // the lean is only worth computing while the band is on screen
    if (tickerRows && 'IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => { tickerSeen = en.isIntersecting; }).observe(tickerRows);
    }

    const updateKineticScroll = () => {
      const y = window.scrollY;
      const vh = window.innerHeight || 800;

      // Scroll velocity skew for marquee rows
      const dy = y - prevScrollY;
      prevScrollY = y;
      if (tickerSeen) {
        const targetSkew = Math.max(-9, Math.min(9, dy * 0.16));
        if (Math.abs(targetSkew) > Math.abs(currentSkew)) currentSkew = targetSkew;
        if (!skewRaf && Math.abs(currentSkew) > 0.1) skewRaf = requestAnimationFrame(decaySkew);
      }

      // Hero layered parallax (works in every browser)
      if (heroEl && y < vh * 1.4) {
        const p = Math.min(1, y / vh);
        if (heroInner) {
          heroInner.style.setProperty('--hero-py', `${(p * -64).toFixed(1)}px`);
          heroInner.style.setProperty('--hero-op', String(vh < 600 ? 1 : (1 - p * 0.72).toFixed(3)));
        }
        if (stripWrap) {
          stripWrap.style.setProperty('--strip-py', `${(p * -34).toFixed(1)}px`);
        }
      }

      // Posters even-column counter-drift parallax
      if (posterGrid) {
        const r = posterGrid.getBoundingClientRect();
        if (r.top < vh && r.bottom > 0) {
          const prog = (vh - r.top) / (vh + r.height) - 0.5;
          posterGrid.style.setProperty('--col-shift', `${(prog * 38).toFixed(1)}px`);
        }
      }
    };
    scrollJobs.push(updateKineticScroll);
    updateKineticScroll();
  }

  // --- Cursor-Follow Radial Spotlight on Cards ---
  if (finePointer && !reduce) {
    document.querySelectorAll('.env-item, .model, .poster-info').forEach((card) => {
      onPointer(card, (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
        card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
      });
    });
  }
})();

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
  const setMotion = (value, e) => {
    try { localStorage.setItem('mh-motion', value); } catch (_) {}
    window.name = `mh-motion:${value}`;
    if (e && e.detail === 0) try { sessionStorage.setItem('mh-motion-focus', '1'); } catch (_) {}   // pressed from the keyboard: the focus stays on the switch
    window.location.reload();
  };
  const motionBtn = document.getElementById('motion-btn');
  const motionAsk = document.getElementById('motion-ask');
  if (motionBtn) {
    motionBtn.setAttribute('aria-pressed', String(!reduce));
    motionBtn.addEventListener('click', (e) => setMotion(reduce ? 'on' : 'off', e));
    try { if (sessionStorage.getItem('mh-motion-focus')) { sessionStorage.removeItem('mh-motion-focus'); motionBtn.focus({ preventScroll: true }); } } catch (_) {}
  }
  if (motionAsk && deviceCalm && !motionChoice) {
    motionAsk.hidden = false;
    motionAsk.querySelector('.motion-yes').addEventListener('click', () => setMotion('on'));
    motionAsk.querySelector('.motion-no').addEventListener('click', () => {
      try { localStorage.setItem('mh-motion', 'off'); } catch (_) {}
      motionAsk.hidden = true;
      if (motionBtn) motionBtn.focus({ preventScroll: true });
    });
  }
  const finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  // Just opened from a work on the home page: its picture has already made the journey, so the page is simply there, nothing to wait for
  let arrived = false;
  if (document.querySelector('.work-page')) try { arrived = sessionStorage.getItem('mh-open') === '1'; sessionStorage.removeItem('mh-open'); } catch (_) {}
  // Back and forward: the page shows at once too, nothing plays again
  if (((performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {}).type === 'back_forward') arrived = true;
  // Coming home from a project page: the same
  if (document.querySelector('.doors')) try { if (sessionStorage.getItem('mh-return') === '1') arrived = true; } catch (_) {}
  document.documentElement.classList.toggle('is-ready', arrived);
  const animate = !reduce && !arrived && 'IntersectionObserver' in window;   // scroll-triggered motion
  const isVi = () => document.documentElement.lang === 'vi';

  // Watches elements come and go. Measured against this document, so it works the same inside a preview frame
  const watch = (seen, options = {}) => {
    if (!('IntersectionObserver' in window)) return { observe() {}, unobserve() {}, disconnect() {} };   // very old browsers: the page simply stays still
    try { return new IntersectionObserver(seen, { root: document, ...options }); } catch (_) { return new IntersectionObserver(seen, options); }
  };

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
    el.settleTimer = setTimeout(() => el.classList.remove('reveal', 'reveal-img', 'reveal-card', 'is-in', 'from-top'), 1500);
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
  const show = (src, alt) => {
    big.style.opacity = '0';   // the picture shown before stays hidden while the new one loads
    big.src = src;
    big.alt = alt;
    if (cap) cap.textContent = alt;
    const ready = () => { if (big.src === new URL(src, location.href).href) big.style.opacity = ''; };
    big.decode().then(ready, ready);
  };
  // A picture that belongs to a set can be followed by its neighbours: buttons, arrow keys or a swipe
  let set = null, place = 0;
  const frame = box.querySelector('.lightbox-frame');
  const [back, ahead] = [['Previous picture', 'Ảnh trước', 'm14.5 6-6 6 6 6'], ['Next picture', 'Ảnh sau', 'm9.5 6 6 6-6 6']].map(([en, vi, path], i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `lb-step ${i ? 'is-next' : 'is-prev'}`; b.dataset.labelVi = vi; b.setAttribute('aria-label', en);
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    b.addEventListener('click', () => stepTo(place + (i ? 1 : -1)));
    frame.append(b);
    return b;
  });
  const tally = document.createElement('p'); tally.className = 'lb-count'; frame.append(tally);
  const two = (n) => String(n).padStart(2, '0');
  const stepTo = (i) => {
    if (!set) return;
    const { items, follow } = set, n = items.length, at = (i + n) % n;
    place = at;
    show(items[at].src, items[at].alt());
    tally.textContent = `${two(at + 1)} / ${two(n)}`;
    if (follow) follow(at);
    [at + 1, at - 1].forEach((k) => { new Image().src = items[(k + n) % n].src; });   // the neighbours are ready before they are asked for
  };
  const enlarge = (img, group = null, at = 0) => {
    if (!img || !img.src) return;
    if (typeof box.showModal !== 'function') { window.open(img.src, '_blank', 'noopener'); return; }
    set = group && group.items.length > 1 ? group : null;
    box.classList.toggle('has-set', !!set);
    box.classList.toggle('is-poster', !!(set && set.notes));
    if (!set || !set.notes) box.removeAttribute('aria-labelledby');
    if (set) stepTo(at); else show(img.src, img.alt || '');
    box.showModal();
  };
  const asSet = (buttons, follow) => ({ items: buttons.map((b) => { const img = b.querySelector('img'); return { src: img.getAttribute('src'), alt: () => img.alt }; }), follow });
  box.addEventListener('keydown', (e) => {
    if (!set || box.classList.contains('is-zoomed') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    e.preventDefault(); e.stopPropagation(); stepTo(place + (e.key === 'ArrowRight' ? 1 : -1));
  });
  let touch = null;
  box.addEventListener('touchstart', (e) => { touch = e.touches.length === 1 && !(window.visualViewport && window.visualViewport.scale > 1.05) ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  box.addEventListener('touchend', (e) => {
    if (!touch || !set || box.classList.contains('is-zoomed')) return;
    const dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1]; touch = null;
    if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.5) stepTo(place + (dx < 0 ? 1 : -1));
  }, { passive: true });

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
  box.addEventListener('click', (e) => { if (e.target === box || (e.target === frame && !box.classList.contains('is-poster'))) box.close(); });
  document.querySelectorAll('.zoom').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mates = [...(btn.closest('.deck-grid, article') || btn.parentElement).querySelectorAll('.zoom')].filter((b) => !!b.closest('.deck-grid') === !!btn.closest('.deck-grid'));
      enlarge(btn.querySelector('img'), asSet(mates), mates.indexOf(btn));
    });
  });
  document.querySelectorAll('.sheet-btn').forEach((btn) => {
    btn.addEventListener('click', () => enlarge({ src: btn.dataset.src, alt: isVi() ? `Bảng đầy đủ: ${btn.closest('.model').querySelector('h3').textContent}` : btn.dataset.alt || '' }));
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
  const titleVi = document.querySelector('title').dataset.titleVi || titleEn.replace('Nguyen Minh Huy', 'Nguyễn Minh Huy');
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
      document.querySelectorAll('[data-href-vi]').forEach((a) => { a.dataset.hrefEn = a.dataset.hrefEn || a.getAttribute('href'); a.setAttribute('href', lang === 'vi' ? a.dataset.hrefVi : a.dataset.hrefEn); });
      altItems.forEach((img) => { img.alt = lang === 'vi' ? img.dataset.capVi : img.dataset.capEn; });
      labelItems.forEach((el) => { const text = lang === 'vi' ? el.dataset.labelVi : el.dataset.labelEn; el.setAttribute('aria-label', text); });
      document.title = lang === 'vi' ? titleVi : titleEn;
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
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    let now = null;
    try { now = localStorage.getItem('mh-lang'); } catch (_) {}
    if (now && now !== document.documentElement.lang) applyLang(now, false);
  });

  // --- Header border state + active nav indicator + scroll progress fallback ---
  const nav = document.querySelector('.nav');
  const navLinks = [...document.querySelectorAll('.nav nav > a, #nav-projects')];
  const progressBar = document.querySelector('.scroll-progress');
  // Browsers without scroll timelines: the hairline is moved from here
  if (progressBar && !(window.CSS && CSS.supports('(animation-timeline: scroll()) and (animation-range: entry)'))) {
    let frame = 0;
    const grow = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progressBar.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0})`;
    };
    ['scroll', 'resize'].forEach((type) => window.addEventListener(type, () => { frame = frame || requestAnimationFrame(grow); }, { passive: true }));
    grow();
  }

  // Lights off from Illustration (04), and from Skills on the home page; the 3D page is dark from the start.
  // The wall fades first. Then each block changes its own colours: the ones on screen together, the others one per frame,
  // nearest first. So there is never one long repaint of the whole page in the middle of a scroll
  const darkFrom = document.querySelector('[data-dark-from]');
  if (darkFrom && !document.documentElement.classList.contains('is-dark')) {
    const blocks = [...document.querySelectorAll('.nav, .toast, .scroll-progress, .motion-ask, .hero, .ticker-band, .section > :not(.work-head), .work-head > *, .foot')];
    let dark = false, half = 0, frame = 0;
    const swap = () => {
      const H = window.innerHeight, paint = ({ el }) => el.classList.toggle('is-dark', dark);
      const away = blocks.map((el) => { const q = el.getBoundingClientRect(); return { el, far: Math.max(q.top - H, -q.bottom, 0) }; }).sort((a, b) => a.far - b.far);
      while (away.length && !away[0].far) paint(away.shift());
      cancelAnimationFrame(frame);
      const next = () => { if (away.length) { paint(away.shift()); frame = requestAnimationFrame(next); } };
      frame = requestAnimationFrame(next);
    };
    const turnTo = (now) => {
      if (now === dark) return;
      dark = now;
      document.documentElement.classList.toggle('is-dusk', dark);
      clearTimeout(half);
      if (reduce) swap(); else half = setTimeout(swap, 200);
    };
    // Everything above the line counts as inside, so a jump from the bottom to the top is seen too
    watch((entries) => turnTo(entries[entries.length - 1].isIntersecting), { rootMargin: '1000000px 0px -45% 0px' }).observe(darkFrom);
    // And one look once scrolling stops, for browsers that cap such a large margin
    let still = 0;
    window.addEventListener('scroll', () => { clearTimeout(still); still = setTimeout(() => turnTo(darkFrom.getBoundingClientRect().top <= window.innerHeight * 0.55), 140); }, { passive: true });
  }

  // The menu can grow with the reader's text size: jumps to a section leave room for its real height
  if (nav && 'ResizeObserver' in window) {
    new ResizeObserver(() => { if (getComputedStyle(nav).position === 'sticky') document.documentElement.style.setProperty('--nav-h', `${nav.offsetHeight + 12}px`); }).observe(nav);
  }

  // Glass lens under the menu: follows the pointer or focus, then goes back to the current section
  // Idea from Liquid Dock in Fragma UI (MIT, (c) 2026 Fragma UI contributors), rewritten here
  const lens = document.querySelector('.nav-lens');
  let lensHover = null, lensHold = null;   // lensHold: the button whose menu is open keeps the lens
  const moveLens = () => {
    if (!lens) return;
    const to = lensHold || lensHover || navLinks.find((a) => a.classList.contains('is-active'));
    if (!to || !to.offsetWidth) { lens.classList.remove('is-on'); return; }
    const pad = window.innerWidth <= 640 ? 9 : window.innerWidth <= 860 ? 6 : 13;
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
  // Projects opens a small menu with the two project pages
  const drop = document.getElementById('nav-projects'), dropMenu = document.getElementById('nav-menu');
  if (drop && dropMenu) {
    const toggle = (open) => {
      drop.setAttribute('aria-expanded', String(open));
      dropMenu.hidden = !open;
      lensHold = open ? drop : null;
      moveLens();
      if (!open) return;
      const room = (dropMenu.offsetParent || nav).clientWidth - dropMenu.offsetWidth - 8;
      dropMenu.style.left = `${Math.max(8, Math.min(room, drop.offsetLeft + drop.offsetWidth / 2 - dropMenu.offsetWidth / 2))}px`;
      dropMenu.style.top = `${drop.offsetTop + drop.offsetHeight + 16}px`;
    };
    const isOpen = () => !dropMenu.hidden;
    drop.addEventListener('click', () => toggle(!isOpen()));
    dropMenu.addEventListener('click', () => toggle(false));
    document.addEventListener('pointerdown', (e) => { if (isOpen() && !e.target.closest('.nav-drop')) toggle(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { toggle(false); drop.focus(); } });
    document.querySelector('.nav-drop').addEventListener('focusout', (e) => { if (isOpen() && e.relatedTarget && !e.relatedTarget.closest('.nav-drop')) toggle(false); });
    window.addEventListener('resize', () => toggle(false), { passive: true });
    window.addEventListener('pageshow', () => toggle(false));
  }
  const menu = document.querySelector('.nav nav');
  if (menu) menu.addEventListener('pointerleave', () => { lensHover = null; moveLens(); });
  document.addEventListener('mh:langchange', moveLens);
  window.addEventListener('resize', moveLens, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveLens);

  // Phones: reading down folds the menu to its row of links; going up, or a key press inside it, brings the name, sound and language back
  if (nav) {
    const phone = window.matchMedia('(max-width: 640px) and (min-height: 401px)');
    let from = window.scrollY;
    const fold = (on) => {
      if (nav.classList.contains('is-slim') === on) return;
      nav.classList.toggle('is-slim', on);
      moveLens(); setTimeout(moveLens, 280);
    };
    window.addEventListener('scroll', () => {
      const y = window.scrollY, open = dropMenu && !dropMenu.hidden;
      if (!phone.matches || y < 140) { fold(false); from = y; return; }
      if (Math.abs(y - from) < 14) return;
      if (!open) fold(y > from);
      from = y;
    }, { passive: true });
    nav.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) fold(false); });
    phone.addEventListener?.('change', () => fold(false));
  }

  // The menu marks the section being read
  if ('IntersectionObserver' in window && !document.querySelector('.nav [aria-current="page"]')) {
    const spy = watch((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = `#${entry.target.id}`;
        navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === id));
        moveLens();
      });
    }, { rootMargin: '-35% 0px -55% 0px' });
    document.querySelectorAll('#about, #work, #skills, #contact').forEach((s) => spy.observe(s));
  }

  // --- Home <-> project pages: coming back lands on the same spot of the home page ---
  const store = { get: (k) => { try { return sessionStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (_) {} } };
  const plainClick = (e) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
  // Only the home page notes its place: hopping between the two project pages must not change it
  if (document.querySelector('.doors')) document.querySelectorAll('a[href^="graphic-design.html"], a[href^="3d.html"]').forEach((a) => a.addEventListener('click', () => store.set('mh-home-y', String(Math.round(window.scrollY)))));
  document.querySelectorAll('a.back-home').forEach((a) => a.addEventListener('click', (e) => {
    if (!plainClick(e) || !store.get('mh-home-y')) return;   // came here from elsewhere: the link goes to Selected work
    e.preventDefault();
    store.set('mh-return', '1');
    window.location.href = 'index.html';
  }));
  if (document.querySelector('.doors')) {
    // Links to a project from before the pages were split
    const old = window.location.hash;
    if (/^#(posters|chocofruit|magazine|art)$/.test(old)) window.location.replace(`graphic-design.html${old}`);
    else if (/^#(environments|models|proc|env-\w+)$/.test(old)) window.location.replace(`3d.html${old}`);
    if (store.get('mh-return') === '1') {
      store.set('mh-return', '');
      const y = Number(store.get('mh-home-y')) || 0;
      window.scrollTo({ top: y < window.innerHeight * 0.6 ? 0 : y, behavior: 'instant' });   // close to the top: all of the first screen, not half a headline
    }
  }

  // ?poster=look-up opens that poster (see "Posters" below); the page stands at the posters behind it
  const posterAsked = new URLSearchParams(window.location.search).get('poster');
  const posterBtn = [...document.querySelectorAll('.pick')].find((b) => b.dataset.poster === posterAsked);
  if (posterBtn && !window.location.hash) try { history.replaceState(history.state, '', '#posters'); } catch (_) {}

  // Arriving with a #section in the address: go straight there, and once more when everything has loaded
  const arrive = () => {
    const goal = document.getElementById(window.location.hash.slice(1));
    if (!goal || goal.id === 'top') return;
    let pos = 0;
    for (let el = goal; el; el = el.offsetParent) pos += el.offsetTop;
    window.scrollTo({ top: Math.max(0, pos - (nav ? nav.offsetHeight + 16 : 72)), behavior: 'instant' });
  };
  const [visit] = performance.getEntriesByType ? performance.getEntriesByType('navigation') : [];
  if (window.location.hash && (!visit || visit.type === 'navigate')) {
    let moved = false;
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) => window.addEventListener(t, () => { moved = true; }, { passive: true, once: true }));
    arrive();
    window.addEventListener('load', () => requestAnimationFrame(() => { if (!moved) arrive(); }), { once: true });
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

  // --- Project text columns: tell the CSS how tall each one is, so it can stay in view while its work scrolls ---
  if ('ResizeObserver' in window) {
    const textSize = new ResizeObserver((entries) => entries.forEach(({ target }) => {
      target.style.setProperty('--text-h', `${target.offsetHeight}px`);
    }));
    document.querySelectorAll('.project-text').forEach((el) => textSize.observe(el));
  }

  // --- 02 Posters: one click opens the poster with its notes ---
  const picks = [...document.querySelectorAll('.pick')];
  if (picks.length) {
    const notes = box.querySelector('.poster-notes'), stage = box.querySelector('.lb-stage'), body = box.querySelector('.lb-body');
    const zoomBtn = box.querySelector('.lb-zoom');
    const panels = [...notes.querySelectorAll('.poster-panel')];
    const words = [back, ahead].map((b, i) => { const w = document.createElement('span'); b.append(w); return [w, ...(i ? ['Next', 'Sau'] : ['Prev', 'Trước'])]; });
    const sayWords = () => words.forEach(([w, en, vi]) => { w.textContent = isVi() ? vi : en; });
    sayWords();
    document.addEventListener('mh:langchange', sayWords);
    tally.setAttribute('aria-live', 'polite');

    // The address names the open poster, so it can be sent to someone; closing takes the name away again
    let opener = null, hashBefore = '';
    const address = (id, hash) => {
      const url = new URL(window.location.href);
      if (id) url.searchParams.set('poster', id); else url.searchParams.delete('poster');
      url.hash = hash;
      try { history.replaceState(history.state, '', url.href.replace(/#$/, '')); } catch (_) {}
    };
    const follow = (i) => {
      const id = picks[i].dataset.poster, thumb = picks[i].querySelector('img');
      zoom(false);
      panels.forEach((p) => { p.hidden = p.dataset.panel !== id; });
      box.setAttribute('aria-labelledby', `t-${id}`);
      // The small copy already on the page stands in until the full one is ready
      stage.style.setProperty('--thumb', thumb.currentSrc ? `url("${thumb.currentSrc}")` : 'none');
      stage.style.setProperty('--r', picks[i].style.getPropertyValue('--r'));
      body.scrollTop = notes.scrollTop = 0;
      address(id, '#posters');
    };
    const open = (btn) => {
      opener = btn;
      document.documentElement.style.setProperty('--bar', `${window.innerWidth - document.documentElement.clientWidth}px`);
      enlarge(btn.querySelector('img'), { ...asSet(picks, follow), notes: true }, picks.indexOf(btn));
    };
    box.addEventListener('close', () => {
      if (!opener) return;
      const btn = opener;
      opener = null;
      zoom(false);
      address('', hashBefore);
      btn.focus({ preventScroll: true });
    });

    // 100%: a click on the picture, then drag, scroll or arrow keys to look around
    const wide = window.matchMedia('(min-width: 961px)');
    const zoom = (on, e) => {
      if (on === box.classList.contains('is-zoomed') || (on && big.naturalWidth < 50)) return;   // not loaded yet
      const r = big.getBoundingClientRect();
      // Part of the picture under the pointer: it stays in view
      const s = Math.min(r.width / big.naturalWidth, r.height / big.naturalHeight);
      const at = (p, from, size, whole) => (p === undefined ? 0.5 : Math.min(1, Math.max(0, (p - from - (size - whole * s) / 2) / (whole * s))));
      const x = at(e && e.clientX, r.left, r.width, big.naturalWidth), y = at(e && e.clientY, r.top, r.height, big.naturalHeight);
      box.classList.toggle('is-zoomed', on);
      zoomBtn.setAttribute('aria-pressed', String(on));
      stage.scrollLeft = on ? x * big.naturalWidth - stage.clientWidth / 2 : 0;
      stage.scrollTop = on ? y * big.naturalHeight - stage.clientHeight / 2 : 0;
    };
    wide.addEventListener?.('change', () => zoom(false));
    zoomBtn.addEventListener('click', () => zoom(!box.classList.contains('is-zoomed')));
    let drag = null, moved = false;
    stage.addEventListener('dragstart', (e) => e.preventDefault());
    stage.addEventListener('pointerdown', (e) => {
      moved = false;
      if (e.pointerType !== 'mouse' || e.button !== 0 || !box.classList.contains('is-zoomed')) return;
      drag = [e.clientX, e.clientY, stage.scrollLeft, stage.scrollTop];
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
      if (Math.hypot(dx, dy) > 4) moved = true;
      stage.scrollLeft = drag[2] - dx;
      stage.scrollTop = drag[3] - dy;
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => stage.addEventListener(t, () => { drag = null; }));
    stage.addEventListener('click', (e) => {
      if (moved || !wide.matches || !box.classList.contains('is-poster')) return;
      zoom(!box.classList.contains('is-zoomed'), e);
    });
    box.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!step || !box.classList.contains('is-zoomed')) return;
      e.preventDefault();
      stage.scrollBy({ left: step[0] * 90, top: step[1] * 90 });
    });

    picks.forEach((btn) => {
      btn.addEventListener('click', () => { hashBefore = window.location.hash; open(btn); });
      if (finePointer && !reduce) {
        onPointer(btn, (e) => {
          const r = btn.firstElementChild.getBoundingClientRect();
          const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
          const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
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
    if (posterBtn) {
      hashBefore = window.location.hash;
      const root = document.documentElement, first = new Image();
      if (!root.classList.contains('poster-in')) open(posterBtn);
      else {
        first.src = posterBtn.querySelector('img').getAttribute('src');
        Promise.race([first.decode().catch(() => {}), new Promise((r) => { setTimeout(r, 900); })]).then(() => {
          open(posterBtn); root.classList.add('is-handed');
          const pic = document.querySelector('.open-pic'); if (pic) stage.style.setProperty('--thumb', `url("${pic.src}")`);   // the same picture stands in the pop-up while the full one is decoded
          setTimeout(() => { root.classList.remove('poster-in', 'is-handed'); document.querySelectorAll('.open-pic').forEach((x) => x.remove()); }, 320);
        });
      }
    }
  }

  // --- 01 Chocofruit: Single-stage interactive slide deck + overview grid ---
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
        b.setAttribute('aria-label', `Slide ${i + 1}: ${label(s)}`);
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
        // Only the strip moves, never the page
        const strip = thumbsWrap.getBoundingClientRect(), here = thumbBtns[idx].getBoundingClientRect();
        thumbsWrap.scrollBy({ left: here.left + here.width / 2 - strip.left - strip.width / 2, behavior: reduce ? 'instant' : 'smooth' });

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
      stageBtn.addEventListener('click', () => { enlarge(slides[idx], { items: slides.map((s) => ({ src: s.src, alt: () => label(s) })), follow: (i) => { if (i !== idx) go(i); } }, idx); });

      // Arrow keys: inside the deck, while it is on screen and nothing else has the focus, or in its enlarged view
      const deck = document.getElementById('choco-deck');
      let deckSeen = false;
      watch(([en]) => { deckSeen = en.isIntersecting; }, { rootMargin: '-35% 0px' }).observe(deck);
      document.addEventListener('keydown', (e) => {
        if (!grid.hidden || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        const at = document.activeElement, free = !at || !at.closest('input, [role="tab"]');
        if (box.open || !(deck.contains(at) || (free && deckSeen))) return;   // the enlarged view has its own keys
        if (e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); }
      });

      // Toggle Stage Deck <-> Overview Grid
      const syncViewLabel = () => {
        const isGrid = !grid.hidden;
        viewBtn.classList.toggle('is-on', isGrid);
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
      document.dispatchEvent(new CustomEvent('mh:slide', { detail: Number(range.value) / 100 }));   // js/sound.js: dragging by hand moves the slider without an input event
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => {
      split.addEventListener(type, () => stage.classList.remove('is-dragging'));
    });

    // First time on screen: start from the blockout, then wipe to a split that invites a drag
    if (!animate) { setCut(60); return; }
    watch((entries, obs) => {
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
      watch((entries, obs) => {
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
      iframe.focus();
      if (!slot.nextElementSibling || !slot.nextElementSibling.classList.contains('embed-alt')) {
        const alt = document.createElement('p');
        alt.className = 'embed-alt';
        alt.innerHTML = `<a href="${btn.dataset.embedSrc.replace(/\/embed$/, '')}" target="_blank" rel="noopener">${isVi() ? 'Không hiện? Mở trên Sketchfab ↗' : 'Not loading? Open on Sketchfab ↗'}</a>`;
        slot.after(alt);
      }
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
  document.querySelectorAll('[data-email]').forEach((copyBtn) => {
    copyBtn.addEventListener('click', async () => {
      const email = copyBtn.dataset.email;
      try {
        await navigator.clipboard.writeText(email);
        showToast(isVi() ? `Đã sao chép: ${email}` : `Copied: ${email}`);
      } catch (_) {
        showToast(email);
      }
    });
  });

  // --- Loops (the band, the live dot) rest while they are off screen ---
  if (animate) {
    const rest = watch((entries) => {
      entries.forEach((en) => en.target.classList.toggle('is-resting', !en.isIntersecting));
    }, { rootMargin: '80px 0px' });
    document.querySelectorAll('.live-dot, .ticker-band').forEach((el) => rest.observe(el));
  }

  // --- Glass: the part of a disc that a pane covers is cut out of the sharp disc and painted, soft, inside the pane ---
  // The browser draws this once. A live blur (backdrop-filter) would be worked out again on every frame of a scroll
  if ('ResizeObserver' in window && window.CSS && CSS.supports('clip-path', 'path(evenodd, "M0 0H9V9H0z")')) {
    const hole = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
    const melt = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--melt')) || 20;
    const paintGlass = (scene) => {
      // Read everything first, then write
      const measure = (el) => ({ el, box: el.getBoundingClientRect() });
      const discs = [...scene.querySelectorAll(':scope > .disc')].map(measure).filter(({ box }) => box.width);
      const panes = [...scene.querySelectorAll('.glass')].map(measure).filter(({ box }) => box.width);
      panes.forEach((pane) => { pane.round = parseFloat(getComputedStyle(pane.el).borderTopLeftRadius) || 0; pane.spots = []; });
      const reach = 2 * melt;
      const cuts = discs.map(({ el, box: d }) => {
        let holes = '';
        panes.forEach(({ box: p, round, spots }) => {
          if (p.right < d.left - reach || p.left > d.right + reach || p.bottom < d.top - reach || p.top > d.bottom + reach) return;
          holes += hole(p.left - d.left, p.top - d.top, p.width, p.height, Math.min(round, p.width / 2, p.height / 2));
          const spot = document.createElement('i');
          spot.className = el.classList.contains('sky') ? 'sky' : 'ember';
          spot.style.cssText = `left:${(d.left - p.left - reach).toFixed(2)}px;top:${(d.top - p.top - reach).toFixed(2)}px;width:${(d.width + 2 * reach).toFixed(2)}px`;
          spots.push(spot);
        });
        return holes ? `path(evenodd, "M0 0H${d.width}V${d.height}H0z${holes}")` : '';
      });
      discs.forEach(({ el }, i) => { el.style.clipPath = cuts[i]; });
      panes.forEach(({ el, spots }) => {
        let frost = el.querySelector(':scope > .frost');
        if (!frost && !spots.length) return;
        if (!frost) {
          frost = document.createElement('span');
          frost.className = 'frost';
          frost.setAttribute('aria-hidden', 'true');
          el.prepend(frost);
        }
        frost.replaceChildren(...spots);
      });
      scene.classList.add('is-painted');
    };
    // Again whenever a scene or one of its panes changes size: window, language, a longer text
    const sizes = new ResizeObserver((entries) => new Set(entries.map(({ target }) => target.closest('.scene'))).forEach((scene) => { if (scene) paintGlass(scene); }));
    document.querySelectorAll('.scene').forEach((scene) => [scene, ...scene.querySelectorAll('.glass')].forEach((el) => sizes.observe(el)));
  }

  // --- Scroll-triggered reveals (staggered IntersectionObserver) ---
  if (animate) {
    document.documentElement.classList.add('js-anim');
    const io = watch((entries) => {
      const arriving = entries.filter((entry) => entry.isIntersecting).map((entry) => entry.target);
      if (arriving.length && arriving.every((el) => el.classList.contains('from-top'))) arriving.reverse();
      arriving.forEach((el) => { settle(el); io.unobserve(el); rearm.observe(el); });   // from here on, only watch it leave
    }, { threshold: 0.08, rootMargin: '0px 0px -32px 0px' });
    // Out of sight: get ready to come in again, from the side the visitor will return from
    const rearm = watch((entries) => {
      entries.forEach((entry) => {
        const el = entry.target;
        if (entry.isIntersecting || !entry.rootBounds || el.querySelector('iframe')) return;
        clearTimeout(el.settleTimer);
        el.classList.remove('is-in');
        el.classList.add(el.dataset.reveal);
        el.classList.toggle('from-top', entry.boundingClientRect.top < 0);
        rearm.unobserve(el);
        io.observe(el);
      });
    });

    const add = (sel, cls) => document.querySelectorAll(sel).forEach((el) => {
      el.classList.add(cls);
      el.dataset.reveal = cls;
      io.observe(el);
    });
    add('.proc-steps', 'reveal');
    add('.project-media > button, .poster-grid > button', 'reveal-img');
    add('.model, .skills > div, .clip-card', 'reveal-card');
  }

  // --- Text arrives as you scroll: titles word by word, the rest line after line ---
  if (animate) {
    const splitTitle = (el) => {
      if (el.children.length) return;
      const words = el.textContent.trim().split(/\s+/);
      el.innerHTML = words.map((w, i) => `<span class="tw"><span style="--w:${i}">${w.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span></span>`).join(' ');
      el.classList.add('tx-title');
    };
    const titles = document.querySelectorAll('.section-head h1, .section-head h2, .project-text h2');
    const lines = document.querySelectorAll([
      '.about h2', '.about .sub', '.timeline', '.awards',
      '.project-text > p', '.project-text > .case', '.project-text .env-nav',
      '.proc-head > div > p', '.proc-who', '.proc-stage', '.contact-title', '.contact-row', '.contact-links'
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

    const textObs = watch((entries) => {
      const arriving = entries.filter((en) => en.isIntersecting && (en.target.matches('.tx, .tx-title')) && !en.target.classList.contains('is-in'));
      if (arriving.length && arriving.every(({ target }) => target.classList.contains('from-top'))) arriving.reverse();   // coming back up: the line nearest the edge comes first
      let inProc = 0;
      arriving.forEach(({ target: el }, i) => {
        // Lines follow each other, but a big batch (fast scroll) never waits longer than 300 ms
        // The sketch-to-3D block keeps its own count: title, text, names, picture
        const wait = el.closest('.proc') ? Math.min(inProc++ * 110, 440) : Math.min(i * 60, 300);
        el.style.setProperty('--tx-delay', `${wait}ms`);
        el.classList.add('is-in');
        textObs.unobserve(el);
        textAway.observe(el);
        // Hand the element back to its normal styles afterwards
        clearTimeout(el.txTimer);
        el.txTimer = setTimeout(() => el.classList.remove('tx', 'tx-title', 'is-in', 'from-top'), 1000 + wait + el.querySelectorAll('.tw').length * 80);
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -9% 0px' });
    // Once fully out of sight, wait above or below for the next visit
    const textAway = watch((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting || !en.rootBounds) return;
        const el = en.target;
        clearTimeout(el.txTimer);
        el.classList.remove('is-in');
        el.classList.add(el.dataset.tx);
        el.classList.toggle('from-top', en.boundingClientRect.top < 0);
        textAway.unobserve(el);
        textObs.observe(el);
      });
    });
    titles.forEach((el) => { el.dataset.tx = 'tx-title'; });
    lines.forEach((el) => { el.dataset.tx = 'tx'; });
    [...titles, ...lines].forEach((el) => textObs.observe(el));
  }

  // --- Magnetic CTA (pointer-fine desktop only) ---
  if (finePointer && !reduce) {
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
  // Each phrase writes itself the first time it is on screen, once a visit
  const writeIn = (el) => {
    el.classList.remove('is-waiting');
    el.classList.add('is-writing');
    el.addEventListener('animationend', (e) => {
      if (e.target === el && !e.pseudoElement) el.classList.remove('is-writing');
    });
  };
  if (animate) {
    const writeObs = watch((entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        obs.unobserve(entry.target);
        store.set(`mh-wrote-${entry.target.closest('section').id}`, '1');
        const el = entry.target.querySelector('i.is-waiting');   // gone when the language changed first: the words are already there
        if (el) writeIn(el);
      });
    }, { threshold: 0.4 });
    document.querySelectorAll('.hero h1, #about h2').forEach((title) => {
      const el = title.querySelector('i');
      if (!el || store.get(`mh-wrote-${title.closest('section').id}`)) return;
      el.classList.add('write-in', 'is-waiting');
      writeObs.observe(title);
    });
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

  // --- The band leans with the speed of the scroll, and only while it is on screen ---
  const bandRows = document.querySelector('.ticker-rows');
  if (bandRows && animate) {
    let seen = false, from = 0, lean = 0, frame = 0;
    const step = () => {
      const y = window.scrollY, push = Math.max(-9, Math.min(9, (y - from) * 0.16));
      from = y;
      lean += (push - lean) * (Math.abs(push) > Math.abs(lean) ? 0.4 : 0.16);
      if (Math.abs(lean) < 0.06) lean = 0;
      bandRows.style.transform = lean ? `skewX(${lean.toFixed(2)}deg)` : '';
      frame = lean && seen ? requestAnimationFrame(step) : 0;
    };
    window.addEventListener('scroll', () => { if (seen && !frame) frame = requestAnimationFrame(step); }, { passive: true });
    watch(([en]) => { seen = en.isIntersecting; from = window.scrollY; }).observe(bandRows);
  }
})();

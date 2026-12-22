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

  // Show a revealed element, then drop the reveal classes so its own hover effects work again
  const settle = (el) => {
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
  const enlarge = (img) => {
    if (!img || !img.src) return;
    if (typeof box.showModal !== 'function') { window.open(img.src, '_blank', 'noopener'); return; }
    big.src = img.src;
    big.alt = img.alt || '';
    box.showModal();
  };
  box.querySelector('.close').addEventListener('click', () => box.close());
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  document.querySelectorAll('.zoom').forEach((btn) => {
    btn.addEventListener('click', () => enlarge(btn.querySelector('img')));
  });
  document.querySelectorAll('.sheet-btn').forEach((btn) => {
    btn.addEventListener('click', () => enlarge({ src: btn.dataset.src, alt: btn.dataset.alt || '' }));
  });

  // --- Smooth EN / VI switch (fade out -> swap -> fade back in) ---
  const langItems = [...document.querySelectorAll('[data-vi]')];
  langItems.forEach((el) => { el.dataset.en = el.innerHTML; });
  const langBtns = document.querySelectorAll('.lang button');
  const applyLang = (lang, fade = true) => {
    const swap = () => {
      langItems.forEach((el) => { el.innerHTML = lang === 'vi' ? el.dataset.vi : el.dataset.en; });
      document.documentElement.lang = lang;
      langBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
      try { localStorage.setItem('mh-lang', lang); } catch (_) {}
      document.dispatchEvent(new CustomEvent('mh:langchange', { detail: lang }));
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
    if (nav) nav.classList.toggle('scrolled', y > 20);
    if (progressBar && (!hasNativeScrollTimeline || reduce)) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progressBar.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, y / max)) : 0})`;
    }
  };
  scrollJobs.push(updateScroll);
  updateScroll();

  if ('IntersectionObserver' in window) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = `#${entry.target.id}`;
        navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === id));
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
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
        return;
      }
      const navH = nav ? nav.getBoundingClientRect().height + 16 : 72;
      const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - navH);
      window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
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
      li.addEventListener('pointermove', (e) => {
        const r = li.getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width - 0.5) * -14;
        const py = ((e.clientY - r.top) / r.height - 0.5) * -10;
        li.style.setProperty('--px', `${px.toFixed(1)}px`);
        li.style.setProperty('--py', `${py.toFixed(1)}px`);
      });
      li.addEventListener('pointerleave', () => {
        li.style.setProperty('--px', '0px');
        li.style.setProperty('--py', '0px');
      });
    });
  }

  // --- Ticker pause/play control (WCAG 2.2.2) ---
  const tickerBand = document.querySelector('.ticker-band');
  const tickerBtn = document.querySelector('.ticker-toggle');
  if (tickerBand && tickerBtn) {
    tickerBtn.addEventListener('click', () => {
      const paused = tickerBand.classList.toggle('is-paused');
      tickerBtn.textContent = paused ? '▶' : '❚❚';
      tickerBtn.setAttribute('aria-label', paused ? 'Play scrolling text' : 'Pause scrolling text');
    });
  }

  // --- 01 Posters: 3D tilt + gloss sheen + click-to-inspect/enlarge ---
  {
    const picks = document.querySelectorAll('#posters .pick');
    const panels = document.querySelectorAll('#posters .poster-panel');
    const grid = document.querySelector('.poster-grid');
    const info = document.querySelector('.poster-info');
    const home = document.createComment('poster-info');
    info.before(home);
    const narrow = window.matchMedia('(max-width: 900px)');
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
        btn.addEventListener('pointermove', (e) => {
          const r = btn.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width;
          const y = (e.clientY - r.top) / r.height;
          btn.style.setProperty('--ry', `${((x - 0.5) * 9).toFixed(2)}deg`);
          btn.style.setProperty('--rx', `${((0.5 - y) * 9).toFixed(2)}deg`);
          btn.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
          btn.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
        });
        btn.addEventListener('pointerleave', () => {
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
        alt: img.getAttribute('alt') || '',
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
        const im = document.createElement('img');
        im.src = s.src;
        im.alt = '';
        im.loading = 'lazy';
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
        thumbBtns.forEach((b, i) => b.setAttribute('aria-selected', String(i === idx)));
        thumbBtns[idx].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });

        if (reduce) {
          stageImg.src = s.src;
          stageImg.alt = s.alt;
          return;
        }
        stageBtn.classList.add('is-swapping');
        setTimeout(() => {
          stageImg.src = s.src;
          stageImg.alt = s.alt;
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
        thumbBtns.forEach((b, i) => b.setAttribute('aria-label', `Slide ${i + 1}: ${label(slides[i])}`));
      });
      if (isVi()) { syncViewLabel(); caption.textContent = label(slides[0]); }

      // Initialize counter & progress bar accurately from DOM count
      counter.textContent = `01 / ${pad(total)}`;
      fill.style.transform = `scaleX(${1 / total})`;
    }
  }

  // --- 05 3D environments: scanline wipe between Final Render and Blender Blockout ---
  document.querySelectorAll('.env-item').forEach((item) => {
    const stage = item.querySelector('.env-stage');
    const btns = [...item.querySelectorAll('.mode-switch button')];
    if (!stage || !btns.length) return;
    const badge = stage.querySelector('.env-badge');
    const layers = { final: stage.querySelector('.env-layer.final'), blockout: stage.querySelector('.env-layer.blockout') };

    const syncBadge = () => {
      if (!badge) return;
      badge.textContent = stage.dataset.view === 'blockout'
        ? (isVi() ? 'KHUNG LÀM VIỆC BLENDER 4.0' : 'BLENDER 4.0 VIEWPORT')
        : (isVi() ? 'ẢNH HOÀN THIỆN' : 'FINAL TOON RENDER');
    };
    const setView = (view, sweep = !reduce) => {
      if (stage.dataset.view === view) return;
      stage.dataset.view = view;
      btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === view)));
      Object.entries(layers).forEach(([name, layer]) => { if (layer) layer.tabIndex = name === view ? 0 : -1; });
      syncBadge();
      if (!sweep) return;
      stage.classList.remove('sweeping-to-blockout', 'sweeping-to-final');
      void stage.offsetWidth;
      stage.classList.add(`sweeping-to-${view}`);
    };

    syncBadge();
    document.addEventListener('mh:langchange', syncBadge);
    btns.forEach((btn) => btn.addEventListener('click', () => setView(btn.dataset.mode)));
    Object.values(layers).forEach((layer) => {
      if (layer) layer.addEventListener('click', () => enlarge(layer.querySelector('img')));
    });

    // First time on screen: start from the blockout, then build the final render once
    if (animate) {
      new IntersectionObserver((entries, obs) => {
        if (!entries.some((en) => en.isIntersecting)) return;
        obs.disconnect();
        if (stage.dataset.view !== 'final') return;
        setView('blockout', false);
        setTimeout(() => setView('final'), 420);
      }, { threshold: 0.35 }).observe(item);
    }
  });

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
      entries.forEach((entry) => { if (entry.isIntersecting) settle(entry.target); });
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

    document.querySelectorAll('.skills, .model-grid, .poster-grid, .project-media').forEach((group) => {
      [...group.children].forEach((el, i) => {
        el.style.setProperty('--delay', `${Math.min((i % 4) * 75, 280)}ms`);
      });
    });

    const add = (sel, cls) => document.querySelectorAll(sel).forEach((el) => {
      el.classList.add(cls);
      el.dataset.reveal = cls;
      io.observe(el);
      rearm.observe(el);
    });
    add('.env-item', 'reveal');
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
    const titles = document.querySelectorAll('.section-head h2, .project-text h3, .env-item h4, .skills h3');
    const lines = document.querySelectorAll([
      '.section-head .link', '.about h2', '.about .lead', '.stat-row > div', '.about .sub', '.timeline li', '.awards li',
      '.project-text > p', '.project-text > .case > dt', '.project-text > .case > dd', '.poster-info', '.project-text .env-nav', '.clip-card',
      '.skills .what', '.skills .tools', '.skills-ai li', '.contact > .label', '.contact-row', '.contact-links'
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
      arriving.forEach(({ target: el }, i) => {
        // Lines follow each other, but a big batch (fast scroll) never waits longer than 300 ms
        const wait = Math.min(i * 60, 300);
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
      let active = false;
      const tick = () => {
        cx += (mx - cx) * 0.22;
        cy += (my - cy) * 0.22;
        pill.style.transform = `translate3d(${(cx + 16).toFixed(1)}px, ${(cy + 16).toFixed(1)}px, 0)`;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);

      document.addEventListener('pointermove', (e) => {
        mx = e.clientX;
        my = e.clientY;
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
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const x = cap((e.clientX - r.left - r.width / 2) * kx, maxX);
        const y = cap((e.clientY - r.top - r.height / 2) * ky, maxY);
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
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

  // --- 06 Character cube with gravity: lift, throw, bounce, settle on a face ---
  const cubeScene = document.getElementById('ttg-cube-scene');
  const cube = document.getElementById('ttg-cube');
  if (cubeScene && cube) {
    const pills = [...document.querySelectorAll('.ttg-pill')];
    const shadow = cubeScene.querySelector('.ttg-shadow');
    const world = document.getElementById('ttg-world');
    const RAD = Math.PI / 180, TILT = -11, CAM = TILT * RAD;
    const GRAVITY = 2600, BOUNCE = 0.46;

    // Quaternions [x, y, z, w]
    const about = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
    const mul = (a, b) => [
      a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
      a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
      a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
    ];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
    const toward = (a, b, t) => { const s = dot(a, b) < 0 ? -1 : 1; return norm(a.map((v, i) => v + (b[i] * s - v) * t)); };
    const matrix = ([x, y, z, w]) => [
      [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
      [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]
    ];

    // Six resting poses: flat on the floor, character i upright and facing the viewer
    const poses = [
      about(0, 1, 0, 0), about(0, 1, 0, -90 * RAD), about(0, 1, 0, 180 * RAD), about(0, 1, 0, 90 * RAD),
      about(1, 0, 0, -90 * RAD), about(1, 0, 0, 90 * RAD)
    ];
    const normals = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0], [0, -1, 0], [0, 1, 0]];

    let size = 240, wall = 200, ceiling = -200;
    let q = poses[0], x = 0, y = 0;          // y = 0: resting on the floor, negative: in the air
    let vx = 0, vy = 0, spin = [0, 0, 0];    // px/s and rad/s
    let promised = null;                     // face asked for by a name button
    let goal = 0, dragging = false, moved = false, awake = false, last = 0, bounces = 0, activeFace = 0, entered = true;
    let sx = 0, sy = 0, px = 0, py = 0, pt = 0;
    // Camera: trails the cube, swings round it, tips up and pulls back when it flies
    const cam = { x: 0, y: 0, yaw: 0, tilt: TILT, back: 0 };
    const moveCamera = (dt) => {
      if (reduce) return true;      // the camera stays put
      const high = Math.min(1.2, Math.max(0, -y) / size), side = wall ? x / wall : 0;
      const want = {
        x: x * 0.7, y: y * 0.5, yaw: side * -20, tilt: TILT + high * 9,
        back: high * 130 + Math.min(110, Math.hypot(vx, vy) * 0.07)
      };
      let off = 0;
      for (const k in cam) {
        const d = want[k] - cam[k];
        cam[k] += d * (1 - Math.exp(-5.5 * dt));
        off = Math.max(off, Math.abs(d));
      }
      return off < 0.15;
    };

    const measureCube = () => {
      size = cube.offsetWidth || 240;
      wall = Math.max(0, cubeScene.clientWidth / 2 - size * 0.86);
      ceiling = -size * 0.62;
    };
    // How much higher the centre sits when the cube stands on an edge or a corner
    const standing = (m) => ((Math.abs(m[1][0]) + Math.abs(m[1][1]) + Math.abs(m[1][2])) - 1) * size / 2;

    const draw = () => {
      const m = matrix(q);
      cube.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) matrix3d(${[
        m[0][0], m[1][0], m[2][0], 0, m[0][1], m[1][1], m[2][1], 0, m[0][2], m[1][2], m[2][2], 0, 0, 0, 0, 1
      ].map((v) => v.toFixed(5)).join(',')})`;
      if (world) world.style.transform = `translate3d(0, 0, ${(-cam.back).toFixed(1)}px) rotateX(${cam.tilt.toFixed(2)}deg) rotateY(${cam.yaw.toFixed(2)}deg) translate3d(${(-cam.x).toFixed(1)}px, ${(-cam.y).toFixed(1)}px, 0)`;
      if (shadow) {
        const up = Math.min(1, -y / size);
        shadow.style.transform = `translate3d(${x.toFixed(1)}px, ${size / 2 - 1}px, 0) rotateX(90deg) scale(${(1 - up * 0.35).toFixed(3)})`;
        shadow.style.opacity = (1 - up * 0.65).toFixed(3);
      }
      // The name that lights up is the face looking at the viewer
      let front = 0, best = -2;
      normals.forEach((n, i) => {
        const ny = m[1][0] * n[0] + m[1][1] * n[1] + m[1][2] * n[2];
        const nz = m[2][0] * n[0] + m[2][1] * n[1] + m[2][2] * n[2];
        const z = ny * Math.sin(CAM) + nz * Math.cos(CAM);
        if (z > best) { best = z; front = i; }
      });
      if (promised !== null) front = promised;
      if (front !== activeFace) setActivePill(front);
    };
    function setActivePill(idx) {
      activeFace = idx;
      pills.forEach((p, i) => {
        p.classList.toggle('is-active', i === idx);
        p.setAttribute('aria-pressed', String(i === idx));
      });
    }
    const nearest = () => poses.reduce((b, p, i) => (Math.abs(dot(p, q)) > Math.abs(dot(poses[b], q)) ? i : b), 0);

    const step = (dt) => {
      vy += GRAVITY * dt;
      x += vx * dt;
      y += vy * dt;
      if (Math.abs(x) > wall) { x = Math.sign(x) * wall; vx *= -0.5; spin[1] *= -0.6; }
      const top = -size * 0.95;
      if (entered && y < top && vy < 0) { y = top; vy *= -0.25; }   // stays inside the frame
      const w = Math.hypot(...spin);
      if (w > 0.01) q = norm(mul(about(spin[0] / w, spin[1] / w, spin[2] / w, w * dt), q));
      const floor = -standing(matrix(q));
      const grounded = y >= floor;
      if (grounded) {
        y = floor;
        entered = true;
        if (vy > 150) {
          vy *= -BOUNCE;
          bounces += 1;
          spin = spin.map((s) => s * 0.62);
          spin[2] += vx / size * 0.5;      // the floor turns sliding into rolling
          vx *= 0.72;
        } else if (vy >= 0) {
          vy = 0;
          vx *= Math.exp(-7 * dt);
        }
        // A free throw settles on whatever is closest; a named one tumbles, then keeps its promise
        if (goal === null && (vy === 0 || bounces >= (promised === null ? 2 : 1))) goal = promised === null ? nearest() : promised;
      }
      if (goal !== null) {
        const f = Math.exp(-9 * dt);
        spin = spin.map((s) => s * f);
        q = toward(q, poses[goal], 1 - Math.exp(-(grounded ? 13 : 7) * dt));
        if (grounded) x *= Math.exp(-3 * dt);   // slides back to the middle
      }
      return grounded && vy === 0 && goal !== null && Math.abs(dot(q, poses[goal])) > 0.99999 && Math.abs(vx) < 4 && Math.abs(x) < 0.5;
    };

    // The loop only runs while something moves
    const loop = (now) => {
      if (!awake) return;
      let dt = Math.min(0.04, (now - last) / 1000);
      const frame = dt;
      last = now;
      let still = false;
      while (dt > 0 && !dragging) { const d = Math.min(dt, 1 / 120); still = step(d); dt -= d; }
      const framed = moveCamera(frame);
      if (still) { q = poses[goal]; x = y = vx = vy = 0; spin = [0, 0, 0]; if (framed) awake = false; }
      draw();
      if (awake) requestAnimationFrame(loop);
    };
    const wake = () => {
      if (awake) return;
      awake = true;
      last = performance.now();
      requestAnimationFrame(loop);
    };

    // Browsers can miss clicks on faces turned in 3D, so test the distance to the cube instead
    const onCube = (e) => {
      const r = cube.getBoundingClientRect();
      return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < size * 0.78;
    };
    cubeScene.addEventListener('pointermove', (e) => cubeScene.classList.toggle('is-over', onCube(e)), { passive: true });
    cubeScene.addEventListener('pointerdown', (e) => {
      if (e.button || !onCube(e)) return;
      dragging = true; moved = false; promised = null;
      sx = px = e.clientX; sy = py = e.clientY; pt = performance.now();
      vx = vy = 0; spin = [0, 0, 0];
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const now = performance.now(), dt = Math.max(0.008, (now - pt) / 1000);
      const dx = e.clientX - px, dy = e.clientY - py;
      if (!moved && Math.hypot(e.clientX - sx, e.clientY - sy) <= 6) return;
      if (!moved) { moved = true; goal = null; cubeScene.classList.add('is-dragging'); wake(); }
      px = e.clientX; py = e.clientY; pt = now;
      q = norm(mul(mul(about(0, 1, 0, dx * 0.45 * RAD), about(1, 0, 0, -dy * 0.3 * RAD)), q));
      x = Math.max(-wall, Math.min(wall, x + dx * 0.6));
      y = Math.max(ceiling, Math.min(-standing(matrix(q)), y + dy));
      const mix = 0.5, cap = (v, l) => Math.max(-l, Math.min(l, v));
      vx += (cap(dx / dt * 0.6, 1100) - vx) * mix;
      vy += (cap(dy / dt, 1100) - vy) * mix;
      spin = [cap(-vy * 0.006, 8), cap(vx * 0.012, 10), 0];
      draw();
    }, { passive: true });
    const letGo = () => {
      if (!dragging) return;
      dragging = false;
      cubeScene.classList.remove('is-dragging');
      // Held still before letting go: it just drops, no throw
      if (performance.now() - pt > 80) { vx = vy = 0; spin = [0, 0, 0]; }
      bounces = 0;
      wake();
    };
    window.addEventListener('pointerup', letGo);
    window.addEventListener('pointercancel', letGo);

    const showFace = (f) => enlarge({ src: f.dataset.src, alt: f.dataset.alt || '' });
    cube.querySelectorAll('.ttg-face').forEach((faceBtn) => {
      faceBtn.addEventListener('click', () => showFace(faceBtn));   // keyboard
    });
    cubeScene.addEventListener('click', (e) => {
      if (e.detail === 0 || moved || !onCube(e)) return;   // a throw is not a click
      showFace(cube.querySelector(`.ttg-face[data-face="${activeFace}"]`));
    });

    // A name makes the cube jump and land on that character
    pills.forEach((pill) => {
      pill.addEventListener('click', () => {
        promised = Number(pill.dataset.goto || 0);
        goal = null;
        // Every toss is different: height, direction and tumble are random
        const rand = (lo, hi) => (lo + Math.random() * (hi - lo)) * (Math.random() < 0.5 ? -1 : 1);
        vy = -Math.sqrt(2 * GRAVITY * size * (0.62 + Math.random() * 0.3));
        vx = rand(140, 460);
        spin = [rand(5, 11), rand(3, 9), rand(2, 7)];
        y -= 1;
        bounces = 0;
        entered = true;
        wake();
      });
    });

    measureCube();
    window.addEventListener('resize', () => { measureCube(); x = Math.max(-wall, Math.min(wall, x)); draw(); }, { passive: true });
    setActivePill(0);
    if (animate) {
      // First look: the cube falls in from above
      y = -size * 2.6;
      entered = false;
      q = mul(about(0.6, 0.64, 0.48, 2.2), poses[0]);
      goal = null;
      new IntersectionObserver((entries, obs) => {
        if (!entries.some((en) => en.isIntersecting)) return;
        obs.disconnect();
        spin = [2.4, 1.6, 0.8];
        wake();
      }, { threshold: 0.6 }).observe(cubeScene);
    }
    draw();
  }

  // --- Clip card: the picture shifts a little with the pointer ---
  const clipCard = document.getElementById('clip-card');
  if (clipCard && finePointer && !reduce) {
    const clipImg = clipCard.querySelector('img');
    clipCard.addEventListener('pointermove', (e) => {
      const r = clipCard.getBoundingClientRect();
      clipImg.style.setProperty('--px', `${((0.5 - (e.clientX - r.left) / r.width) * 5).toFixed(2)}%`);
      clipImg.style.setProperty('--py', `${((0.5 - (e.clientY - r.top) / r.height) * 5).toFixed(2)}%`);
    }, { passive: true });
    clipCard.addEventListener('pointerleave', () => {
      clipImg.style.removeProperty('--px');
      clipImg.style.removeProperty('--py');
    });
  }
})();

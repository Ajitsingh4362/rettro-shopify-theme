/* Rettro Gazette: page-turning ad deck, stamp on add to cart, ink smudge on buttons. No dependencies. */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Ad deck: bind ads into pages and turn them like a newspaper ---------- */
  function initDeck(deck) {
    var stage = deck.querySelector('[data-deck-stage]');
    var bar = deck.querySelector('[data-deck-bar]');
    var prev = deck.querySelector('[data-deck-prev]');
    var next = deck.querySelector('[data-deck-next]');
    var folio = deck.querySelector('[data-deck-folio]');
    if (!stage) return;
    var ads = Array.prototype.slice.call(stage.children).filter(function (el) { return el.classList.contains('gz-ad'); });
    if (ads.length < 2) return;

    var perDesk = parseInt(deck.getAttribute('data-per'), 10) || 4;
    var pages = [], current = 0, per = 0, busy = false;

    function perNow() {
      var w = deck.clientWidth;
      if (w < 500) return 1;
      if (w < 640) return Math.min(2, perDesk);
      return perDesk;
    }
    function colsFor(p) { return p === 1 ? 1 : (p === 3 || p === 6) ? 3 : 2; }

    function build() {
      var p = perNow();
      if (p === per) return;
      var firstAd = pages[current] ? pages[current].querySelector('.gz-ad') : null;
      var firstIndex = firstAd ? ads.indexOf(firstAd) : 0;
      per = p;
      pages.forEach(function (pg) { pg.remove(); });
      pages = [];
      var total = Math.ceil(ads.length / per);
      for (var i = 0; i < ads.length; i += per) {
        var pg = document.createElement('div');
        pg.className = 'gz-deck__page';
        pg.style.setProperty('--cols', colsFor(per));
        pg.setAttribute('role', 'group');
        pg.setAttribute('aria-roledescription', 'page');
        pg.setAttribute('aria-label', 'Page ' + (pages.length + 1) + ' of ' + total);
        ads.slice(i, i + per).forEach(function (a) { pg.appendChild(a); });
        stage.appendChild(pg);
        pages.push(pg);
      }
      current = Math.min(Math.floor(firstIndex / per), pages.length - 1);
      render();
    }

    function render() {
      pages.forEach(function (pg, i) {
        var on = i === current;
        pg.classList.toggle('is-current', on);
        pg.setAttribute('aria-hidden', on ? 'false' : 'true');
        if ('inert' in pg) pg.inert = !on;
      });
      deck.classList.add('is-ready');
      if (bar) bar.hidden = pages.length < 2;
      if (folio) folio.textContent = 'Page ' + (current + 1) + ' of ' + pages.length;
      if (prev) prev.disabled = current === 0;
      if (next) next.disabled = current === pages.length - 1;
    }

    function whenDone(el, cb) {
      var done = false;
      function fin() { if (done) return; done = true; el.removeEventListener('animationend', fin); cb(); }
      el.addEventListener('animationend', fin);
      setTimeout(fin, 1000);
    }

    function go(dir) {
      var to = current + dir;
      if (busy || to < 0 || to >= pages.length) return;
      var from = pages[current], target = pages[to];
      if (reduce) { current = to; render(); return; }
      busy = true;
      var mover;
      if (dir > 0) { target.classList.add('is-under'); from.classList.add('is-turn-out'); mover = from; }
      else { target.classList.add('is-turn-in'); mover = target; }
      whenDone(mover, function () {
        from.classList.remove('is-turn-out');
        target.classList.remove('is-under', 'is-turn-in');
        current = to;
        render();
        busy = false;
      });
    }

    if (prev) prev.addEventListener('click', function () { go(-1); });
    if (next) next.addEventListener('click', function () { go(1); });
    deck.addEventListener('keydown', function (e) {
      if (e.target.closest('input, select, textarea')) return;
      if (e.key === 'ArrowRight') { go(1); }
      if (e.key === 'ArrowLeft') { go(-1); }
    });

    var sx = null, sy = null;
    stage.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse') return; sx = e.clientX; sy = e.clientY; }, { passive: true });
    stage.addEventListener('pointerup', function (e) {
      if (sx === null) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      sx = sy = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1);
    }, { passive: true });

    var t;
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(build, 180); });
    build();
  }
  document.querySelectorAll('[data-deck]').forEach(initDeck);

  /* ---------- Rettro Dukan ring: circular carousel, one ad in front ---------- */
  function initRing(ring) {
    if (ring.__ring) return;
    var stage = ring.querySelector('[data-ring-stage]');
    var bar = ring.querySelector('[data-ring-bar]');
    var prev = ring.querySelector('[data-ring-prev]');
    var next = ring.querySelector('[data-ring-next]');
    var folio = ring.querySelector('[data-ring-folio]');
    if (!stage) return;
    var ads = Array.prototype.slice.call(stage.children).filter(function (el) { return el.classList.contains('gz-ad'); });
    if (ads.length < 2) return;
    ring.__ring = true;

    var n = ads.length, current = 0, busy = false, timer = null;
    var DUR = 620, holdUntil = 0, arrivedAt = -1;
    /* Direction of travel. rtl: the next ad waits on the right and the row glides left.
       ltr: the next ad waits on the left and the row glides right. */
    var m = ring.getAttribute('data-direction') === 'rtl' ? 1 : -1;
    var offs = ads.map(function () { return null; });
    var waits = ads.map(function () { return []; });
    var FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]';

    function norm(d) {
      d = ((d % n) + n) % n;
      if (d > n / 2) d -= n;
      if (n % 2 === 0 && d === -n / 2) d = n / 2;
      return d;
    }
    function nameOf(ad) {
      var el = ad.querySelector('.gz-ad__name');
      if (el) return el.textContent.replace(/\s+/g, ' ').trim();
      /* Headline rows are separate lines: read them with a space between */
      var rows = ad.querySelectorAll('.gz-ad__head span');
      return Array.prototype.map.call(rows, function (r) { return r.textContent.trim(); }).join(' ').replace(/\s+/g, ' ').trim();
    }
    function place(ad, o, snap, later) {
      var a = Math.abs(o);
      ad.classList.toggle('is-snap', !!snap);
      ad.style.setProperty('--o', o);
      ad.style.setProperty('--a', a);
      ad.style.zIndex = String(20 - Math.round(a * 4));
      ad.classList.toggle('is-front', a === 0);
      ad.classList.toggle('is-side', a > 0 && a < 2);
      ad.classList.toggle('is-away', a >= 2);
      /* a snap must reach the screen before the next move; when the whole ring is set at once, one flush does for all */
      if (snap && !later) void ad.offsetWidth;
    }
    function lock(ad, front) {
      ad.setAttribute('aria-hidden', front ? 'false' : 'true');
      ad.querySelectorAll(FOCUSABLE).forEach(function (el) {
        if (front) {
          if (el.hasAttribute('data-ring-tab')) {
            var t = el.getAttribute('data-ring-tab');
            if (t === '') el.removeAttribute('tabindex'); else el.setAttribute('tabindex', t);
            el.removeAttribute('data-ring-tab');
          }
        } else if (!el.hasAttribute('data-ring-tab')) {
          el.setAttribute('data-ring-tab', el.getAttribute('tabindex') || '');
          el.setAttribute('tabindex', '-1');
        }
      });
    }
    function clearWaits(i) { waits[i].forEach(clearTimeout); waits[i] = []; }

    function render(dir) {
      var flush = false;
      ads.forEach(function (ad, i) {
        var to = norm(i - current) * m;
        var from = offs[i];
        clearWaits(i);
        if (from === null || !dir || reduce) {
          place(ad, to, from === null, true);
          if (from === null) flush = true;
        } else if (Math.abs(to - from) <= 1) {
          place(ad, to, false);
        } else {
          /* Going round the back: leave on one side, come back on the other */
          place(ad, from - dir, false);
          waits[i].push(setTimeout(function () {
            place(ad, to + dir, true);
            place(ad, to, false);
          }, DUR));
        }
        offs[i] = to;
        lock(ad, to === 0);
      });
      if (flush) void stage.offsetWidth;
      if (arrivedAt > -1 && current !== arrivedAt) {
        ads[arrivedAt].classList.remove('is-arrived');
        arrivedAt = -1;
      }
      ring.classList.add('is-ready');
      if (bar) bar.hidden = false;
      if (folio) {
        var nm = nameOf(ads[current]);
        folio.textContent = (current + 1) + ' of ' + n + (nm ? ': ' + nm : '');
      }
    }

    function go(dir) {
      if (busy || !dir) return;
      busy = true;
      current = ((current + dir) % n + n) % n;
      render((dir > 0 ? 1 : -1) * m);
      setTimeout(function () { busy = false; }, reduce ? 50 : DUR * .7);
    }
    function goTo(i) {
      var d = norm(i - current);
      if (d === 0) return;
      if (Math.abs(d) === 1) { go(d); return; }
      current = i;
      render(0);
    }
    /* Bring the ad waiting on the right (side 1) or on the left (side -1) to the front */
    function side(k) { go(k * m); }

    /* ---- Turns on its own ----
       Starts as soon as the Dukan comes into view, with a first turn shortly after, then every few seconds.
       Pauses while the pointer rests on the front ad or keyboard focus is inside, stops off-screen,
       and picks up again a little after a visitor turns it by hand. The Pause button holds it for good. */
    var every = (parseInt(ring.getAttribute('data-interval'), 10) || 5) * 1000;
    var auto = ring.getAttribute('data-autoplay') === 'true' && !reduce;
    var inView = false, started = false, held = false, hover = false, focusIn = false;
    var toggle = ring.querySelector('[data-ring-toggle]');
    function arm(delay) {
      clearTimeout(timer); timer = null;
      if (!auto || held || !inView) return;
      delay = Math.max(delay, holdUntil - Date.now());
      timer = setTimeout(function () {
        timer = null;
        if (hover || focusIn || document.hidden) { arm(800); return; }
        go(1);
        arm(every);
      }, delay);
    }
    function stop() { clearTimeout(timer); timer = null; }
    function later() { arm(Math.max(every * 2, 9000)); }
    function setHeld(h) {
      held = h;
      if (toggle) {
        toggle.setAttribute('aria-pressed', h ? 'true' : 'false');
        toggle.innerHTML = h ? '<span aria-hidden="true">&#9654;</span> Play' : '<span aria-hidden="true">&#10074;&#10074;</span> Pause';
      }
      if (folio) folio.setAttribute('aria-live', auto && !h ? 'off' : 'polite');
      if (h) stop(); else arm(1200);
    }
    function user(fn) { return function (e) { stop(); fn(e); later(); }; }

    if (prev) prev.addEventListener('click', user(function () { side(-1); }));
    if (next) next.addEventListener('click', user(function () { side(1); }));
    if (toggle) toggle.addEventListener('click', function () { setHeld(!held); });
    ring.addEventListener('keydown', function (e) {
      if (e.target.closest('input, select, textarea')) return;
      if (e.key === 'ArrowRight') { stop(); side(1); later(); }
      if (e.key === 'ArrowLeft') { stop(); side(-1); later(); }
    });
    /* An ad at the side comes to the front when clicked, instead of opening */
    stage.addEventListener('click', function (e) {
      var ad = e.target.closest('.gz-ad');
      if (!ad || ad.classList.contains('is-front')) return;
      e.preventDefault();
      e.stopPropagation();
      stop();
      goTo(ads.indexOf(ad));
      later();
    }, true);

    /* Swipe on touch screens, sideways scroll on trackpads */
    var sx = null, sy = null;
    stage.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse') return; sx = e.clientX; sy = e.clientY; }, { passive: true });
    stage.addEventListener('pointerup', function (e) {
      if (sx === null) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      sx = sy = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) { stop(); side(dx < 0 ? 1 : -1); later(); }
    }, { passive: true });
    var wheelAt = 0;
    stage.addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaX) < 12 || Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.5) return;
      e.preventDefault();
      var now = Date.now();
      if (now - wheelAt < DUR) return;
      wheelAt = now;
      stop();
      side(e.deltaX > 0 ? 1 : -1);
      later();
    }, { passive: false });

    if (auto) {
      stage.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        hover = !!e.target.closest('.gz-ad.is-front');
      });
      stage.addEventListener('pointerleave', function () { hover = false; });
      ring.addEventListener('focusin', function (e) { focusIn = !!e.target.closest('.gz-ad'); });
      ring.addEventListener('focusout', function () { focusIn = false; });
      document.addEventListener('visibilitychange', function () { if (!document.hidden && inView && !timer) arm(1200); });
      var seen = function (on) {
        inView = on;
        if (!on) { stop(); return; }
        if (!timer) arm(started ? every : 1200);
        started = true;
      };
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) { seen(entries[entries.length - 1].isIntersecting); }, { threshold: 0.35 }).observe(stage);
      } else {
        seen(true);
      }
    } else if (toggle) {
      toggle.hidden = true;
    }

    ring.__ringGoTo = function (el) { var i = ads.indexOf(el); if (i > -1) { setHeld(true); goTo(i); } };

    /* Came from an ad on the home page (#advt-<product>): that ad waits in front, stamped
       "From the front page", and the carousel holds still a little longer before turning on. */
    function arrived() {
      var m2 = /^#advt-([\w-]+)$/.exec(location.hash || '');
      if (!m2) return -1;
      var key = decodeURIComponent(m2[1]).toLowerCase();
      for (var i = 0; i < n; i++) {
        var a1 = (ads[i].getAttribute('data-advt') || '').toLowerCase();
        var a2 = (ads[i].getAttribute('data-advt-alt') || '').toLowerCase();
        if (key === a1 || (a2 && key === a2)) return i;
      }
      return -1;
    }
    function markArrived(i) {
      ads.forEach(function (ad) { ad.classList.remove('is-arrived'); });
      var ad = ads[i];
      if (!ad.querySelector('.gz-ad__seen')) {
        var st = document.createElement('span');
        st.className = 'gz-ad__seen';
        st.setAttribute('aria-hidden', 'true');
        st.textContent = ring.getAttribute('data-seen') || 'From the front page';
        ad.appendChild(st);
      }
      ad.classList.add('is-arrived');
      arrivedAt = i;
      holdUntil = Date.now() + Math.max(every * 2, 9000);
      var r = ring.getBoundingClientRect();
      if (r.top > window.innerHeight * .55 || r.bottom < 80) {
        ring.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      }
    }
    var landed = arrived();
    if (landed > -1) current = landed;
    if (toggle && auto) setHeld(false);
    render(0);
    if (landed > -1) {
      markArrived(landed);
      if (auto && timer) arm(0);
    }
    window.addEventListener('hashchange', function () {
      var i = arrived();
      if (i < 0) return;
      stop(); goTo(i); markArrived(i); arm(0);
    });
  }
  function initRings(root) { (root || document).querySelectorAll('[data-ring]').forEach(initRing); }
  initRings();

  /* ---------- Shop shelf: products in one row, slid left and right ---------- */
  function initShelf(shelf) {
    if (shelf.__shelf) return;
    var track = shelf.querySelector('[data-shelf-track]');
    var bar = shelf.querySelector('[data-shelf-bar]');
    var prev = shelf.querySelector('[data-shelf-prev]');
    var next = shelf.querySelector('[data-shelf-next]');
    if (!track) return;
    shelf.__shelf = true;

    function step() {
      var card = track.querySelector('.gz-pad');
      if (!card) return track.clientWidth;
      var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      var w = card.getBoundingClientRect().width + gap;
      var fit = Math.max(1, Math.floor((track.clientWidth + gap) / w));
      return w * fit;
    }
    function update() {
      var max = track.scrollWidth - track.clientWidth;
      if (bar) bar.hidden = max < 4;
      if (prev) prev.disabled = track.scrollLeft < 4;
      if (next) next.disabled = track.scrollLeft > max - 4;
    }
    var timer = null, paused = false;
    function stop() { clearInterval(timer); timer = null; }
    function one() {
      var card = track.querySelector('.gz-pad');
      var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      return card ? card.getBoundingClientRect().width + gap : track.clientWidth;
    }
    var away = false;
    function tick() {
      if (paused || away || document.hidden) return;
      var max = track.scrollWidth - track.clientWidth;
      if (max < 4) return;
      if (track.scrollLeft > max - 4) track.scrollTo({ left: 0 });
      else track.scrollBy({ left: one() });
    }

    if (prev) prev.addEventListener('click', function () { stop(); track.scrollBy({ left: -step() }); });
    if (next) next.addEventListener('click', function () { stop(); track.scrollBy({ left: step() }); });
    track.addEventListener('keydown', function (e) {
      if (e.target !== track) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); stop(); track.scrollBy({ left: step() }); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); stop(); track.scrollBy({ left: -step() }); }
    });
    /* The visitor scrolling the row themselves takes over from the automatic slide */
    track.addEventListener('touchstart', stop, { passive: true });
    track.addEventListener('wheel', function (e) { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) stop(); }, { passive: true });

    var every = (parseInt(shelf.getAttribute('data-interval'), 10) || 4) * 1000;
    if (shelf.getAttribute('data-autoplay') === 'true' && !reduce && !(window.Shopify && window.Shopify.designMode)) {
      timer = setInterval(tick, every);
      /* Off screen the row waits, so it does not slide (and repaint) while the visitor reads another part of the page */
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) { away = !es[es.length - 1].isIntersecting; }).observe(shelf);
      }
      shelf.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') paused = true; });
      shelf.addEventListener('pointerleave', function () { paused = false; });
      shelf.addEventListener('focusin', function () { paused = true; });
      shelf.addEventListener('focusout', function () { paused = false; });
    }
    var raf;
    track.addEventListener('scroll', function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }
  function initShelves(root) { (root || document).querySelectorAll('[data-shelf]').forEach(initShelf); }
  initShelves();
  document.addEventListener('shopify:section:load', function (e) { initShelves(e.target); });

  /* ---------- Hero slides: photo, its pack and a headline message change on one beat ---------- */
  function fitHeads(stage) {
    /* a long message (Tamil, Malayalam, a long English line) is set smaller so it stays clear of the photo's subject */
    /* all writes, then all reads, then all writes: one layout for every message instead of one per message */
    var msgs = Array.prototype.slice.call(stage.querySelectorAll('.rx-ad__msg'));
    msgs.forEach(function (m) { m.style.removeProperty('--fit'); });
    var maxW = stage.clientWidth * 0.42, maxH = stage.clientHeight * 0.6;
    var fits = msgs.map(function (m) {
      var w = 0;
      Array.prototype.forEach.call(m.children, function (l) { if (l.tagName === 'SPAN') w = Math.max(w, l.offsetWidth); });
      var h = m.offsetHeight;
      return Math.min(1, w ? maxW / w : 1, h ? maxH / h : 1);
    });
    msgs.forEach(function (m, i) { if (fits[i] < 0.995) m.style.setProperty('--fit', fits[i].toFixed(3)); });
  }
  function show(list, i) {
    Array.prototype.forEach.call(list, function (el, k) {
      el.classList.toggle('is-on', k === i);
      if (k === i) el.removeAttribute('aria-hidden'); else el.setAttribute('aria-hidden', 'true');
    });
  }
  function initHero(stage) {
    if (stage.__heroTimer) clearInterval(stage.__heroTimer);
    var pics = stage.querySelectorAll('.rx-ad__photo');
    var packs = stage.querySelectorAll('.rx-ad__packimg');
    var msgs = stage.querySelectorAll('.rx-ad__msg');
    var link = stage.querySelector('.rx-ad__pack');
    var fit = function () { fitHeads(stage); };
    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    if (!stage.__heroResize) {
      var rt;
      stage.__heroResize = function () { clearTimeout(rt); rt = setTimeout(fit, 150); };
      window.addEventListener('resize', stage.__heroResize);
    }
    if (reduce || Math.max(pics.length, msgs.length, packs.length) < 2) return;
    Array.prototype.forEach.call(pics, function (p, k) { if (k) { p.loading = 'eager'; p.setAttribute('aria-hidden', 'true'); } });
    Array.prototype.forEach.call(packs, function (p) { var im = p.querySelector('img'); if (im) im.loading = 'eager'; });
    var tick = 0, packOn = 0, every = (parseInt(stage.getAttribute('data-interval'), 10) || 4) * 1000;
    /* A plain slide (the Rettro Dukan drawing) is shown on its own: the headline and pack step aside,
       and the packs keep following their own photos, counting past the plain slide */
    var plainAt = Array.prototype.map.call(pics, function (p) { return p.classList.contains('rx-ad__photo--plain'); });
    var plainCount = plainAt.filter(Boolean).length;
    function packFor(pi) { var n = 0; for (var k = 0; k < pi; k++) if (!plainAt[k]) n++; return n; }
    stage.__heroShow = function (t) {
      tick = t;
      var pi = pics.length > 1 ? tick % pics.length : 0;
      if (pics.length > 1) show(pics, pi);
      var plain = !!plainAt[pi];
      stage.classList.toggle('is-plain', plain);
      if (msgs.length > 1) show(msgs, tick % msgs.length);
      if (packs.length > 1 && !plain) {
        var next = plainCount ? packFor(pi) % packs.length : tick % packs.length;
        if (packs[next].getAttribute('data-key') !== packs[packOn].getAttribute('data-key')) {
          show(packs, next);
          packOn = next;
          if (link) link.href = packs[next].getAttribute('data-href');
        }
      }
    };
    /* no slide changes while the hero is scrolled out of view: nobody sees them, and each one repaints the page */
    if ('IntersectionObserver' in window && !stage.__heroWatch) {
      stage.__heroWatch = true;
      new IntersectionObserver(function (es) { stage.__heroOff = !es[es.length - 1].isIntersecting; }).observe(stage);
    }
    stage.__heroTimer = setInterval(function () {
      if (document.hidden || stage.__heroHold || stage.__heroOff) return;
      stage.__heroShow(tick + 1);
    }, every);
  }
  document.querySelectorAll('[data-hero-slides]').forEach(initHero);

  /* Theme editor: selecting a Headline message block shows it and holds it until deselected */
  document.addEventListener('shopify:block:select', function (e) {
    var msg = e.target.classList && e.target.classList.contains('rx-ad__msg') ? e.target : null;
    var stage = msg && msg.closest('[data-hero-slides]');
    if (!stage) return;
    stage.__heroHold = true;
    var msgs = stage.querySelectorAll('.rx-ad__msg');
    var i = Array.prototype.indexOf.call(msgs, msg);
    if (stage.__heroShow) stage.__heroShow(i); else show(msgs, i);
    stage.classList.remove('is-plain');
  });
  document.addEventListener('shopify:block:deselect', function (e) {
    var stage = e.target.closest && e.target.closest('[data-hero-slides]');
    if (stage) stage.__heroHold = false;
  });

  /* Theme editor: rebuild after a section reloads, and bring a selected ad to the front */
  document.addEventListener('shopify:section:load', function (e) {
    e.target.querySelectorAll('[data-hero-slides]').forEach(initHero);
    initRings(e.target);
    e.target.querySelectorAll('[data-deck]').forEach(initDeck);
  });
  document.addEventListener('shopify:block:select', function (e) {
    var ad = e.target.closest ? e.target.closest('.gz-ad') : null;
    var ring = ad && ad.closest('[data-ring]');
    if (ring && ring.__ringGoTo) ring.__ringGoTo(ad);
  });

  /* ---------- Stamp pressed onto the ad when it goes in the cart ---------- */
  var STAMP = '<svg viewBox="0 0 120 120" focusable="false"><g filter="url(#gz-rough)" fill="currentColor">' +
    '<circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width="3.2"/>' +
    '<circle cx="60" cy="60" r="51.5" fill="none" stroke="currentColor" stroke-width="1.1"/>' +
    '<text class="gz-stamp__arc"><textPath href="#gz-arc-top" startOffset="50%" text-anchor="middle">Added to</textPath></text>' +
    '<path d="M14 47.5h92M14 73h92" stroke="currentColor" stroke-width="1.6" fill="none"/>' +
    '<text class="gz-stamp__mid" x="60" y="67.5" text-anchor="middle" style="font-size:22px">Cart</text>' +
    '<text class="gz-stamp__arc"><textPath href="#gz-arc-bot" startOffset="50%" text-anchor="middle">Rettro Dukan</textPath></text>' +
    '</g></svg>';

  document.addEventListener('rettro:cart-added', function (e) {
    var form = e.target;
    var host = form.closest('.gz-ad, .gz-pad, .gz-coupon, .gz-recipe__buy form, .gz-recipe__buy') || form;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    var old = host.querySelector(':scope > .gz-press');
    if (old) old.remove();
    var s = document.createElement('span');
    s.className = 'gz-press';
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = STAMP;
    host.appendChild(s);
    host.classList.remove('is-stamped'); void host.offsetWidth; host.classList.add('is-stamped');
    setTimeout(function () { s.classList.add('is-fading'); }, 1500);
    setTimeout(function () { s.remove(); host.classList.remove('is-stamped'); }, 2400);
  });

  /* ---------- Ink smudge where a button is pressed ---------- */
  if (!reduce) {
    document.addEventListener('pointerdown', function (e) {
      var b = e.target.closest('.gz-btn, .r-btn');
      if (!b || b.disabled) return;
      var r = b.getBoundingClientRect();
      var s = document.createElement('span');
      s.className = 'gz-smudge';
      s.style.setProperty('--x', (e.clientX - r.left) + 'px');
      s.style.setProperty('--y', (e.clientY - r.top) + 'px');
      b.appendChild(s);
      s.addEventListener('animationend', function () { s.remove(); });
      setTimeout(function () { if (s.parentNode) s.remove(); }, 900);
    });
  }
})();

/* Ingredients notice: strike each "not admitted" item through when the list comes into view */
(function () {
  'use strict';
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  function init() {
    var lists = document.querySelectorAll('.gz-sci__outs');
    if (!lists.length) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-drawn');
        io.unobserve(e.target);
      });
    }, { threshold: 0.35 });
    Array.prototype.forEach.call(lists, function (list) {
      list.classList.add('gz-sci__outs--draw');
      io.observe(list);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

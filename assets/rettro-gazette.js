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

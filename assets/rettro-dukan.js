/* Rettro Dukan: the breakfast machine, turn-over packs and the parchi. */
(function () {
  'use strict';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var R = window.rettro || { cartUrl: '/cart', cartAddUrl: '/cart/add' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function rupees(paise) {
    var n = (paise || 0) / 100;
    return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: n % 1 ? 2 : 0 });
  }

  /* ---------- Product cards: turn the pack over ---------- */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-pack-turn]');
    if (!btn) return;
    var flip = btn.closest('[data-pack-flip]');
    if (!flip) return;
    var on = !flip.classList.contains('is-turned');
    flip.classList.toggle('is-turned', on);
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    var back = flip.querySelector('.gz-pad__back');
    if (back) back.setAttribute('aria-hidden', on ? 'false' : 'true');
  });

  /* ---------- The breakfast machine ---------- */
  var SCORE = {
    pancake: { who: { kids: 3, family: 2, self: 1 }, when: { school: 2, weekend: 3, quick: 0 }, taste: { sweet: 3, savoury: 0 } },
    dosa:    { who: { kids: 1, family: 3, self: 1 }, when: { school: 1, weekend: 3, quick: 0 }, taste: { sweet: 0, savoury: 3 } },
    chilla:  { who: { kids: 2, family: 2, self: 3 }, when: { school: 3, weekend: 1, quick: 1 }, taste: { sweet: 0, savoury: 3 } },
    cereal:  { who: { kids: 3, family: 1, self: 3 }, when: { school: 2, weekend: 0, quick: 3 }, taste: { sweet: 3, savoury: 0 } }
  };
  var WHY = {
    pancake: 'Soft, gently sweet stacks a fussy eater finishes, made on sprouted millets.',
    dosa: 'Crisp, savoury and filling: a proper sit-down breakfast from sprouted grains.',
    chilla: 'Savoury and quick: whisk, rest, pour, flip. Sprouted moong does the rest.',
    cereal: 'Just add milk. Breakfast in about two minutes, crunchy to the last spoon.'
  };
  var ORDER = ['who', 'when', 'taste'];

  function initMachine(m) {
    if (m.__rxMachine) return;
    m.__rxMachine = true;
    var data = [];
    try { data = JSON.parse(m.querySelector('[data-machine-products]').textContent); } catch (err) { data = []; }
    if (!data.length) { var side = m.querySelector('.gz-mela-side'); if (side) side.hidden = true; return; }
    var qs = m.querySelectorAll('[data-q]');
    var ticket = m.querySelector('[data-ticket]');
    var needle = m.querySelector('.gz-machine__needle');
    var answers = {};
    var printTimer;

    /* --- the machine comes alive: a coin drops and the gears race on every press --- */
    var coin = m.querySelector('[data-coin]');
    function dropCoin() {
      if (!coin || reduce) return;
      coin.classList.remove('is-drop'); void coin.offsetWidth; coin.classList.add('is-drop');
    }
    function raceGears() {
      if (reduce || !m.getAnimations) return;
      var gs = m.querySelectorAll('.gz-machine__gear');
      gs.forEach(function (g) { g.getAnimations().forEach(function (a) { a.playbackRate = 9; }); });
      clearTimeout(m.__rxGear);
      m.__rxGear = setTimeout(function () {
        gs.forEach(function (g) { g.getAnimations().forEach(function (a) { a.playbackRate = 1; }); });
      }, 900);
    }

    /* --- Rettro Mela: the giant wheel, one pouch per car ---
       The rotor and every car's counter-turn run as Web Animations on transform only, so the compositor
       turns the wheel smoothly without repainting it. Idle: one slow turn every 36 s. Final answer: a spin
       of two turns and a bit, overshooting a few degrees and rocking back, while the cars lean back as it
       speeds up and swing to rest when it stops. */
    var mela = m.querySelector('[data-mela]');
    var cabsBox = mela && mela.querySelector('[data-cabs]');
    var rotor = mela && mela.querySelector('[data-rotor]');
    var cars = [];
    var canAnim = !!(rotor && rotor.animate);
    var IDLE = 36000;
    var angle = 0;          /* the wheel's angle when it last stopped, or when the idle turn began */
    var idle = [], spinAnims = [], onScreen = true;
    var CAR_COLOURS = ['#8a2a1c', '#2f4466', '#4e6a35', '#b0552f', '#5e3a6c', '#a98322', '#2f6660', '#7a3a2a'];
    if (cabsBox) {
      var riders = data.filter(function (p) { return p.k !== 'box' && (p.c || p.i); }).slice(0, 8);
      riders.forEach(function (p, i) {
        var a = i * 360 / riders.length - 90;
        var el = document.createElement('span');
        el.className = 'gz-mela__cab';
        el.style.setProperty('--a', a + 'deg');
        el.style.setProperty('--i', i);
        /* the small WebP cut-out (about 20 KB) when there is one; the full PNG is only the fallback */
        var pic = '<img src="' + esc(p.c || p.i) + '" alt="" loading="lazy" decoding="async" width="200" height="300">';
        if (p.w && p.c) pic = '<picture><source type="image/webp" srcset="' + esc(p.w) + '">' + pic + '</picture>';
        el.innerHTML = '<span class="gz-mela__counter"><span class="gz-mela__hang"><span class="gz-mela__car" style="--car:' + CAR_COLOURS[i % CAR_COLOURS.length] + '">' + pic + '</span></span></span>';
        cabsBox.appendChild(el);
        cars.push({ el: el, p: p, a: a, counter: el.firstChild, hang: el.firstChild.firstChild });
      });
      if (!cars.length) mela.parentNode.hidden = true;
    }
    function rotTo(deg) {
      rotor.style.transform = 'rotate(' + deg + 'deg)';
      cars.forEach(function (c) { c.counter.style.transform = 'rotate(' + (-deg) + 'deg)'; });
    }
    function stopAll() {
      idle.concat(spinAnims).forEach(function (a) { a.cancel(); });
      idle = []; spinAnims = [];
    }
    function currentAngle() {
      if (idle.length) {
        var t = idle[0].currentTime || 0;
        return angle + (t % IDLE) / IDLE * 360;
      }
      return angle;
    }
    function startIdle() {
      if (!rotor || !cars.length) return;
      stopAll();
      rotTo(angle);
      if (reduce || !canAnim) return;
      var opts = { duration: IDLE, iterations: Infinity };
      idle.push(rotor.animate([{ transform: 'rotate(' + angle + 'deg)' }, { transform: 'rotate(' + (angle + 360) + 'deg)' }], opts));
      cars.forEach(function (c) {
        idle.push(c.counter.animate([{ transform: 'rotate(' + (-angle) + 'deg)' }, { transform: 'rotate(' + (-angle - 360) + 'deg)' }], opts));
      });
      /* start every piece on the same frame so the cars stay upright */
      idle[0].ready.then(function () { idle.forEach(function (a) { a.startTime = idle[0].startTime; }); if (!onScreen) idle.forEach(function (a) { a.pause(); }); });
    }
    if (mela && cars.length) {
      startIdle();
      if ('IntersectionObserver' in window && canAnim && !reduce) {
        new IntersectionObserver(function (es) {
          es.forEach(function (e) {
            onScreen = e.isIntersecting;
            idle.forEach(function (a) { if (onScreen) a.play(); else a.pause(); });
            /* the bunting, pennants, bulbs and swinging cars are CSS animations: rest them too */
            mela.classList.toggle('is-offscreen', !onScreen);
          });
        }).observe(mela);
      }
    }
    function partial(kind) {
      var t = SCORE[kind]; if (!t) return 0;
      return ORDER.reduce(function (sum, q) { return sum + (answers[q] ? t[q][answers[q]] : 0); }, 0);
    }
    function dimCars() {
      if (!cars.length) return;
      var best = Math.max.apply(null, cars.map(function (c) { return partial(c.p.k); }));
      cars.forEach(function (c) { c.el.classList.toggle('is-dim', partial(c.p.k) < best - 1); });
    }
    var goBtn = m.querySelector('[data-to-ticket]');
    function stacked() { return window.matchMedia('(max-width: 999px)').matches; }
    if (goBtn) goBtn.addEventListener('click', function () {
      ticket.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    });
    function resetWheel() {
      if (goBtn) goBtn.hidden = true;
      if (!mela) return;
      mela.classList.remove('is-won', 'is-burst', 'is-spinning');
      cars.forEach(function (c) { c.el.classList.remove('is-dim', 'is-win'); });
      startIdle();
    }
    function spinTo(p) {
      if (!mela || !cars.length) return false;
      var car = cars.filter(function (c) { return c.p === p; })[0];
      if (!car) car = cars.filter(function (c) { return c.p.k === p.k; })[0];
      if (!car) return false;
      cars.forEach(function (c) { c.el.classList.remove('is-win'); c.el.classList.toggle('is-dim', c !== car); });
      mela.classList.remove('is-won', 'is-burst');
      var nameEl = mela.querySelector('[data-mela-name]');
      if (nameEl) nameEl.textContent = p.t;
      var from = currentAngle();
      var target = from + 720 + ((((-90 - car.a - from) % 360) + 360) % 360);
      function land() {
        mela.classList.remove('is-spinning');
        car.el.classList.add('is-win');
        mela.classList.add('is-won');
        void mela.offsetWidth;
        mela.classList.add('is-burst');
        if (goBtn && stacked()) goBtn.hidden = false;
      }
      stopAll();
      angle = target % 360;
      if (reduce || !canAnim) { rotTo(angle); land(); return true; }
      mela.classList.add('is-spinning');
      var DUR = 3800;
      var frames = function (sign) {
        return [
          { transform: 'rotate(' + (sign * from) + 'deg)', easing: 'cubic-bezier(.32, 0, .18, 1)' },
          { transform: 'rotate(' + (sign * (target + 7)) + 'deg)', offset: .84, easing: 'cubic-bezier(.45, 0, .55, 1)' },
          { transform: 'rotate(' + (sign * (target - 2.2)) + 'deg)', offset: .93, easing: 'cubic-bezier(.45, 0, .55, 1)' },
          { transform: 'rotate(' + (sign * target) + 'deg)' }
        ];
      };
      var opts = { duration: DUR, fill: 'forwards' };
      spinAnims.push(rotor.animate(frames(1), opts));
      cars.forEach(function (c) {
        spinAnims.push(c.counter.animate(frames(-1), opts));
        /* the cars lean back as the wheel speeds up, then swing forward and settle when it stops */
        spinAnims.push(c.hang.animate([
          { rotate: '0deg' },
          { rotate: '-13deg', offset: .16 },
          { rotate: '-6deg', offset: .7 },
          { rotate: '11deg', offset: .86 },
          { rotate: '-6deg', offset: .93 },
          { rotate: '2.5deg', offset: .975 },
          { rotate: '0deg' }
        ], { duration: DUR + 900, easing: 'ease-in-out', composite: 'add' }));
      });
      spinAnims[0].finished.then(function () {
        if (!spinAnims.length) return;
        rotTo(angle);
        spinAnims.forEach(function (x) { if (x.effect && x.effect.getKeyframes()[0].transform) x.cancel(); });
        land();
      }).catch(function () {});
      return true;
    }

    function setNeedle(step) { if (needle) needle.style.setProperty('--needle', (step * 120) + 'deg'); }

    function pick() {
      var hash = (answers.who + answers.when + answers.taste).split('').reduce(function (a, c) { return a + c.charCodeAt(0); }, 0);
      var best = {};
      Object.keys(SCORE).forEach(function (k) {
        var t = SCORE[k];
        best[k] = t.who[answers.who] + t.when[answers.when] + t.taste[answers.taste];
      });
      var kinds = Object.keys(best).filter(function (k) {
        return data.some(function (p) { return p.k === k; });
      }).sort(function (a, b) { return best[b] - best[a]; });
      if (!kinds.length) return { main: data[0] };
      function of(k, salt) {
        var list = data.filter(function (p) { return p.k === k; });
        return list[(hash + salt) % list.length];
      }
      return {
        main: of(kinds[0], 0),
        kind: kinds[0],
        alt: kinds[1] ? of(kinds[1], 1) : null,
        box: data.filter(function (p) { return p.k === 'box'; })[0] || null
      };
    }

    function buy(p) {
      if (!p.one) return '<a class="gz-btn gz-btn--sm" href="' + esc(p.u) + '">Choose size</a>';
      return '<form method="post" action="' + esc(R.cartAddUrl) + '" class="js-ajax-cart" accept-charset="UTF-8">' +
        '<input type="hidden" name="form_type" value="product"><input type="hidden" name="utf8" value="✓">' +
        '<input type="hidden" name="id" value="' + esc(p.v) + '"><input type="hidden" name="quantity" value="1">' +
        '<button type="submit" class="gz-btn gz-btn--sm">Add to cart</button></form>';
    }

    function print() {
      var r = pick();
      var p = r.main;
      var d = new Date();
      var no = String(1000 + Math.floor(Math.random() * 9000));
      var date = ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear();
      var alt = '';
      if (r.alt) alt = '<p class="gz-ticket__alt">Also good for you: <a href="' + esc(r.alt.u) + '">' + esc(r.alt.t) + '</a></p>';
      if (r.box && r.box !== p) alt += '<p class="gz-ticket__alt">Can’t decide? <a href="' + esc(r.box.u) + '">' + esc(r.box.t) + '</a> has every mix.</p>';
      ticket.innerHTML =
        '<p class="gz-ticket__top"><span>Rettro nashta ticket</span><span>No. ' + no + ' &middot; ' + date + '</span></p>' +
        '<p class="gz-ticket__for" lang="hi">आपके लिए</p>' +
        '<div class="gz-ticket__body">' +
          (p.i ? '<img class="gz-ticket__img" src="' + esc(p.i) + '" alt="" width="92" height="92" loading="lazy">' : '<span></span>') +
          '<div><p class="gz-ticket__name"><a href="' + esc(p.u) + '">' + esc(p.t) + '</a></p>' +
          '<p class="gz-ticket__why">' + esc(WHY[r.kind] || WHY[p.k] || '') + '</p></div>' +
        '</div>' +
        '<div class="gz-ticket__buy"><span class="gz-ticket__price">' + esc(p.p) + '</span>' + buy(p) + '</div>' +
        alt +
        '<button type="button" class="gz-ticket__again" data-again>Ask the machine again</button>' +
        '<span class="gz-ticket__stamp" aria-hidden="true">Shubh nashta</span>';
      ticket.hidden = false;
      m.classList.add('has-ticket');
      ticket.classList.remove('is-printing');
      void ticket.offsetWidth;
      if (!reduce) ticket.classList.add('is-printing');
    }

    function choose(fs, btn) {
      var q = fs.getAttribute('data-q');
      answers[q] = btn.getAttribute('data-v');
      dropCoin();
      raceGears();
      fs.querySelectorAll('.gz-key').forEach(function (k) { k.setAttribute('aria-pressed', k === btn ? 'true' : 'false'); });
      var i = ORDER.indexOf(q);
      fs.classList.remove('is-on');
      var next = qs[i + 1];
      if (next && next.disabled) {
        next.disabled = false;
        next.classList.add('is-on');
        setNeedle(i + 1);
        var first = next.querySelector('.gz-key');
        if (first && !reduce) setTimeout(function () { first.focus({ preventScroll: true }); }, 60);
      }
      if (ORDER.every(function (k) { return answers[k]; })) {
        setNeedle(3);
        clearTimeout(printTimer);
        var winner = pick().main;
        var spun = false;
        if (mela && cars.length && stacked()) {
          var r = mela.getBoundingClientRect();
          if (r.bottom < 60 || r.top > window.innerHeight - 60) {
            mela.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
            spun = true;
            setTimeout(function () { spinTo(winner); }, reduce ? 0 : 550);
          }
        }
        if (!spun) spun = spinTo(winner);
        m.classList.add('is-printing');
        setTimeout(function () { m.classList.remove('is-printing'); }, reduce ? 0 : 1600);
        printTimer = setTimeout(print, reduce ? 0 : (spun ? 2400 : 450));
      } else {
        dimCars();
      }
    }

    qs.forEach(function (fs) {
      fs.querySelectorAll('.gz-key').forEach(function (k) {
        k.setAttribute('aria-pressed', 'false');
        k.addEventListener('click', function () { choose(fs, k); });
      });
    });
    m.addEventListener('click', function (e) {
      if (!e.target.closest('[data-again]')) return;
      answers = {};
      resetWheel();
      ticket.hidden = true;
      ticket.innerHTML = '';
      m.classList.remove('has-ticket');
      qs.forEach(function (fs, i) {
        fs.disabled = i > 0;
        fs.classList.toggle('is-on', i === 0);
        fs.querySelectorAll('.gz-key').forEach(function (k) { k.setAttribute('aria-pressed', 'false'); });
      });
      setNeedle(0);
      var first = qs[0].querySelector('.gz-key');
      if (first) first.focus();
    });
  }

  /* ---------- Dukan ki parchi ---------- */
  function paintParchi(el, count, total, isNew) {
    var threshold = parseInt(el.getAttribute('data-threshold'), 10) || 0;
    el.querySelector('[data-parchi-count]').textContent = count + (count === 1 ? ' pack' : ' packs');
    el.querySelector('[data-parchi-total]').textContent = rupees(total);
    var line = el.querySelector('[data-parchi-line]');
    var bar = el.querySelector('[data-parchi-bar]');
    if (line && threshold > 0) {
      var left = threshold - total;
      el.classList.toggle('is-free', left <= 0);
      line.innerHTML = left > 0
        ? '<strong>' + rupees(left) + ' more</strong> and delivery is free.'
        : '<strong>Delivery is free</strong> on this parchi.';
      if (bar) bar.style.setProperty('--fill', Math.min(100, Math.round(total / threshold * 100)) + '%');
    }
    var show = count > 0;
    var wasHidden = el.hidden;
    el.hidden = !show;
    document.body.classList.toggle('has-parchi', show);
    el.classList.remove('is-new', 'is-bumped');
    if (show && isNew) {
      void el.offsetWidth;
      el.classList.add(wasHidden ? 'is-new' : 'is-bumped');
    }
  }
  function initParchi(el) {
    if (el.__rxParchi) return;
    el.__rxParchi = true;
    paintParchi(el, parseInt(el.getAttribute('data-count'), 10) || 0, parseInt(el.getAttribute('data-total'), 10) || 0, false);
  }
  document.addEventListener('rettro:cart-added', function (e) {
    var cart = e.detail && e.detail.cart;
    if (!cart) return;
    document.querySelectorAll('[data-parchi]').forEach(function (el) { paintParchi(el, cart.item_count, cart.total_price, true); });
  });

  /* ---------- Starter Box show: only plays while it is on screen ---------- */
  function initShow(el) {
    if (el.__rxShow || !('IntersectionObserver' in window)) return;
    el.__rxShow = true;
    el.classList.add('is-idle');
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { el.classList.toggle('is-idle', !e.isIntersecting); });
    }, { threshold: .15 }).observe(el);
  }

  /* ---------- Bullock cart: its SVG (SMIL) animation only runs while it is on screen ----------
     SMIL never stops by itself and runs on the main thread every frame, so it is paused off screen,
     and stays paused for visitors who ask for reduced motion. */
  function initBail(svg) {
    if (svg.__rxBail || typeof svg.pauseAnimations !== 'function') return;
    svg.__rxBail = true;
    if (reduce) { svg.pauseAnimations(); return; }
    if (!('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) svg.unpauseAnimations(); else svg.pauseAnimations();
      });
    }).observe(svg);
  }

  function init(scope) {
    var s = scope || document;
    s.querySelectorAll('svg.gz-bail__art').forEach(initBail);
    s.querySelectorAll('[data-starter-show]').forEach(initShow);
    s.querySelectorAll('[data-machine]').forEach(initMachine);
    s.querySelectorAll('[data-parchi]').forEach(initParchi);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); });
  else init();
  document.addEventListener('shopify:section:load', function (e) { init(e.target); });
})();

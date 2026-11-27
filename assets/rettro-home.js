/* Rettro home: the hero pack in 3D, headings inked as they scroll in, and the
   three-generations supplement laid out on its railway track. */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var editor = !!(window.Shopify && window.Shopify.designMode);
  var canWatch = 'IntersectionObserver' in window;
  if (!reduce) root.classList.add('rx-motion');

  /* ---------- Hero pack: turns to face the pointer; floats gently where there is no pointer ---------- */
  function initTilt(stage) {
    var pack = stage.querySelector('.rx-ad__pack');
    if (!pack || pack.__rxTilt || !pack.querySelector('.rx-ad__packs')) return;
    pack.__rxTilt = true;
    pack.classList.add('rx-tilt');
    if (reduce) return;

    var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!fine) { pack.classList.add('is-floating'); return; }

    var tx = 0, ty = 0, raf = 0;
    function apply() {
      raf = 0;
      pack.style.setProperty('--rx-ry', (tx * 18).toFixed(2) + 'deg');
      pack.style.setProperty('--rx-rx', (-ty * 12).toFixed(2) + 'deg');
      pack.style.setProperty('--rx-sx', (-tx * 10).toFixed(1));
      pack.style.setProperty('--rx-sy', (8 + ty * 5).toFixed(1));
    }
    stage.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var p = pack.getBoundingClientRect();
      var s = stage.getBoundingClientRect();
      tx = Math.max(-1, Math.min(1, (e.clientX - (p.left + p.width / 2)) / (s.width / 2)));
      ty = Math.max(-1, Math.min(1, (e.clientY - (p.top + p.height / 2)) / (s.height / 2)));
      pack.classList.add('is-tilting');
      if (!raf) raf = requestAnimationFrame(apply);
    });
    stage.addEventListener('pointerleave', function () {
      tx = 0; ty = 0;
      pack.classList.remove('is-tilting');
      if (!raf) raf = requestAnimationFrame(apply);
    });
  }

  /* ---------- Headings below the fold print themselves as they come into view (home page only) ---------- */
  var inkWatch = null;
  function initInk(scope) {
    if (reduce || editor || !canWatch || !document.body.classList.contains('template-index')) return;
    if (!inkWatch) {
      inkWatch = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          var el = e.target;
          inkWatch.unobserve(el);
          el.classList.add('is-inked');
          setTimeout(function () { el.classList.remove('rx-ink', 'is-inked'); }, 400);
        });
      }, { rootMargin: '0px 0px 0px 0px' });
    }
    var fold = window.innerHeight;
    /* read every heading's place first, then mark them: one layout instead of one per heading */
    var heads = Array.prototype.filter.call((scope || document).querySelectorAll('#MainContent h2'), function (h) {
      return !h.closest('.rx-hero') && !h.classList.contains('rx-ink');
    });
    var below = heads.filter(function (h) { return h.getBoundingClientRect().top >= fold; });
    below.forEach(function (h) { h.classList.add('rx-ink'); inkWatch.observe(h); });
  }

  /* ---------- Ek nashta, teen peedhiyan: one orchestrated reveal when it comes into view ----------
     It starts as soon as the eras reach the lower part of the screen (it used to wait until a fifth of the whole
     section was in view, which on a phone meant a screen of blank paper, and on a short screen never came).
     Side by side, the three eras develop one after another; stacked on a phone, each develops on its own as it
     scrolls in. Already on screen when the page opens: shown at once. */
  function initGen(sec) {
    if (sec.__rxGen) return;
    sec.__rxGen = true;
    var eras = Array.prototype.slice.call(sec.querySelectorAll('.gz-gen__era'));
    var track = sec.querySelector('.gz-gen__eras') || sec;
    function all() { sec.classList.add('is-live'); eras.forEach(function (e) { e.classList.add('is-in'); }); }
    if (reduce || editor || !canWatch) { all(); return; }
    if (track.getBoundingClientRect().top < window.innerHeight * .85) { all(); return; }
    sec.classList.add('is-armed');
    var opts = { rootMargin: '0px 0px -5% 0px' };
    if (!window.matchMedia('(max-width: 899px)').matches) {
      var io = new IntersectionObserver(function (entries) {
        if (!entries.some(function (e) { return e.isIntersecting; })) return;
        io.disconnect();
        all();
      }, opts);
      io.observe(track);
      return;
    }
    eras.forEach(function (e) { e.style.setProperty('--k', 0); });
    var each = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        each.unobserve(e.target);
        if (e.target === track) sec.classList.add('is-live');
        else e.target.classList.add('is-in');
      });
    }, opts);
    each.observe(track);
    eras.forEach(function (e) { each.observe(e); });
  }

  /* ---------- Today's plate: every Rettro pack in turn, like the hero ----------
     One pack every 3 seconds, only while the plate is on screen; the link follows the pack shown. */
  function initPackCycle(a) {
    if (a.__rxCycle) return;
    a.__rxCycle = true;
    var packs = a.querySelectorAll('.gz-gen__packimg');
    if (packs.length < 2 || reduce) return;
    var i = 0, timer = null, seen = !canWatch;
    function step() {
      packs[i].classList.remove('is-on');
      i = (i + 1) % packs.length;
      packs[i].classList.add('is-on');
      var h = packs[i].getAttribute('data-href');
      if (h) a.setAttribute('href', h);
    }
    function start() { if (!timer) timer = setInterval(step, 3000); }
    function stop() { clearInterval(timer); timer = null; }
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else if (seen) start(); });
    if (!canWatch) { start(); return; }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { seen = e.isIntersecting; if (seen) start(); else stop(); });
    }).observe(a);
  }

  function init(scope) {
    var s = scope || document;
    s.querySelectorAll('[data-hero-slides]').forEach(initTilt);
    s.querySelectorAll('[data-pack-cycle]').forEach(initPackCycle);
    s.querySelectorAll('[data-gen]').forEach(initGen);
    initInk(s);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); });
  else init();
  document.addEventListener('shopify:section:load', function (e) { init(e.target); });
})();

/* Rettro theme scripts — no dependencies */
(function () {
  'use strict';
  document.documentElement.classList.add('js');
  var R = window.rettro || { cartUrl: '/cart', cartAddUrl: '/cart/add' };

  /* ---------- Toast ---------- */
  var toastTimer;
  function toast(msg, isError) {
    var el = document.getElementById('RettroToast');
    if (!el) return;
    el.querySelector('[data-toast-msg]').textContent = msg;
    el.classList.toggle('is-error', !!isError);
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 4000);
  }

  function updateCount(count) {
    document.querySelectorAll('[data-cart-count]').forEach(function (el) {
      el.textContent = count;
      if (count > 0) el.removeAttribute('data-empty'); else el.setAttribute('data-empty', '');
      el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump');
    });
  }

  /* ---------- Drawer ---------- */
  var drawer = document.querySelector('[data-drawer]');
  var opener = document.querySelector('[data-drawer-open]');
  function closeDrawer() {
    if (!drawer) return;
    drawer.hidden = true;
    document.body.classList.remove('r-lock');
    if (opener) { opener.setAttribute('aria-expanded', 'false'); opener.focus(); }
  }
  if (drawer && opener) {
    opener.addEventListener('click', function () {
      drawer.hidden = false;
      document.body.classList.add('r-lock');
      opener.setAttribute('aria-expanded', 'true');
      var first = drawer.querySelector('input, a, button');
      if (first) first.focus();
    });
    drawer.querySelectorAll('[data-drawer-close]').forEach(function (b) { b.addEventListener('click', closeDrawer); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !drawer.hidden) closeDrawer(); });
  }

  /* ---------- Header search: focus input, close on outside click ---------- */
  var search = document.querySelector('[data-search]');
  if (search) {
    search.addEventListener('toggle', function () { if (search.open) { var i = search.querySelector('input[type="search"]'); if (i) i.focus(); } });
    document.addEventListener('click', function (e) { if (search.open && !search.contains(e.target)) search.open = false; });
  }

  /* ---------- Quantity steppers ---------- */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-qty-minus], [data-qty-plus]');
    if (!btn) return;
    var input = btn.parentElement.querySelector('[data-qty-input]');
    if (!input) return;
    var min = parseInt(input.min || '0', 10);
    var v = parseInt(input.value || '0', 10) || 0;
    v = btn.hasAttribute('data-qty-plus') ? v + 1 : Math.max(min, v - 1);
    input.value = v;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });

  /* ---------- Cart page: auto-update on quantity change ---------- */
  var cartForm = document.querySelector('[data-cart-form]');
  if (cartForm) {
    var t;
    cartForm.addEventListener('change', function (e) {
      if (!e.target.matches('[data-cart-qty]')) return;
      clearTimeout(t);
      t = setTimeout(function () {
        var u = cartForm.querySelector('[data-cart-update]');
        if (cartForm.requestSubmit && u) cartForm.requestSubmit(u); else cartForm.submit();
      }, 450);
    });
  }

  /* ---------- AJAX add to cart ---------- */
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form.classList || !form.classList.contains('js-ajax-cart')) return;
    if (!window.fetch || !window.FormData) return;
    e.preventDefault();
    var btn = form.querySelector('[type="submit"]');
    var err = form.querySelector('[data-cart-error]');
    if (err) err.hidden = true;
    if (btn) btn.classList.add('is-loading');

    fetch(R.cartAddUrl + '.js', { method: 'POST', headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, body: new FormData(form) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.data.description || res.data.message || 'Could not add to cart.');
        var title = res.data.product_title || (res.data.items && res.data.items[0] && res.data.items[0].product_title) || 'Item';
        toast(title + ' added to cart.');
        return fetch(R.cartUrl + '.js', { headers: { 'Accept': 'application/json' } }).then(function (r) { return r.json(); });
      })
      .then(function (cart) {
        if (cart) updateCount(cart.item_count);
        form.dispatchEvent(new CustomEvent('rettro:cart-added', { bubbles: true, detail: { cart: cart } }));
      })
      .catch(function (error) {
        if (err) { err.textContent = error.message; err.hidden = false; }
        toast(error.message, true);
        form.dispatchEvent(new CustomEvent('rettro:cart-error', { bubbles: true, detail: { message: error.message } }));
      })
      .finally(function () { if (btn) btn.classList.remove('is-loading'); });
  });

  /* ---------- Product page: gallery + variants ---------- */
  document.querySelectorAll('[data-product]').forEach(function (root) {
    /* Gallery: slides side by side in one frame. Swipe (native scroll-snap), arrows, arrow keys and thumbnails
       all move the same track; the active thumbnail and the counter follow whatever is in view. Never auto-plays. */
    var track = root.querySelector('[data-pg-track]');
    var slides = track ? Array.prototype.slice.call(track.children) : [];
    var thumbs = root.querySelectorAll('.r-gallery__thumb');
    var prevBtn = root.querySelector('[data-pg-prev]');
    var nextBtn = root.querySelector('[data-pg-next]');
    var nowEl = root.querySelector('[data-pg-now]');
    var current = 0;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var zoomed = null;
    function unzoom() { if (zoomed) { zoomed.classList.remove('is-zoom'); zoomed = null; } }

    function mark(i) {
      if (i === current && nowEl && nowEl.textContent === String(i + 1)) return;
      current = i;
      if (nowEl) nowEl.textContent = String(i + 1);
      var id = slides[i] ? slides[i].dataset.mediaId : null;
      thumbs.forEach(function (t) {
        var on = String(t.dataset.mediaId) === String(id);
        t.classList.toggle('is-active', on);
        if (on) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current');
      });
      if (prevBtn) prevBtn.disabled = i <= 0;
      if (nextBtn) nextBtn.disabled = i >= slides.length - 1;
      slides.forEach(function (sl, k) { sl.setAttribute('aria-hidden', k === i ? 'false' : 'true'); });
    }
    function goTo(i, instant) {
      if (!track || !slides.length) return;
      i = Math.max(0, Math.min(slides.length - 1, i));
      unzoom();
      track.scrollTo({ left: slides[i].offsetLeft, behavior: (instant || reduce) ? 'auto' : 'smooth' });
      mark(i);
    }
    function showMedia(id) {
      for (var k = 0; k < slides.length; k++) {
        if (String(slides[k].dataset.mediaId) === String(id)) { goTo(k); return; }
      }
    }
    if (track && slides.length) {
      var ticking = false;
      track.addEventListener('scroll', function () {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(function () {
          ticking = false;
          var w = track.clientWidth || 1;
          mark(Math.round(track.scrollLeft / w));
        });
      }, { passive: true });
      if (prevBtn) prevBtn.addEventListener('click', function () { goTo(current - 1); });
      if (nextBtn) nextBtn.addEventListener('click', function () { goTo(current + 1); });
      track.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(current - 1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); goTo(current + 1); }
        else if (e.key === 'Home') { e.preventDefault(); goTo(0); }
        else if (e.key === 'End') { e.preventDefault(); goTo(slides.length - 1); }
      });
      thumbs.forEach(function (t) { t.addEventListener('click', function () { showMedia(t.dataset.mediaId); }); });
      window.addEventListener('resize', function () { goTo(current, true); });

      /* Open on the variant's own photo when it is not the first one */
      var start = 0;
      thumbs.forEach(function (t) {
        if (t.classList.contains('is-active')) {
          slides.forEach(function (sl, k) { if (sl.dataset.mediaId === t.dataset.mediaId) start = k; });
        }
      });
      mark(start);
      if (start) goTo(start, true);

      /* Zoom: click with a mouse to read the label, the photo follows the pointer; click again or move away to let go. Not on touch screens. */
      var canZoom = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      if (canZoom) {
        slides.forEach(function (sl) {
          var img = sl.querySelector('img');
          if (!img) return;
          function follow(e) {
            var r = sl.getBoundingClientRect();
            img.style.transformOrigin = ((e.clientX - r.left) / r.width * 100) + '% ' + ((e.clientY - r.top) / r.height * 100) + '%';
          }
          sl.addEventListener('click', function (e) {
            if (zoomed === sl) { unzoom(); return; }
            unzoom(); follow(e); sl.classList.add('is-zoom'); zoomed = sl;
          });
          sl.addEventListener('mousemove', function (e) { if (zoomed === sl) follow(e); });
          sl.addEventListener('mouseleave', unzoom);
        });
      }
    }

    var jsonEl = root.querySelector('[data-product-json]');
    if (!jsonEl) return;
    var product;
    try { product = JSON.parse(jsonEl.textContent); } catch (x) { return; }
    var idInput = root.querySelector('[data-variant-id]');
    var priceEls = root.querySelectorAll('[data-price-current]');
    var compareEl = root.querySelector('[data-price-compare]');
    var addBtn = root.querySelector('[data-add-button]');
    var addLabel = root.querySelector('[data-add-label]');
    var radios = root.querySelectorAll('input[data-option-index]');
    if (!radios.length) return;

    function money(cents) {
      var v = cents / 100;
      var str = v % 1 === 0 ? v.toLocaleString('en-IN') : v.toLocaleString('en-IN', { minimumFractionDigits: 2 });
      return '₹' + str;
    }
    function selected() {
      var opts = [];
      radios.forEach(function (r) { if (r.checked) opts[parseInt(r.dataset.optionIndex, 10)] = r.value; });
      return opts;
    }
    function update() {
      var opts = selected();
      var v = product.variants.find(function (x) { return x.options.every(function (o, i) { return o === opts[i]; }); });
      if (!v) {
        if (addBtn) addBtn.disabled = true;
        if (addLabel) addLabel.textContent = 'Unavailable';
        return;
      }
      if (idInput) idInput.value = v.id;
      priceEls.forEach(function (el) { el.textContent = money(v.price); });
      if (compareEl) {
        if (v.compare_at_price && v.compare_at_price > v.price) { compareEl.textContent = money(v.compare_at_price); compareEl.hidden = false; }
        else compareEl.hidden = true;
      }
      if (addBtn) addBtn.disabled = !v.available;
      if (addLabel) addLabel.textContent = v.available ? 'Add to cart' : 'Sold out';
      if (v.featured_media) showMedia(v.featured_media.id);
      var url = new URL(window.location.href);
      url.searchParams.set('variant', v.id);
      window.history.replaceState({}, '', url.toString());
    }
    radios.forEach(function (r) { r.addEventListener('change', update); });
  });

  /* ---------- Related products (loaded after page) ---------- */
  document.querySelectorAll('[data-related]').forEach(function (el) {
    if (!el.dataset.url || !window.fetch) return;
    fetch(el.dataset.url).then(function (r) { return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var fresh = doc.querySelector('[data-related]');
      if (fresh && fresh.innerHTML.trim()) el.innerHTML = fresh.innerHTML; else el.remove();
    }).catch(function () {});
  });

  /* ---------- Recipe carousel ---------- */
  document.querySelectorAll('[data-carousel]').forEach(function (c) {
    var track = c.querySelector('[data-carousel-track]');
    var prev = c.querySelector('[data-carousel-prev]');
    var next = c.querySelector('[data-carousel-next]');
    if (!track) return;
    function step() { var item = track.firstElementChild; return item ? item.getBoundingClientRect().width + 10 : 200; }
    function sync() {
      if (prev) prev.disabled = track.scrollLeft <= 2;
      if (next) next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
    }
    if (prev) prev.addEventListener('click', function () { track.scrollBy({ left: -step() * 2, behavior: 'smooth' }); });
    if (next) next.addEventListener('click', function () { track.scrollBy({ left: step() * 2, behavior: 'smooth' }); });
    track.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    sync();
  });

  /* ---------- Collection sort ---------- */
  var sort = document.querySelector('[data-sort]');
  if (sort) sort.addEventListener('change', function () {
    var url = new URL(window.location.href);
    url.searchParams.set('sort_by', sort.value);
    url.searchParams.delete('page');
    window.location.href = url.toString();
  });

  /* ---------- Login: show password recovery ---------- */
  document.querySelectorAll('[data-toggle-recover]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var box = document.getElementById('Recover');
      if (box) { box.classList.add('is-open'); var i = box.querySelector('input[type="email"]'); if (i) i.focus(); }
    });
  });
  if (window.location.hash === '#recover') { var rb = document.getElementById('Recover'); if (rb) rb.classList.add('is-open'); }

  /* ---------- Address form: preselect country ---------- */
  document.querySelectorAll('select[data-default]').forEach(function (s) {
    var d = s.dataset.default;
    Array.prototype.forEach.call(s.options, function (o) { if (o.value === d || o.text === d) o.selected = true; });
  });
})();

/* ---------- Motion that never ends rests while it is off screen ----------
   The drawings animated inside their SVG (SMIL: the chulha, the tiffin, the timer, the bullock cart) and the CSS
   loops (the teleprinter, the swaying plants and wheat, the floating hero pack, the three generations) would keep
   the browser busy on every frame even where nobody can see them, which makes scrolling and taps stutter. Each one
   pauses as it leaves the screen and carries on from the same place when it comes back. Drawings animated inside
   their SVG also stay still for visitors who ask for reduced motion (the CSS loops already do). */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var LOOPS = '.gz-tp__window, .gz-sci__pillar, .gz-sci__garland, .gz-sci__sprig, svg.gz-flora, .gz-sci__outs--draw, .gz-wire .gz-report__fig--art, svg.gz-wheat, .rx-ad__pack, [data-gen], .rx-field';
  var io = null;
  /* Heavy SVG scenes (the chulha, the tiffin and the timer in "one breakfast, three generations") play for a few
     seconds as they come into view and then rest, so they do not keep the browser busy while the page is read.
     Pointing at one, or tapping it, plays it again. */
  var BURST = 5000;
  function burst(el) {
    clearTimeout(el.__rxBurst);
    el.unpauseAnimations();
    el.__rxBurst = setTimeout(function () { el.pauseAnimations(); }, BURST);
  }
  function seen(el, on) {
    if (el.__rxSmil) {
      if (el.__rxShort) {
        if (on && !el.__rxOn) burst(el);
        if (!on) { clearTimeout(el.__rxBurst); el.pauseAnimations(); }
        el.__rxOn = on;
        return;
      }
      if (on) el.unpauseAnimations(); else el.pauseAnimations();
    }
    else el.classList.toggle('rx-rest', !on);
  }
  function watch(el) {
    if (el.__rxWatch) return;
    el.__rxWatch = true;
    if (!io) {
      if (!('IntersectionObserver' in window)) return;
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { seen(e.target, e.isIntersecting); });
      }, { rootMargin: '150px 0px' });
    }
    io.observe(el);
  }
  function outermost(el) {
    var svg = el.closest('svg');
    while (svg && svg.parentNode && svg.parentNode.closest && svg.parentNode.closest('svg')) svg = svg.parentNode.closest('svg');
    return svg;
  }
  function init(scope) {
    var s = scope || document;
    s.querySelectorAll('animate, animateTransform, animateMotion').forEach(function (a) {
      var svg = outermost(a);
      if (!svg || svg.__rxSmil || typeof svg.pauseAnimations !== 'function') return;
      svg.__rxSmil = true;
      if (reduce) { svg.pauseAnimations(); return; }
      if (svg.closest('.gz-gen')) {
        svg.__rxShort = true;
        svg.pauseAnimations();
        var plate = svg.closest('.gz-gen__plate') || svg;
        plate.addEventListener('pointerenter', function () { burst(svg); });
        plate.addEventListener('click', function () { burst(svg); });
      }
      watch(svg);
    });
    s.querySelectorAll(LOOPS).forEach(watch);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); });
  else init();
  document.addEventListener('shopify:section:load', function (e) { init(e.target); });
})();

/* ---------- Dak ghar: delivery to your pincode (snippets/rettro-pincode) ----------
   Days come from Theme settings > Delivery check: one line per area, the start of a pincode and the days
   ("110: 2-3"), the longest matching start winning and "*" for everywhere else; Sundays are not counted towards
   the latest date. Cash on delivery and the pincodes not served are lists of pincodes or their starts. The town
   is looked up in India Post's public list (once per pincode, kept on the visitor's device); if that list cannot
   be reached the answer comes without the town. The pincode is remembered for the next page and the basket. */
(function () {
  'use strict';
  var KEY = 'rettro-pin';
  var PLACES = 'rettro-pin-places';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function starts(text) { return String(text || '').split(/[\s,;]+/).filter(function (p) { return /^\d{1,6}$/.test(p); }); }
  function listed(pin, text) { return starts(text).some(function (p) { return pin.indexOf(p) === 0; }); }
  function daysFor(pin, rules) {
    var best = null, len = -1;
    String(rules || '').split(/\n/).forEach(function (line) {
      var m = /^\s*(\d{1,6}|\*)\s*[:=]\s*(\d{1,2})(?:\s*(?:-|–|—|to)\s*(\d{1,2}))?\s*$/i.exec(line);
      if (!m) return;
      var l = m[1] === '*' ? 0 : m[1].length;
      if ((m[1] === '*' || pin.indexOf(m[1]) === 0) && l > len) {
        var a = parseInt(m[2], 10), b = m[3] ? parseInt(m[3], 10) : a;
        best = { min: Math.min(a, b), max: Math.max(a, b) };
        len = l;
      }
    });
    return best;
  }
  function addDays(n) {
    var d = new Date();
    while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0) n--; }
    return d;
  }
  function fmt(d, opts) {
    try { return d.toLocaleDateString('en-IN', opts); } catch (e) { return d.toDateString(); }
  }
  function cached() { try { return JSON.parse(localStorage.getItem(PLACES) || '{}') || {}; } catch (e) { return {}; } }
  function lookup(pin) {
    var c = cached();
    if (c[pin] !== undefined) return Promise.resolve(c[pin]);
    if (!window.fetch) return Promise.resolve(null);
    var ctl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, 3500);
    return fetch('https://api.postalpincode.in/pincode/' + pin, ctl ? { signal: ctl.signal } : {})
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        clearTimeout(t);
        var r = j && j[0];
        if (!r) return null;
        var place = false;
        if (r.Status === 'Success' && r.PostOffice && r.PostOffice.length) {
          var po = r.PostOffice[0];
          place = { town: po.District || po.Name || '', state: po.State || '' };
        }
        c = cached(); c[pin] = place;
        try { localStorage.setItem(PLACES, JSON.stringify(c)); } catch (e) {}
        return place;
      })
      .catch(function () { clearTimeout(t); return null; });
  }

  function initPin(box) {
    if (box.__rxPin) return;
    box.__rxPin = true;
    var input = box.querySelector('[data-pin-input]');
    var go = box.querySelector('[data-pin-go]');
    var out = box.querySelector('[data-pin-out]');
    var note = box.querySelector('[data-pin-note]');
    if (!input || !out) return;
    var mark = {
      town: box.querySelector('[data-pin-mark-town]'),
      pin: box.querySelector('[data-pin-mark-pin]'),
      date: box.querySelector('[data-pin-mark-date]')
    };
    var asked = 0;

    function strike(pin, town, quiet) {
      if (mark.town) mark.town.textContent = (town || 'Rettro Dak').slice(0, 16);
      if (mark.pin) mark.pin.textContent = pin;
      if (mark.date) mark.date.textContent = fmt(new Date(), { day: '2-digit', month: 'short', year: '2-digit' }).toUpperCase();
      box.classList.remove('is-marked');
      box.classList.toggle('is-quiet', !!quiet || reduce);
      if (!quiet && !reduce) void box.offsetWidth;
      box.classList.add('is-marked');
    }
    function answer(pin, place, quiet) {
      var html = '';
      var where = place && place.town ? esc(place.town) + (place.state && place.state !== place.town ? ', ' + esc(place.state) : '') + ' ' + pin : pin;
      if (listed(pin, box.getAttribute('data-blocked'))) {
        html = '<p class="rx-pin__no">We don\u2019t deliver to ' + pin + ' yet.</p>' +
               '<p class="rx-pin__soft">Write to us and we\u2019ll let you know when we do.</p>';
        box.classList.remove('is-marked');
        out.innerHTML = html;
        if (note) note.hidden = true;
        return;
      }
      var days = daysFor(pin, box.getAttribute('data-rules')) || { min: 4, max: 7 };
      var span = days.min === days.max ? days.max + (days.max === 1 ? ' day' : ' days') : days.min + '\u2013' + days.max + ' days';
      var by = fmt(addDays(days.max), { weekday: 'short', day: 'numeric', month: 'short' });
      html += '<p class="rx-pin__place">Delivers to ' + where + '</p>';
      html += '<p class="rx-pin__when">In <strong>' + span + '</strong>, by <strong>' + esc(by) + '</strong></p>';
      var mode = box.getAttribute('data-cod') || 'hide';
      if (mode !== 'hide') {
        var inList = listed(pin, box.getAttribute('data-cod-list'));
        var cod = mode === 'all' || (mode === 'except' && !inList) || (mode === 'only' && inList);
        html += cod
          ? '<p class="rx-pin__cod is-yes">Cash on delivery: available</p>'
          : '<p class="rx-pin__cod is-no">Cash on delivery: not here. Pay online by UPI or card</p>';
      }
      if (place === false) html += '<p class="rx-pin__soft">India Post doesn\u2019t list this pincode: please check the number.</p>';
      out.innerHTML = html;
      if (note) note.hidden = false;
      strike(pin, place && place.town, quiet);
    }
    function check(quiet) {
      var pin = input.value.replace(/\D/g, '').slice(0, 6);
      input.value = pin;
      if (!/^[1-9]\d{5}$/.test(pin)) {
        out.innerHTML = '<p class="rx-pin__no">That doesn\u2019t look like a pincode: six digits, please.</p>';
        box.classList.remove('is-marked');
        if (note) note.hidden = true;
        input.focus();
        return;
      }
      try { localStorage.setItem(KEY, pin); } catch (e) {}
      var n = ++asked;
      if (box.getAttribute('data-lookup') !== 'true') { answer(pin, null, quiet); return; }
      out.innerHTML = '<p class="rx-pin__hint">Asking the post office\u2026</p>';
      lookup(pin).then(function (place) { if (n === asked) answer(pin, place, quiet); });
    }

    input.addEventListener('input', function () {
      var v = input.value.replace(/\D/g, '').slice(0, 6);
      if (v !== input.value) input.value = v;
      if (v.length === 6) check(false);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); check(false); }
    });
    if (go) go.addEventListener('click', function () { check(false); });

    var saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) {}
    if (saved && /^[1-9]\d{5}$/.test(saved)) { input.value = saved; check(true); }
  }

  function init(scope) { (scope || document).querySelectorAll('[data-pin]').forEach(initPin); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); });
  else init();
  document.addEventListener('shopify:section:load', function (e) { init(e.target); });
})();

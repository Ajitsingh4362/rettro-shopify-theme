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
    var mainImg = root.querySelector('.r-gallery__img');
    var thumbs = root.querySelectorAll('.r-gallery__thumb');
    function showMedia(id) {
      thumbs.forEach(function (t) {
        var match = String(t.dataset.mediaId) === String(id);
        t.classList.toggle('is-active', match);
        if (match && mainImg) {
          mainImg.src = t.dataset.src;
          mainImg.srcset = t.dataset.srcset;
        }
      });
    }
    thumbs.forEach(function (t) { t.addEventListener('click', function () { showMedia(t.dataset.mediaId); }); });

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
  var LOOPS = '.gz-tp__window, .gz-sci__pillar, .gz-sci__garland, .gz-sci__sprig, svg.gz-flora, .gz-sci__outs--draw, .gz-wire .gz-report__fig--art, svg.gz-wheat, .rx-ad__pack, [data-gen]';
  var io = null;
  function seen(el, on) {
    if (el.__rxSmil) { if (on) el.unpauseAnimations(); else el.pauseAnimations(); }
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
      watch(svg);
    });
    s.querySelectorAll(LOOPS).forEach(watch);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); });
  else init();
  document.addEventListener('shopify:section:load', function (e) { init(e.target); });
})();

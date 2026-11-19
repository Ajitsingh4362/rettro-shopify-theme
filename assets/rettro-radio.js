/* Rettro radio tuner: needle follows the station under the pointer, knobs turn, optional static. */
(function () {
  'use strict';
  var radio = document.querySelector('[data-radio]');
  if (!radio) return;
  radio.classList.add('is-js');

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var items = Array.prototype.slice.call(radio.querySelectorAll('.rx-nav__item'));
  var nav = radio.querySelector('.rx-nav');
  var band = radio.querySelector('.rx-dial__band');
  var n = items.length || 1;
  var homeT = parseFloat(radio.getAttribute('data-rest')) || 0.5032;
  var homeG = parseFloat(radio.style.getPropertyValue('--g')) || 0.5;
  var homeIndex = -1;
  items.forEach(function (li, i) { if (li.classList.contains('is-tuned')) homeIndex = i; });
  var current = homeIndex;
  var tuningTimer;

  function mark(i) {
    items.forEach(function (li, j) { li.classList.toggle('is-tuned', j === i); });
  }
  /* Needle position (0-1 across the slot) for the centre of station i */
  function stationT(i) {
    var li = items[i];
    if (!band || !li) return (i + 0.5) / n;
    var b = band.getBoundingClientRect(), r = li.getBoundingClientRect();
    if (!b.width) return (i + 0.5) / n;
    return Math.min(1, Math.max(0, (r.left + r.width / 2 - b.left) / b.width));
  }
  function setT(t, i, flicker, g) {
    radio.style.setProperty('--t', t.toFixed(4));
    radio.style.setProperty('--g', (g === undefined ? (i + 0.5) / n : g).toFixed(4));
    radio.classList.toggle('no-station', i < 0);
    mark(i);
    if (flicker && !reduce) {
      radio.classList.remove('is-tuning'); void radio.offsetWidth; radio.classList.add('is-tuning');
      clearTimeout(tuningTimer);
      tuningTimer = setTimeout(function () { radio.classList.remove('is-tuning'); }, 520);
    }
  }
  function tuneTo(i) {
    if (i === current) return;
    current = i;
    setT(stationT(i), i, true);
    crackle();
  }
  function settle() {
    if (current === homeIndex) return;
    current = homeIndex;
    setT(homeT, homeIndex, false, homeG);
  }

  items.forEach(function (li, i) {
    li.addEventListener('mouseenter', function () { tuneTo(i); });
    li.addEventListener('focusin', function () { tuneTo(i); });
  });
  if (nav) {
    nav.addEventListener('mouseleave', function () { if (!nav.contains(document.activeElement)) settle(); });
    nav.addEventListener('focusout', function (e) { if (!nav.contains(e.relatedTarget)) settle(); });
  }

  /* One sweep across the band on the first page of a visit */
  try {
    if (!reduce && !sessionStorage.getItem('rettro-dial-swept')) {
      sessionStorage.setItem('rettro-dial-swept', '1');
      radio.classList.add('is-sweep');
      radio.style.setProperty('--t', '0.01');
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          setT(homeT, homeIndex, false, homeG);
          setTimeout(function () { radio.classList.remove('is-sweep'); }, 1500);
        });
      });
    }
  } catch (err) { /* storage blocked: skip the sweep */ }

  /* ---------- Static sound (left knob) ---------- */
  var KEY = 'rettro-radio-sound';
  var soundOn = radio.getAttribute('data-sound-default') === 'true';
  try { var saved = localStorage.getItem(KEY); if (saved !== null) soundOn = saved === '1'; } catch (err) {}
  var ctx = null;

  function audio() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function crackle() {
    if (!soundOn || reduce) return;
    var c = audio();
    if (!c || c.state !== 'running') return;
    var t = c.currentTime, dur = 0.3;
    var buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.03 ? 1 : 0.32);
    var src = c.createBufferSource(); src.buffer = buf;
    var band = c.createBiquadFilter(); band.type = 'bandpass'; band.Q.value = 1.3;
    band.frequency.setValueAtTime(650, t); band.frequency.exponentialRampToValueAtTime(2500, t + dur);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var osc = c.createOscillator(); osc.type = 'sine';
    osc.frequency.setValueAtTime(1700, t); osc.frequency.exponentialRampToValueAtTime(480, t + dur);
    var og = c.createGain();
    og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(0.01, t + 0.05); og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(band); band.connect(g); g.connect(c.destination);
    osc.connect(og); og.connect(c.destination);
    src.start(t); src.stop(t + dur); osc.start(t); osc.stop(t + dur);
  }

  var vol = radio.querySelector('[data-radio-sound]');
  function syncVol() {
    radio.classList.toggle('is-sound-on', soundOn);
    if (!vol) return;
    vol.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    vol.title = soundOn ? 'Tuning sound: on' : 'Tuning sound: off';
  }
  syncVol();
  if (vol) {
    vol.addEventListener('click', function () {
      soundOn = !soundOn;
      try { localStorage.setItem(KEY, soundOn ? '1' : '0'); } catch (err) {}
      syncVol();
      if (soundOn) { audio(); setTimeout(crackle, 30); }
    });
  }
  /* Browsers only allow audio after a gesture: wake the context on the first one */
  function wake() { if (soundOn) audio(); window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); }
  window.addEventListener('pointerdown', wake);
  window.addEventListener('keydown', wake);
})();

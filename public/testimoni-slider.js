/* Slider testimoni: kartu aktif otomatis melebar agar teks terbaca jelas, jalan otomatis tiap 3,8 detik,
   berhenti saat disorot, tombol jeda/kiri/kanan/titik, serta geser mouse/keyboard. */
(function () {
  'use strict';
  var row = document.getElementById('render-testimonials');
  if (!row) return;
  var desktop = window.matchMedia('(min-width: 961px)');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var INTERVAL = typeof window.TESTI_SLIDER_MS === 'number' ? window.TESTI_SLIDER_MS : 3800;
  var autoplayOn = INTERVAL > 0 && !reduced;

  var controls, prevBtn, nextBtn, playBtn, dotsBox;
  var activeCardIdx = 0, activeDotIdx = 0, raf = 0, timer = 0, dir = 1;
  var userPaused = false, hovering = false, dragging = false;

  var CHEV_L = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
  var CHEV_R = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>';
  var ICON_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  var ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>';

  row.setAttribute('tabindex', '0');
  row.setAttribute('role', 'region');
  row.setAttribute('aria-roledescription', 'carousel');
  row.setAttribute('aria-label', 'Testimoni keluarga');
  row.setAttribute('aria-live', 'off');

  controls = document.createElement('div');
  controls.className = 'testi-controls';
  controls.hidden = true;
  controls.innerHTML = '<button type="button" class="testi-btn" data-dir="-1" aria-label="Testimoni sebelumnya">' + CHEV_L + '</button>' +
    '<div class="testi-dots" role="tablist" aria-label="Posisi testimoni"></div>' +
    '<button type="button" class="testi-btn" data-dir="1" aria-label="Testimoni berikutnya">' + CHEV_R + '</button>' +
    (autoplayOn ? '<button type="button" class="testi-btn testi-play" data-play="1" aria-label="Jeda geser otomatis">' + ICON_PAUSE + '</button>' : '');
  row.parentNode.insertBefore(controls, row.nextSibling);
  prevBtn = controls.querySelector('[data-dir="-1"]');
  nextBtn = controls.querySelector('[data-dir="1"]');
  playBtn = controls.querySelector('[data-play]');
  dotsBox = controls.querySelector('.testi-dots');

  function cards() { return Array.prototype.slice.call(row.querySelectorAll('.testi-card')); }
  function maxScroll() { return Math.max(0, row.scrollWidth - row.clientWidth); }

  function applyWideCard(idx) {
    var list = cards();
    if (!list.length) return;
    activeCardIdx = Math.max(0, Math.min(list.length - 1, idx));
    list.forEach(function (card, i) {
      card.classList.toggle('is-active-wide', i === activeCardIdx);
    });
  }

  function centerCardInRow(card) {
    if (!card) return;
    var target = card.offsetLeft - Math.max(0, (row.clientWidth - card.offsetWidth) / 2);
    row.scrollTo({ left: Math.max(0, Math.min(maxScroll(), target)), behavior: 'smooth' });
  }

  function build() {
    var list = cards();
    var n = list.length;
    if (!desktop.matches) {
      controls.hidden = true;
      row.classList.remove('is-short');
      list.forEach(function (c) { c.classList.remove('is-active-wide'); });
      stopTimer();
      return;
    }

    var short = n <= 1;
    row.classList.toggle('is-short', short);
    controls.hidden = n < 2;

    if (activeCardIdx >= n) activeCardIdx = 0;
    applyWideCard(activeCardIdx);

    dotsBox.innerHTML = '';
    for (var i = 0; i < n; i++) {
      var d = document.createElement('button');
      d.type = 'button';
      d.className = 'testi-dot';
      d.setAttribute('role', 'tab');
      d.setAttribute('aria-label', 'Testimoni ' + (i + 1) + ' dari ' + n);
      d.dataset.pos = String(i);
      dotsBox.appendChild(d);
    }

    updateControls();
    schedule();
  }

  function updateControls() {
    raf = 0;
    var list = cards();
    var n = list.length;
    if (n < 2) return;

    activeDotIdx = activeCardIdx;
    Array.prototype.forEach.call(dotsBox.children, function (d, i) {
      var on = i === activeDotIdx;
      d.classList.toggle('is-active', on);
      d.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    prevBtn.disabled = activeCardIdx <= 0 && row.scrollLeft <= 2;
    nextBtn.disabled = activeCardIdx >= n - 1 && row.scrollLeft >= maxScroll() - 2;
  }

  function goToCard(idx) {
    var list = cards();
    if (!list.length) return;
    var clamped = Math.max(0, Math.min(list.length - 1, idx));
    applyWideCard(clamped);
    setTimeout(function () {
      centerCardInRow(cards()[clamped]);
      updateControls();
    }, 60);
  }

  function canRun() {
    return autoplayOn && desktop.matches && cards().length > 1 && !userPaused && !hovering && !dragging && !document.hidden;
  }

  function stopTimer() { clearTimeout(timer); timer = 0; }

  function schedule(delay) {
    stopTimer();
    if (!autoplayOn || cards().length < 2) return;
    timer = setTimeout(tick, delay == null ? INTERVAL : delay);
  }

  function tick() {
    if (!canRun()) return schedule(600);
    var n = cards().length;
    if (activeCardIdx >= n - 1) dir = -1;
    else if (activeCardIdx <= 0) dir = 1;
    goToCard(activeCardIdx + dir);
    schedule();
  }

  function setPaused(p) {
    userPaused = p;
    if (!playBtn) return;
    playBtn.innerHTML = p ? ICON_PLAY : ICON_PAUSE;
    playBtn.setAttribute('aria-label', p ? 'Jalankan geser otomatis' : 'Jeda geser otomatis');
    row.setAttribute('aria-live', p ? 'polite' : 'off');
    if (!p) schedule();
  }

  controls.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.play) return setPaused(!userPaused);
    if (b.dataset.pos !== undefined) goToCard(parseInt(b.dataset.pos, 10));
    else if (b.dataset.dir) goToCard(activeCardIdx + parseInt(b.dataset.dir, 10));
    schedule();
  });

  row.addEventListener('click', function (e) {
    if (!desktop.matches) return;
    var card = e.target.closest('.testi-card');
    if (!card) return;
    var idx = cards().indexOf(card);
    if (idx !== -1) {
      goToCard(idx);
      schedule();
    }
  });

  function hoverOn() { hovering = true; }
  function hoverOff() { hovering = false; schedule(1200); }
  [row, controls].forEach(function (el) {
    el.addEventListener('mouseenter', hoverOn);
    el.addEventListener('mouseleave', hoverOff);
    el.addEventListener('focusin', hoverOn);
    el.addEventListener('focusout', function (e) { if (!el.contains(e.relatedTarget)) hoverOff(); });
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) schedule(); });

  row.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(updateControls); }, { passive: true });

  row.addEventListener('keydown', function (e) {
    if (!desktop.matches || cards().length < 2) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); goToCard(activeCardIdx + 1); schedule(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); goToCard(activeCardIdx - 1); schedule(); }
  });

  var drag = null;
  row.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !desktop.matches || cards().length < 2) return;
    drag = { x: e.clientX, left: row.scrollLeft, moved: false, id: e.pointerId };
  });
  row.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 6) return;
    if (!drag.moved) { drag.moved = true; dragging = true; row.classList.add('is-dragging'); try { row.setPointerCapture(e.pointerId); } catch (x) {} }
    row.scrollLeft = drag.left - dx;
  });
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    var moved = drag.moved; drag = null; dragging = false;
    row.classList.remove('is-dragging');
    if (moved) {
      row.addEventListener('click', function stop(ev) { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true });
      schedule();
    }
  }
  row.addEventListener('pointerup', endDrag);
  row.addEventListener('pointercancel', endDrag);

  new MutationObserver(function () { row.scrollLeft = 0; activeCardIdx = 0; dir = 1; build(); }).observe(row, { childList: true });
  var rt = 0;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(build, 150); });
  if (desktop.addEventListener) desktop.addEventListener('change', build);
  window.addEventListener('load', build);
  build();
})();

/* Slider testimoni: geser mulus 1 kartu demi 1 kartu dari kiri ke kanan (dan balik di ujung),
   berhenti saat disorot / tombol jeda, menjaga kartu yang disorot agar tidak terpotong di kanan. */
(function () {
  'use strict';
  var row = document.getElementById('render-testimonials');
  if (!row) return;

  var desktop = window.matchMedia('(min-width: 961px)');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var INTERVAL = typeof window.TESTI_SLIDER_MS === 'number' ? window.TESTI_SLIDER_MS : 3800;
  var autoplayOn = INTERVAL > 0 && !reduced;

  var controls, prevBtn, nextBtn, playBtn, dotsBox;
  var positions = 0, per = 5, active = -1, raf = 0, settle = 0, timer = 0, dir = 1;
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
  controls.innerHTML =
    '<button type="button" class="testi-btn" data-dir="-1" aria-label="Testimoni sebelumnya">' + CHEV_L + '</button>' +
    '<div class="testi-dots" role="tablist" aria-label="Posisi testimoni"></div>' +
    '<button type="button" class="testi-btn" data-dir="1" aria-label="Testimoni berikutnya">' + CHEV_R + '</button>' +
    (autoplayOn ? '<button type="button" class="testi-btn testi-play" data-play="1" aria-label="Jeda geser otomatis">' + ICON_PAUSE + '</button>' : '');
  row.parentNode.insertBefore(controls, row.nextSibling);

  prevBtn = controls.querySelector('[data-dir="-1"]');
  nextBtn = controls.querySelector('[data-dir="1"]');
  playBtn = controls.querySelector('[data-play]');
  dotsBox = controls.querySelector('.testi-dots');

  function cards() { return row.querySelectorAll('.testi-card'); }
  function gap() {
    var cs = getComputedStyle(row);
    return parseFloat(cs.columnGap || cs.gap) || 18.4;
  }
  function step() {
    var c = cards()[0];
    if (!c) return 0;
    var w = c.getBoundingClientRect().width || c.offsetWidth;
    return w > 0 ? w + gap() : 0;
  }
  function maxScroll() {
    return Math.max(0, row.scrollWidth - row.clientWidth);
  }
  function posLeft(i) {
    if (positions <= 1) return 0;
    if (i >= positions - 1) return maxScroll();
    var s = step();
    return s > 0 ? Math.min(maxScroll(), Math.round(i * s)) : 0;
  }

  function ensureHoveredCardVisible(card) {
    if (!card || !desktop.matches || dragging) return;
    setTimeout(function () {
      var rowRect = row.getBoundingClientRect();
      var cardRect = card.getBoundingClientRect();
      var safeRight = rowRect.right - 76;
      var safeLeft = rowRect.left + 76;

      if (cardRect.right > safeRight) {
        row.scrollTo({
          left: Math.min(maxScroll(), row.scrollLeft + (cardRect.right - safeRight) + 12),
          behavior: reduced ? 'auto' : 'smooth'
        });
      } else if (cardRect.left < safeLeft) {
        row.scrollTo({
          left: Math.max(0, row.scrollLeft - (safeLeft - cardRect.left) - 12),
          behavior: reduced ? 'auto' : 'smooth'
        });
      }
    }, 120);
  }

  function build() {
    var n = cards().length;
    if (!desktop.matches || n === 0) {
      controls.hidden = true;
      row.classList.remove('is-short');
      positions = 0;
      active = -1;
      stopTimer();
      return;
    }

    per = parseInt(getComputedStyle(row).getPropertyValue('--testi-per'), 10) || 5;
    var short = n <= per;
    row.classList.toggle('is-short', short);
    positions = short ? 0 : (n - per + 1);
    controls.hidden = positions < 2;

    dotsBox.innerHTML = '';
    for (var i = 0; i < positions; i++) {
      var d = document.createElement('button');
      d.type = 'button';
      d.className = 'testi-dot';
      d.setAttribute('role', 'tab');
      d.setAttribute('aria-label', 'Posisi ' + (i + 1) + ' dari ' + positions);
      d.dataset.pos = String(i);
      dotsBox.appendChild(d);
    }

    active = -1;
    update();
    clearTimeout(settle);
    settle = setTimeout(function () {
      active = -1;
      update();
    }, 300);
    schedule();
  }

  function currentIndex() {
    if (positions < 2) return 0;
    var maxS = maxScroll();
    if (maxS <= 2) return 0;
    if (row.scrollLeft >= maxS - 4) return positions - 1;
    var s = step() || 1;
    return Math.min(positions - 1, Math.max(0, Math.round(row.scrollLeft / s)));
  }

  function update() {
    raf = 0;
    if (positions < 2) return;
    var p = currentIndex();
    if (p !== active) {
      active = p;
      Array.prototype.forEach.call(dotsBox.children, function (d, i) {
        var on = i === p;
        d.classList.toggle('is-active', on);
        d.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    prevBtn.disabled = row.scrollLeft <= 2;
    nextBtn.disabled = row.scrollLeft >= maxScroll() - 2;
  }

  function go(i) {
    if (positions < 2) return;
    var targetIdx = Math.max(0, Math.min(positions - 1, i));
    row.scrollTo({
      left: posLeft(targetIdx),
      behavior: reduced ? 'auto' : 'smooth'
    });
  }

  function canRun() {
    return autoplayOn && desktop.matches && positions > 1 && !userPaused && !hovering && !dragging && !document.hidden;
  }

  function stopTimer() {
    clearTimeout(timer);
    timer = 0;
  }

  function schedule(delay) {
    stopTimer();
    if (!autoplayOn || !desktop.matches || positions < 2 || userPaused) return;
    timer = setTimeout(tick, delay == null ? INTERVAL : delay);
  }

  function tick() {
    if (!canRun()) {
      schedule(600);
      return;
    }
    var i = currentIndex();
    if (i >= positions - 1) dir = -1;
    else if (i <= 0) dir = 1;
    go(i + dir);
    schedule();
  }

  function setPaused(p) {
    userPaused = p;
    if (!playBtn) return;
    playBtn.innerHTML = p ? ICON_PLAY : ICON_PAUSE;
    playBtn.setAttribute('aria-label', p ? 'Jalankan geser otomatis' : 'Jeda geser otomatis');
    row.setAttribute('aria-live', p ? 'polite' : 'off');
    if (!p) schedule();
    else stopTimer();
  }

  controls.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.play) return setPaused(!userPaused);
    if (b.dataset.pos !== undefined) go(parseInt(b.dataset.pos, 10));
    else if (b.dataset.dir) go(currentIndex() + parseInt(b.dataset.dir, 10));
    schedule();
  });

  function hoverOn() { hovering = true; }
  function hoverOff() { hovering = false; schedule(900); }

  row.addEventListener('mouseover', function (e) {
    var card = e.target.closest('.testi-card');
    if (card) ensureHoveredCardVisible(card);
  });

  [row, controls].forEach(function (el) {
    el.addEventListener('mouseenter', hoverOn);
    el.addEventListener('mouseleave', hoverOff);
    el.addEventListener('focusin', hoverOn);
    el.addEventListener('focusout', function (e) {
      if (!el.contains(e.relatedTarget)) hoverOff();
    });
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopTimer();
    else schedule();
  });

  row.addEventListener('scroll', function () {
    if (!raf) raf = requestAnimationFrame(update);
  }, { passive: true });

  row.addEventListener('keydown', function (e) {
    if (!desktop.matches || positions < 2) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(currentIndex() + 1);
      schedule();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(currentIndex() - 1);
      schedule();
    }
  });

  var drag = null;
  row.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !desktop.matches || positions < 2) return;
    drag = { x: e.clientX, left: row.scrollLeft, moved: false, id: e.pointerId };
  });

  row.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      dragging = true;
      row.classList.add('is-dragging');
      try { row.setPointerCapture(e.pointerId); } catch (x) {}
    }
    row.scrollLeft = drag.left - dx;
  });

  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    var moved = drag.moved;
    drag = null;
    dragging = false;
    row.classList.remove('is-dragging');
    if (moved) {
      var s = step() || 1;
      row.scrollTo({
        left: Math.min(maxScroll(), Math.round(row.scrollLeft / s) * s),
        behavior: reduced ? 'auto' : 'smooth'
      });
      row.addEventListener('click', function stop(ev) {
        ev.stopPropagation();
        ev.preventDefault();
      }, { capture: true, once: true });
      schedule();
    }
  }

  row.addEventListener('pointerup', endDrag);
  row.addEventListener('pointercancel', endDrag);

  new MutationObserver(function () {
    row.scrollLeft = 0;
    dir = 1;
    build();
  }).observe(row, { childList: true });

  var rt = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(build, 150);
  });
  if (desktop.addEventListener) desktop.addEventListener('change', build);
  window.addEventListener('load', build);
  build();
})();

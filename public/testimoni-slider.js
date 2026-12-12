/* Slider testimoni infinite loop + animasi fade-in (kompatibel Chrome, Edge, Firefox, Safari). */
(function () {
  'use strict';

  /* 1. Animasi fade-in bertahap saat setiap bagian halaman masuk ke layar */
  function revealVisibleElements() {
    var nodes = document.querySelectorAll('.dina-reveal:not(.is-visible)');
    var vh = window.innerHeight || document.documentElement.clientHeight || 800;
    nodes.forEach(function (el) {
      var rect = el.getBoundingClientRect();
      if (rect.top < vh - 20) {
        el.classList.add('is-visible');
      }
    });
  }

  function initPageFadeIn() {
    var targets = document.querySelectorAll('header, main > section, section, footer');
    if (!targets.length) return;

    var io = ('IntersectionObserver' in window)
      ? new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              io.unobserve(entry.target);
            }
          });
        }, { threshold: 0.05, rootMargin: '0px 0px -10px 0px' })
      : null;

    targets.forEach(function (el, idx) {
      if (el.closest('[role="dialog"]') || el.hidden || el.classList.contains('dina-reveal')) return;
      el.classList.add('dina-reveal');
      if (idx < 2 || !io) {
        requestAnimationFrame(function () {
          el.classList.add('is-visible');
        });
      } else {
        io.observe(el);
      }
    });

    revealVisibleElements();
    setTimeout(revealVisibleElements, 400);
    setTimeout(revealVisibleElements, 1200);
  }

  window.addEventListener('scroll', revealVisibleElements, { passive: true });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPageFadeIn);
  } else {
    initPageFadeIn();
  }

  /* 2. Slider testimoni infinite loop dengan sub-pixel accumulator untuk Chrome & Edge */
  var row = document.getElementById('render-testimonials');
  if (!row) return;

  var desktop = window.matchMedia('(min-width: 961px)');
  var SPEED_PX_PER_SEC = typeof window.TESTI_LOOP_SPEED === 'number' ? window.TESTI_LOOP_SPEED : 30;

  var controls, prevBtn, nextBtn, playBtn;
  var rafId = 0, lastTs = 0, loopWidth = 0, baseCount = 0, renderTimer = 0;
  var scrollAcc = 0;
  var userPaused = false, hovering = false, dragging = false, rebuilding = false;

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
    '<button type="button" class="testi-btn" data-dir="-1" aria-label="Geser ke kiri">' + CHEV_L + '</button>' +
    '<button type="button" class="testi-btn" data-dir="1" aria-label="Geser ke kanan">' + CHEV_R + '</button>' +
    '<button type="button" class="testi-btn testi-play" data-play="1" aria-label="Jeda geser otomatis">' + ICON_PAUSE + '</button>';
  row.parentNode.insertBefore(controls, row.nextSibling);

  prevBtn = controls.querySelector('[data-dir="-1"]');
  nextBtn = controls.querySelector('[data-dir="1"]');
  playBtn = controls.querySelector('[data-play]');

  var observer = new MutationObserver(function () {
    if (rebuilding) return;
    clearTimeout(renderTimer);
    renderTimer = setTimeout(function () {
      scrollAcc = 0;
      row.scrollLeft = 0;
      setupLoop();
      initPageFadeIn();
    }, 120);
  });

  function observeRow() {
    observer.observe(row, { childList: true });
  }

  function realCards() {
    return Array.prototype.slice.call(row.querySelectorAll('.testi-card:not([data-testi-clone="1"])'));
  }

  function clearClones() {
    var clones = row.querySelectorAll('[data-testi-clone="1"]');
    Array.prototype.forEach.call(clones, function (c) { c.remove(); });
  }

  function gapPx() {
    var cs = getComputedStyle(row);
    return parseFloat(cs.columnGap || cs.gap) || 18.4;
  }

  function measureLoopWidth() {
    var list = realCards();
    if (!list.length) return 0;
    var g = gapPx();
    var sum = 0;
    for (var i = 0; i < list.length; i++) {
      var w = list[i].getBoundingClientRect().width || list[i].offsetWidth;
      sum += w + g;
    }
    return sum;
  }

  function applyScrollPos(val) {
    scrollAcc = val;
    if (loopWidth > 0) {
      while (scrollAcc >= loopWidth) scrollAcc -= loopWidth;
      while (scrollAcc < 0) scrollAcc += loopWidth;
    }
    row.scrollLeft = Math.round(scrollAcc);
  }

  function ensureHoveredCardVisible(card) {
    if (!card || !desktop.matches || dragging) return;
    setTimeout(function () {
      var rowRect = row.getBoundingClientRect();
      var cardRect = card.getBoundingClientRect();
      var safeRight = rowRect.right - 76;
      var safeLeft = rowRect.left + 76;

      if (cardRect.right > safeRight) {
        applyScrollPos(scrollAcc + (cardRect.right - safeRight) + 12);
      } else if (cardRect.left < safeLeft) {
        applyScrollPos(scrollAcc - (safeLeft - cardRect.left) - 12);
      }
    }, 120);
  }

  function setupLoop() {
    if (rebuilding) return;
    rebuilding = true;
    observer.disconnect();
    clearClones();

    var list = realCards();
    baseCount = list.length;

    if (!desktop.matches || baseCount < 2) {
      controls.hidden = true;
      row.classList.toggle('is-short', baseCount <= 1);
      loopWidth = 0;
      scrollAcc = 0;
      rebuilding = false;
      observeRow();
      return;
    }

    row.classList.remove('is-short');
    controls.hidden = false;

    var frag = document.createDocumentFragment();
    for (var i = 0; i < baseCount; i++) {
      var clone = list[i].cloneNode(true);
      clone.setAttribute('data-testi-clone', '1');
      clone.setAttribute('aria-hidden', 'true');
      frag.appendChild(clone);
    }
    row.appendChild(frag);

    loopWidth = measureLoopWidth();
    applyScrollPos(row.scrollLeft);

    rebuilding = false;
    observeRow();
  }

  function canStream() {
    return SPEED_PX_PER_SEC > 0 && desktop.matches && loopWidth > 0 && !userPaused && !hovering && !dragging && !document.hidden;
  }

  function stepFrame(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (loopWidth <= 0 && desktop.matches && realCards().length >= 2 && !rebuilding) {
      setupLoop();
    }

    if (canStream() && !rebuilding) {
      applyScrollPos(scrollAcc + SPEED_PX_PER_SEC * dt);
    }

    rafId = requestAnimationFrame(stepFrame);
  }

  function startStream() {
    if (rafId) return;
    lastTs = 0;
    rafId = requestAnimationFrame(stepFrame);
  }

  function setPaused(p) {
    userPaused = p;
    if (!playBtn) return;
    playBtn.innerHTML = p ? ICON_PLAY : ICON_PAUSE;
    playBtn.setAttribute('aria-label', p ? 'Jalankan geser otomatis' : 'Jeda geser otomatis');
    row.setAttribute('aria-live', p ? 'polite' : 'off');
    if (!p) lastTs = 0;
  }

  controls.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.play) return setPaused(!userPaused);
    if (b.dataset.dir) {
      var dir = parseInt(b.dataset.dir, 10) || 1;
      var first = realCards()[0];
      var cardStep = first ? ((first.getBoundingClientRect().width || first.offsetWidth) + gapPx()) : 260;
      applyScrollPos(scrollAcc + dir * cardStep);
    }
  });

  row.addEventListener('mouseover', function (e) {
    var card = e.target.closest('.testi-card');
    if (card) ensureHoveredCardVisible(card);
  });

  [row, controls].forEach(function (el) {
    el.addEventListener('mouseenter', function () { hovering = true; });
    el.addEventListener('mouseleave', function () { hovering = false; lastTs = 0; });
    el.addEventListener('focusin', function () { hovering = true; });
    el.addEventListener('focusout', function (e) {
      if (!el.contains(e.relatedTarget)) { hovering = false; lastTs = 0; }
    });
  });

  document.addEventListener('visibilitychange', function () {
    lastTs = 0;
  });

  row.addEventListener('keydown', function (e) {
    if (!desktop.matches || loopWidth <= 0) return;
    var first = realCards()[0];
    var cardStep = first ? ((first.getBoundingClientRect().width || first.offsetWidth) + gapPx()) : 260;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      applyScrollPos(scrollAcc + cardStep);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      applyScrollPos(scrollAcc - cardStep);
    }
  });

  var drag = null;
  row.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !desktop.matches || loopWidth <= 0) return;
    drag = { x: e.clientX, left: scrollAcc, moved: false, id: e.pointerId };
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
    applyScrollPos(drag.left - dx);
  });

  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    var moved = drag.moved;
    drag = null;
    dragging = false;
    lastTs = 0;
    row.classList.remove('is-dragging');
    if (moved) {
      row.addEventListener('click', function stop(ev) {
        ev.stopPropagation();
        ev.preventDefault();
      }, { capture: true, once: true });
    }
  }

  row.addEventListener('pointerup', endDrag);
  row.addEventListener('pointercancel', endDrag);

  var rt = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () {
      setupLoop();
    }, 150);
  });

  if (desktop.addEventListener) {
    desktop.addEventListener('change', function () {
      scrollAcc = 0;
      row.scrollLeft = 0;
      setupLoop();
    });
  }

  window.addEventListener('load', function () {
    setupLoop();
    startStream();
    initPageFadeIn();
  });

  setupLoop();
  startStream();
  observeRow();
})();

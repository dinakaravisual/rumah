/* Slider testimoni infinite loop halus (Desktop) + interaksi tap/keyboard ringan (HP).
   Kompatibel Chrome, Edge, Firefox, Safari (macOS & iOS), Samsung Internet, Android. */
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

    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var io = (!reduced && 'IntersectionObserver' in window)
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
      if (el.closest('#admin-modal, .modal-backdrop, [role="dialog"]') || el.hidden || el.classList.contains('dina-reveal')) return;
      el.classList.add('dina-reveal');
      if (reduced || idx < 2 || !io) {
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

  /* 2. Slider testimoni desktop + interaksi fixed-kotak -> expand di HP */
  var row = document.getElementById('render-testimonials');
  if (!row) return;

  var desktop = window.matchMedia('(min-width: 961px)');
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var SPEED_PX_PER_SEC = typeof window.TESTI_LOOP_SPEED === 'number' ? window.TESTI_LOOP_SPEED : 28;

  var controls, playBtn;
  var rafId = 0, glideId = 0, lastTs = 0, loopWidth = 0, baseCardStep = 260, baseCount = 0, renderTimer = 0;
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

  playBtn = controls.querySelector('[data-play]');

  var observer = new MutationObserver(function () {
    if (rebuilding) return;
    clearTimeout(renderTimer);
    renderTimer = setTimeout(function () {
      scrollAcc = 0;
      row.scrollLeft = 0;
      setupLoop();
      initPageFadeIn();
    }, 100);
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

  function measureBaseMetrics() {
    var list = realCards();
    if (!list.length) return { total: 0, step: 260 };
    var g = gapPx();
    var widths = list.map(function (el) { return el.getBoundingClientRect().width || el.offsetWidth; });
    widths.sort(function (a, b) { return a - b; });
    // Gunakan lebar kartu normal (median/terkecil) agar hover sementara tidak merusak perhitungan loopWidth
    var normalW = widths[0] || 240;
    return {
      total: (normalW + g) * list.length,
      step: normalW + g
    };
  }

  function wrapPos(val) {
    if (loopWidth > 0) {
      while (val >= loopWidth) val -= loopWidth;
      while (val < 0) val += loopWidth;
    }
    return val;
  }

  function applyScrollPos(val) {
    scrollAcc = wrapPos(val);
    // Gunakan nilai sub-pixel langsung (tanpa Math.round) agar halus di layar 60Hz–144Hz & Retina
    row.scrollLeft = scrollAcc;
  }

  function cancelGlide() {
    if (glideId) {
      cancelAnimationFrame(glideId);
      glideId = 0;
    }
  }

  function glideBy(delta, durationMs) {
    if (!delta || !desktop.matches || loopWidth <= 0) return;
    cancelGlide();
    if (reducedMotion.matches) {
      applyScrollPos(scrollAcc + delta);
      return;
    }
    var start = scrollAcc;
    var t0 = performance.now();
    var dur = durationMs || 280;
    function frame(now) {
      var p = Math.min(1, (now - t0) / dur);
      var ease = 1 - Math.pow(1 - p, 3);
      applyScrollPos(start + delta * ease);
      if (p < 1) glideId = requestAnimationFrame(frame);
      else glideId = 0;
    }
    glideId = requestAnimationFrame(frame);
  }

  /* Deteksi apakah teks kutipan di dalam kartu desktop perlu scrollbar & pantau posisi akhir scroll */
  function syncCardScrollState(card) {
    if (!card || !desktop.matches) return;
    var box = card.querySelector('.testi-quote-box');
    if (!box) return;
    var hasOverflow = box.scrollHeight > box.clientHeight + 6;
    card.classList.toggle('has-scroll', hasOverflow);
    var atEnd = !hasOverflow || (box.scrollTop + box.clientHeight >= box.scrollHeight - 6);
    card.classList.toggle('is-scrolled-end', atEnd);
  }

  function ensureHoveredCardVisible(card) {
    if (!card || !desktop.matches || dragging) return;
    setTimeout(function () {
      if (!card.matches(':hover') && !card.matches(':focus-within') && !card.classList.contains('is-expanded')) return;
      syncCardScrollState(card);
      var rowRect = row.getBoundingClientRect();
      var cardRect = card.getBoundingClientRect();
      var safeRight = rowRect.right - 74;
      var safeLeft = rowRect.left + 74;

      if (cardRect.right > safeRight) {
        glideBy((cardRect.right - safeRight) + 12, 260);
      } else if (cardRect.left < safeLeft) {
        glideBy(-(safeLeft - cardRect.left) - 12, 260);
      }
    }, 170);
  }

  function stopStream() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTs = 0;
  }

  function canStream() {
    return SPEED_PX_PER_SEC > 0 &&
      desktop.matches &&
      !reducedMotion.matches &&
      loopWidth > 0 &&
      !userPaused &&
      !hovering &&
      !dragging &&
      !glideId &&
      !document.hidden;
  }

  function stepFrame(ts) {
    if (!desktop.matches || reducedMotion.matches || document.hidden || userPaused) {
      stopStream();
      return;
    }
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    if (loopWidth <= 0 && realCards().length >= 2 && !rebuilding) {
      setupLoop();
    }

    if (canStream() && !rebuilding) {
      applyScrollPos(scrollAcc + SPEED_PX_PER_SEC * dt);
    }

    rafId = requestAnimationFrame(stepFrame);
  }

  function startStream() {
    if (rafId || !desktop.matches || reducedMotion.matches || userPaused || document.hidden || loopWidth <= 0) return;
    lastTs = 0;
    rafId = requestAnimationFrame(stepFrame);
  }

  function setupLoop() {
    if (rebuilding) return;
    rebuilding = true;
    cancelGlide();
    observer.disconnect();
    clearClones();

    var list = realCards();
    baseCount = list.length;

    if (!desktop.matches || baseCount < 2) {
      stopStream();
      controls.hidden = true;
      row.classList.toggle('is-short', desktop.matches && baseCount <= 1);
      loopWidth = 0;
      scrollAcc = 0;
      row.scrollLeft = 0;
      rebuilding = false;
      observeRow();
      return;
    }

    row.classList.remove('is-short');
    controls.hidden = false;

    var frag = document.createDocumentFragment();
    for (var i = 0; i < baseCount; i++) {
      var clone = list[i].cloneNode(true);
      clone.classList.remove('is-expanded', 'has-scroll', 'is-scrolled-end');
      clone.setAttribute('data-testi-clone', '1');
      clone.setAttribute('aria-hidden', 'true');
      clone.setAttribute('tabindex', '-1');
      frag.appendChild(clone);
    }
    row.appendChild(frag);

    var m = measureBaseMetrics();
    loopWidth = m.total;
    baseCardStep = m.step;
    applyScrollPos(row.scrollLeft);

    rebuilding = false;
    observeRow();
    startStream();
  }

  function setPaused(p) {
    userPaused = p;
    if (!playBtn) return;
    playBtn.innerHTML = p ? ICON_PLAY : ICON_PAUSE;
    playBtn.setAttribute('aria-label', p ? 'Jalankan geser otomatis' : 'Jeda geser otomatis');
    row.setAttribute('aria-live', p ? 'polite' : 'off');
    if (p) stopStream();
    else startStream();
  }

  controls.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.play) return setPaused(!userPaused);
    if (b.dataset.dir) {
      var dir = parseInt(b.dataset.dir, 10) || 1;
      glideBy(dir * baseCardStep, 300);
    }
  });

  /* Klik kartu: di HP/iPad Portrait expand vertikal; di iPad Landscape / desktop layar sentuh toggle 1 kartu aktif */
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  row.addEventListener('click', function (e) {
    var card = e.target.closest('.testi-card');
    if (!card) return;
    if (!desktop.matches) {
      if (typeof window.toggleMobileCard === 'function') {
        window.toggleMobileCard(card);
      }
      return;
    }
    // Di iPad Landscape / layar sentuh lebar: ketuk buka 1 kartu saja, ketuk lagi untuk menutup
    if (!finePointer.matches) {
      var wasOpen = card.classList.contains('is-expanded');
      row.querySelectorAll('.testi-card.is-expanded').forEach(function (c) {
        c.classList.remove('is-expanded');
        c.setAttribute('aria-expanded', 'false');
      });
      if (!wasOpen) {
        card.classList.add('is-expanded');
        card.setAttribute('aria-expanded', 'true');
        hovering = true;
        syncCardScrollState(card);
        ensureHoveredCardVisible(card);
      } else {
        hovering = false;
        lastTs = 0;
      }
    }
  });

  // Di iPad Landscape: ketuk area luar kartu akan menutup kartu yang sedang terbuka
  document.addEventListener('click', function (e) {
    if (!desktop.matches || finePointer.matches) return;
    if (!e.target.closest('.testi-card')) {
      var hadOpen = false;
      row.querySelectorAll('.testi-card.is-expanded').forEach(function (c) {
        c.classList.remove('is-expanded');
        c.setAttribute('aria-expanded', 'false');
        hadOpen = true;
      });
      if (hadOpen) {
        hovering = false;
        lastTs = 0;
      }
    }
  });

  row.addEventListener('keydown', function (e) {
    if (!desktop.matches) {
      if (e.key === 'Enter' || e.key === ' ') {
        var card = e.target.closest('.testi-card');
        if (card && typeof window.toggleMobileCard === 'function') {
          e.preventDefault();
          window.toggleMobileCard(card);
        }
      }
      return;
    }
    if (loopWidth <= 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      glideBy(baseCardStep, 260);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      glideBy(-baseCardStep, 260);
    }
  });

  /* Pantau scroll teks di dalam kartu desktop agar fade bawah hilang saat mencapai akhir */
  row.addEventListener('scroll', function (e) {
    var box = e.target;
    if (box && box.classList && box.classList.contains('testi-quote-box')) {
      syncCardScrollState(box.closest('.testi-card'));
    }
  }, true);

  row.addEventListener('mouseover', function (e) {
    var card = e.target.closest('.testi-card');
    if (card) {
      syncCardScrollState(card);
      ensureHoveredCardVisible(card);
    }
  });

  [row, controls].forEach(function (el) {
    el.addEventListener('mouseenter', function () { hovering = true; });
    el.addEventListener('mouseleave', function () { hovering = false; lastTs = 0; });
    el.addEventListener('focusin', function (e) {
      hovering = true;
      var card = e.target && e.target.closest ? e.target.closest('.testi-card') : null;
      if (card) {
        syncCardScrollState(card);
        ensureHoveredCardVisible(card);
      }
    });
    el.addEventListener('focusout', function (e) {
      if (!el.contains(e.relatedTarget)) { hovering = false; lastTs = 0; }
    });
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopStream();
    else startStream();
  });

  /* Drag mouse di desktop — abaikan area teks (.testi-quote-box) agar scrollbar & seleksi teks tidak bentrok */
  var drag = null;
  row.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !desktop.matches || loopWidth <= 0) return;
    if (e.target.closest('.testi-quote-box')) return;
    cancelGlide();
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

  function onMediaChange() {
    scrollAcc = 0;
    row.scrollLeft = 0;
    setupLoop();
  }
  if (desktop.addEventListener) desktop.addEventListener('change', onMediaChange);
  else if (desktop.addListener) desktop.addListener(onMediaChange);

  if (reducedMotion.addEventListener) {
    reducedMotion.addEventListener('change', function () {
      if (reducedMotion.matches) stopStream();
      else startStream();
    });
  }

  window.addEventListener('load', function () {
    setupLoop();
    initPageFadeIn();
  });

  setupLoop();
  observeRow();
})();

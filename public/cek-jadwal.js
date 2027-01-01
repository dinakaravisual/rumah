// Pop-up Step 1 "Cek Jadwal & Booking Sesi" di halaman home.
// Data dibaca dari /api/public (sumber yang sama dengan form booking).
// Step 1: Pilih tanggal, durasi & jam -> Step 2: Lanjut ke halaman booking dengan jadwal terisi otomatis.
(function () {
  'use strict';

  // ===== Pilihan jam (format 24 jam, kelipatan 30 menit). =====
  const TIMES = [];
  for (let t = 6 * 60; t <= 21 * 60; t += 30) TIMES.push(`${String(Math.floor(t / 60)).padStart(2, '0')}:${t % 60 ? '30' : '00'}`);
  const MONTHS_AHEAD = 12;

  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

  // Durasi paket dibaca dari kolom "Durasi" di dashboard, mis. "1 jam", "1,5 jam", "90 menit".
  function durasiMenit(teks) {
    const t = String(teks || '').toLowerCase(), j = t.match(/(\d+(?:[.,]\d+)?)\s*jam/), m = t.match(/(\d+)\s*menit/);
    return Math.round((j ? parseFloat(j[1].replace(',', '.')) * 60 : 0) + (m ? Number(m[1]) : 0));
  }
  function durasiPaket(p) { return Number(p?.durationMin) || durasiMenit((p?.features || []).find((f) => /durasi/i.test(f.label))?.value); }
  function labelDurasi(menit) { return `${String(menit / 60).replace('.', ',')} jam`; }

  const trigger = document.getElementById('jadwal-open');
  if (!trigger) return;

  let data = null, dialog, body, selected, view, today, nowTime;
  const custom = { start: '09:00', duration: 0 };
  const endOf = (start) => { const t = minutes(start) + custom.duration; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };

  const pad = (n) => String(n).padStart(2, '0');
  const isoOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const minutes = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const jam = (t) => esc(String(t).replace(':', '.'));

  function getBookingBaseUrl() {
    const raw = String(trigger.dataset.bookingUrl || '/booking').trim();
    if (/^\/(?![\/\\])[^\s]*$/.test(raw)) return raw;
    try {
      const u = new URL(raw);
      if (u.protocol === 'https:') return u.href;
    } catch (e) {}
    return '/booking';
  }

  // Aturan bentrok sama dengan form booking: jeda antar sesi hanya berlaku untuk booking klien ('b').
  function conflict(date, start, end) {
    for (const [bs, be, kind] of (data.busyTimes[date] || [])) {
      const gap = kind === 'b' ? data.buffer : 0;
      if (minutes(start) < minutes(be) + gap && minutes(end) + gap > minutes(bs)) return `Bentrok dengan jam terisi ${bs}–${be}${gap ? ` (ada jeda ${gap} menit antar sesi)` : ''}.`;
    }
    return '';
  }
  const passed = (date, start) => date === today && start <= nowTime;

  function status(date) {
    if (data.booked.has(date)) return 'full';
    if (!(data.busyTimes[date] || []).length) return 'free';
    return 'partial';
  }

  function goBooking(date, start, end) {
    const base = getBookingBaseUrl();
    const qs = new URLSearchParams({ tanggal: date, mulai: start, selesai: end, durasi: custom.duration }).toString();
    const sep = base.includes('?') ? '&' : '?';
    location.href = base + sep + qs;
  }

  function refreshClock() {
    const wib = new Date(Date.now() + 7 * 3600e3).toISOString();
    today = wib.slice(0, 10);
    nowTime = wib.slice(11, 16);
  }

  async function load() {
    if (!data) body.innerHTML = '<div class="jd-state">Memuat kalender ketersediaan jadwal…</div>';
    try {
      const res = await fetch('/api/public', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const list = [...new Set((json.config?.packages || []).filter((p) => !p.archived).map(durasiPaket).filter(Boolean))].sort((a, b) => a - b);
      data = {
        durations: list.length ? list : [60, 120],
        booked: new Set(json.bookedDates || []),
        busyTimes: json.busyTimes || {},
        buffer: Number(json.config?.settings?.bufferMinutes ?? 60) || 0,
      };
      if (!data.durations.includes(custom.duration)) custom.duration = data.durations[0];
      render();
    } catch {
      data = null;
      const directUrl = esc(getBookingBaseUrl());
      body.innerHTML = `<div class="jd-state">Jadwal belum bisa dimuat. Periksa koneksi lalu coba lagi.<br><button type="button" class="jd-go" data-act="retry">Coba lagi</button><br><a href="${directUrl}" class="jd-fallback-link">Atau lanjut langsung ke halaman booking →</a></div>`;
    }
  }

  function calendarHTML() {
    const y = view.getFullYear(), m = view.getMonth();
    const [ty, tm] = today.split('-').map(Number);
    const offset = (y - ty) * 12 + (m - (tm - 1));
    const [sy, sm, sd] = selected.split('-').map(Number);
    const arrow = (d) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="${d}"/></svg>`;

    let cells = HARI.map((h) => `<div class="jd-dow">${h.slice(0, 3)}</div>`).join('');
    cells += '<div></div>'.repeat(new Date(y, m, 1).getDay());
    for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
      const iso = isoOf(y, m, d), past = iso < today, st = past ? '' : status(iso);
      const note = { free: 'tersedia', partial: 'sebagian terisi', full: 'penuh' }[st] || 'sudah lewat';
      cells += `<button type="button" class="jd-day${iso === selected ? ' jd-selected' : ''}${iso === today ? ' jd-today' : ''}${st ? ' jd-s-' + st : ''}" data-date="${iso}" ${past ? 'disabled' : ''} aria-pressed="${iso === selected}" aria-label="${d} ${BULAN[m]} ${y}, ${note}"><span class="jd-num">${d}</span><span class="jd-dot${st && st !== 'free' ? ' jd-' + st : ''}"></span></button>`;
    }

    cells += '<div></div>'.repeat(42 - new Date(y, m, 1).getDay() - new Date(y, m + 1, 0).getDate());

    return `<div class="jd-head">
        <div><strong>${BULAN[m]} ${y}</strong><span class="jd-dayname">${HARI[new Date(sy, sm - 1, sd).getDay()]}</span></div>
        <div class="jd-nav">
          <button type="button" data-month="-1" aria-label="Bulan sebelumnya" ${offset <= 0 ? 'disabled' : ''}>${arrow('15 18 9 12 15 6')}</button>
          <button type="button" data-month="1" aria-label="Bulan berikutnya" ${offset >= MONTHS_AHEAD ? 'disabled' : ''}>${arrow('9 18 15 12 9 6')}</button>
        </div>
      </div>
      <div class="jd-grid">${cells}</div>
      <div class="jd-legend">
        <span><i class="jd-dot jd-partial"></i>Sebagian terisi</span>
        <span><i class="jd-dot jd-full"></i>Penuh</span>
      </div>`;
  }

  // Susunannya selalu sama (judul, info jadwal, atur jam) untuk tanggal kosong, terisi, maupun penuh.
  function listHTML() {
    const [y, m, d] = selected.split('-').map(Number);
    const full = status(selected) === 'full';
    const busy = (data.busyTimes[selected] || []).map(([s, e]) => `<span class="jd-chip">${jam(s)} – ${jam(e)}</span>`).join('');
    const info = full ? '<p><b>Tanggal ini sudah penuh.</b> Silakan pilih tanggal lain.</p>'
      : busy ? `<p>Jadwal yang sudah terisi:</p><div class="jd-chips">${busy}</div>${data.buffer && data.busyTimes[selected].some((x) => x[2] === 'b') ? `<p class="jd-note"><strong>Catatan:</strong> <em>beri jeda ${data.buffer} menit dari sesi yang sudah ada.</em></p>` : ''}`
        : '<p>Belum ada jadwal, semua jam tersedia.</p>';
    const off = full ? ' disabled' : '';
    const options = (value) => TIMES.map((t) => `<option value="${t}"${t === value ? ' selected' : ''}>${jam(t)}</option>`).join('');

    return `<h3>${d} ${BULAN[m - 1]} ${y}</h3>
      <div class="jd-info">${info}</div>
      <form class="jd-custom" novalidate>
        <p>Pilih durasi &amp; jam sesi</p>
        <div class="jd-dur" role="group" aria-label="Lama sesi">
          ${data.durations.map((n) => `<button type="button" data-dur="${n}" aria-pressed="${n === custom.duration}"${off}>Sesi ${labelDurasi(n)}</button>`).join('')}
        </div>
        <div class="jd-custom-row">
          <label>Mulai<select name="start"${off}>${options(custom.start)}</select></label>
          <label>Selesai (otomatis)<output name="end">${jam(endOf(custom.start))}</output></label>
          <button type="submit" class="jd-go"${off}>${full ? 'Tanggal Penuh' : 'Lanjut ke Halaman Booking →'}</button>
        </div>
        <div class="jd-error" role="alert"></div>
      </form>`;
  }

  function render() {
    body.innerHTML = calendarHTML() + `<div class="jd-list">${listHTML()}</div>`;
  }

  // Animasi hanya dipasang saat pengguna berpindah hari/bulan, bukan saat data dimuat ulang.
  function animate(selector, name) {
    body.querySelector(selector)?.classList.add(name);
  }

  function close() {
    if (!dialog || !dialog.open) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return dialog.close();
    if (dialog.classList.contains('jd-closing')) return;
    dialog.classList.add('jd-closing');
    setTimeout(() => { dialog.classList.remove('jd-closing'); if (dialog.open) dialog.close(); }, 180);
  }

  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'jd-dialog';
    dialog.setAttribute('aria-labelledby', 'jd-title');
    dialog.innerHTML = `<div class="jd-top"><span class="jd-step-badge" id="jd-title">Langkah 1 dari 2 • Cek &amp; Pilih Jadwal</span>
        <button type="button" class="jd-close" data-act="close" aria-label="Tutup">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>
        </button></div>
      <div class="jd-scroll"></div>`;
    body = dialog.querySelector('.jd-scroll');
    document.body.appendChild(dialog);

    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) return close(); // klik di area gelap
      const el = e.target.closest('button');
      if (!el || el.disabled) return;
      if (el.dataset.act === 'close') return close();
      if (el.dataset.act === 'retry') return load();
      if (el.dataset.dur) {
        custom.duration = Number(el.dataset.dur);
        render();
        body.querySelector(`[data-dur="${custom.duration}"]`)?.focus({ preventScroll: true });
      } else if (el.dataset.month) {
        view = new Date(view.getFullYear(), view.getMonth() + Number(el.dataset.month), 1);
        render();
        animate('.jd-grid', el.dataset.month === '1' ? 'jd-next' : 'jd-prev');
        body.querySelector(`[data-month="${el.dataset.month}"]:not(:disabled)`)?.focus();
      } else if (el.dataset.date) {
        selected = el.dataset.date;
        render();
        animate('.jd-dayname', 'jd-up');
        animate('.jd-info', 'jd-fadein');
        animate('.jd-selected .jd-num', 'jd-pop');
        body.querySelector(`[data-date="${selected}"]`)?.focus({ preventScroll: true });
      }
    });

    body.addEventListener('input', (e) => {
      if (e.target.name !== 'start') return;
      custom.start = e.target.value;
      const out = body.querySelector('output[name="end"]');
      if (out) out.textContent = jam(endOf(custom.start));
      const err = body.querySelector('.jd-error');
      if (err) err.textContent = '';
    });

    body.addEventListener('submit', (e) => {
      e.preventDefault();
      const { start } = custom, end = endOf(start);
      refreshClock();
      let problem = '';
      if (!TIME.test(start) || !TIME.test(end)) problem = 'Jam sesi melewati tengah malam. Pilih jam mulai lebih awal.';
      else if (passed(selected, start)) problem = 'Jam tersebut sudah lewat.';
      else problem = conflict(selected, start, end);
      if (problem) e.target.querySelector('.jd-error').textContent = problem;
      else goBooking(selected, start, end);
    });

    dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); // tombol Esc
    // Latar tidak ikut bergeser saat area gelap digeser. Sengaja tidak mengunci <html>: di HP bisa membuat halaman macet.
    dialog.addEventListener('touchmove', (e) => { if (e.target === dialog) e.preventDefault(); }, { passive: false });
    window.addEventListener('pagehide', () => { dialog.classList.remove('jd-closing'); if (dialog.open) dialog.close(); });
  }

  trigger.addEventListener('click', (e) => {
    e.preventDefault();
    if (!dialog) build();
    // Fallback aman untuk browser sangat lawas tanpa dukungan HTMLDialogElement.showModal
    if (typeof dialog.showModal !== 'function') {
      location.href = getBookingBaseUrl();
      return;
    }
    refreshClock();
    if (!selected || selected < today) selected = today;
    const [y, m] = selected.split('-').map(Number);
    view = new Date(y, m - 1, 1);
    if (!dialog.open) dialog.showModal();
    if (data) render();
    load(); // selalu ambil data terbaru setiap pop-up dibuka
  });
})();

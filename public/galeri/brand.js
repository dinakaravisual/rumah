/* Penentu brand + helper bersama (dipakai index, galeri, admin). Muat SETELAH config.js */
(function () {
  var B = CONFIG.BRANDS, KEYS = Object.keys(B);
  var PAL = ['#169C62', '#D9A441', '#4F5BD5', '#E0728F', '#A07BE0', '#2FB59D'];

  function backendOf(k) {
    return (B[k] && B[k].backend) || k;
  }

  var BACKENDS = [];
  KEYS.forEach(function (k) {
    var bk = backendOf(k);
    if (BACKENDS.indexOf(bk) < 0 && B[bk]) BACKENDS.push(bk);
  });

  function fromHost() {
    var h = location.hostname.toLowerCase();
    for (var i = 0; i < KEYS.length; i++) {
      var b = B[KEYS[i]], list = (b.hosts || []).concat(b.domain ? [b.domain] : []);
      if (list.some(function (x) { return String(x).toLowerCase() === h; })) return KEYS[i];
    }
    return '';
  }

  window.Brands = {
    keys: KEYS,
    backends: BACKENDS,
    backendOf: backendOf,
    get: function (k) { return B[k]; },
    hostBrand: fromHost,                                    // '' bila domain tidak dikenal
    color: function (k) { return (B[k] && B[k].color) || PAL[Math.max(0, KEYS.indexOf(k)) % PAL.length]; },
    pill: function (k) {
      var b = B[k] || {};
      return { bg: b.pillBg || '#EDF3EF', tx: b.pillTx || '#14281E', dot: b.color || '#169C62' };
    },
    defaultKey: function () { return CONFIG.DEFAULT_BRAND && B[CONFIG.DEFAULT_BRAND] ? CONFIG.DEFAULT_BRAND : KEYS[0]; },
    // urutan backend unik untuk mencari project: backend dari domain dulu, sisanya menyusul
    order: function (first) {
      var f = first ? backendOf(first) : backendOf(fromHost());
      return f && B[f] ? [f].concat(BACKENDS.filter(function (k) { return k !== f; })) : BACKENDS.slice();
    },
    // tentukan brand aktif sebuah project (bisa diganti di Sheet tanpa memindah backend/link)
    resolveBrand: function (project, backendKey) {
      var b = project && project.brand ? String(project.brand).trim() : '';
      return (b && B[b]) ? b : backendKey;
    },
    // link galeri klien: linkBase bila ada, lalu domain brand, selain itu /galeri/g/<brand>/<id>
    link: function (k, id) {
      var b = B[k], enc = encodeURIComponent(id);
      if (b && b.linkBase) return String(b.linkBase).replace(/\/+$/, '') + '/' + enc;
      if (b && b.domain) return 'https://' + b.domain + '/g/' + enc;
      return location.origin + '/galeri/g/' + encodeURIComponent(k) + '/' + enc;
    },
    // link berdasarkan backend penyimpanan asli agar ganti brand tidak mengubah URL lama klien
    linkForBackend: function (backendKey, id) {
      return window.Brands.link(backendOf(backendKey), id);
    }
  };

  window.escapeHTML = function (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  /* Fokus posisi cover terpisah untuk Laptop (dx,dy) & HP (mx,my), tersimpan aman di hash #fp=dx,dy,mx,my */
  function clampPct(n) {
    n = Math.round(Number(n));
    return isNaN(n) ? 50 : Math.max(0, Math.min(100, n));
  }
  window.CoverFocus = {
    parse: function (url) {
      var raw = String(url == null ? '' : url).trim();
      var idx = raw.indexOf('#');
      var base = idx > -1 ? raw.slice(0, idx) : raw;
      var hash = idx > -1 ? raw.slice(idx + 1) : '';
      var fp = { base: base, dx: 50, dy: 50, mx: 50, my: 50, custom: false };
      var m = hash.match(/(?:^|&)fp=(\d{1,3}),(\d{1,3}),(\d{1,3}),(\d{1,3})(?:$|&)/);
      if (m) {
        fp.dx = clampPct(m[1]); fp.dy = clampPct(m[2]);
        fp.mx = clampPct(m[3]); fp.my = clampPct(m[4]);
        fp.custom = (fp.dx !== 50 || fp.dy !== 50 || fp.mx !== 50 || fp.my !== 50);
      }
      return fp;
    },
    format: function (url, fp) {
      var base = window.CoverFocus.parse(url).base;
      if (!base) return '';
      var dx = clampPct(fp && fp.dx != null ? fp.dx : 50);
      var dy = clampPct(fp && fp.dy != null ? fp.dy : 50);
      var mx = clampPct(fp && fp.mx != null ? fp.mx : 50);
      var my = clampPct(fp && fp.my != null ? fp.my : 50);
      if (dx === 50 && dy === 50 && mx === 50 && my === 50) return base;
      return base + '#fp=' + dx + ',' + dy + ',' + mx + ',' + my;
    }
  };

  /* Panggilan ke Apps Script (POST teks biasa = tanpa preflight CORS) */
  window.callApi = async function (brandOrBackendKey, payload) {
    var bk = backendOf(brandOrBackendKey);
    var r = await fetch(B[bk].api, { method: 'POST', body: JSON.stringify(payload), redirect: 'follow' });
    return r.json();
  };

  /* Tanggal acara: Sheets menyimpannya sebagai ISO, atau teks bebas seperti "2 Oktober 2026" */
  var BULAN = ['januari','februari','maret','april','mei','juni','juli','agustus','september','oktober','november','desember'];
  window.fmtEvent = function (v) {
    if (!v) return '';
    var s = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
      var d = new Date(s);
      if (!isNaN(d)) return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
    }
    return s;
  };
  window.fmtDateInput = function (iso) {           // "2026-10-02" -> "2 Oktober 2026"
    if (!iso) return '';
    var m = String(iso).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  };
  window.eventToInput = function (v) {              // nilai tersimpan -> "yyyy-mm-dd" untuk <input type=date>, '' bila tak terbaca
    if (!v) return '';
    var s = String(v).trim(), m;
    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
      var d = new Date(s);
      if (isNaN(d)) return '';
      return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    }
    if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/))) {
      var mi = BULAN.indexOf(m[2].toLowerCase());
      if (mi > -1) return m[3] + '-' + String(mi + 1).padStart(2, '0') + '-' + String(m[1]).padStart(2, '0');
    }
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
  };
})();

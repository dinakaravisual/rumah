// Invoice PDF di server (untuk bot Telegram). Tata letaknya salinan dari public/booking/index.html:
// bila desain invoice diubah, ubah di kedua tempat.
const formatRp = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID');
const persenDp = (b) => (Math.round(b.totalPrice * 0.5) === b.dpAmount ? ' (50%)' : '');

    const PDF_W = { reg: [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 350, 556, 350, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350, 350, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 350, 500, 667, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500], bold: [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 350, 556, 350, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350, 350, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 350, 500, 667, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556] };
    function parseBreakdown(b) {
      try {
        const a = JSON.parse((b && b.breakdown) || '');
        return Array.isArray(a) && a.length && a.every(l => l && typeof l === 'object') ? a : null;
      } catch (e) { return null; }
    }
    function pdfCode(ch) {
      const c = ch.codePointAt(0);
      const map = { 0x20AC: 0x80, 0x2026: 0x85, 0x2022: 0x95, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2013: 0x96, 0x2014: 0x97 };
      if (map[c]) return map[c];
      if (c === 9 || c === 10 || c === 13) return 32;
      if (c >= 32 && c <= 126) return c;
      if (c >= 160 && c <= 255) return c;
      return 63;
    }
    function pdfClean(s) { return Array.from(String(s ?? '').normalize('NFC')).map(ch => String.fromCharCode(pdfCode(ch))).join(''); }
    function pdfStr(clean) {
      let out = '(';
      for (const ch of clean) {
        const c = ch.charCodeAt(0);
        if (ch === '\\' || ch === '(' || ch === ')') out += '\\' + ch;
        else if (c < 32 || c > 126) out += '\\' + c.toString(8).padStart(3, '0');
        else out += ch;
      }
      return out + ')';
    }
    function pdfW(clean, bold, size) {
      const t = bold ? PDF_W.bold : PDF_W.reg;
      let w = 0;
      for (const ch of clean) w += t[ch.charCodeAt(0) - 32] || 0;
      return w * size / 1000;
    }
    function pdfWrap(text, maxW, bold, size) {
      const words = pdfClean(text).split(/\s+/).filter(Boolean), lines = [];
      let cur = '';
      const push = () => { if (cur) { lines.push(cur); cur = ''; } };
      for (let word of words) {
        while (pdfW(word, bold, size) > maxW) {            // kata yang lebih panjang dari satu baris dipotong
          let n = word.length;
          while (n > 1 && pdfW(word.slice(0, n), bold, size) > maxW) n--;
          push(); lines.push(word.slice(0, n)); word = word.slice(n);
        }
        const test = cur ? cur + ' ' + word : word;
        if (cur && pdfW(test, bold, size) > maxW) { push(); cur = word; } else cur = test;
      }
      push();
      return lines.length ? lines : [''];
    }
    const pdfRgb = (hex) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
    const pdfN = (n) => Number(n).toFixed(2);

    // Perakit halaman: koordinat y dihitung dari atas halaman (satuan pt, A4).
    function pdfBuilder() {
      const W = 595.28, H = 841.89, M = 42, pages = [[]];
      const api = {
        W, H, M, y: M,
        ops: () => pages[pages.length - 1],
        newPage() { pages.push([]); api.y = M; },
        ensure(h) { if (api.y + h > H - M) api.newPage(); },
        text(x, y, str, o = {}) {
          const clean = pdfClean(str), size = o.size || 10, bold = !!o.bold;
          const w = pdfW(clean, bold, size);
          const px = o.align === 'right' ? x - w : x;
          api.ops().push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${pdfRgb(o.color || '#132A23')} rg ${pdfN(px)} ${pdfN(H - y)} Td ${pdfStr(clean)} Tj ET`);
          return w;
        },
        rect(x, y, w, h, hex) { api.ops().push(`${pdfRgb(hex)} rg ${pdfN(x)} ${pdfN(H - y - h)} ${pdfN(w)} ${pdfN(h)} re f`); },
        line(x1, y, x2, width, hex) { api.ops().push(`${pdfN(width)} w ${pdfRgb(hex)} RG ${pdfN(x1)} ${pdfN(H - y)} m ${pdfN(x2)} ${pdfN(H - y)} l S`); },
        build(title) {
          const n = pages.length, objs = [];
          objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
          objs[2] = `<< /Type /Pages /Kids [${pages.map((_, i) => `${5 + 2 * i} 0 R`).join(' ')}] /Count ${n} >>`;
          objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
          objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
          pages.forEach((ops, i) => {
            const c = ops.join('\n');
            objs[5 + 2 * i] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + 2 * i} 0 R >>`;
            objs[6 + 2 * i] = `<< /Length ${c.length} >>\nstream\n${c}\nendstream`;
          });
          objs[5 + 2 * n] = `<< /Title ${pdfStr(pdfClean(title))} /Producer (Berkunjung ke RUMAH) >>`;
          let out = '%PDF-1.4\n';
          const offs = [];
          for (let i = 1; i < objs.length; i++) { offs[i] = out.length; out += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
          const xref = out.length;
          out += `xref\n0 ${objs.length}\n0000000000 65535 f \n` + offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
          out += `trailer\n<< /Size ${objs.length} /Root 1 0 R /Info ${5 + 2 * n} 0 R >>\nstartxref\n${xref}\n%%EOF`;
          return new TextEncoder().encode(out);   // seluruhnya ASCII: jumlah karakter = jumlah byte
        }
      };
      return api;
    }

    export function buildInvoicePdf(booking, mode, s) {
      const d = pdfBuilder(), L = d.M, R = d.W - d.M, CW = R - L;
      const GREEN = '#132A23', SOFT = '#5C7C68', DEEP = '#1F4035', MUTED = '#4C6158';
      const subtotal = booking.subtotalPrice || (booking.totalPrice + (booking.discountAmount || 0));
      const rp = (n) => formatRp(n);
      const final = mode === 'final', bd = parseBreakdown(booking);

      // Kepala
      d.text(L, d.y + 24, 'Berkunjung ke RUMAH', { size: 22, bold: true, color: GREEN });
      d.text(L, d.y + 40, 'Home & Family Documentary Photography', { size: 9, color: SOFT });
      d.text(R, d.y + 20, final ? 'INVOICE FINAL' : 'INVOICE', { size: 17, bold: true, align: 'right', color: GREEN });
      const idW = d.text(R, d.y + 36, booking.id, { size: 10, bold: true, align: 'right', color: GREEN });
      d.text(R - idW - 2, d.y + 36, 'No:', { size: 10, align: 'right', color: GREEN });
      d.text(R, d.y + 50, 'Tanggal: ' + (booking.createdAt || '-'), { size: 9, align: 'right', color: SOFT });
      d.line(L, d.y + 62, R, 1.6, GREEN);
      d.y += 86;

      // Data klien (label tebal + nilai yang dibungkus dengan indentasi gantung)
      const info = (label, value) => {
        const lw = pdfW(pdfClean(label + ' '), true, 10.5), lines = pdfWrap(value, CW - lw, false, 10.5);
        d.ensure(lines.length * 15 + 2);
        d.text(L, d.y, label, { size: 10.5, bold: true });
        lines.forEach((ln, i) => d.text(L + lw, d.y + i * 15, ln, { size: 10.5 }));
        d.y += lines.length * 15;
      };
      info('Ditagihkan Kepada:', `${booking.clientName} (+${booking.whatsapp})`);
      info('Jadwal Sesi:', `${booking.sessionDate} | Pukul ${booking.timeStart} - ${booking.timeEnd}`);
      info('Lokasi:', booking.location);
      d.y += 14;

      // Tabel layanan
      d.ensure(70);
      d.rect(L, d.y, CW, 24, '#E5ECE7');
      d.text(L + 8, d.y + 16, 'Deskripsi Layanan', { size: 10.5, bold: true });
      d.text(R - 8, d.y + 16, 'Nominal', { size: 10.5, bold: true, align: 'right' });
      d.line(L, d.y + 24, R, 1, GREEN);
      d.y += 24;

      const colW = CW - 16 - 100;                       // lebar kolom deskripsi (sisakan ruang untuk nominal)
      // Satu baris rincian: deskripsi dibungkus, nominal di kanan.
      const itemRow = (desc, amount, o = {}) => {
        const lines = pdfWrap(pdfClean(desc), colW - (o.indent || 0), !!o.bold, 10.5);
        d.ensure(lines.length * 14 + 14);
        lines.forEach((ln, i) => d.text(L + 8 + (o.indent || 0), d.y + 18 + i * 14, ln, { size: 10.5, bold: !!o.bold, color: o.color }));
        if (amount) d.text(R - 8, d.y + 18, amount, { size: 10.5, bold: !!o.bold, align: 'right', color: o.color });
        d.y += 18 + (lines.length - 1) * 14 + 8;
        d.line(L, d.y, R, 0.5, '#DDDDDD');
      };
      if (bd) {
        bd.filter(l => l.k !== 'promo').forEach(l => {
          if (l.k === 'pkg') itemRow(`${l.n} (${booking.sessionType || ''})`, rp(l.a), { bold: true });
          else if (l.k === 'add') { itemRow('+ ' + l.n, rp(l.a), { indent: 8 }); if (l.d > 0) itemRow('Diskon add-on', '-' + rp(l.d), { indent: 20, color: '#065F46' }); }
          else if (l.k === 'ppl') itemRow(`Peserta tambahan (${Number(l.q) || 0} orang x ${rp(l.u)})`, rp(l.a));
        });
      } else {
      const name = pdfClean(booking.packageName), type = pdfClean(' (' + (booking.sessionType || '') + ')');
      d.ensure(34);
      let y1 = d.y + 18;
      if (pdfW(name, true, 10.5) + pdfW(type, false, 10.5) <= colW) {
        const nw = d.text(L + 8, y1, name, { size: 10.5, bold: true });
        d.text(L + 8 + nw, y1, type, { size: 10.5 });
        d.text(R - 8, y1, rp(subtotal), { size: 10.5, align: 'right' });
        d.y = y1 + 10;
      } else {
        const nl = pdfWrap(name, colW, true, 10.5), tl = pdfWrap(type.trim(), colW, false, 10.5);
        d.text(R - 8, y1, rp(subtotal), { size: 10.5, align: 'right' });
        nl.forEach((ln, i) => d.text(L + 8, y1 + i * 14, ln, { size: 10.5, bold: true }));
        tl.forEach((ln, i) => d.text(L + 8, y1 + (nl.length + i) * 14, ln, { size: 10.5 }));
        d.y = y1 + (nl.length + tl.length - 1) * 14 + 10;
      }
      d.line(L, d.y, R, 0.5, '#DDDDDD');

      if (booking.addons && booking.addons !== '-') {
        const al = pdfWrap('Add-Ons: ' + booking.addons, CW - 16, false, 9.5);
        d.ensure(al.length * 13 + 16);
        al.forEach((ln, i) => d.text(L + 8, d.y + 16 + i * 13, ln, { size: 9.5, color: MUTED }));
        d.y += al.length * 13 + 14;
      }
      }
      if (booking.discountAmount > 0) {
        d.ensure(30);
        const dl = pdfWrap('Diskon: ' + (booking.discountLabel || 'Promo'), colW, true, 10.5);
        dl.forEach((ln, i) => d.text(L + 8, d.y + 18 + i * 14, ln, { size: 10.5, bold: true, color: '#065F46' }));
        d.text(R - 8, d.y + 18, '-' + rp(booking.discountAmount), { size: 10.5, bold: true, align: 'right', color: '#065F46' });
        d.y += 18 + (dl.length - 1) * 14 + 10;
      }
      d.y += 14;

      // Total
      d.ensure(final ? 140 : 70);
      const total = (label, value, color, y) => {
        const vw = d.text(R, y, value, { size: 12, bold: true, align: 'right', color });
        d.text(R - vw - 4, y, label, { size: 12, align: 'right', color });
      };
      if (final) {
        total('Total Biaya:', rp(booking.totalPrice), GREEN, d.y + 12);
        total(`DP diterima${persenDp(booking)}:`, rp(booking.dpAmount), DEEP, d.y + 32);
        total('Pelunasan diterima:', rp(booking.totalPrice - booking.dpAmount), GREEN, d.y + 52);
        total('Sisa tagihan:', rp(0), GREEN, d.y + 72);
        total('STATUS: LUNAS', '', '#065F46', d.y + 100);
        d.y += 122;
        const tw = pdfWrap('Terima kasih telah mempercayakan momen keluarga Anda kepada Berkunjung ke RUMAH. Invoice ini adalah bukti pembayaran lunas.', CW - 28, false, 10);
        const bh = 20 + tw.length * 14;
        d.ensure(bh + 4);
        d.rect(L, d.y, CW, bh, '#F4F7F5');
        tw.forEach((ln, i) => d.text(L + 14, d.y + 20 + i * 14, ln, { size: 10 }));
        return d.build(`Invoice Final ${booking.id}`);
      }
      total('Total Tagihan Akhir:', rp(booking.totalPrice), GREEN, d.y + 12);
      total(`Wajib DP${persenDp(booking)}:`, rp(booking.dpAmount), DEEP, d.y + 32);
      total('Sisa Pelunasan:', rp(booking.totalPrice - booking.dpAmount), GREEN, d.y + 52);
      d.y += 78;

      // Metode pembayaran (hanya rekening aktif)
      const banks = [];
      if (s.bcaActive !== false && s.bcaNo) banks.push(['Bank BCA', s.bcaNo]);
      if (s.jagoActive !== false && s.jagoNo) banks.push(['Bank Jago', s.jagoNo]);
      const head = pdfWrap(`Metode Pembayaran Resmi (a.n. ${s.accountHolder || '-'}):`, CW - 28, true, 10);
      const boxH = 22 + head.length * 14 + banks.length * 14;
      d.ensure(boxH + 4);
      d.rect(L, d.y, CW, boxH, '#F4F7F5');
      head.forEach((ln, i) => d.text(L + 14, d.y + 20 + i * 14, ln, { size: 10, bold: true }));
      banks.forEach(([nm, no], i) => {
        const y = d.y + 20 + head.length * 14 + i * 14;
        const lw = d.text(L + 14, y, `\u2022 ${nm}: `, { size: 10 });
        d.text(L + 14 + lw, y, no, { size: 10, bold: true });
      });
      return d.build(`Invoice ${booking.id}`);
    }


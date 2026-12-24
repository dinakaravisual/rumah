// Tombol inline Telegram untuk notifikasi booking baru.
// Alur: Telegram -> /api/telegram (Vercel, header rahasia diverifikasi) -> Apps Script (SECRET) -> Sheet + Kalender.
export const CB_RE = /^(dp|lunas|del|delyes|delno|inv|final):([A-Za-z0-9-]{4,30})$/;

export function parseCallbackData(data) {
  const m = CB_RE.exec(String(data || ''));
  return m ? { act: m[1], id: m[2] } : null;
}

export function waUrl(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('0')) d = '62' + d.slice(1);
  return d.length >= 8 && d.length <= 16 ? `https://wa.me/${d}` : '';
}

export function buildKeyboard(id, phone, { hideDp = false, hideLunas = false } = {}) {
  const rows = [];
  const first = [];
  if (!hideDp) first.push({ text: '✅ DP → Terjadwal', callback_data: `dp:${id}` });
  if (!hideLunas) first.push({ text: '💰 Lunas', callback_data: `lunas:${id}` });
  if (first.length) rows.push(first);
  rows.push([{ text: '📄 Invoice DP', callback_data: `inv:${id}` }, { text: '📄 Invoice Final', callback_data: `final:${id}` }]);
  rows.push([{ text: '🗑️ Hapus', callback_data: `del:${id}` }]);
  const wa = waUrl(phone);
  if (wa) rows.push([{ text: '📲 WhatsApp', url: wa }]);
  return { inline_keyboard: rows };
}

// Hapus butuh konfirmasi agar tidak terhapus karena salah tekan.
export const deleteConfirmKeyboard = (id) => ({ inline_keyboard: [[
  { text: '⚠️ Ya, hapus permanen', callback_data: `delyes:${id}` },
  { text: '↩️ Batal', callback_data: `delno:${id}` },
]] });

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Telegram memberi teks polos + daftar "entities" (offset UTF-16). Ubah kembali ke HTML agar cetak tebal/kode tidak hilang saat pesan diedit.
export function entitiesToHtml(text, entities = []) {
  const t = String(text || '');
  const tags = [];
  for (const e of Array.isArray(entities) ? entities : []) {
    if (!e || !Number.isInteger(e.offset) || !Number.isInteger(e.length) || e.offset < 0 || e.length <= 0 || e.offset + e.length > t.length) continue;
    let pair = null;
    switch (e.type) {
      case 'bold': pair = ['<b>', '</b>']; break;
      case 'italic': pair = ['<i>', '</i>']; break;
      case 'underline': pair = ['<u>', '</u>']; break;
      case 'strikethrough': pair = ['<s>', '</s>']; break;
      case 'code': pair = ['<code>', '</code>']; break;
      case 'pre': pair = ['<pre>', '</pre>']; break;
      case 'text_link': if (/^https:\/\/[^\s"'<>]+$/.test(String(e.url || ''))) pair = [`<a href="${esc(e.url).replace(/"/g, '&quot;')}">`, '</a>']; break;
      default: break;
    }
    if (pair) tags.push({ start: e.offset, end: e.offset + e.length, open: pair[0], close: pair[1] });
  }
  const events = [];
  tags.forEach((g) => { events.push({ pos: g.start, kind: 1, g }); events.push({ pos: g.end, kind: 0, g }); });
  // Di posisi yang sama: tutup dulu (yang dibuka paling akhir ditutup paling awal), baru buka (yang terpanjang paling luar).
  events.sort((a, b) => a.pos - b.pos || a.kind - b.kind || (a.kind === 0 ? b.g.start - a.g.start : (b.g.end - b.g.start) - (a.g.end - a.g.start)));
  let out = '', last = 0;
  for (const ev of events) {
    out += esc(t.slice(last, ev.pos)); last = ev.pos;
    out += ev.kind ? ev.g.open : ev.g.close;
  }
  return out + esc(t.slice(last));
}

// Potong catatan lama ("⏳ Jadwal belum terkunci" atau "📌 ...") dari akhir pesan; entity yang terpotong ikut disesuaikan.
export function trimTail(text, entities = []) {
  const t = String(text || '');
  const m = /\n+(?:⏳|📌)/.exec(t);
  if (!m) return { text: t, entities };
  const cut = m.index;
  const ents = (entities || []).map((e) => (e.offset >= cut ? null : { ...e, length: Math.min(e.length, cut - e.offset) })).filter(Boolean);
  return { text: t.slice(0, cut), entities: ents };
}

export async function tg(method, payload) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(8000),
    });
    return await r.json();
  } catch (e) {
    console.error('[telegram]', method, 'gagal:', e?.name);
    return null;
  }
}

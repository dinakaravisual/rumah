import crypto from 'crypto';
import { gas, GasError } from '../lib/gas.js';
import { invalidatePublicCache } from '../lib/config.js';
import { sendInvoice } from '../lib/send-invoice.js';
import { parseCallbackData, buildKeyboard, deleteConfirmKeyboard, entitiesToHtml, trimTail, tg } from '../lib/telegram.js';

const seen = new Map();                                   // update_id yang sudah diproses (cadangan; tindakan juga idempoten)
const remember = (id) => { seen.set(id, Date.now()); if (seen.size > 500) seen.delete(seen.keys().next().value); };

const safeEq = (a, b) => {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
};

const ERR_TEXT = {
  not_found: 'Booking tidak ditemukan / sudah dihapus.',
  cancelled: 'Booking ini sudah dibatalkan.',
  already_paid: 'Booking ini sudah Lunas.',
  date_taken: 'Bentrok: kuota sesi hari itu sudah penuh. Gunakan dashboard bila ingin memaksa.',
  time_taken: 'Bentrok: jam itu sudah dipakai booking lain yang terkonfirmasi. Gunakan dashboard bila ingin memaksa.',
  date_blocked: 'Tanggal itu sedang diblok. Gunakan dashboard bila ingin memaksa.',
  time_blocked: 'Jam itu sedang diblok. Gunakan dashboard bila ingin memaksa.',
  timeout: 'Server sedang lambat. Coba tekan lagi sebentar lagi.',
};

// Hanya chat admin (TELEGRAM_CHAT_ID). Gagal tertutup bila belum diatur. Di chat pribadi, pengirim juga harus admin.
function isAdmin(cq, adminChat) {
  const chat = String(cq?.message?.chat?.id ?? '');
  if (!adminChat || chat !== String(adminChat)) return false;
  if (!chat.startsWith('-') && String(cq?.from?.id ?? '') !== chat) return false;
  return true;
}

async function editMessage(msg, bodyHtml, keyboard) {
  const base = { chat_id: msg.chat.id, message_id: msg.message_id, disable_web_page_preview: true, reply_markup: keyboard || { inline_keyboard: [] } };
  const r = await tg('editMessageText', { ...base, text: bodyHtml, parse_mode: 'HTML' });
  if (r && r.ok === false && !/not modified/i.test(String(r.description))) {
    // HTML ditolak Telegram: kirim ulang sebagai teks polos agar tombol tetap diperbarui
    await tg('editMessageText', { ...base, text: bodyHtml.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') });
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { TELEGRAM_WEBHOOK_SECRET: secret, TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: adminChat } = process.env;
  if (!secret || secret.length < 16 || !token || !adminChat) return res.status(503).json({ error: 'not_configured' });
  if (!safeEq(req.headers['x-telegram-bot-api-secret-token'], secret)) return res.status(401).json({ error: 'unauthorized' });

  const update = req.body && typeof req.body === 'object' ? req.body : {};
  const cq = update.callback_query;
  if (!cq || !cq.id) return res.status(200).json({ ok: true });         // pesan biasa diabaikan
  if (Number.isInteger(update.update_id)) { if (seen.has(update.update_id)) return res.status(200).json({ ok: true }); remember(update.update_id); }

  const answer = (text, alert = false) => tg('answerCallbackQuery', { callback_query_id: cq.id, text: String(text).slice(0, 190), show_alert: alert });
  try {
    if (!isAdmin(cq, adminChat)) { await answer('Akses ditolak.', true); return res.status(200).json({ ok: true }); }
    const cmd = parseCallbackData(cq.data), msg = cq.message;
    if (!cmd || !msg?.chat) { await answer('Perintah tidak dikenal.', true); return res.status(200).json({ ok: true }); }
    const { act, id } = cmd;

    if (act === 'inv' || act === 'final') {
      const s = await sendInvoice(id, act === 'final' ? 'final' : 'tagihan');
      await answer(s.ok ? 'Invoice dikirim.' : s.error, !s.ok);
      return res.status(200).json({ ok: true });
    }
    if (act === 'del') {                                                  // minta konfirmasi dulu
      await tg('editMessageReplyMarkup', { chat_id: msg.chat.id, message_id: msg.message_id, reply_markup: deleteConfirmKeyboard(id) });
      await answer('Yakin hapus booking ini? Tekan "Ya, hapus permanen" untuk melanjutkan.');
      return res.status(200).json({ ok: true });
    }
    if (act === 'delno') {
      let b = null;
      try { b = (await gas('tgAction', { act: 'info', id }, 8000)).booking; } catch (e) { /* tetap pulihkan tombol dasar */ }
      await tg('editMessageReplyMarkup', { chat_id: msg.chat.id, message_id: msg.message_id,
        reply_markup: buildKeyboard(id, b?.whatsapp, { hideDp: b && b.payment !== 'Belum bayar', hideLunas: b?.payment === 'Lunas' }) });
      await answer('Dibatalkan.');
      return res.status(200).json({ ok: true });
    }

    let r;
    try { r = await gas('tgAction', { act: act === 'delyes' ? 'del' : act, id }, 8000); }
    catch (e) {
      const code = e instanceof GasError ? e.code : 'error';
      if (code === 'not_found') await tg('editMessageReplyMarkup', { chat_id: msg.chat.id, message_id: msg.message_id, reply_markup: { inline_keyboard: [] } });
      await answer(ERR_TEXT[code] || 'Gagal memperbarui booking. Coba lagi atau pakai dashboard.', true);
      return res.status(200).json({ ok: true });
    }
    invalidatePublicCache();

    const base = trimTail(msg.text || msg.caption || '', msg.entities || msg.caption_entities || []);
    const html = entitiesToHtml(base.text, base.entities);
    if (act === 'delyes') {
      await editMessage(msg, `🗑️ <b>BOOKING DIHAPUS</b>\nID: <code>${id}</code>`, { inline_keyboard: [] });
      await answer('Booking dihapus.');
      return res.status(200).json({ ok: true });
    }
    const b = r.booking || {};
    const label = act === 'dp'
      ? '✅ DP diterima → status <b>Terjadwal</b> &amp; masuk kalender.'
      : '💰 Pembayaran <b>Lunas</b> (status <b>Terjadwal</b>) &amp; masuk kalender.';
    await editMessage(msg, `${html}\n\n📌 ${label}`, buildKeyboard(id, b.whatsapp, { hideDp: true, hideLunas: b.payment === 'Lunas' }));
    await answer('Berhasil diupdate!');
  } catch (e) {
    console.error('[telegram] error:', e?.name);
    try { await answer('Terjadi kesalahan. Coba lagi.', true); } catch { /* abaikan */ }
  }
  return res.status(200).json({ ok: true });          // selalu 200 agar Telegram tidak mengirim ulang
}

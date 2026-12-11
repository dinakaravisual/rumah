import { isAuthenticated } from '../lib/session.js';

// Sekali buka (khusus admin yang sedang login): mendaftarkan webhook tombol Telegram ke situs ini.
//   /api/telegram-setup           -> pasang webhook
//   /api/telegram-setup?info=1    -> lihat status webhook (jumlah antrean, galat terakhir)
// Token bot dan kata rahasia tidak pernah ditampilkan.
async function tgApi(method, payload) {
  const r = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload || {}), signal: AbortSignal.timeout(8000),
  });
  return r.json();
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Login admin booking dulu (/booking/?akses=ruang-admin), lalu buka halaman ini lagi.' });
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat, TELEGRAM_WEBHOOK_SECRET: secret } = process.env;
  const missing = [!token && 'TELEGRAM_BOT_TOKEN', !chat && 'TELEGRAM_CHAT_ID', !(secret && secret.length >= 16) && 'TELEGRAM_WEBHOOK_SECRET (minimal 16 karakter)'].filter(Boolean);
  if (missing.length) return res.status(503).json({ error: 'Variabel belum lengkap di Vercel: ' + missing.join(', ') });
  if (!/^[A-Za-z0-9_-]{16,256}$/.test(secret)) return res.status(503).json({ error: 'TELEGRAM_WEBHOOK_SECRET hanya boleh huruf, angka, garis bawah (_) dan strip (-), 16-256 karakter.' });

  try {
    if (String(req.query?.info || '') !== '1') {
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
      if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d+)?$/.test(host) || host.startsWith('localhost')) return res.status(400).json({ error: 'Alamat situs tidak valid.' });
      const r = await tgApi('setWebhook', { url: `https://${host}/api/telegram`, secret_token: secret, allowed_updates: ['callback_query'], drop_pending_updates: true });
      if (!r.ok) return res.status(502).json({ error: 'Telegram menolak: ' + String(r.description || 'tidak diketahui').slice(0, 200) });
    }
    const info = await tgApi('getWebhookInfo');
    const w = info.result || {};
    return res.status(200).json({
      ok: Boolean(w.url), webhook: w.url || null, pendingUpdates: w.pending_update_count ?? null,
      lastError: w.last_error_message || null, lastErrorDate: w.last_error_date ? new Date(w.last_error_date * 1000).toISOString() : null,
      petunjuk: w.url ? 'Tombol Telegram aktif. Buat satu booking percobaan untuk mengujinya.' : 'Webhook belum terpasang.',
    });
  } catch (e) {
    return res.status(502).json({ error: 'Tidak bisa menghubungi Telegram. Coba lagi.' });
  }
}

import crypto from 'crypto';
import { gas, GasError } from '../lib/gas.js';
import { getPublicData, invalidatePublicCache } from '../lib/config.js';
import { computeQuote } from '../lib/pricing.js';
import { clientIpHash, originAllowed } from '../lib/http.js';
import { EMAIL, TIME, normalizePhone, safe, validDate, hasLink, badLocationLink, repeatedJunk, hasLetters } from '../lib/validate.js';
import { buildKeyboard } from '../lib/telegram.js';
import { checkFormToken, turnstileEnabled, verifyTurnstile } from '../lib/token.js';

const escapeTg = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const note = (v) => { const t = String(v || '').replace(/^'/, '').trim(); return t && t !== '-'; };

// "1. Sekar (3), 2. Bima (5 bulan)" menjadi satu baris per anak; angka saja dianggap tahun.
const childLines = (v) => String(v || '').replace(/^'/, '').split(/,\s*(?=\d+\.\s)/)
  .map((x) => x.replace(/\((\d+(?:[.,]\d+)?)\)$/, '($1 thn)'))
  .map((x) => `   ${escapeTg(x)}`).join('\n');

async function notifyTelegram(text, replyMarkup) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = process.env;
  if (!token || !chat) return;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true, ...(replyMarkup ? { reply_markup: replyMarkup } : {}) }),
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) console.error('[booking] telegram status', r.status);
  } catch (e) {
    console.error('[booking] telegram gagal:', e?.name);
  }
}

const cooldownSeconds = () => {
  const raw = process.env.BOOKING_COOLDOWN_MIN;
  const min = raw === undefined || raw === '' ? 5 : Number(raw);
  return Number.isFinite(min) && min > 0 ? Math.min(120, Math.round(min)) * 60 : 0;
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!originAllowed(req)) return res.status(403).json({ error: 'Akses ditolak.' });

  const data = req.body || {};
  if (data._hp_field) return res.status(200).json({ success: true, bookingId: 'BKR-0000000000' }); // honeypot: bot dikelabui

  // Jeda antar pemesanan dari browser yang sama (cookie diset saat booking berhasil). BOOKING_COOLDOWN_MIN: menit, 0 = mati.
  const cooldownSec = cooldownSeconds();
  if (cooldownSec > 0) {
    const m = String(req.headers.cookie || '').match(/(?:^|;\s*)bkr_last=(\d{10,15})/);
    const wait = m ? Math.ceil((Number(m[1]) + cooldownSec * 1000 - Date.now()) / 1000) : 0;
    if (wait > 0 && wait <= cooldownSec) {
      return res.status(429).json({
        error: `Pemesanan baru dari perangkat ini bisa dibuat lagi dalam ${Math.ceil(wait / 60)} menit. Hubungi admin lewat WhatsApp bila perlu cepat.`,
        code: 'cooldown', waitSec: wait,
      });
    }
  }

  // Token formulir bertanda tangan server (tidak bisa dipalsukan): wajib, sudah diisi >= 6 detik, belum kedaluwarsa.
  const tk = checkFormToken(data.formToken);
  if (!tk.ok) {
    const msg = tk.reason === 'young' ? 'Formulir terkirim terlalu cepat. Coba lagi.'
      : 'Sesi formulir kedaluwarsa. Muat ulang halaman lalu isi kembali.';
    return res.status(400).json({ error: msg, code: 'bad_token' });
  }
  // Cloudflare Turnstile (aktif bila kunci diisi di Vercel).
  if (turnstileEnabled() && !(await verifyTurnstile(data.cfToken, clientIpHash(req) ? undefined : undefined))) {
    return res.status(400).json({ error: 'Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.', code: 'turnstile' });
  }

  const clientName = String(data.clientName || '').trim().slice(0, 80);
  const phone = normalizePhone(data.whatsapp);
  const sessionDate = String(data.sessionDate || '').trim();
  const timeStart = String(data.timeStart || '').trim();
  const timeEnd = String(data.timeEnd || '').trim();
  const location = String(data.location || '').trim().slice(0, 250);

  if (!clientName || !phone || !location || !validDate(sessionDate)) {
    return res.status(400).json({ error: 'Data booking tidak valid atau belum lengkap.' });
  }
  // Penyaring isi: nama wajib berhuruf, tanpa tautan/promosi, tanpa teks berulang-ulang.
  const textFields = [clientName, data.instagram, data.childrenDetails, data.preferences, data.restrictions];
  if (!hasLetters(clientName)) {
    return res.status(400).json({ error: 'Nama minimal 2 huruf.', code: 'content' });
  }
  if (textFields.some((v) => repeatedJunk(v)) || repeatedJunk(location)
    || hasLink(clientName) || [data.childrenDetails, data.preferences, data.restrictions].some((v) => hasLink(v))
    || /https?:\/\/|www\./i.test(String(data.instagram || '')) || badLocationLink(location)) {
    return res.status(400).json({ error: 'Data tidak dapat diproses. Tautan/promosi tidak diperbolehkan di kolom ini.', code: 'content' });
  }
  const email = String(data.email || '').trim().toLowerCase();
  if (email && (email.length > 120 || !EMAIL.test(email))) {
    return res.status(400).json({ error: 'Format email tidak valid.' });
  }
  if (!TIME.test(timeStart) || !TIME.test(timeEnd) || timeStart >= timeEnd) {
    return res.status(400).json({ error: 'Jam sesi tidak valid (jam selesai harus setelah jam mulai).' });
  }
  const todayWIB = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  if (sessionDate < todayWIB) return res.status(400).json({ error: 'Tanggal sesi sudah terlewat.' });

  let pub;
  try { pub = await getPublicData(); } catch (e) {
    console.error('[booking] config', e?.code);
    return res.status(e?.code === 'not_configured' ? 500 : 502).json({ error: 'Server belum siap menerima booking. Hubungi admin.' });
  }
  const { config } = pub;
  const totalPeople = Math.max(1, Math.min(50, parseInt(data.totalPeople, 10) || 1));
  const quote = computeQuote(config, { packageId: String(data.packageId || ''), addonIds: data.addonIds, sessionDate, totalPeople, bookingDate: todayWIB });
  if (!quote) return res.status(400).json({ error: 'Paket tidak tersedia. Muat ulang halaman lalu pilih paket lagi.' });
  const sessionType = config.sessionTypes.includes(String(data.sessionType)) ? String(data.sessionType) : null;
  if (!sessionType) return res.status(400).json({ error: 'Tipe sesi tidak valid.' });
  const st = config.settings;
  const banks = [st.bcaActive && st.bcaNo ? 'BCA' : null, st.jagoActive && st.jagoNo ? 'Jago' : null].filter(Boolean);
  if (!banks.length) return res.status(400).json({ error: 'Rekening pembayaran belum tersedia. Hubungi admin.' });
  const bank = String(data.paymentBank || '');
  if (!banks.includes(bank)) return res.status(400).json({ error: 'Rekening yang dipilih sedang tidak tersedia. Muat ulang halaman lalu pilih rekening lain.' });

  const bookingId = `BKR-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  const addonsText = quote.addons.map((a) => a.name).join(', ') || '-';
  const discountInfo = quote.discountAmount > 0
    ? `${quote.discountLabel} (-Rp ${quote.discountAmount.toLocaleString('id-ID')})` : '-';
  const children = Math.max(0, Math.min(20, parseInt(data.childrenCount, 10) || 0));

  const booking = {
    bookingId,
    createdAt: new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }),
    clientName: safe(clientName, 80),
    whatsapp: phone,
    sessionType: safe(sessionType, 60),
    sessionDate,
    timeSlot: `${timeStart} - ${timeEnd}`,
    location: safe(location, 250),
    totalPeople,
    childrenCount: children,
    childrenDetails: safe(data.childrenDetails || '-', 300),
    packageName: safe(quote.pkg.name, 80),
    addons: safe(addonsText, 300),
    preferences: safe(data.preferences || '-', 400),
    restrictions: safe(data.restrictions || '-', 400),
    paymentBank: bank,
    discountInfo: safe(discountInfo, 160),
    email,
    instagram: safe(String(data.instagram || '').replace(/^@/, ''), 40),
    bookingDate: todayWIB,
    packageId: quote.pkg.id,
    addonIds: quote.addons.map((a) => a.id),
    subtotalPrice: quote.subtotal,
    discountAmount: quote.discountAmount,
    discountLabel: safe(quote.discountLabel, 80),
    totalPrice: quote.total,
    dpAmount: quote.dp,
    breakdown: quote.breakdown,
  };

  try {
    await gas('createBooking', { booking, ip: clientIpHash(req), token: tk.nonce });
  } catch (e) {
    const code = e instanceof GasError ? e.code : 'unknown';
    console.error('[booking] sheet gagal:', code, e?.detail || '');
    if (['date_taken', 'date_blocked', 'time_taken', 'time_blocked'].includes(code)) {
      invalidatePublicCache();
      const msg = {
        date_taken: 'Maaf, kuota sesi di tanggal tersebut baru saja penuh. Silakan pilih tanggal lain.',
        date_blocked: 'Maaf, tanggal tersebut tidak tersedia. Silakan pilih tanggal lain.',
        time_taken: 'Jam tersebut bentrok dengan sesi lain (termasuk jeda antar sesi). Silakan pilih jam lain.',
        time_blocked: 'Jam tersebut tidak tersedia. Silakan pilih jam lain.',
      }[code];
      return res.status(409).json({ error: msg, code });
    }
    if (code === 'rate_limited') return res.status(429).json({ error: 'Terlalu banyak percobaan booking. Coba lagi nanti.', code });
    if (code === 'busy') return res.status(429).json({ error: 'Sistem sedang menerima banyak permintaan. Coba lagi beberapa menit lagi.', code });
    if (code === 'token_used') return res.status(400).json({ error: 'Sesi formulir sudah dipakai. Muat ulang halaman lalu isi kembali.', code: 'bad_token' });
    if (code === 'duplicate') return res.status(422).json({ error: 'Nomor WhatsApp ini sudah punya booking di tanggal tersebut. Hubungi admin bila ingin mengubah jadwal.', code });
    if (code === 'too_many_pending') return res.status(422).json({ error: 'Masih ada booking dengan nomor ini yang menunggu DP. Selesaikan DP-nya atau hubungi admin.', code });
    return res.status(code === 'not_configured' ? 500 : 502).json({ error: 'Booking belum tersimpan karena gangguan server. Silakan coba lagi.', code });
  }
  invalidatePublicCache();

  await notifyTelegram([
    `🏡 <b>BOOKING BARU — BERKUNJUNG KE RUMAH</b>`,
    `ID: <code>${escapeTg(bookingId)}</code>`,
    ``,
    `👤 <b>Klien:</b> ${escapeTg(clientName)}`,
    `📱 <b>WA:</b> <a href="https://wa.me/${phone}">+${phone}</a>`,
    `📅 <b>Jadwal:</b> ${escapeTg(sessionDate)} (${escapeTg(timeStart)} - ${escapeTg(timeEnd)})`,
    `📍 <b>Lokasi:</b> ${escapeTg(location)}`,
    `👨‍👩‍👧 <b>Peserta:</b> ${booking.totalPeople} orang (${children} anak)`,
    children > 0 && note(booking.childrenDetails) ? `👶 <b>Nama & umur anak:</b>\n${childLines(booking.childrenDetails)}` : null,
    `📦 <b>Paket:</b> ${escapeTg(quote.pkg.name)}`,
    `➕ <b>Add-Ons:</b> ${escapeTg(addonsText)}`,
    quote.extraFee > 0 ? `👥 <b>Peserta tambahan:</b> ${quote.extraPeople} orang × Rp ${quote.extraUnit.toLocaleString('id-ID')} = Rp ${quote.extraFee.toLocaleString('id-ID')}` : null,
    quote.addonDiscount > 0 ? `🎁 <b>Diskon add-on:</b> -Rp ${quote.addonDiscount.toLocaleString('id-ID')}` : null,
    quote.discountAmount > 0 ? `🏷️ <b>Diskon:</b> ${escapeTg(discountInfo)}` : null,
    note(booking.preferences) ? `📝 <b>Momen yang diinginkan:</b> ${escapeTg(booking.preferences)}` : null,
    note(booking.restrictions) ? `⛔ <b>Hal yang tidak boleh:</b> ${escapeTg(booking.restrictions)}` : null,
    `💳 <b>Total Akhir:</b> Rp ${quote.total.toLocaleString('id-ID')} (DP: Rp ${quote.dp.toLocaleString('id-ID')} via ${bank})`,
    `⏳ <i>Jadwal belum terkunci. Tekan ✅ DP → Terjadwal setelah DP masuk (atau ubah di dashboard).</i>`,
  ].filter(Boolean).join('\n'), buildKeyboard(bookingId, phone));

  if (cooldownSec > 0) res.setHeader('Set-Cookie', `bkr_last=${Date.now()}; Max-Age=${cooldownSec}; Path=/; HttpOnly; Secure; SameSite=Strict`);
  return res.status(200).json({
    success: true,
    bookingId,
    cooldownSec,
    booking: {
      packageName: quote.pkg.name, addons: addonsText, subtotalPrice: quote.subtotal,
      discountAmount: quote.discountAmount, discountLabel: quote.discountLabel,
      totalPrice: quote.total, dpAmount: quote.dp, whatsapp: phone, breakdown: quote.breakdown,
    },
  });
}

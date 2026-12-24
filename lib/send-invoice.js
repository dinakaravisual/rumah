import { gas } from './gas.js';
import { getPublicData } from './config.js';
import { buildInvoicePdf } from './invoice.js';

// Mengirim invoice (data terbaru dari Sheet) sebagai file PDF ke chat admin. mode: 'tagihan' | 'final'.
export async function sendInvoice(id, mode) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = process.env;
  if (!token || !chat) return { ok: false, error: 'Telegram belum diatur di Vercel.' };
  const booking = (await gas('getBooking', { id }, 8000)).booking;
  if (mode === 'final' && booking.payment !== 'Lunas') return { ok: false, error: 'Belum "Lunas", invoice final belum bisa dikirim.' };
  const { config } = await getPublicData();
  const form = new FormData();
  form.set('chat_id', chat);
  form.set('caption', `${mode === 'final' ? 'Invoice Final' : 'Invoice DP'} - ${booking.clientName}`);
  form.set('document', new Blob([buildInvoicePdf(booking, mode, config.settings)], { type: 'application/pdf' }),
    `Invoice${mode === 'final' ? '-Final' : ''}-${id}.pdf`);
  const r = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, { method: 'POST', body: form, signal: AbortSignal.timeout(8000) });
  return r.ok ? { ok: true } : { ok: false, error: 'Telegram menolak file. Coba lagi.' };
}

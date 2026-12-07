// Token formulir bertanda tangan server: bukti bahwa formulir benar-benar dibuka (dan sudah cukup lama diisi).
// Berbeda dari penanda waktu buatan browser, token ini tidak bisa dipalsukan tanpa SESSION_SECRET.
import crypto from 'crypto';
import { sessionSecret } from './session.js';

const MIN_AGE_MS = 6000;            // manusia butuh lebih lama dari ini untuk mengisi form
const MAX_AGE_MS = 3 * 3600e3;      // kedaluwarsa setelah 3 jam (token sekali pakai, dicek di Apps Script)

const mac = (body, secret) => crypto.createHmac('sha256', secret).update('form:' + body).digest('hex').slice(0, 32);

export function issueFormToken(now = Date.now(), secret = sessionSecret()) {
  if (!secret) return '';
  const body = `${now}.${crypto.randomBytes(9).toString('base64url')}`;
  return `${body}.${mac(body, secret)}`;
}

// -> { ok, reason: 'missing'|'bad'|'young'|'old', nonce }
export function checkFormToken(token, now = Date.now(), secret = sessionSecret()) {
  if (!secret) return { ok: false, reason: 'missing' };
  const t = String(token || '');
  if (!t || t.length > 120) return { ok: false, reason: 'missing' };
  const parts = t.split('.');
  if (parts.length !== 3) return { ok: false, reason: 'bad' };
  const [ts, nonce, sig] = parts;
  if (!/^\d{10,15}$/.test(ts) || !/^[A-Za-z0-9_-]{6,20}$/.test(nonce)) return { ok: false, reason: 'bad' };
  const expected = mac(`${ts}.${nonce}`, secret);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, reason: 'bad' };
  const age = now - Number(ts);
  if (age < MIN_AGE_MS) return { ok: false, reason: 'young' };
  if (age > MAX_AGE_MS) return { ok: false, reason: 'old' };
  return { ok: true, nonce };
}

// Cloudflare Turnstile (opsional): aktif hanya bila TURNSTILE_SECRET_KEY diisi.
export const turnstileEnabled = () => Boolean(process.env.TURNSTILE_SECRET_KEY && process.env.TURNSTILE_SITE_KEY);

export async function verifyTurnstile(token, ip) {
  const t = String(token || '');
  if (!t || t.length > 2100) return false;
  try {
    const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: t });
    if (ip) body.set('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body, signal: AbortSignal.timeout(6000) });
    const j = await r.json();
    return j?.success === true;
  } catch (e) {
    console.error('[booking] turnstile gagal:', e?.name);
    return false;       // gagal tertutup: tanpa verifikasi tidak ada booking
  }
}

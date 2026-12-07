import { issueFormToken, turnstileEnabled } from '../lib/token.js';

// Dipanggil halaman booking saat dibuka: token formulir + (opsional) site key Turnstile.
export default function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const token = issueFormToken();
  if (!token) return res.status(500).json({ error: 'Server belum siap.' });
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ token, turnstileSiteKey: turnstileEnabled() ? process.env.TURNSTILE_SITE_KEY : '' });
}

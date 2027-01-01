// Validasi dan pembersih input yang dipakai bersama oleh pemesanan klien dan edit oleh admin.

// Cegah formula injection di Sheet (nilai diawali = + - @).
export const safe = (v, n) => {
  const s = String(v ?? '').trim().slice(0, n);
  return /^[=+\-@]/.test(s) ? `'${s}` : s;
};

export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

export function normalizePhone(raw) {
  const s = String(raw || '').trim();
  const hasPlus = s.startsWith('+');
  const d = s.replace(/[^0-9]/g, '');
  if (!d) return null;
  if (hasPlus) {
    if (d.startsWith('62')) {
      const rest = d.slice(2).replace(/^0+/, '');
      return rest.length >= 8 && rest.length <= 13 ? `62${rest}` : null;
    }
    if (d.startsWith('0')) return null;
    return d.length >= 8 && d.length <= 15 ? d : null;
  }
  if (d.startsWith('62')) {
    const rest = d.slice(2).replace(/^0+/, '');
    return rest.length >= 8 && rest.length <= 13 ? `62${rest}` : null;
  }
  if (d.startsWith('0')) {
    const rest = d.replace(/^0+/, '');
    return rest.length >= 8 && rest.length <= 13 ? `62${rest}` : null;
  }
  if (d.startsWith('8') && d.length >= 8 && d.length <= 13) return `62${d}`;
  return d.length >= 8 && d.length <= 15 ? d : null;
}

export const wibToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

// ---- Penyaring spam isi formulir ----
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]{2,}\.(com|net|org|info|biz|xyz|top|click|link|shop|site|online|ru|cn|cc|me|ly)\b|t\.me\/|wa\.me\/|bit\.ly)/i;
const MAPS_OK = /(maps\.app\.goo\.gl|goo\.gl\/maps|google\.[a-z.]+\/maps|maps\.google\.|share\.google)/i;
export const hasLink = (s) => LINK.test(String(s || ''));
// Lokasi boleh berisi tautan peta, tetapi tautan lain ditolak.
export const badLocationLink = (s) => hasLink(s) && !MAPS_OK.test(String(s));
export const repeatedJunk = (s) => /(.)\1{9,}/u.test(String(s || '').replace(/\s+/g, ' '));
export const hasLetters = (s, n = 2) => (String(s || '').match(/\p{L}/gu) || []).length >= n;

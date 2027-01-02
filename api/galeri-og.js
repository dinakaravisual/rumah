import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const BRANDS = {
  dinakara: {
    name: 'DINAKARA VISUAL',
    vendor: 'Dinakara Visual',
    api: 'https://script.google.com/macros/s/AKfycbzVp4OTX6NxiAz-VZIbaLvcR0USEyJLuzUBskdyEPX3xd2Q5yS-96LfckkbLpcbDBk/exec',
    hosts: ['galeri.bydinakara.com', 'dinakara-gallery.vercel.app'],
    domain: 'galeri.bydinakara.com',
  },
  berkunjungkerumah: {
    name: 'BERKUNJUNG KE RUMAH',
    vendor: 'Berkunjung ke Rumah',
    api: 'https://script.google.com/macros/s/AKfycbx3xGvslutU62V7kkbGu1cTkfYandtFBi328IxYpe22SIN80ScTV4DjU7VZlKykyfd-8Q/exec',
    hosts: ['rumah.bydinakara.com', 'berkunjungkerumah.vercel.app'],
    domain: 'berkunjungkerumah.vercel.app',
    linkBase: 'https://rumah.bydinakara.com/galeri/g',
  },
};

const BRAND_KEYS = Object.keys(BRANDS);
const DEFAULT_BRAND = 'berkunjungkerumah';
const DEFAULT_ORIGIN = 'https://rumah.bydinakara.com';
const MAX_WA_IMAGE_BYTES = 320 * 1024;
const MAX_IMAGE_CAP = 2 * 1024 * 1024;
const OG_IMAGE_PREFIX = '/galeri/og';

let cachedTemplate = null;
function loadTemplate() {
  if (cachedTemplate !== null) return cachedTemplate;
  try {
    cachedTemplate = fs.readFileSync(path.join(process.cwd(), 'public', 'galeri', 'gallery.html'), 'utf8');
  } catch {
    cachedTemplate = '';
  }
  return cachedTemplate;
}

function escapeHTML(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanParam(v, maxLen) {
  const s = String(Array.isArray(v) ? v[0] : v == null ? '' : v).trim();
  if (!s || s.length > maxLen || /[\r\n\0]/.test(s)) return '';
  return s;
}

function getRequestHost(req) {
  const raw = String(req.headers?.['x-forwarded-host'] || req.headers?.host || '').split(',')[0].trim().toLowerCase();
  const host = raw.replace(/:\d+$/, '');
  return /^[a-z0-9.-]+$/.test(host) ? host : '';
}

function hostBrand(host) {
  if (!host) return '';
  for (const key of BRAND_KEYS) {
    const b = BRANDS[key];
    const list = (b.hosts || []).concat(b.domain ? [b.domain] : []);
    if (list.some((x) => String(x).toLowerCase() === host)) return key;
  }
  return '';
}

function brandOrder(explicitBrand, host) {
  if (explicitBrand && BRANDS[explicitBrand]) return [explicitBrand];
  const hb = hostBrand(host) || DEFAULT_BRAND;
  return [hb, ...BRAND_KEYS.filter((k) => k !== hb)];
}

function canonicalLink(brandKey, projectId) {
  const b = BRANDS[brandKey];
  const enc = encodeURIComponent(projectId);
  if (b && b.linkBase) return String(b.linkBase).replace(/\/+$/, '') + '/' + enc;
  if (b && b.domain) return 'https://' + b.domain + '/g/' + enc;
  return 'https://rumah.bydinakara.com/galeri/g/' + enc;
}

function isAllowedHost(host) {
  if (!host) return false;
  if (hostBrand(host)) return true;
  return host.endsWith('.vercel.app') || host.endsWith('.bydinakara.com');
}

function imageOrigin(host) {
  if (isAllowedHost(host)) return 'https://' + host;
  return DEFAULT_ORIGIN;
}

function fmtEvent(v) {
  if (!v) return '';
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
      });
    }
  }
  return s;
}

function buildTitle(clientName, brand) {
  const name = String(clientName || '').trim();
  if (!name) return 'Galeri Klien — ' + brand.vendor;
  if (name.toLowerCase().includes(brand.vendor.toLowerCase())) return name;
  return name + ' — ' + brand.vendor;
}

function buildDesc(eventDate, brand) {
  const dt = fmtEvent(eventDate);
  return dt ? 'Galeri Foto · ' + dt : 'Galeri Foto · ' + brand.vendor;
}

function okGoogleImageUrl(u) {
  const s = String(u == null ? '' : u).trim();
  if (!/^https:\/\//i.test(s)) return '';
  try {
    const parsed = new URL(s);
    if (/^(lh\d+\.googleusercontent\.com|drive\.google\.com|drive\.usercontent\.google\.com)$/i.test(parsed.hostname)) {
      return s;
    }
  } catch {}
  return '';
}

function pickCoverUrl(data) {
  const direct = okGoogleImageUrl(data?.project?.coverUrl);
  if (direct) return direct;
  const g = data?.gallery || {};
  const lists = [Array.isArray(g.rootPhotos) ? g.rootPhotos : []];
  if (Array.isArray(g.subfolders)) {
    for (const sub of g.subfolders) {
      if (sub && Array.isArray(sub.photos)) lists.push(sub.photos);
    }
  }
  for (const list of lists) {
    for (const p of list) {
      if (!p || typeof p !== 'object') continue;
      const u = okGoogleImageUrl(p.full) || okGoogleImageUrl(p.thumb);
      if (u) return u;
    }
  }
  return '';
}

function extractDriveFileId(rawUrl) {
  let m = rawUrl.match(/googleusercontent\.com\/d\/([A-Za-z0-9_-]{10,})/);
  if (m) return m[1];
  m = rawUrl.match(/drive\.google\.com\/(?:thumbnail|uc)\?(?:[^#]*&)?id=([A-Za-z0-9_-]{10,})/);
  if (m) return m[1];
  m = rawUrl.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,})/);
  if (m) return m[1];
  return '';
}

function buildImageCandidates(rawUrl) {
  const out = [];
  const push = (u) => {
    if (u && !out.includes(u)) out.push(u);
  };
  const fileId = extractDriveFileId(rawUrl);
  if (fileId) {
    push('https://lh3.googleusercontent.com/d/' + fileId + '=w1000-h524-p-rj');
    push('https://lh3.googleusercontent.com/d/' + fileId + '=w720-h378-p-rj');
    push('https://lh3.googleusercontent.com/d/' + fileId + '=w800-rj');
    push('https://drive.google.com/thumbnail?id=' + fileId + '&sz=w800');
  } else if (/googleusercontent\.com/i.test(rawUrl)) {
    const base = rawUrl.replace(/=[sw]\d+(?:-[a-z0-9-]+)*$/i, '');
    push(base + '=w1000-h524-p-rj');
    push(base + '=w720-h378-p-rj');
    push(base + '=w800-rj');
    push(rawUrl);
  } else {
    push(rawUrl);
  }
  return out;
}

async function fetchWithTimeout(url, timeoutMs, headers) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: ctrl.signal,
      headers: headers || {},
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBrandProject(brandKey, projectId) {
  const b = BRANDS[brandKey];
  if (!b) return null;
  try {
    const url = b.api + '?action=getProject&id=' + encodeURIComponent(projectId);
    const r = await fetchWithTimeout(url, 4500, { Accept: 'application/json' });
    if (!r.ok) return null;
    const j = await r.json();
    if (j && j.success && j.project) return j;
  } catch {}
  return null;
}

async function lookupProject(projectId, order) {
  const reqs = order.map((key) =>
    fetchBrandProject(key, projectId).then((data) => (data ? { key, data } : null))
  );
  const first = await reqs[0];
  if (first) return first;
  for (let i = 1; i < reqs.length; i++) {
    const res = await reqs[i];
    if (res) return res;
  }
  return null;
}

async function fetchOptimizedCover(rawUrl) {
  const candidates = buildImageCandidates(rawUrl);
  let best = null;
  for (const url of candidates) {
    try {
      const r = await fetchWithTimeout(url, 4000, {
        Accept: 'image/jpeg,image/webp,image/*;q=0.8',
      });
      if (!r.ok) continue;
      const ct = String(r.headers.get('content-type') || '').toLowerCase();
      if (!ct.startsWith('image/')) continue;
      const ab = await r.arrayBuffer();
      const buf = Buffer.from(ab);
      if (!buf.length || buf.length > MAX_IMAGE_CAP) continue;
      const item = { buf, contentType: ct.split(';')[0] || 'image/jpeg' };
      if (buf.length <= MAX_WA_IMAGE_BYTES) return item;
      if (!best || buf.length < best.buf.length) best = item;
    } catch {}
  }
  return best;
}

function buildMetaTags({ title, desc, url, siteName, imageUrl }) {
  const lines = [
    '<title>' + escapeHTML(title) + '</title>',
    '<meta name="robots" content="noindex,nofollow">',
    '<meta name="description" content="' + escapeHTML(desc) + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="' + escapeHTML(siteName) + '">',
    '<meta property="og:title" content="' + escapeHTML(title) + '">',
    '<meta property="og:description" content="' + escapeHTML(desc) + '">',
    '<meta property="og:url" content="' + escapeHTML(url) + '">',
    '<meta name="twitter:card" content="' + (imageUrl ? 'summary_large_image' : 'summary') + '">',
    '<meta name="twitter:title" content="' + escapeHTML(title) + '">',
    '<meta name="twitter:description" content="' + escapeHTML(desc) + '">',
  ];
  if (imageUrl) {
    lines.push(
      '<meta property="og:image" content="' + escapeHTML(imageUrl) + '">',
      '<meta property="og:image:secure_url" content="' + escapeHTML(imageUrl) + '">',
      '<meta property="og:image:type" content="image/jpeg">',
      '<meta name="twitter:image" content="' + escapeHTML(imageUrl) + '">'
    );
  }
  return lines.join('\n');
}

function renderHtml(meta) {
  const tags = buildMetaTags(meta);
  const tpl = loadTemplate();
  if (tpl && tpl.includes('<title>Galeri</title>')) {
    return tpl.replace('<title>Galeri</title>', tags);
  }
  return (
    '<!DOCTYPE html>\n<html lang="id">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    tags +
    '\n</head>\n<body><p>' +
    escapeHTML(meta.title) +
    '</p></body>\n</html>'
  );
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).end('Method Not Allowed');
  }

  const host = getRequestHost(req);
  const projectId = cleanParam(req.query?.id, 120);
  const rawBrand = cleanParam(req.query?.brand, 40);
  const explicitBrand = rawBrand && BRANDS[rawBrand] ? rawBrand : '';
  const isImage = cleanParam(req.query?.img, 4) === '1';

  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const order = brandOrder(explicitBrand, host);

  if (isImage) {
    if (!projectId) return res.status(404).end();
    const found = await lookupProject(projectId, order);
    const coverUrl = found ? pickCoverUrl(found.data) : '';
    if (!coverUrl) {
      res.setHeader('Cache-Control', 'public, max-age=60');
      return res.status(404).end();
    }
    const img = await fetchOptimizedCover(coverUrl);
    if (!img) {
      res.setHeader('Cache-Control', 'public, max-age=60');
      return res.status(404).end();
    }
    res.setHeader('Content-Type', img.contentType);
    res.setHeader('Content-Length', String(img.buf.length));
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
    return req.method === 'HEAD' ? res.status(200).end() : res.status(200).end(img.buf);
  }

  const fallbackKey = order[0] || DEFAULT_BRAND;
  const fallbackBrand = BRANDS[fallbackKey] || BRANDS[DEFAULT_BRAND];

  let meta = {
    title: 'Galeri Klien — ' + fallbackBrand.vendor,
    desc: 'Galeri Foto · ' + fallbackBrand.vendor,
    url: projectId ? canonicalLink(fallbackKey, projectId) : 'https://rumah.bydinakara.com/galeri',
    siteName: fallbackBrand.vendor,
    imageUrl: '',
  };

  let cacheHeader = 'public, max-age=30, s-maxage=60';

  if (projectId) {
    const found = await lookupProject(projectId, order);
    if (found) {
      const b = BRANDS[found.key];
      const coverUrl = pickCoverUrl(found.data);
      let imageUrl = '';
      if (coverUrl) {
        const ver = crypto.createHash('sha1').update(coverUrl).digest('hex').slice(0, 8);
        imageUrl =
          imageOrigin(host) +
          OG_IMAGE_PREFIX +
          '/' +
          encodeURIComponent(found.key) +
          '/' +
          encodeURIComponent(projectId) +
          '/cover.jpg?v=' +
          ver;
      }
      meta = {
        title: buildTitle(found.data.project.clientName, b),
        desc: buildDesc(found.data.project.eventDate, b),
        url: canonicalLink(found.key, projectId),
        siteName: b.vendor,
        imageUrl,
      };
      cacheHeader = 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600';
    }
  }

  const html = renderHtml(meta);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', cacheHeader);
  return req.method === 'HEAD' ? res.status(200).end() : res.status(200).end(html);
}

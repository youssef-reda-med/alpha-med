'use strict';

function slugify(input, fallback = 'item') {
  const base = String(input || '')
    .toLowerCase()
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/[\u0600-\u06FF]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `${fallback}-${Date.now().toString(36)}`;
}

function uniqueSlug(sqlExists, desired, fallback) {
  const root = slugify(desired, fallback);
  let candidate = root;
  let n = 2;
  while (sqlExists(candidate)) {
    candidate = `${root}-${n++}`;
    if (n > 500) return `${root}-${Date.now().toString(36)}`;
  }
  return candidate;
}

const CURRENCY_LABEL = { EGP: { en: 'EGP', ar: 'ج.م' }, USD: { en: 'USD', ar: 'دولار' }, SAR: { en: 'SAR', ar: 'ر.س' } };

function money(cents, currency = 'EGP', lang = 'en') {
  const amount = Number(cents || 0) / 100;
  const label = (CURRENCY_LABEL[currency] || { en: currency, ar: currency })[lang === 'ar' ? 'ar' : 'en'];
  const formatted = Number.isInteger(amount)
    ? amount.toLocaleString('en-US')
    : amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return lang === 'ar' ? `${formatted} ${label}` : `${label} ${formatted}`;
}

function duration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function humanDuration(seconds, lang = 'en') {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.round((total % 3600) / 60);
  if (lang === 'ar') {
    if (h && m) return `${h} س ${m} د`;
    if (h) return `${h} ساعة`;
    return `${m} دقيقة`;
  }
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m} min`;
}

function pct(part, whole) {
  const w = Number(whole) || 0;
  if (!w) return 0;
  return Math.max(0, Math.min(100, Math.round((Number(part) / w) * 100)));
}

function formatDate(value, lang = 'en') {
  if (!value) return '';
  const d = new Date(String(value).includes('T') ? value : `${String(value).replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Cairo',
  }).format(d);
}

function formatDateTime(value, lang = 'en') {
  if (!value) return '';
  const d = new Date(String(value).includes('T') ? value : `${String(value).replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo',
  }).format(d);
}

function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]).join('').toUpperCase();
}

function hueFor(seed) {
  let h = 0;
  for (const ch of String(seed || '')) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

function intOr(value, fallback = 0) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function bool(value) {
  return value === true || value === 1 || value === '1' || value === 'on' || value === 'true';
}

module.exports = { slugify, uniqueSlug, money, duration, humanDuration, pct, formatDate, formatDateTime, initials, hueFor, intOr, bool, CURRENCY_LABEL };

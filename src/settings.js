'use strict';
const { all, run, get } = require('./db');

/**
 * Platform settings, editable from /admin/settings.
 * The revenue model is deliberately configurable: the platform can either take
 * a percentage commission on each sale, or charge teachers a flat monthly fee.
 */
const DEFAULTS = {
  platform_name: 'Alpha Med',
  revenue_model: 'commission',      // 'commission' | 'subscription'
  commission_percent: '20',         // platform's cut when revenue_model = commission
  teacher_monthly_fee: '0',         // minor units per month when revenue_model = subscription
  currency: 'EGP',
  allow_teacher_signup: '1',
  telegram_enabled: '0',
  support_email: '',
};

function allSettings() {
  const rows = all('SELECT key, value FROM settings');
  const out = { ...DEFAULTS };
  for (const row of rows) out[row.key] = row.value;
  return out;
}

function getSetting(key) {
  const row = get('SELECT value FROM settings WHERE key = ?', key);
  return row ? row.value : DEFAULTS[key];
}

function setSetting(key, value) {
  run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    String(value ?? ''),
  );
}

function updateSettings(patch) {
  for (const [key, value] of Object.entries(patch)) setSetting(key, value);
  return allSettings();
}

function revenueModel(settings) {
  const s = settings || allSettings();
  return s.revenue_model === 'subscription' ? 'subscription' : 'commission';
}

/** Split one sale into the platform's cut and the teacher's share. */
function splitSale(amountCents, settings) {
  const s = settings || allSettings();
  const amount = Math.max(0, Math.round(Number(amountCents) || 0));
  if (revenueModel(s) === 'subscription') {
    // Teachers keep 100% of their sales and pay the flat fee separately.
    return { platformFee: 0, teacherShare: amount };
  }
  const percent = Math.min(100, Math.max(0, Number(s.commission_percent) || 0));
  const platformFee = Math.round((amount * percent) / 100);
  return { platformFee, teacherShare: amount - platformFee };
}

module.exports = { DEFAULTS, allSettings, getSetting, setSetting, updateSettings, revenueModel, splitSale };

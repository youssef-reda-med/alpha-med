'use strict';
const { allSettings } = require('./settings');

/**
 * Optional Telegram announcements for course updates.
 * OFF by default. It only turns on when BOTH are true:
 *   - env TELEGRAM_ENABLED=true, with TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID set
 *   - the platform setting `telegram_enabled` is on (/admin/settings)
 */
function isEnabled(settings) {
  const s = settings || allSettings();
  return (
    process.env.TELEGRAM_ENABLED === 'true' &&
    s.telegram_enabled === '1' &&
    Boolean(process.env.TELEGRAM_BOT_TOKEN) &&
    Boolean(process.env.TELEGRAM_CHAT_ID)
  );
}

async function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
  });
  if (!res.ok) throw new Error(`Telegram responded ${res.status}`);
  return res.json();
}

/**
 * Announce a course update. Never throws: a failed announcement must not break
 * publishing a lecture.
 */
async function announce({ course, title, body, settings }) {
  const s = settings || allSettings();
  if (!isEnabled(s)) {
    console.log('[notify] telegram disabled — announcement kept in-app only');
    return { sent: false, reason: 'disabled' };
  }
  const text = [`<b>${escapeHtml(title)}</b>`, escapeHtml(body), course ? `<i>${escapeHtml(course.title_en)}</i>` : '']
    .filter(Boolean)
    .join('\n\n');
  try {
    await sendTelegram(text);
    return { sent: true };
  } catch (err) {
    console.error('[notify] telegram failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

module.exports = { isEnabled, announce };

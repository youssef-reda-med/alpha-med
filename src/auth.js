'use strict';
const crypto = require('node:crypto');
const { get, run } = require('./db');

const SESSION_COOKIE = 'am_session';
const SESSION_DAYS = 30;
const KEYLEN = 64;

/* ── passwords ─────────────────────────────────────────────────────────────── */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, KEYLEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, stored) {
  try {
    const [scheme, salt, hash] = String(stored || '').split('$');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const derived = crypto.scryptSync(String(password), salt, KEYLEN);
    const expected = Buffer.from(hash, 'hex');
    return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

/* ── cookies ───────────────────────────────────────────────────────────────── */
function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    if (!key) continue;
    out[key] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function cookieOptions() {
  const parts = ['Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (process.env.COOKIE_SECURE === '1') parts.push('Secure');
  return parts.join('; ');
}

function setSessionCookie(res, sessionId, expiresAt) {
  const expires = new Date(expiresAt).toUTCString();
  res.append('Set-Cookie', `${SESSION_COOKIE}=${sessionId}; ${cookieOptions()}; Expires=${expires}`);
}

function setPreferenceCookie(res, name, value, days = 365) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  res.append('Set-Cookie', `${name}=${encodeURIComponent(value)}; Path=/; SameSite=Lax; Expires=${expires}`);
}

function clearCookie(res, name) {
  res.append('Set-Cookie', `${name}=; Path=/; SameSite=Lax; Max-Age=0`);
}

/* ── sessions ──────────────────────────────────────────────────────────────── */
function createSession(userId) {
  const id = crypto.randomBytes(32).toString('base64url');
  const csrf = crypto.randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  run('INSERT INTO sessions (id, user_id, csrf, expires_at) VALUES (?, ?, ?, ?)', id, userId, csrf, expiresAt);
  return { id, csrf, expiresAt };
}

function destroySession(id) {
  if (id) run('DELETE FROM sessions WHERE id = ?', id);
}

function loadSession(req) {
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies[SESSION_COOKIE];
  if (!sid) return { session: null, user: null, cookies };
  const row = get(
    `SELECT s.id AS session_id, s.csrf, s.expires_at, u.*
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.expires_at > datetime('now')`,
    sid,
  );
  if (!row) return { session: null, user: null, cookies };
  const { session_id, csrf, expires_at, ...user } = row;
  return { session: { id: session_id, csrf, expiresAt: expires_at }, user, cookies };
}

function purgeExpiredSessions() {
  run("DELETE FROM sessions WHERE expires_at <= datetime('now')");
}

/* ── middleware ────────────────────────────────────────────────────────────── */
function attachUser(req, res, next) {
  const { session, user, cookies } = loadSession(req);
  req.session = session;
  req.user = user && user.status === 'active' ? user : null;
  req.cookies = cookies;

  // Visitors without a session still need a CSRF token for the login and
  // sign-up forms, so fall back to a double-submit cookie.
  let anonCsrf = cookies.am_csrf;
  if (!anonCsrf) {
    anonCsrf = crypto.randomBytes(24).toString('base64url');
    res.append('Set-Cookie', `am_csrf=${anonCsrf}; Path=/; SameSite=Lax; Max-Age=86400`);
  }
  req.anonCsrf = anonCsrf;

  res.locals.currentUser = req.user;
  res.locals.csrfToken = session ? session.csrf : anonCsrf;
  next();
}

function requireAuth(req, res, next) {
  if (req.user) return next();
  const back = encodeURIComponent(req.originalUrl || '/');
  return res.redirect(`/login?next=${back}`);
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl || '/')}`);
    if (!roles.includes(req.user.role)) {
      res.status(403);
      return res.render('error', {
        title: res.locals.t('err.403.title'),
        status: 403,
        heading: res.locals.t('err.403.title'),
        message: res.locals.t('err.403.body'),
      });
    }
    return next();
  };
}

/** Blocks state-changing requests that do not carry the session's CSRF token. */
function csrfProtection(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  const sent = (req.body && (req.body._csrf || req.body.csrf)) || req.get('x-csrf-token') || '';
  const expected = (req.session && req.session.csrf) || req.anonCsrf;
  if (!expected || sent !== expected) {
    res.status(403);
    return res.render('error', {
      title: res.locals.t('err.forbidden'),
      status: 403,
      heading: res.locals.t('err.403.title'),
      message: res.locals.t('err.forbidden'),
    });
  }
  return next();
}

module.exports = {
  SESSION_COOKIE, hashPassword, verifyPassword, parseCookies, createSession, destroySession,
  loadSession, attachUser, requireAuth, requireRole, csrfProtection, setSessionCookie,
  setPreferenceCookie, clearCookie, purgeExpiredSessions,
};

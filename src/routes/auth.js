'use strict';
const express = require('express');
const { get, run } = require('../db');
const { hashPassword, verifyPassword, createSession, destroySession, setSessionCookie, clearCookie, SESSION_COOKIE } = require('../auth');

const router = express.Router();
const homeFor = (role) => (role === 'admin' ? '/admin' : role === 'teacher' ? '/teacher' : '/dashboard');
const safeNext = (value, role) => (typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : homeFor(role));

router.get('/login', (req, res) => {
  if (req.user) return res.redirect(homeFor(req.user.role));
  res.render('login', { pageTitle: res.locals.t('nav.login'), next: req.query.next || '' });
});

router.post('/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const nextUrl = req.body.next || '';
  const user = get('SELECT * FROM users WHERE email = ?', email);
  const render = (status, error) => res.status(status).render('login', { pageTitle: res.locals.t('nav.login'), error, email, next: nextUrl });
  if (!user || !verifyPassword(password, user.password_hash)) return render(401, res.locals.t('auth.err.invalid'));
  if (user.status !== 'active') return render(403, res.locals.t('auth.err.suspended'));
  const session = createSession(user.id);
  run("UPDATE users SET last_login_at = datetime('now') WHERE id = ?", user.id);
  setSessionCookie(res, session.id, session.expiresAt);
  res.redirect(safeNext(nextUrl, user.role));
});

router.get('/signup', (req, res) => {
  if (req.user) return res.redirect(homeFor(req.user.role));
  res.render('signup', { pageTitle: res.locals.t('nav.signup'), role: req.query.role === 'teacher' ? 'teacher' : 'student' });
});

router.post('/signup', (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const role = req.body.role === 'teacher' ? 'teacher' : 'student';
  const fail = (error) => res.status(400).render('signup', { pageTitle: res.locals.t('nav.signup'), error, name, email, role });
  if (!name || !email || !password) return fail(res.locals.t('auth.err.required'));
  if (name.length < 2) return fail(res.locals.t('auth.err.nameShort'));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res.locals.t('auth.err.emailFormat'));
  if (password.length < 8) return fail(res.locals.t('auth.err.passwordShort'));
  if (role === 'teacher' && res.locals.settings.allow_teacher_signup !== '1') return fail(res.locals.t('auth.err.teacherSignupOff'));
  if (get('SELECT id FROM users WHERE email = ?', email)) return fail(res.locals.t('auth.err.emailTaken'));
  const { id } = run('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)', name, email, hashPassword(password), role);
  const session = createSession(id);
  setSessionCookie(res, session.id, session.expiresAt);
  res.redirect(role === 'teacher' ? '/teacher' : '/dashboard');
});

router.post('/logout', (req, res) => {
  destroySession(req.session && req.session.id);
  clearCookie(res, SESSION_COOKIE);
  res.redirect('/login');
});

router.get('/set-lang/:lang', (req, res) => {
  const lang = req.params.lang === 'en' ? 'en' : 'ar';
  res.append('Set-Cookie', `lang=${lang}; Path=/; SameSite=Lax; Max-Age=${365 * 86400}`);
  const back = typeof req.query.next === 'string' && req.query.next.startsWith('/') ? req.query.next : '/';
  res.redirect(back);
});

router.get('/set-theme/:theme', (req, res) => {
  const theme = ['light', 'dark', 'auto'].includes(req.params.theme) ? req.params.theme : 'light';
  res.append('Set-Cookie', `theme=${theme}; Path=/; SameSite=Lax; Max-Age=${365 * 86400}`);
  const back = typeof req.query.next === 'string' && req.query.next.startsWith('/') ? req.query.next : '/';
  res.redirect(back);
});

module.exports = router;
module.exports.homeFor = homeFor;

'use strict';
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');

/* .env support without a dependency */
(function loadEnv() {
  const file = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 0) continue;
    const key = line.slice(0, i).trim();
    let value = line.slice(i + 1).trim();
    if (/^["'].*["']$/.test(value)) value = value.slice(1, -1);
    if (!(key in process.env)) process.env[key] = value;
  }
})();

const brand = require('./brand');
const { allSettings } = require('./settings');
const { t, isRtl } = require('./i18n');
const util = require('./util');
const { icon } = require('./icons');
const { dict } = require('./i18n');
const { attachUser, csrfProtection, purgeExpiredSessions } = require('./auth');
const { ROOT } = require('./db');

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', true);
app.disable('x-powered-by');

app.use(express.urlencoded({ extended: false, limit: '2mb' }));
app.use(express.json({ limit: '2mb' }));

/* The sign-in and sign-up pages are never stored by the browser. They carry no
   freshness headers of their own, and a cached copy shown on a stalled mobile
   connection can put back content the server has already changed. */
app.use((req, res, next) => {
  if (req.path === '/login' || req.path === '/signup') res.set('Cache-Control', 'no-store');
  next();
});
app.use(express.static(path.join(ROOT, 'public'), { maxAge: '7d', extensions: ['html'] }));
app.use('/media', express.static(path.join(ROOT, 'media'), { maxAge: '1d' }));

app.use(attachUser);
app.use((req, res, next) => {
  const lang = req.cookies.lang === 'en' ? 'en' : 'ar';
  const theme = ['light', 'dark', 'auto'].includes(req.cookies.theme) ? req.cookies.theme : 'light';
  const settings = allSettings();
  const currency = settings.currency || 'EGP';
  res.locals.lang = lang;
  res.locals.dir = isRtl(lang) ? 'rtl' : 'ltr';
  res.locals.isRtl = isRtl(lang);
  res.locals.theme = theme;
  res.locals.brand = brand;
  res.locals.settings = settings;
  res.locals.t = (key, vars) => t(lang, key, vars);
  res.locals.pick = (row, field) => (lang === 'ar' ? row[`${field}_ar`] || row[`${field}_en`] : row[`${field}_en`] || row[`${field}_ar`]) || '';
  res.locals.money = (cents, curr) => util.money(cents, curr || currency, lang);
  res.locals.dur = (sec) => util.duration(sec);
  res.locals.humanDur = (sec) => util.humanDuration(sec, lang);
  res.locals.pct = util.pct;
  res.locals.fmtDate = (v) => util.formatDate(v, lang);
  res.locals.fmtDateTime = (v) => util.formatDateTime(v, lang);
  res.locals.initials = util.initials;
  res.locals.hueFor = util.hueFor;
  res.locals.icon = icon;
  res.locals.tr = (key) => (dict[lang] && dict[lang][key] !== undefined ? dict[lang][key] : null);
  res.locals.path = req.path;
  res.locals.query = req.query;
  res.locals.pageTitle = '';
  next();
});
app.use(csrfProtection);

app.use(require('./routes/auth'));
app.use(require('./routes/catalog'));
app.use(require('./routes/learn'));
app.use(require('./routes/studio'));
app.use(require('./routes/teacher'));
app.use(require('./routes/admin'));

/* PWA manifest, generated from the brand config so the name lives in one place */
app.get('/manifest.webmanifest', (req, res) => {
  res.type('application/manifest+json').send(JSON.stringify({
    name: `${brand.name.en} — ${brand.name.ar}`,
    short_name: brand.name.en,
    description: brand.description.en,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: brand.palette.brand,
    orientation: 'portrait-primary',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }));
});

app.get('/sw.js', (req, res) => {
  res.type('application/javascript');
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(ROOT, 'public', 'sw.js'));
});

app.get('/healthz', (req, res) => res.json({ ok: true, uptime: process.uptime() }));

/* 404 */
app.use((req, res) => {
  res.status(404).render('error', {
    title: t(res.locals.lang, 'err.404.title'),
    status: 404,
    heading: t(res.locals.lang, 'err.404.title'),
    message: t(res.locals.lang, 'err.404.body'),
  });
});

/* errors */
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error('[error]', err && err.stack ? err.stack : err);
  const status = err && err.code === 'LIMIT_FILE_SIZE' ? 413 : 500;
  res.status(status).render('error', {
    title: t(res.locals.lang, 'err.500.title'),
    status,
    heading: t(res.locals.lang, status === 413 ? 'err.tooBig' : 'err.500.title'),
    message: t(res.locals.lang, status === 413 ? 'err.tooBig' : 'err.500.body'),
  });
});

/* first run: seed so `npm start` is enough to see a working app */
try {
  const { get } = require('./db');
  const row = get('SELECT COUNT(*) AS n FROM users');
  if (!row || Number(row.n) === 0) {
    console.log('[alpha-med] empty database — seeding demo content…');
    require('./seed').seed({ quiet: false });
  }
} catch (err) {
  console.error('[alpha-med] seed check failed:', err.message);
}

purgeExpiredSessions();
setInterval(purgeExpiredSessions, 6 * 60 * 60 * 1000).unref();

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
app.listen(PORT, HOST, () => {
  console.log(`\n  ${brand.name.en} · ${brand.name.ar}`);
  console.log(`  running at http://localhost:${PORT}\n`);
});

module.exports = app;

'use strict';
const express = require('express');
const { get, run, all } = require('../db');
const q = require('../queries');
const { requireAuth } = require('../auth');
const { splitSale } = require('../settings');
const { getProvider } = require('../payments');

const router = express.Router();

router.get('/', (req, res) => {
  const featured = q.listCourses({ sort: 'popular', limit: 6 });
  const continueLearning = req.user && req.user.role === 'student'
    ? q.myCourses(req.user.id).filter((c) => c.total > 0 && c.done < c.total).slice(0, 2) : [];
  res.render('home', {
    pageTitle: '', featured, subjects: q.subjectsWithCounts(), stats: q.platformStats(), continueLearning,
  });
});

router.get('/courses', (req, res) => {
  const filters = {
    subject: typeof req.query.subject === 'string' ? req.query.subject : '',
    level: ['beginner', 'intermediate', 'advanced'].includes(req.query.level) ? req.query.level : '',
    price: ['free', 'paid'].includes(req.query.price) ? req.query.price : '',
    sort: ['newest', 'popular', 'priceAsc', 'priceDesc'].includes(req.query.sort) ? req.query.sort : 'newest',
    q: typeof req.query.q === 'string' ? req.query.q.trim() : '',
  };
  res.render('courses', {
    pageTitle: res.locals.t('nav.courses'),
    courses: q.listCourses(filters), subjects: q.allSubjects(), filters,
  });
});

router.get('/courses/:slug', (req, res, next) => {
  const course = q.getCourseBySlug(req.params.slug);
  const canSee = course && (course.status === 'published'
    || (req.user && (req.user.role === 'admin' || req.user.id === course.teacher_id)));
  if (!canSee) return next();
  const enrolled = req.user ? q.isEnrolled(req.user.id, course.id) : false;
  res.render('course', {
    pageTitle: res.locals.pick(course, 'title'),
    course,
    sections: q.curriculum(course.id),
    quizzes: q.quizzesForCourse(course.id),
    totals: q.courseTotals(course.id),
    enrolled,
    progress: req.user && enrolled ? q.courseProgress(req.user.id, course.id) : null,
    teacher: get('SELECT * FROM users WHERE id = ?', course.teacher_id),
  });
});

function enrolFree(userId, course, settings) {
  const split = splitSale(0, settings);
  run(
    `INSERT INTO enrollments (user_id, course_id, payment_status, amount_cents, currency, provider, platform_fee_cents, teacher_share_cents, paid_at)
     VALUES (?, ?, 'free', 0, ?, 'free', ?, ?, datetime('now'))
     ON CONFLICT(user_id, course_id) DO UPDATE SET payment_status = 'free', paid_at = datetime('now')`,
    userId, course.id, course.currency, split.platformFee, split.teacherShare,
  );
}

router.post('/enroll/:slug', requireAuth, (req, res) => {
  const course = q.getCourseBySlug(req.params.slug);
  if (!course || course.status !== 'published') return res.redirect('/courses');
  if (course.price_cents > 0) return res.redirect(`/checkout/${course.slug}`);
  enrolFree(req.user.id, course, res.locals.settings);
  res.redirect(`/learn/${course.slug}?ok=enrolled`);
});

router.get('/checkout/:slug', requireAuth, (req, res, next) => {
  const course = q.getCourseBySlug(req.params.slug);
  if (!course || course.status !== 'published') return next();
  if (q.isEnrolled(req.user.id, course.id)) return res.redirect(`/learn/${course.slug}`);
  if (course.price_cents === 0) {
    enrolFree(req.user.id, course, res.locals.settings);
    return res.redirect(`/learn/${course.slug}?ok=enrolled`);
  }
  res.render('checkout', { pageTitle: res.locals.t('checkout.title'), course, provider: getProvider() });
});

router.post('/checkout/:slug/pay', requireAuth, async (req, res, next) => {
  try {
    const course = q.getCourseBySlug(req.params.slug);
    if (!course || course.status !== 'published') return next();
    const provider = getProvider();
    const base = `${req.protocol}://${req.get('host')}`;
    const checkout = await provider.createCheckout({
      course, user: req.user, amountCents: course.price_cents, currency: course.currency,
      returnUrl: `${base}/checkout/${course.slug}/return`,
    });
    res.redirect(checkout.redirectUrl || `/checkout/${course.slug}?err=generic`);
  } catch (err) { next(err); }
});

router.get('/checkout/:slug/return', requireAuth, async (req, res, next) => {
  try {
    const course = q.getCourseBySlug(req.params.slug);
    if (!course) return next();
    const provider = getProvider();
    const result = await provider.confirm({ reference: String(req.query.ref || '') });
    if (result.status !== 'paid') return res.redirect(`/checkout/${course.slug}?err=generic`);
    const split = splitSale(course.price_cents, res.locals.settings);
    run(
      `INSERT INTO enrollments (user_id, course_id, payment_status, amount_cents, currency, provider, provider_ref, platform_fee_cents, teacher_share_cents, paid_at)
       VALUES (?, ?, 'paid', ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id, course_id) DO UPDATE SET payment_status = 'paid', amount_cents = excluded.amount_cents,
         provider = excluded.provider, provider_ref = excluded.provider_ref,
         platform_fee_cents = excluded.platform_fee_cents, teacher_share_cents = excluded.teacher_share_cents,
         paid_at = datetime('now')`,
      req.user.id, course.id, course.price_cents, course.currency, provider.id,
      String(req.query.ref || ''), split.platformFee, split.teacherShare,
    );
    res.redirect(`/learn/${course.slug}?ok=enrolled`);
  } catch (err) { next(err); }
});

router.get('/dashboard', requireAuth, (req, res) => {
  if (req.user.role === 'teacher') return res.redirect('/teacher');
  if (req.user.role === 'admin') return res.redirect('/admin');
  const courses = q.myCourses(req.user.id);
  const attempts = all(
    `SELECT a.*, qz.title_en, qz.title_ar, c.slug FROM quiz_attempts a
       JOIN quizzes qz ON qz.id = a.quiz_id JOIN courses c ON c.id = a.course_id
      WHERE a.user_id = ? ORDER BY a.created_at DESC LIMIT 6`, req.user.id,
  );
  const overall = courses.length
    ? Math.round(courses.reduce((s, c) => s + (c.total ? (c.done / c.total) * 100 : 0), 0) / courses.length) : 0;
  res.render('dashboard', { pageTitle: res.locals.t('dash.title'), courses, stats: q.studentStats(req.user.id), attempts, overall });
});

router.get('/offline', requireAuth, (req, res) => {
  res.render('offline', { pageTitle: res.locals.t('offline.title') });
});

module.exports = router;

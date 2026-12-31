'use strict';
const express = require('express');
const { get, all, run } = require('../db');
const q = require('../queries');
const { requireRole } = require('../auth');
const { updateSettings, revenueModel } = require('../settings');
const { intOr } = require('../util');
const { currentPeriod } = require('./teacher');

const router = express.Router();
const adminOnly = requireRole('admin');

function ensureInvoices(period, settings) {
  if (revenueModel(settings) !== 'subscription') return;
  const fee = Number(settings.teacher_monthly_fee || 0);
  for (const teacher of all("SELECT id FROM users WHERE role = 'teacher'")) {
    run(`INSERT INTO teacher_invoices (teacher_id, period, amount_cents, currency, status)
         VALUES (?, ?, ?, ?, 'due') ON CONFLICT(teacher_id, period) DO UPDATE SET amount_cents = excluded.amount_cents`,
      teacher.id, period, fee, settings.currency);
  }
}

router.get('/admin', adminOnly, (req, res) => {
  const settings = res.locals.settings;
  const period = currentPeriod();
  ensureInvoices(period, settings);
  res.render('admin/dashboard', {
    pageTitle: res.locals.t('admin.title'),
    stats: q.adminStats(),
    pending: q.pendingCourses().slice(0, 5),
    recent: q.recentEnrollments(8),
    model: revenueModel(settings),
    period,
  });
});

router.get('/admin/review', adminOnly, (req, res) => {
  res.render('admin/review', { pageTitle: res.locals.t('admin.review.title'), pending: q.pendingCourses() });
});

router.post('/admin/review/:id/approve', adminOnly, (req, res) => {
  const course = q.getCourseById(intOr(req.params.id, 0));
  if (course) {
    run("UPDATE courses SET status = 'published', review_note = '', published_at = COALESCE(published_at, datetime('now')), updated_at = datetime('now') WHERE id = ?", course.id);
  }
  res.redirect('/admin/review?ok=approved');
});

router.post('/admin/review/:id/reject', adminOnly, (req, res) => {
  const course = q.getCourseById(intOr(req.params.id, 0));
  if (course) {
    run("UPDATE courses SET status = 'rejected', review_note = ?, updated_at = datetime('now') WHERE id = ?",
      String(req.body.note || '').slice(0, 500), course.id);
  }
  res.redirect('/admin/review?ok=rejected');
});

router.get('/admin/courses', adminOnly, (req, res) => {
  const status = ['draft', 'pending', 'published', 'rejected', 'archived'].includes(req.query.status) ? req.query.status : '';
  res.render('admin/courses', {
    pageTitle: res.locals.t('admin.courses.title'),
    courses: q.listCourses({ status: status || undefined, limit: 200 }),
    filter: status,
  });
});

router.post('/admin/courses/:id/status', adminOnly, (req, res) => {
  const course = q.getCourseById(intOr(req.params.id, 0));
  const status = ['draft', 'pending', 'published', 'rejected', 'archived'].includes(req.body.status) ? req.body.status : 'draft';
  if (course) {
    run('UPDATE courses SET status = ?, published_at = CASE WHEN ? = \'published\' THEN COALESCE(published_at, datetime(\'now\')) ELSE published_at END, updated_at = datetime(\'now\') WHERE id = ?', status, status, course.id);
  }
  res.redirect('/admin/courses?ok=updated');
});

router.post('/admin/courses/:id/delete', adminOnly, (req, res) => {
  run('DELETE FROM courses WHERE id = ?', intOr(req.params.id, 0));
  res.redirect('/admin/courses?ok=deleted');
});

router.get('/admin/teachers', adminOnly, (req, res) => {
  const period = currentPeriod();
  ensureInvoices(period, res.locals.settings);
  res.render('admin/teachers', {
    pageTitle: res.locals.t('admin.teachers.title'),
    teachers: q.allTeachers(), invoices: q.invoicesFor(period), period, model: revenueModel(res.locals.settings),
  });
});

router.post('/admin/teachers/:id/status', adminOnly, (req, res) => {
  const teacher = get('SELECT * FROM users WHERE id = ? AND role = ?', intOr(req.params.id, 0), 'teacher');
  if (teacher) {
    run('UPDATE users SET status = ? WHERE id = ?', teacher.status === 'active' ? 'suspended' : 'active', teacher.id);
  }
  res.redirect(`/admin/teachers?ok=${teacher && teacher.status === 'active' ? 'teacherSuspended' : 'teacherActive'}`);
});

router.get('/admin/students', adminOnly, (req, res) => {
  res.render('admin/students', { pageTitle: res.locals.t('admin.students.title'), students: q.allStudents() });
});

router.get('/admin/revenue', adminOnly, (req, res) => {
  const period = currentPeriod();
  ensureInvoices(period, res.locals.settings);
  res.render('admin/revenue', {
    pageTitle: res.locals.t('admin.revenue.title'),
    stats: q.adminStats(), byTeacher: q.revenueByTeacher(), invoices: q.invoicesFor(period),
    period, model: revenueModel(res.locals.settings), settings: res.locals.settings,
  });
});

router.post('/admin/invoices/:teacherId/toggle', adminOnly, (req, res) => {
  const period = String(req.body.period || currentPeriod());
  const teacherId = intOr(req.params.teacherId, 0);
  const row = get('SELECT * FROM teacher_invoices WHERE teacher_id = ? AND period = ?', teacherId, period);
  if (row) {
    const paid = row.status !== 'paid';
    run("UPDATE teacher_invoices SET status = ?, paid_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END WHERE id = ?",
      paid ? 'paid' : 'due', paid ? 1 : 0, row.id);
  }
  res.redirect(`/admin/revenue?ok=${row && row.status !== 'paid' ? 'invoicePaid' : 'invoiceDue'}`);
});

router.get('/admin/settings', adminOnly, (req, res) => {
  res.render('admin/settings', { pageTitle: res.locals.t('admin.settings.title') });
});

router.post('/admin/settings', adminOnly, (req, res) => {
  const model = req.body.revenue_model === 'subscription' ? 'subscription' : 'commission';
  updateSettings({
    platform_name: String(req.body.platform_name || 'Alpha Med').slice(0, 60),
    revenue_model: model,
    commission_percent: String(Math.min(100, Math.max(0, intOr(req.body.commission_percent, 20)))),
    teacher_monthly_fee: String(Math.max(0, Math.round(Number(req.body.teacher_monthly_fee || 0) * 100))),
    currency: String(req.body.currency || 'EGP').slice(0, 3).toUpperCase(),
    allow_teacher_signup: req.body.allow_teacher_signup ? '1' : '0',
    telegram_enabled: req.body.telegram_enabled ? '1' : '0',
    support_email: String(req.body.support_email || '').slice(0, 120),
  });
  res.redirect('/admin/settings?ok=settingsSaved');
});

module.exports = router;

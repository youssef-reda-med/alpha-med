'use strict';
const express = require('express');
const { get, all, run } = require('../db');
const q = require('../queries');
const { requireRole } = require('../auth');
const { revenueModel } = require('../settings');
const { money } = require('../util');

const router = express.Router();
const teacherOnly = requireRole('teacher', 'admin');

function currentPeriod() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

router.get('/teacher', teacherOnly, (req, res) => {
  const teacherId = req.user.role === 'admin' && req.query.teacher ? Number(req.query.teacher) : req.user.id;
  const teacher = get('SELECT * FROM users WHERE id = ?', teacherId) || req.user;
  const courses = q.teacherCourses(teacherId);
  const stats = q.teacherStats(teacherId);
  const students = q.teacherStudents(teacherId).slice(0, 40);
  const sales = q.teacherSales(teacherId, 30);
  const settings = res.locals.settings;
  const model = revenueModel(settings);
  const period = currentPeriod();
  const invoice = get('SELECT * FROM teacher_invoices WHERE teacher_id = ? AND period = ?', teacherId, period);
  res.render('teacher', {
    pageTitle: res.locals.t('teacher.dash.title'),
    teacher, courses, stats, students, sales, model, period, invoice,
    monthlyFee: Number(settings.teacher_monthly_fee || 0),
  });
});

router.get('/teacher/students', teacherOnly, (req, res) => {
  res.redirect('/teacher#students');
});

router.get('/teacher/earnings', teacherOnly, (req, res) => {
  res.redirect('/teacher#earnings');
});

/* Teacher profile details (shown on the course page) */
router.post('/teacher/profile', teacherOnly, (req, res) => {
  run('UPDATE users SET name = ?, headline_en = ?, headline_ar = ?, bio_en = ?, bio_ar = ? WHERE id = ?',
    String(req.body.name || '').trim() || req.user.name,
    String(req.body.headline_en || '').slice(0, 120),
    String(req.body.headline_ar || '').slice(0, 120),
    String(req.body.bio_en || '').slice(0, 1200),
    String(req.body.bio_ar || '').slice(0, 1200),
    req.user.id);
  res.redirect('/teacher?ok=updated');
});

module.exports = router;
module.exports.currentPeriod = currentPeriod;

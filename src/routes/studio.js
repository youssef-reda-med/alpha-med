'use strict';
const express = require('express');
const { get, all, run } = require('../db');
const q = require('../queries');
const { requireRole } = require('../auth');
const { uniqueSlug, intOr } = require('../util');
const { upload, MAX_UPLOAD_MB } = require('../upload');
const { announce } = require('../notify');

const router = express.Router();
const studio = requireRole('teacher', 'admin');

function loadOwned(req) {
  const course = q.getCourseById(intOr(req.params.id, 0));
  if (!course) return null;
  if (req.user.role !== 'admin' && course.teacher_id !== req.user.id) return null;
  return course;
}

function deny(res) {
  res.status(403);
  return res.render('error', {
    title: res.locals.t('err.403.title'), status: 403,
    heading: res.locals.t('err.403.title'), message: res.locals.t('err.forbidden'),
  });
}

const touch = (id) => run("UPDATE courses SET updated_at = datetime('now') WHERE id = ?", id);

router.get('/studio', studio, (req, res) => {
  const courses = req.user.role === 'admin' ? q.listCourses({ status: 'draft', limit: 100 }) : q.teacherCourses(req.user.id);
  res.redirect(req.user.role === 'admin' ? '/admin/courses' : '/teacher');
});

router.post('/studio/new', studio, (req, res) => {
  const title = String(req.body.title_en || '').trim() || 'Untitled course';
  const slug = uniqueSlug((s) => Boolean(get('SELECT id FROM courses WHERE slug = ?', s)), title, 'course');
  const { id } = run(
    `INSERT INTO courses (slug, teacher_id, subject_id, title_en, title_ar, status, currency)
     VALUES (?, ?, ?, ?, ?, 'draft', ?)`,
    slug, req.user.id, intOr(req.body.subject_id, null) || null, title, String(req.body.title_ar || ''), res.locals.settings.currency,
  );
  res.redirect(`/studio/${id}`);
});

router.get('/studio/:id', studio, (req, res) => {
  const course = loadOwned(req);
  if (!course) return deny(res);
  res.render('studio', {
    pageTitle: res.locals.t('studio.title'),
    course,
    sections: q.curriculum(course.id),
    quizzes: all('SELECT * FROM quizzes WHERE course_id = ? ORDER BY position, id', course.id),
    subjects: q.allSubjects(),
    maxUploadMb: MAX_UPLOAD_MB,
  });
});

router.post('/studio/:id/meta', studio, (req, res) => {
  const course = loadOwned(req);
  if (!course) return deny(res);
  const price = Math.max(0, Math.round(Number(req.body.price || 0) * 100));
  const level = ['beginner', 'intermediate', 'advanced'].includes(req.body.level) ? req.body.level : course.level;
  run(
    `UPDATE courses SET title_en = ?, title_ar = ?, summary_en = ?, summary_ar = ?, description_en = ?,
        description_ar = ?, subject_id = ?, price_cents = ?, level = ?, updated_at = datetime('now')
      WHERE id = ?`,
    String(req.body.title_en || course.title_en).trim(), String(req.body.title_ar || ''),
    String(req.body.summary_en || ''), String(req.body.summary_ar || ''),
    String(req.body.description_en || ''), String(req.body.description_ar || ''),
    intOr(req.body.subject_id, null) || null, price, level, course.id,
  );
  res.redirect(`/studio/${course.id}?ok=courseSaved`);
});

router.post('/studio/:id/submit', studio, (req, res) => {
  const course = loadOwned(req);
  if (!course) return deny(res);
  run("UPDATE courses SET status = 'pending', submitted_at = datetime('now'), review_note = '', updated_at = datetime('now') WHERE id = ?", course.id);
  res.redirect(`/studio/${course.id}?ok=submitted`);
});

router.post('/studio/:id/section', studio, (req, res) => {
  const course = loadOwned(req);
  if (!course) return deny(res);
  const next = get('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM sections WHERE course_id = ?', course.id).p;
  run('INSERT INTO sections (course_id, title_en, title_ar, position) VALUES (?, ?, ?, ?)',
    course.id, String(req.body.title_en || 'Section').trim(), String(req.body.title_ar || ''), next);
  touch(course.id);
  res.redirect(`/studio/${course.id}?ok=sectionAdded#content`);
});

router.post('/studio/section/:sectionId/delete', studio, (req, res) => {
  const section = get('SELECT * FROM sections WHERE id = ?', intOr(req.params.sectionId, 0));
  if (!section) return res.redirect('/studio');
  const course = loadOwned({ ...req, params: { id: section.course_id } });
  if (!course) return deny(res);
  run('DELETE FROM sections WHERE id = ?', section.id);
  res.redirect(`/studio/${course.id}?ok=deleted#content`);
});

router.post('/studio/:id/lecture', studio, upload.single('file'), (req, res, next) => {
  const course = loadOwned(req);
  if (!course) return deny(res);
  try {
    const file = req.file;
    const kind = file ? (file.mimetype === 'application/pdf' ? 'pdf' : 'video') : (req.body.kind === 'pdf' ? 'pdf' : 'video');
    const next = get('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM lectures WHERE course_id = ?', course.id).p;
    run(
      `INSERT INTO lectures (course_id, section_id, kind, title_en, title_ar, video_url, file_path, duration_sec, size_bytes, position, is_preview)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      course.id, intOr(req.body.section_id, null) || null, kind,
      String(req.body.title_en || 'Lecture').trim(), String(req.body.title_ar || ''),
      String(req.body.video_url || '').trim(),
      file ? `upload:${file.filename}` : '',
      intOr(req.body.duration_sec, 0), file ? file.size : 0, next, req.body.is_preview ? 1 : 0,
    );
    touch(course.id);
    res.redirect(`/studio/${course.id}?ok=lectureAdded#content`);
  } catch (err) { next(err); }
});

router.post('/studio/lecture/:lectureId/delete', studio, (req, res) => {
  const lecture = get('SELECT * FROM lectures WHERE id = ?', intOr(req.params.lectureId, 0));
  if (!lecture) return res.redirect('/studio');
  const course = loadOwned({ ...req, params: { id: lecture.course_id } });
  if (!course) return deny(res);
  run('DELETE FROM lectures WHERE id = ?', lecture.id);
  res.redirect(`/studio/${course.id}?ok=deleted#content`);
});

router.post('/studio/:id/quiz', studio, (req, res) => {
  const course = loadOwned(req);
  if (!course) return deny(res);
  const next = get('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM quizzes WHERE course_id = ?', course.id).p;
  run('INSERT INTO quizzes (course_id, title_en, title_ar, description_en, description_ar, pass_percent, position) VALUES (?, ?, ?, ?, ?, ?, ?)',
    course.id, String(req.body.title_en || 'Quiz').trim(), String(req.body.title_ar || ''),
    String(req.body.description_en || ''), String(req.body.description_ar || ''),
    Math.min(100, Math.max(0, intOr(req.body.pass_percent, 60))), next);
  res.redirect(`/studio/${course.id}?ok=quizAdded#quiz`);
});

router.post('/studio/quiz/:quizId/delete', studio, (req, res) => {
  const quiz = get('SELECT * FROM quizzes WHERE id = ?', intOr(req.params.quizId, 0));
  if (!quiz) return res.redirect('/studio');
  const course = loadOwned({ ...req, params: { id: quiz.course_id } });
  if (!course) return deny(res);
  run('DELETE FROM quizzes WHERE id = ?', quiz.id);
  res.redirect(`/studio/${course.id}?ok=deleted#quiz`);
});

router.post('/studio/quiz/:quizId/question', studio, (req, res) => {
  const quiz = get('SELECT * FROM quizzes WHERE id = ?', intOr(req.params.quizId, 0));
  if (!quiz) return res.redirect('/studio');
  const course = loadOwned({ ...req, params: { id: quiz.course_id } });
  if (!course) return deny(res);
  const next = get('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM questions WHERE quiz_id = ?', quiz.id).p;
  const { id: questionId } = run(
    'INSERT INTO questions (quiz_id, prompt_en, prompt_ar, explanation_en, explanation_ar, position) VALUES (?, ?, ?, ?, ?, ?)',
    quiz.id, String(req.body.prompt_en || 'Question').trim(), String(req.body.prompt_ar || ''),
    String(req.body.explanation_en || ''), String(req.body.explanation_ar || ''), next,
  );
  const correct = intOr(req.body.correct, 0);
  for (let i = 0; i < 4; i += 1) {
    const text = String(req.body[`option_${i}`] || '').trim();
    if (!text) continue;
    run('INSERT INTO options (question_id, text_en, text_ar, is_correct, position) VALUES (?, ?, ?, ?, ?)',
      questionId, text, String(req.body[`option_ar_${i}`] || ''), correct === i ? 1 : 0, i);
  }
  res.redirect(`/studio/${course.id}?ok=questionAdded#quiz`);
});

router.post('/studio/question/:questionId/delete', studio, (req, res) => {
  const question = get('SELECT * FROM questions WHERE id = ?', intOr(req.params.questionId, 0));
  if (!question) return res.redirect('/studio');
  const quiz = get('SELECT * FROM quizzes WHERE id = ?', question.quiz_id);
  const course = loadOwned({ ...req, params: { id: quiz.course_id } });
  if (!course) return deny(res);
  run('DELETE FROM questions WHERE id = ?', question.id);
  res.redirect(`/studio/${course.id}?ok=deleted#quiz`);
});

router.post('/studio/:id/announce', studio, async (req, res) => {
  const course = loadOwned(req);
  if (!course) return deny(res);
  const body = String(req.body.body || '').trim();
  if (body) {
    const title = String(req.body.title || res.locals.pick(course, 'title')).trim();
    const result = await announce({ course, title, body, settings: res.locals.settings });
    run('INSERT INTO announcements (course_id, author_id, title, body, channel, status) VALUES (?, ?, ?, ?, ?, ?)',
      course.id, req.user.id, title, body, result.sent ? 'telegram' : 'app', result.sent ? 'sent' : 'stored');
  }
  res.redirect(`/studio/${course.id}?ok=announced#content`);
});

module.exports = router;

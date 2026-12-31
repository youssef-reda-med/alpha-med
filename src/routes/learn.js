'use strict';
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { get, run, all } = require('../db');
const q = require('../queries');
const { requireAuth } = require('../auth');
const { UPLOAD_DIR, ROOT } = require('../db');

const router = express.Router();

/* Lectures store files as "upload:<name>" (data/uploads) or "media:<path>" (shipped seed media). */
function resolveFile(ref) {
  if (!ref) return null;
  if (ref.startsWith('upload:')) return path.join(UPLOAD_DIR, ref.slice(7));
  if (ref.startsWith('media:')) return path.join(ROOT, 'media', ref.slice(6));
  return path.join(UPLOAD_DIR, ref);
}

function embedUrl(url) {
  const yt = String(url).match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0`;
  const vimeo = String(url).match(/vimeo\.com\/(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return null;
}

function videoSource(lecture) {
  if (lecture.file_path) return { type: 'file', src: `/media/video/${lecture.id}` };
  if (lecture.video_url) {
    const embed = embedUrl(lecture.video_url);
    if (embed) return { type: 'embed', src: embed };
    return { type: 'url', src: lecture.video_url };
  }
  return null;
}

function canAccess(user, course, lecture) {
  if (!course) return false;
  if (course.status !== 'published' && (!user || (user.role !== 'admin' && user.id !== course.teacher_id))) return false;
  if (lecture && lecture.is_preview) return true;
  if (!user) return false;
  if (user.role === 'admin' || user.id === course.teacher_id) return true;
  return q.isEnrolled(user.id, course.id);
}

function loadLecture(req) {
  const lecture = get('SELECT * FROM lectures WHERE id = ?', req.params.id);
  if (!lecture) return { lecture: null };
  const course = q.getCourseById(lecture.course_id);
  return { lecture, course };
}

/* ── player ────────────────────────────────────────────────────────────────── */
router.get('/learn/:slug', requireAuth, (req, res, next) => {
  const course = q.getCourseBySlug(req.params.slug);
  if (!course) return next();
  if (!q.isEnrolled(req.user.id, course.id) && req.user.role !== 'admin' && req.user.id !== course.teacher_id) {
    return res.redirect(`/courses/${course.slug}`);
  }
  const nextLecture = q.nextLecture(req.user.id, course.id);
  if (!nextLecture) return res.redirect(`/courses/${course.slug}`);
  res.redirect(`/learn/${course.slug}/${nextLecture.id}`);
});

router.get('/learn/:slug/:lectureId', requireAuth, (req, res, next) => {
  const course = q.getCourseBySlug(req.params.slug);
  if (!course) return next();
  const lecture = get('SELECT * FROM lectures WHERE id = ? AND course_id = ?', req.params.lectureId, course.id);
  if (!lecture) return next();
  if (!canAccess(req.user, course, lecture)) {
    return res.status(403).render('learn-locked', {
      pageTitle: res.locals.t('learn.locked.title'), course, lecture,
    });
  }
  const sections = q.curriculum(course.id);
  const flat = q.lecturesFlat(course.id);
  const idx = flat.findIndex((l) => l.id === lecture.id);
  const progress = q.progressMap(req.user.id, course.id);
  const row = progress.get(lecture.id);
  res.render('learn', {
    pageTitle: res.locals.pick(lecture, 'title'),
    course, lecture, sections, progress,
    quizzes: q.quizzesForCourse(course.id),
    source: videoSource(lecture),
    startAt: row ? Math.round(row.position_sec) : 0,
    completed: Boolean(row && row.completed),
    prev: idx > 0 ? flat[idx - 1] : null,
    next: idx >= 0 && idx < flat.length - 1 ? flat[idx + 1] : null,
    courseProgress: q.courseProgress(req.user.id, course.id),
    enrolled: q.isEnrolled(req.user.id, course.id),
  });
});

/* ── progress ──────────────────────────────────────────────────────────────── */
router.post('/api/progress', requireAuth, (req, res) => {
  const lectureId = Number(req.body.lectureId);
  const lecture = get('SELECT * FROM lectures WHERE id = ?', lectureId);
  if (!lecture) return res.status(404).json({ ok: false, error: 'not_found' });
  const course = q.getCourseById(lecture.course_id);
  if (!canAccess(req.user, course, lecture)) return res.status(403).json({ ok: false, error: 'forbidden' });
  const position = Math.max(0, Number(req.body.position) || 0);
  const completed = req.body.completed ? 1 : 0;
  run(
    `INSERT INTO progress (user_id, lecture_id, course_id, position_sec, completed, updated_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, lecture_id) DO UPDATE SET
       position_sec = excluded.position_sec,
       completed = MAX(progress.completed, excluded.completed),
       updated_at = datetime('now')`,
    req.user.id, lecture.id, course.id, position, completed,
  );
  res.json({ ok: true, course: q.courseProgress(req.user.id, course.id) });
});

/* ── media: streaming + download ───────────────────────────────────────────── */
router.get('/media/video/:id', (req, res) => {
  const { lecture, course } = loadLecture(req);
  if (!lecture || !lecture.file_path) return res.status(404).end();
  if (!canAccess(req.user, course, lecture)) return res.status(403).end();
  const file = resolveFile(lecture.file_path);
  if (!file || !fs.existsSync(file)) return res.status(404).end();
  const stat = fs.statSync(file);
  const range = req.headers.range;
  const type = file.endsWith('.mp4') ? 'video/mp4' : file.endsWith('.webm') ? 'video/webm' : 'application/octet-stream';
  if (range) {
    const [startRaw, endRaw] = range.replace(/bytes=/, '').split('-');
    const start = parseInt(startRaw, 10) || 0;
    const end = endRaw ? parseInt(endRaw, 10) : Math.min(start + 4 * 1024 * 1024, stat.size - 1);
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': type,
      'Cache-Control': 'private, max-age=3600',
    });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { 'Content-Length': stat.size, 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600' });
  fs.createReadStream(file).pipe(res);
});

router.get('/media/pdf/:id', (req, res) => {
  const { lecture, course } = loadLecture(req);
  if (!lecture || !lecture.file_path) return res.status(404).end();
  if (!canAccess(req.user, course, lecture)) return res.status(403).end();
  const file = resolveFile(lecture.file_path);
  if (!file || !fs.existsSync(file)) return res.status(404).end();
  res.set('Content-Type', 'application/pdf');
  res.set('Cache-Control', 'private, max-age=3600');
  res.sendFile(file);
});

router.get('/download/:id', requireAuth, (req, res) => {
  const { lecture, course } = loadLecture(req);
  if (!lecture || !lecture.file_path) return res.status(404).end();
  if (!canAccess(req.user, course, lecture)) return res.status(403).end();
  const file = resolveFile(lecture.file_path);
  if (!file || !fs.existsSync(file)) return res.status(404).end();
  const ext = path.extname(file);
  const name = `${res.locals.pick(course, 'title')} - ${res.locals.pick(lecture, 'title')}${ext}`.replace(/[\\/:*?"<>|]/g, '-');
  res.download(file, name);
});

/* ── quizzes ───────────────────────────────────────────────────────────────── */
function loadQuiz(courseId, quizId) {
  const quiz = get('SELECT * FROM quizzes WHERE id = ? AND course_id = ?', quizId, courseId);
  if (!quiz) return null;
  const questions = all('SELECT * FROM questions WHERE quiz_id = ? ORDER BY position, id', quiz.id);
  for (const question of questions) {
    question.options = all('SELECT * FROM options WHERE question_id = ? ORDER BY position, id', question.id);
  }
  return { ...quiz, questions };
}

router.get('/courses/:slug/quiz/:quizId', requireAuth, (req, res, next) => {
  const course = q.getCourseBySlug(req.params.slug);
  if (!course) return next();
  const quiz = loadQuiz(course.id, req.params.quizId);
  if (!quiz) return next();
  const enrolled = q.isEnrolled(req.user.id, course.id) || req.user.role === 'admin' || req.user.id === course.teacher_id;
  if (!enrolled) return res.redirect(`/courses/${course.slug}`);
  const best = get('SELECT MAX(score_percent) AS best FROM quiz_attempts WHERE user_id = ? AND quiz_id = ?', req.user.id, quiz.id);
  res.render('quiz', { pageTitle: res.locals.pick(quiz, 'title'), course, quiz, best: best ? best.best : null });
});

router.post('/courses/:slug/quiz/:quizId', requireAuth, (req, res, next) => {
  const course = q.getCourseBySlug(req.params.slug);
  if (!course) return next();
  const quiz = loadQuiz(course.id, req.params.quizId);
  if (!quiz) return next();
  if (!q.isEnrolled(req.user.id, course.id) && req.user.role !== 'admin' && req.user.id !== course.teacher_id) {
    return res.redirect(`/courses/${course.slug}`);
  }
  const answers = {};
  let correct = 0;
  for (const question of quiz.questions) {
    const chosen = Number(req.body[`q_${question.id}`] || 0);
    answers[question.id] = chosen;
    const right = question.options.find((o) => o.is_correct);
    if (chosen && right && chosen === right.id) correct += 1;
  }
  const total = quiz.questions.length;
  const score = total ? Math.round((correct / total) * 100) : 0;
  run(
    `INSERT INTO quiz_attempts (user_id, quiz_id, course_id, correct_count, total_count, score_percent, answers_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    req.user.id, quiz.id, course.id, correct, total, score, JSON.stringify(answers),
  );
  res.render('quiz-result', {
    pageTitle: res.locals.pick(quiz, 'title'), course, quiz, answers, correct, total, score,
    passed: score >= quiz.pass_percent,
  });
});

module.exports = router;
module.exports.videoSource = videoSource;

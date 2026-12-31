'use strict';
const { all, get } = require('./db');

/* ── subjects ──────────────────────────────────────────────────────────────── */
function subjectsWithCounts() {
  return all(`
    SELECT s.*, (SELECT COUNT(*) FROM courses c WHERE c.subject_id = s.id AND c.status = 'published') AS course_count
      FROM subjects s ORDER BY s.position, s.id`);
}

function allSubjects() {
  return all('SELECT * FROM subjects ORDER BY position, id');
}

/* ── course listing ────────────────────────────────────────────────────────── */
const COURSE_FIELDS = `
  c.*, u.name AS teacher_name, u.headline_en AS teacher_headline_en, u.headline_ar AS teacher_headline_ar,
  s.name_en AS subject_en, s.name_ar AS subject_ar, s.slug AS subject_slug, s.icon AS subject_icon,
  (SELECT COUNT(*) FROM lectures l WHERE l.course_id = c.id) AS lecture_count,
  (SELECT COALESCE(SUM(l.duration_sec), 0) FROM lectures l WHERE l.course_id = c.id) AS total_seconds,
  (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS student_count`;

function listCourses(opts = {}) {
  const { subject, q, level, price, sort = 'newest', teacherId, status, limit = 60 } = opts;
  const where = [];
  const params = [];
  if (status) { where.push('c.status = ?'); params.push(status); }
  else where.push("c.status = 'published'");
  if (subject) { where.push('s.slug = ?'); params.push(subject); }
  if (level) { where.push('c.level = ?'); params.push(level); }
  if (price === 'free') where.push('c.price_cents = 0');
  if (price === 'paid') where.push('c.price_cents > 0');
  if (teacherId) { where.push('c.teacher_id = ?'); params.push(teacherId); }
  if (q) {
    where.push('(c.title_en LIKE ? OR c.title_ar LIKE ? OR c.summary_en LIKE ? OR c.summary_ar LIKE ? OR u.name LIKE ? OR s.name_en LIKE ? OR s.name_ar LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like, like, like, like);
  }
  const order = {
    newest: 'c.published_at DESC, c.id DESC',
    popular: 'student_count DESC, c.id DESC',
    priceAsc: 'c.price_cents ASC, c.id DESC',
    priceDesc: 'c.price_cents DESC, c.id DESC',
  }[sort] || 'c.published_at DESC, c.id DESC';

  return all(`
    SELECT ${COURSE_FIELDS}
      FROM courses c
      JOIN users u ON u.id = c.teacher_id
      LEFT JOIN subjects s ON s.id = c.subject_id
     WHERE ${where.join(' AND ')}
     ORDER BY ${order}
     LIMIT ?`, ...params, limit);
}

function getCourseBySlug(slug) {
  return get(`
    SELECT ${COURSE_FIELDS}, u.bio_en AS teacher_bio_en, u.bio_ar AS teacher_bio_ar, u.id AS teacher_id
      FROM courses c
      JOIN users u ON u.id = c.teacher_id
      LEFT JOIN subjects s ON s.id = c.subject_id
     WHERE c.slug = ?`, slug);
}

function getCourseById(id) {
  return get(`
    SELECT ${COURSE_FIELDS}, u.bio_en AS teacher_bio_en, u.bio_ar AS teacher_bio_ar
      FROM courses c
      JOIN users u ON u.id = c.teacher_id
      LEFT JOIN subjects s ON s.id = c.subject_id
     WHERE c.id = ?`, id);
}

/* ── curriculum ────────────────────────────────────────────────────────────── */
function curriculum(courseId) {
  const sections = all('SELECT * FROM sections WHERE course_id = ? ORDER BY position, id', courseId);
  const lectures = all('SELECT * FROM lectures WHERE course_id = ? ORDER BY position, id', courseId);
  const byId = new Map(sections.map((s) => [s.id, { ...s, lectures: [] }]));
  const loose = { id: null, title_en: '', title_ar: '', lectures: [] };
  for (const lec of lectures) {
    const bucket = lec.section_id && byId.get(lec.section_id);
    (bucket || loose).lectures.push(lec);
  }
  const out = sections.map((s) => byId.get(s.id));
  if (loose.lectures.length) out.push(loose);
  return out;
}

function lecturesFlat(courseId) {
  return all('SELECT * FROM lectures WHERE course_id = ? ORDER BY position, id', courseId);
}

function quizzesForCourse(courseId) {
  return all(`
    SELECT q.*, (SELECT COUNT(*) FROM questions qq WHERE qq.quiz_id = q.id) AS question_count
      FROM quizzes q WHERE q.course_id = ? ORDER BY q.position, q.id`, courseId);
}

function courseTotals(courseId) {
  const row = get(`
    SELECT (SELECT COUNT(*) FROM lectures WHERE course_id = ?) AS lectures,
           (SELECT COALESCE(SUM(duration_sec),0) FROM lectures WHERE course_id = ?) AS seconds,
           (SELECT COUNT(*) FROM enrollments WHERE course_id = ?) AS students`, courseId, courseId, courseId);
  return row || { lectures: 0, seconds: 0, students: 0 };
}

/* ── enrolment & progress ──────────────────────────────────────────────────── */
function enrollmentFor(userId, courseId) {
  if (!userId) return null;
  return get('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?', userId, courseId);
}

function isEnrolled(userId, courseId) {
  const row = enrollmentFor(userId, courseId);
  return Boolean(row && row.payment_status !== 'pending');
}

function progressMap(userId, courseId) {
  const rows = all('SELECT lecture_id, position_sec, completed FROM progress WHERE user_id = ? AND course_id = ?', userId, courseId);
  const map = new Map();
  for (const r of rows) map.set(r.lecture_id, r);
  return map;
}

function courseProgress(userId, courseId) {
  const totals = get(
    `SELECT (SELECT COUNT(*) FROM lectures WHERE course_id = ?) AS total,
            (SELECT COUNT(*) FROM progress p JOIN lectures l ON l.id = p.lecture_id
              WHERE p.user_id = ? AND p.course_id = ? AND p.completed = 1) AS done`,
    courseId, userId, courseId,
  );
  const total = totals ? Number(totals.total) : 0;
  const done = totals ? Number(totals.done) : 0;
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
}

function myCourses(userId) {
  return all(`
    SELECT c.id, c.slug, c.title_en, c.title_ar, c.cover_a, c.cover_b, c.level, c.price_cents,
           u.name AS teacher_name,
           (SELECT COUNT(*) FROM lectures l WHERE l.course_id = c.id) AS total,
           (SELECT COUNT(*) FROM progress p JOIN lectures l ON l.id = p.lecture_id
             WHERE p.user_id = ? AND p.course_id = c.id AND p.completed = 1) AS done,
           e.created_at AS enrolled_at
      FROM enrollments e
      JOIN courses c ON c.id = e.course_id
      JOIN users u ON u.id = c.teacher_id
     WHERE e.user_id = ? AND e.payment_status != 'pending'
     ORDER BY e.created_at DESC`, userId, userId);
}

function nextLecture(userId, courseId) {
  const rows = lecturesFlat(courseId);
  if (!rows.length) return null;
  const done = new Set(
    all('SELECT lecture_id FROM progress WHERE user_id = ? AND course_id = ? AND completed = 1', userId, courseId)
      .map((r) => r.lecture_id),
  );
  return rows.find((l) => !done.has(l.id)) || rows[0];
}

function studentStats(userId) {
  const row = get(`
    SELECT (SELECT COUNT(*) FROM enrollments WHERE user_id = ? AND payment_status != 'pending') AS courses,
           (SELECT COUNT(*) FROM progress WHERE user_id = ? AND completed = 1) AS lectures_done,
           (SELECT COUNT(*) FROM quiz_attempts WHERE user_id = ?) AS attempts,
           (SELECT COALESCE(ROUND(AVG(score_percent)),0) FROM quiz_attempts WHERE user_id = ?) AS avg_score`,
    userId, userId, userId, userId);
  return row || { courses: 0, lectures_done: 0, attempts: 0, avg_score: 0 };
}

/* ── platform / teacher / admin aggregates ─────────────────────────────────── */
function platformStats() {
  const row = get(`
    SELECT (SELECT COUNT(*) FROM courses WHERE status = 'published') AS courses,
           (SELECT COUNT(*) FROM lectures l JOIN courses c ON c.id = l.course_id WHERE c.status = 'published') AS lectures,
           (SELECT COUNT(*) FROM users WHERE role = 'student') AS students,
           (SELECT COUNT(*) FROM subjects) AS subjects`);
  return row || { courses: 0, lectures: 0, students: 0, subjects: 0 };
}

function teacherCourses(teacherId) {
  return all(`
    SELECT ${COURSE_FIELDS}
      FROM courses c
      JOIN users u ON u.id = c.teacher_id
      LEFT JOIN subjects s ON s.id = c.subject_id
     WHERE c.teacher_id = ?
     ORDER BY c.updated_at DESC`, teacherId);
}

function teacherStats(teacherId) {
  const row = get(`
    SELECT (SELECT COUNT(*) FROM courses WHERE teacher_id = ?) AS courses,
           (SELECT COUNT(*) FROM courses WHERE teacher_id = ? AND status = 'published') AS published,
           (SELECT COUNT(*) FROM enrollments e JOIN courses c ON c.id = e.course_id
             WHERE c.teacher_id = ? AND e.payment_status != 'pending') AS students,
           (SELECT COALESCE(SUM(e.teacher_share_cents),0) FROM enrollments e JOIN courses c ON c.id = e.course_id
             WHERE c.teacher_id = ? AND e.payment_status = 'paid') AS net,
           (SELECT COALESCE(SUM(e.amount_cents),0) FROM enrollments e JOIN courses c ON c.id = e.course_id
             WHERE c.teacher_id = ? AND e.payment_status = 'paid') AS gross`,
    teacherId, teacherId, teacherId, teacherId, teacherId);
  return row || { courses: 0, published: 0, students: 0, net: 0, gross: 0 };
}

function teacherStudents(teacherId) {
  return all(`
    SELECT u.id, u.name, u.email, c.title_en, c.title_ar, c.slug AS course_slug, e.created_at, e.payment_status,
           (SELECT COUNT(*) FROM lectures l WHERE l.course_id = c.id) AS total,
           (SELECT COUNT(*) FROM progress p JOIN lectures l ON l.id = p.lecture_id
             WHERE p.user_id = u.id AND p.course_id = c.id AND p.completed = 1) AS done
      FROM enrollments e
      JOIN users u ON u.id = e.user_id
      JOIN courses c ON c.id = e.course_id
     WHERE c.teacher_id = ? AND e.payment_status != 'pending'
     ORDER BY e.created_at DESC`, teacherId);
}

function teacherSales(teacherId, limit = 100) {
  return all(`
    SELECT e.*, u.name AS student_name, c.title_en, c.title_ar
      FROM enrollments e
      JOIN users u ON u.id = e.user_id
      JOIN courses c ON c.id = e.course_id
     WHERE c.teacher_id = ? AND e.payment_status = 'paid'
     ORDER BY e.created_at DESC LIMIT ?`, teacherId, limit);
}

function adminStats() {
  const row = get(`
    SELECT (SELECT COUNT(*) FROM users WHERE role = 'teacher') AS teachers,
           (SELECT COUNT(*) FROM users WHERE role = 'student') AS students,
           (SELECT COUNT(*) FROM courses WHERE status = 'published') AS live_courses,
           (SELECT COUNT(*) FROM courses WHERE status = 'pending') AS pending,
           (SELECT COUNT(*) FROM enrollments WHERE payment_status = 'paid') AS paid_enrolments,
           (SELECT COALESCE(SUM(amount_cents),0) FROM enrollments WHERE payment_status = 'paid') AS gross,
           (SELECT COALESCE(SUM(platform_fee_cents),0) FROM enrollments WHERE payment_status = 'paid') AS platform_fees,
           (SELECT COALESCE(SUM(amount_cents),0) FROM teacher_invoices WHERE status = 'paid') AS subscription_revenue`);
  return row;
}

function pendingCourses() {
  return all(`
    SELECT ${COURSE_FIELDS}, u.email AS teacher_email
      FROM courses c
      JOIN users u ON u.id = c.teacher_id
      LEFT JOIN subjects s ON s.id = c.subject_id
     WHERE c.status = 'pending'
     ORDER BY c.submitted_at ASC, c.id ASC`);
}

function allTeachers() {
  return all(`
    SELECT u.*,
      (SELECT COUNT(*) FROM courses c WHERE c.teacher_id = u.id) AS course_count,
      (SELECT COUNT(*) FROM courses c WHERE c.teacher_id = u.id AND c.status = 'published') AS published_count,
      (SELECT COUNT(*) FROM enrollments e JOIN courses c ON c.id = e.course_id
        WHERE c.teacher_id = u.id AND e.payment_status != 'pending') AS student_count,
      (SELECT COALESCE(SUM(e.amount_cents),0) FROM enrollments e JOIN courses c ON c.id = e.course_id
        WHERE c.teacher_id = u.id AND e.payment_status = 'paid') AS gross,
      (SELECT COALESCE(SUM(e.platform_fee_cents),0) FROM enrollments e JOIN courses c ON c.id = e.course_id
        WHERE c.teacher_id = u.id AND e.payment_status = 'paid') AS platform_fee
    FROM users u WHERE u.role = 'teacher' ORDER BY u.name`);
}

function allStudents() {
  return all(`
    SELECT u.*,
      (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id AND e.payment_status != 'pending') AS course_count,
      (SELECT COUNT(*) FROM progress p WHERE p.user_id = u.id AND p.completed = 1) AS lectures_done,
      (SELECT COALESCE(ROUND(AVG(score_percent)),0) FROM quiz_attempts a WHERE a.user_id = u.id) AS avg_score
    FROM users u WHERE u.role = 'student' ORDER BY u.created_at DESC`);
}

function revenueByTeacher() {
  return all(`
    SELECT u.id, u.name, u.email,
      (SELECT COUNT(*) FROM enrollments e JOIN courses c ON c.id = e.course_id
        WHERE c.teacher_id = u.id AND e.payment_status = 'paid') AS sales,
      (SELECT COALESCE(SUM(e.amount_cents),0) FROM enrollments e JOIN courses c ON c.id = e.course_id
        WHERE c.teacher_id = u.id AND e.payment_status = 'paid') AS gross,
      (SELECT COALESCE(SUM(e.platform_fee_cents),0) FROM enrollments e JOIN courses c ON c.id = e.course_id
        WHERE c.teacher_id = u.id AND e.payment_status = 'paid') AS platform_fee,
      (SELECT COALESCE(SUM(e.teacher_share_cents),0) FROM enrollments e JOIN courses c ON c.id = e.course_id
        WHERE c.teacher_id = u.id AND e.payment_status = 'paid') AS teacher_share
    FROM users u WHERE u.role = 'teacher' ORDER BY gross DESC`);
}

function recentEnrollments(limit = 8) {
  return all(`
    SELECT e.*, u.name AS student_name, c.title_en, c.title_ar, t.name AS teacher_name
      FROM enrollments e
      JOIN users u ON u.id = e.user_id
      JOIN courses c ON c.id = e.course_id
      JOIN users t ON t.id = c.teacher_id
     ORDER BY e.created_at DESC LIMIT ?`, limit);
}

function invoicesFor(period) {
  return all(`
    SELECT i.*, u.name AS teacher_name, u.email AS teacher_email
      FROM teacher_invoices i JOIN users u ON u.id = i.teacher_id
     WHERE i.period = ? ORDER BY i.status, u.name`, period);
}

module.exports = {
  subjectsWithCounts, allSubjects, listCourses, getCourseBySlug, getCourseById, curriculum, lecturesFlat,
  quizzesForCourse, courseTotals, enrollmentFor, isEnrolled, progressMap, courseProgress, myCourses,
  nextLecture, studentStats, platformStats, teacherCourses, teacherStats, teacherStudents, teacherSales,
  adminStats, pendingCourses, allTeachers, allStudents, revenueByTeacher, recentEnrollments, invoicesFor,
};

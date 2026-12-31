-- Alpha Med · schema
-- SQLite. Money is stored in minor units (piasters/cents) as integers.

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  role          TEXT    NOT NULL DEFAULT 'student' CHECK (role IN ('student','teacher','admin')),
  status        TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  bio_en        TEXT    NOT NULL DEFAULT '',
  bio_ar        TEXT    NOT NULL DEFAULT '',
  headline_en   TEXT    NOT NULL DEFAULT '',
  headline_ar   TEXT    NOT NULL DEFAULT '',
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subjects (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  slug     TEXT NOT NULL UNIQUE,
  name_en  TEXT NOT NULL,
  name_ar  TEXT NOT NULL,
  icon     TEXT NOT NULL DEFAULT 'book',
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS courses (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  slug           TEXT NOT NULL UNIQUE,
  teacher_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id     INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  title_en       TEXT NOT NULL,
  title_ar       TEXT NOT NULL DEFAULT '',
  summary_en     TEXT NOT NULL DEFAULT '',
  summary_ar     TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  description_ar TEXT NOT NULL DEFAULT '',
  level          TEXT NOT NULL DEFAULT 'beginner' CHECK (level IN ('beginner','intermediate','advanced')),
  price_cents    INTEGER NOT NULL DEFAULT 0,
  currency       TEXT NOT NULL DEFAULT 'EGP',
  status         TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending','published','rejected','archived')),
  review_note    TEXT NOT NULL DEFAULT '',
  cover_a        TEXT NOT NULL DEFAULT '#0b6e69',
  cover_b        TEXT NOT NULL DEFAULT '#08303a',
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  submitted_at   TEXT,
  published_at   TEXT
);

CREATE TABLE IF NOT EXISTS sections (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title_en  TEXT NOT NULL,
  title_ar  TEXT NOT NULL DEFAULT '',
  position  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lectures (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id   INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  section_id  INTEGER REFERENCES sections(id) ON DELETE SET NULL,
  kind        TEXT NOT NULL DEFAULT 'video' CHECK (kind IN ('video','pdf')),
  title_en    TEXT NOT NULL,
  title_ar    TEXT NOT NULL DEFAULT '',
  video_url   TEXT NOT NULL DEFAULT '',
  file_path   TEXT NOT NULL DEFAULT '',
  duration_sec INTEGER NOT NULL DEFAULT 0,
  size_bytes  INTEGER NOT NULL DEFAULT 0,
  position    INTEGER NOT NULL DEFAULT 0,
  is_preview  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quizzes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id    INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title_en     TEXT NOT NULL,
  title_ar     TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  description_ar TEXT NOT NULL DEFAULT '',
  pass_percent INTEGER NOT NULL DEFAULT 60,
  position     INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS questions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id        INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  prompt_en      TEXT NOT NULL,
  prompt_ar      TEXT NOT NULL DEFAULT '',
  explanation_en TEXT NOT NULL DEFAULT '',
  explanation_ar TEXT NOT NULL DEFAULT '',
  position       INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS options (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  text_en     TEXT NOT NULL,
  text_ar     TEXT NOT NULL DEFAULT '',
  is_correct  INTEGER NOT NULL DEFAULT 0,
  position    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS enrollments (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id          INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  payment_status     TEXT NOT NULL DEFAULT 'free' CHECK (payment_status IN ('free','pending','paid')),
  amount_cents       INTEGER NOT NULL DEFAULT 0,
  currency           TEXT NOT NULL DEFAULT 'EGP',
  provider           TEXT NOT NULL DEFAULT '',
  provider_ref       TEXT NOT NULL DEFAULT '',
  platform_fee_cents INTEGER NOT NULL DEFAULT 0,
  teacher_share_cents INTEGER NOT NULL DEFAULT 0,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at            TEXT,
  UNIQUE (user_id, course_id)
);

CREATE TABLE IF NOT EXISTS progress (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lecture_id   INTEGER NOT NULL REFERENCES lectures(id) ON DELETE CASCADE,
  course_id    INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  position_sec REAL NOT NULL DEFAULT 0,
  completed    INTEGER NOT NULL DEFAULT 0,
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, lecture_id)
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quiz_id       INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  course_id     INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  correct_count INTEGER NOT NULL DEFAULT 0,
  total_count   INTEGER NOT NULL DEFAULT 0,
  score_percent INTEGER NOT NULL DEFAULT 0,
  answers_json  TEXT NOT NULL DEFAULT '{}',
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Flat monthly fee invoices, used when settings.revenue_model = 'subscription'.
CREATE TABLE IF NOT EXISTS teacher_invoices (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  period      TEXT NOT NULL,                 -- YYYY-MM
  amount_cents INTEGER NOT NULL DEFAULT 0,
  currency    TEXT NOT NULL DEFAULT 'EGP',
  status      TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due','paid','waived')),
  paid_at     TEXT,
  note        TEXT NOT NULL DEFAULT '',
  UNIQUE (teacher_id, period)
);

CREATE TABLE IF NOT EXISTS announcements (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id  INTEGER REFERENCES courses(id) ON DELETE CASCADE,
  author_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL DEFAULT '',
  body       TEXT NOT NULL,
  channel    TEXT NOT NULL DEFAULT 'app' CHECK (channel IN ('app','telegram')),
  status     TEXT NOT NULL DEFAULT 'sent',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_courses_status   ON courses(status);
CREATE INDEX IF NOT EXISTS idx_courses_teacher  ON courses(teacher_id);
CREATE INDEX IF NOT EXISTS idx_sections_course  ON sections(course_id, position);
CREATE INDEX IF NOT EXISTS idx_lectures_course  ON lectures(course_id, position);
CREATE INDEX IF NOT EXISTS idx_lectures_section ON lectures(section_id, position);
CREATE INDEX IF NOT EXISTS idx_progress_user    ON progress(user_id, course_id);
CREATE INDEX IF NOT EXISTS idx_enroll_course    ON enrollments(course_id);
CREATE INDEX IF NOT EXISTS idx_enroll_user      ON enrollments(user_id);
CREATE INDEX IF NOT EXISTS idx_attempts_user    ON quiz_attempts(user_id, quiz_id);

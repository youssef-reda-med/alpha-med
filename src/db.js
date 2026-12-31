'use strict';
const fs = require('node:fs');
const path = require('node:path');

// node:sqlite is built into Node 22+, so the app needs no native build step.
// It still prints an ExperimentalWarning on load; drop just that one so the
// server log stays readable.
const originalEmit = process.emitWarning;
process.emitWarning = (warning, ...rest) => {
  const message = typeof warning === 'string' ? warning : warning && warning.message;
  if (message && /SQLite is an experimental feature/i.test(message)) return;
  return originalEmit.call(process, warning, ...rest);
};
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'alphamed.db'));
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

function all(sql, ...params) {
  return db.prepare(sql).all(...params);
}
function get(sql, ...params) {
  return db.prepare(sql).get(...params);
}
function run(sql, ...params) {
  const info = db.prepare(sql).run(...params);
  return { changes: Number(info.changes), id: Number(info.lastInsertRowid) };
}
function exec(sql) {
  db.exec(sql);
}
function tx(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

module.exports = { db, all, get, run, exec, tx, DATA_DIR, UPLOAD_DIR, ROOT };

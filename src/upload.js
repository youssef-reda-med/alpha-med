'use strict';
const crypto = require('node:crypto');
const path = require('node:path');
const multer = require('multer');
const { UPLOAD_DIR } = require('./db');

const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 300);

const ALLOWED = new Set([
  'video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska', 'video/ogg',
  'application/pdf',
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().slice(0, 8) || '';
    cb(null, `${Date.now()}-${crypto.randomBytes(5).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED.has(file.mimetype)) return cb(null, true);
    const err = new Error('UNSUPPORTED_FILE');
    err.code = 'UNSUPPORTED_FILE';
    return cb(err);
  },
});

module.exports = { upload, MAX_UPLOAD_MB, ALLOWED };

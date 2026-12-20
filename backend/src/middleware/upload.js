const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { UPLOADS_DIR, isCloudinaryEnabled } = require('../utils/storage');

if (!isCloudinaryEnabled() && !fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/webm', 'audio/mp4',
  'video/mp4', 'video/webm', 'video/quicktime',
  'application/pdf', 'text/plain', 'text/csv', 'text/markdown',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.gif',
  '.mp3', '.wav', '.ogg', '.m4a', '.webm',
  '.mp4', '.mov',
  '.pdf', '.txt', '.csv', '.md', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
]);

const storage = isCloudinaryEnabled()
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
      filename: (_req, file, cb) => {
        const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${uniqueSuffix}${ext}`);
      },
    });

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_MIME_TYPES.has(file.mimetype) && ALLOWED_EXTENSIONS.has(ext)) {
    return cb(null, true);
  }
  const err = new Error(
    `Unsupported file (${file.originalname}). Allowed: JPG/PNG/WEBP/GIF, audio, video, PDF, TXT, CSV, MD, Office docs.`
  );
  err.statusCode = 400;
  return cb(err, false);
};

const matchesMagicBytesBuffer = (buf, bytesRead, ext) => {
  if (bytesRead < 4) return ['.txt', '.csv', '.md'].includes(ext);
  const hex = buf.subarray(0, bytesRead).toString('hex');

  if (ext === '.jpg' || ext === '.jpeg') return hex.startsWith('ffd8ff');
  if (ext === '.png') return hex.startsWith('89504e47');
  if (ext === '.gif') return hex.startsWith('47494638');
  if (ext === '.webp') return buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';
  if (ext === '.pdf') return buf.toString('ascii', 0, 4) === '%PDF';
  if (ext === '.mp3') return hex.startsWith('494433') || hex.startsWith('fffb') || hex.startsWith('fff3');
  if (ext === '.wav') return buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE';
  if (ext === '.ogg') return buf.toString('ascii', 0, 4) === 'OggS';
  if (ext === '.mp4' || ext === '.m4a' || ext === '.mov') return buf.toString('ascii', 4, 8) === 'ftyp';
  if (ext === '.webm') return hex.startsWith('1a45dfa3');
  if (ext === '.docx' || ext === '.xlsx' || ext === '.pptx') return hex.startsWith('504b0304');
  if (ext === '.doc' || ext === '.xls' || ext === '.ppt') return hex.startsWith('d0cf11e0');
  return ['.txt', '.csv', '.md'].includes(ext);
};

const verifyUploadedFile = (req, _res, next) => {
  if (!req.file) return next();
  const ext = path.extname(req.file.originalname).toLowerCase();
  try {
    let ok = false;
    if (req.file.buffer) {
      const head = req.file.buffer.subarray(0, 12);
      ok = matchesMagicBytesBuffer(head, head.length, ext);
    } else if (req.file.path) {
      const fd = fs.openSync(req.file.path, 'r');
      try {
        const buf = Buffer.alloc(12);
        const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
        ok = matchesMagicBytesBuffer(buf, bytesRead, ext);
      } finally {
        fs.closeSync(fd);
      }
    }

    if (!ok) {
      if (req.file.path) fs.unlink(req.file.path, () => {});
      const err = new Error(`File content does not match the declared extension (${ext}).`);
      err.statusCode = 400;
      return next(err);
    }
    return next();
  } catch (err) {
    if (req.file.path) fs.unlink(req.file.path, () => {});
    return next(err);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 25 * 1024 * 1024 },
});

const uploadAvatar = multer({
  storage,
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const isImage =
      ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype) &&
      ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext);
    if (isImage) return cb(null, true);
    const err = new Error('Profile picture must be a JPG, PNG, WEBP, or GIF image.');
    err.statusCode = 400;
    return cb(err, false);
  },
  limits: { fileSize: 5 * 1024 * 1024 },
});

module.exports = { upload, uploadAvatar, verifyUploadedFile };

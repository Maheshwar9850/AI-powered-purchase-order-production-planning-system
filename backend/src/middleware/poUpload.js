import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { sendError } from '../utils/apiResponse.js';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

// Uploaded source documents live outside git (see .gitignore: uploads/)
export const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR || 'uploads');
export const PO_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'purchase-orders');

const ALLOWED_TYPES = {
  'application/pdf': ['.pdf'],
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg']
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdir(PO_UPLOAD_DIR, { recursive: true }, (err) => cb(err, PO_UPLOAD_DIR));
  },
  // Never trust the client file name on disk: random name + validated extension
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
  }
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedExts = ALLOWED_TYPES[file.mimetype];
  if (!allowedExts || !allowedExts.includes(ext)) {
    const err = new Error('Only PDF, PNG or JPG files are accepted.');
    err.code = 'UNSUPPORTED_FILE_TYPE';
    return cb(err);
  }
  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 }
}).single('file');

/**
 * Accepts a single multipart field named "file" and maps multer errors to
 * the API's standard 400 response shape.
 */
export const uploadPurchaseOrderFile = (req, res, next) => {
  upload(req, res, (err) => {
    if (!err) {
      if (!req.file) {
        return sendError(res, 'No file uploaded. Send a PDF, PNG or JPG in the "file" field.', 'FILE_REQUIRED', 400);
      }
      return next();
    }
    if (err.code === 'UNSUPPORTED_FILE_TYPE') {
      return sendError(res, err.message, 'UNSUPPORTED_FILE_TYPE', 400);
    }
    if (err instanceof multer.MulterError) {
      const message = err.code === 'LIMIT_FILE_SIZE'
        ? `File is too large. Maximum size is ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`
        : err.message;
      return sendError(res, message, err.code, 400);
    }
    return next(err);
  });
};

export default uploadPurchaseOrderFile;

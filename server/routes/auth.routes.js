'use strict';
const crypto = require('node:crypto');
const { AppError } = require('../errors');
const { verifyPassword } = require('../password');

function asyncRoute(fn) { return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next); }
function sendData(res, data, status = 200) { return res.status(status).json({ data }); }

function csrf(req, res, next) {
  const origin = req.get('Origin');
  if (origin) {
    try {
      if (new URL(origin).origin !== `${req.protocol}://${req.get('host')}`) {
        return next(new AppError(403, 'CSRF_INVALID', 'Chỉ chấp nhận yêu cầu cùng nguồn.'));
      }
    } catch {
      return next(new AppError(403, 'CSRF_INVALID', 'Nguồn yêu cầu không hợp lệ.'));
    }
  }
  const supplied = req.get('X-CSRF-Token');
  const expected = req.session?.csrfToken;
  const suppliedBytes = Buffer.from(supplied || '');
  const expectedBytes = Buffer.from(expected || '');
  if (!supplied || !expected || suppliedBytes.length !== expectedBytes.length || !crypto.timingSafeEqual(suppliedBytes, expectedBytes)) {
    return next(new AppError(403, 'CSRF_INVALID', 'Mã bảo vệ yêu cầu bị thiếu hoặc không hợp lệ.'));
  }
  next();
}

async function checkCredentials(password, storedHash, { schemaKind, allowPlaintextSeedPasswords }) {
  if (await verifyPassword(password, storedHash)) return true;
  if (schemaKind === 'official' && allowPlaintextSeedPasswords && storedHash && !String(storedHash).startsWith('scrypt:')) {
    const a = Buffer.from(String(password));
    const b = Buffer.from(String(storedHash));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return false;
}

function buildAuthRouter(express, { authDAL, schemaKind = 'demo', allowPlaintextSeedPasswords = false }) {
  const router = express.Router();
  const isDemo = schemaKind !== 'official';

  router.get('/session', (req, res) => {
    if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    sendData(res, { user: req.user || null, csrfToken: req.session.csrfToken, demo: isDemo, schemaKind });
  });

  router.post('/login', csrf, asyncRoute(async (req, res) => {
    if (typeof req.body?.identifier !== 'string' || typeof req.body?.password !== 'string') {
      throw new AppError(422, 'VALIDATION_ERROR', 'Tài khoản và mật khẩu phải là chuỗi.');
    }
    const identifier = req.body.identifier.trim();
    const password = req.body.password;
    if (!identifier || !password) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Vui lòng nhập tài khoản/email/mã số và mật khẩu.');
    }
    const user = await authDAL.findAccountForLogin(identifier);
    const valid = user && user.status === 'Active'
      && (await checkCredentials(password, user.passwordHash, { schemaKind, allowPlaintextSeedPasswords }));
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Thông tin đăng nhập không chính xác hoặc tài khoản đang bị khóa.');
    }
    await new Promise((resolve, reject) => req.session.regenerate((e) => (e ? reject(e) : resolve())));
    req.session.account = user.account;
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    const publicUser = await authDAL.getActiveSessionUser(user.account);
    await new Promise((resolve, reject) => req.session.save((e) => (e ? reject(e) : resolve())));
    sendData(res, { user: publicUser, csrfToken: req.session.csrfToken, demo: isDemo, schemaKind });
  }));

  router.post('/logout', csrf, asyncRoute(async (req, res) => {
    await new Promise((resolve) => req.session.destroy(() => resolve()));
    res.clearCookie('lms.sid');
    sendData(res, { ok: true });
  }));

  return router;
}

module.exports = { buildAuthRouter, asyncRoute, sendData, csrf };

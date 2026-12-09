'use strict';

const express = require('express');
const session = require('express-session');
const path = require('node:path');
const fs = require('node:fs');
const { createAuthDAL } = require('./dal/auth.dal');
const { createUserDAL } = require('./dal/user.dal');
const { createSubjectDAL } = require('./dal/subject.dal');
const { createClassDAL } = require('./dal/class.dal');
const { createGradebookDAL } = require('./dal/gradebook.dal');
const { createAssignmentDAL } = require('./dal/assignment.dal');
const { createDashboardDAL } = require('./dal/dashboard.dal');
const { createSubmissionQuizDAL } = require('./dal/submission-quiz.dal');
const { createMaterialDAL } = require('./dal/material.dal');
const { createAnnouncementDAL } = require('./dal/announcement.dal');
const { createForumDAL } = require('./dal/forum.dal');
const { createContentOrderStore } = require('./content-order');
const { withTransaction } = require('./db');
const { buildApiRouter } = require('./routes/api.routes');
const { AppError, errorHandler } = require('./errors');

function createApp({ pool, config, rootDir = path.resolve(__dirname, '..') } = {}) {
  if (!pool || !config) throw new Error('createApp requires a MySQL pool and validated config.');
  const app = express();
  app.disable('x-powered-by');
  const jsonSmall = express.json({ limit: '64kb' });
  const jsonUpload = express.json({ limit: '8mb' });
  app.use((req, res, next) => (req.path === '/api/files/upload' ? jsonUpload(req, res, next) : jsonSmall(req, res, next)));
  app.use(session({
    name: 'lms.sid', secret: config.sessionSecret, resave: false, saveUninitialized: false, rolling: true,
    cookie: { httpOnly: true, sameSite: 'lax', secure: config.env === 'production', maxAge: config.sessionMaxAgeMs, path: '/' },
  }));
  const dalConfig = { database: config.db.database, demoAck: config.demoSchemaAck, kind: config.schemaKind || 'demo' };
  const uploadsDir = path.join(rootDir, 'uploads');
  const contentOrderStore = createContentOrderStore(
    config.env === 'test' ? null : path.join(uploadsDir, '.content-order.json')
  );
  const authDAL = createAuthDAL(pool, dalConfig);
  const userDAL = createUserDAL(pool, dalConfig, withTransaction);
  const subjectDAL = createSubjectDAL(pool, dalConfig, withTransaction);
  const classDAL = createClassDAL(pool, dalConfig, withTransaction, contentOrderStore);
  const gradebookDAL = createGradebookDAL(pool, dalConfig);
  const assignmentDAL = createAssignmentDAL(pool, dalConfig, withTransaction);
  const dashboardDAL = createDashboardDAL(pool, dalConfig);
  const submissionQuizDAL = createSubmissionQuizDAL(pool, dalConfig, withTransaction);
  const materialDAL = createMaterialDAL(pool, dalConfig, withTransaction, contentOrderStore);
  const announcementDAL = createAnnouncementDAL(pool, dalConfig, withTransaction, contentOrderStore);
  const forumDAL = createForumDAL(pool, dalConfig, withTransaction);

  // Resolve the current account from MySQL for every authenticated request, so a
  // disabled/deleted account loses access even while its old cookie still exists.
  app.use(async (req, _res, next) => {
    if (!req.session.account) return next();
    try {
      req.user = await authDAL.getActiveSessionUser(req.session.account);
      if (!req.user) {
        req.session.destroy(() => {});
        return next();
      }
      next();
    } catch (error) { next(error); }
  });

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ data: { status: 'ok', database: 'ok', demo: true } });
    } catch {
      res.status(503).json({ data: { status: 'degraded', database: 'unavailable', demo: true } });
    }
  });
  app.use('/api', buildApiRouter(express, {
    authDAL, userDAL, subjectDAL, classDAL, gradebookDAL, assignmentDAL, dashboardDAL, submissionQuizDAL,
    materialDAL, announcementDAL, forumDAL,
    uploadsDir,
    schemaKind: config.schemaKind || 'demo',
    allowPlaintextSeedPasswords: Boolean(config.allowPlaintextSeedPasswords),
  }));

  app.use('/assets', express.static(path.join(rootDir, 'assets'), {
    dotfiles: 'deny', fallthrough: true, index: false, immutable: false,
    maxAge: config.env === 'production' ? '1h' : 0,
  }));
  app.get('/', (_req, res) => res.sendFile(path.join(rootDir, 'index.html')));
  app.get(/\.html$/, (req, res, next) => {
    let relative;
    try { relative = decodeURIComponent(req.path).replace(/^\/+/, ''); }
    catch { return next(new AppError(400, 'BAD_PATH', 'Đường dẫn trang không hợp lệ.')); }
    const parts = relative.split(/[\\/]+/);
    const allowedRootPages = new Set(['index.html', 'login.html', 'sitemap.html']);
    const allowedSection = ['admin', 'student', 'lecturer'].includes(parts[0]);
    const target = path.resolve(rootDir, relative);
    const insideRoot = target.startsWith(`${path.resolve(rootDir)}${path.sep}`);
    if (!insideRoot || (!allowedRootPages.has(relative) && !allowedSection) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
      return next(new AppError(404, 'NOT_FOUND', 'Không tìm thấy trang.'));
    }
    res.sendFile(target);
  });
  app.use((req, _res, next) => {
    const api = req.path.startsWith('/api/');
    next(new AppError(404, 'NOT_FOUND', api ? 'Không tìm thấy API.' : 'Không tìm thấy trang.'));
  });
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };

'use strict';

const { AppError } = require('../errors');
const { buildAuthRouter, asyncRoute, sendData, csrf } = require('./auth.routes');

function buildApiRouter(express, deps) {
  const router = express.Router();
  const { authDAL, userDAL, subjectDAL, classDAL, gradebookDAL, assignmentDAL } = deps;
  const requireAuth = (req, _res, next) => req.user
    ? next()
    : next(new AppError(401, 'AUTH_REQUIRED', 'Vui lòng đăng nhập.'));
  const requireAdmin = (req, _res, next) => req.user?.roleKey === 'admin'
    ? next()
    : next(new AppError(req.user ? 403 : 401, req.user ? 'FORBIDDEN' : 'AUTH_REQUIRED', req.user ? 'Chỉ quản trị viên được thực hiện thao tác này.' : 'Vui lòng đăng nhập.'));

  router.use('/users', requireAdmin);
  router.use('/subjects', requireAuth);
  router.use('/departments', requireAdmin);
  router.use('/auth', buildAuthRouter(express, deps));

  router.get('/users', asyncRoute(async (req, res) => {
    const users = await userDAL.listUsers({
      keyword: String(req.query.keyword || ''), role: String(req.query.role || ''), status: String(req.query.status || ''),
    });
    sendData(res, users);
  }));
  router.get('/users/:account', asyncRoute(async (req, res) => {
    const user = await userDAL.getByAccount(req.params.account);
    if (!user) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy người dùng.');
    sendData(res, user);
  }));
  router.post('/users', csrf, asyncRoute(async (req, res) => sendData(res, await userDAL.createUser(req.body || {}), 201)));
  router.patch('/users/:account', csrf, asyncRoute(async (req, res) => sendData(res, await userDAL.updateUser(req.params.account, req.body || {}, req.user.account))));
  router.patch('/users/:account/status', csrf, asyncRoute(async (req, res) => sendData(res, await userDAL.setStatus(req.params.account, req.body?.status, req.user.account))));
  router.delete('/users/:account', csrf, asyncRoute(async (req, res) => sendData(res, await userDAL.deleteUser(req.params.account, req.user.account))));

  router.get('/me', requireAuth, asyncRoute(async (req, res) => sendData(res, req.user)));
  router.patch('/me', requireAuth, csrf, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'student') throw new AppError(403, 'FORBIDDEN', 'Chỉ sinh viên được cập nhật hồ sơ tại đây.');
    sendData(res, await userDAL.updateStudentProfile(req.user.account, req.body || {}));
  }));

  router.get('/subjects', asyncRoute(async (_req, res) => sendData(res, await subjectDAL.listSubjects())));
  router.get('/subjects/:code', asyncRoute(async (req, res) => {
    const subject = await subjectDAL.getByCode(req.params.code);
    if (!subject) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy môn học.');
    sendData(res, subject);
  }));
  router.post('/subjects', requireAdmin, csrf, asyncRoute(async (req, res) => {
    const body = req.body || {};
    sendData(res, await subjectDAL.createSubject({ code: body.code, name: body.name, departmentCode: body.departmentCode }, body.admins), 201);
  }));
  router.patch('/subjects/:code', requireAdmin, csrf, asyncRoute(async (req, res) => {
    const body = req.body || {};
    sendData(res, await subjectDAL.updateSubject(req.params.code, { name: body.name, departmentCode: body.departmentCode }, body.admins));
  }));
  router.delete('/subjects/:code', requireAdmin, csrf, asyncRoute(async (req, res) => sendData(res, await subjectDAL.deleteSubject(req.params.code))));
  router.get('/departments', asyncRoute(async (_req, res) => sendData(res, await subjectDAL.listDepartments())));

  router.get('/my-classes', requireAuth, asyncRoute(async (req, res) => sendData(res, await classDAL.listForUser(req.user))));
  router.get('/classes/access', requireAuth, asyncRoute(async (req, res) => {
    const allowed = await authDAL.checkClassAccess({
      role: req.user.roleKey, userCode: req.user.code,
      classKey: [req.query.subject, req.query.term, req.query.name],
    });
    sendData(res, { allowed });
  }));

  const readClassParams = (query) => {
    const subject = String(query?.subject || '').trim();
    const term = String(query?.term || '').trim();
    const name = String(query?.name || '').trim();
    if (!subject || !term || !name) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Thiếu thông tin lớp học phần (subject, term, name).');
    }
    return { maMon: subject, hocKy: term, tenLop: name };
  };

  router.get('/grades/gpa', requireAuth, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'student') throw new AppError(403, 'FORBIDDEN', 'Chỉ sinh viên xem được GPA cá nhân.');
    const [summary, classes] = await Promise.all([
      gradebookDAL.computeStudentOverallGPA(req.user.code),
      classDAL.listForUser(req.user),
    ]);
    sendData(res, { ...summary, classes });
  }));

  router.get('/grades/student', requireAuth, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'student') throw new AppError(403, 'FORBIDDEN', 'Chỉ sinh viên xem được bảng điểm cá nhân.');
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({ role: 'student', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không thuộc lớp học phần này.');
    sendData(res, await gradebookDAL.getStudentGradeReport(classKey, req.user.code));
  }));

  router.get('/grades/class', requireAuth, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên xem được bảng điểm lớp.');
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({ role: 'lecturer', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    sendData(res, await gradebookDAL.getClassGradebook(classKey));
  }));

  router.get('/grades/detail', requireAuth, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên xem được chi tiết điểm sinh viên.');
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({ role: 'lecturer', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    const mssv = String(req.query.mssv || '').trim();
    if (mssv) {
      const enrolled = await authDAL.checkClassAccess({ role: 'student', userCode: mssv, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
      if (!enrolled) throw new AppError(404, 'NOT_FOUND', 'Sinh viên không thuộc lớp học phần này.');
    }
    sendData(res, await gradebookDAL.getStudentGradeReport(classKey, mssv));
  }));

  /* ---------- TV1 (Mai): CRUD Bài tập & Ràng buộc Trọng số (gọi 3 SP 2.1) ---------- */
  const readClassBodyOrQuery = (source) => {
    const subject = String(source?.subject ?? source?.maMon ?? '').trim();
    const term = String(source?.term ?? source?.hocKy ?? '').trim();
    const name = String(source?.name ?? source?.tenLop ?? '').trim();
    if (!subject || !term || !name) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Thiếu thông tin lớp học phần (subject, term, name).');
    }
    return { maMon: subject, hocKy: term, tenLop: name };
  };

  router.get('/assignments', requireAuth, asyncRoute(async (req, res) => {
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({
      role: req.user.roleKey,
      userCode: req.user.code,
      classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop],
    });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập lớp học phần này.');
    const data = await assignmentDAL.listByClass(classKey, {
      loaiBaiTap: req.query.type || req.query.loaiBaiTap || 'ALL',
      tuKhoa: req.query.keyword ?? req.query.tuKhoa ?? '',
      sapXep: req.query.sort || req.query.sapXep || 'HAN_NOP',
    });
    sendData(res, data);
  }));

  router.get('/assignments/:code', requireAuth, asyncRoute(async (req, res) => {
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({
      role: req.user.roleKey,
      userCode: req.user.code,
      classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop],
    });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập lớp học phần này.');
    const detail = await assignmentDAL.getDetail({ ...classKey, maBaiTap: req.params.code });
    if (!detail) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy bài tập trong lớp học phần này.');
    sendData(res, detail);
  }));

  router.post('/assignments', requireAuth, csrf, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên được tạo bài tập hoặc quiz.');
    }
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body);
    const ok = await authDAL.checkClassAccess({
      role: 'lecturer',
      userCode: req.user.code,
      classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop],
    });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    sendData(res, await assignmentDAL.create(classKey, body, req.user.code), 201);
  }));

  const handleAssignmentUpdate = asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên được chỉnh sửa bài tập hoặc quiz.');
    }
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body.subject || body.maMon ? body : req.query);
    const ok = await authDAL.checkClassAccess({
      role: 'lecturer',
      userCode: req.user.code,
      classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop],
    });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    sendData(res, await assignmentDAL.update(classKey, req.params.code, body, req.user.code));
  });
  router.put('/assignments/:code', requireAuth, csrf, handleAssignmentUpdate);
  router.patch('/assignments/:code', requireAuth, csrf, handleAssignmentUpdate);

  router.delete('/assignments/:code', requireAuth, csrf, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên được xóa bài tập hoặc quiz.');
    }
    const classKey = readClassBodyOrQuery(req.query.subject || req.query.maMon ? req.query : req.body);
    const ok = await authDAL.checkClassAccess({
      role: 'lecturer',
      userCode: req.user.code,
      classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop],
    });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    sendData(res, await assignmentDAL.delete(classKey, req.params.code, req.user.code));
  }));

  return router;
}

module.exports = { buildApiRouter };

'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { AppError } = require('../errors');
const { buildAuthRouter, asyncRoute, sendData, csrf } = require('./auth.routes');
const { MIME_MAP, sanitizeBasename, buildGeneratedFile, resolveUploadedFilePath } = require('../files');

function buildApiRouter(express, deps) {
  const router = express.Router();
  const {
    authDAL, userDAL, subjectDAL, classDAL, gradebookDAL, assignmentDAL, dashboardDAL, submissionQuizDAL,
    materialDAL, announcementDAL, forumDAL,
  } = deps;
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
  router.get('/users/:account/delete-info', asyncRoute(async (req, res) => {
    sendData(res, await userDAL.getDeleteInfo(req.params.account, req.user.account));
  }));
  router.get('/users/:account', asyncRoute(async (req, res) => {
    const user = await userDAL.getByAccount(req.params.account);
    if (!user) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy người dùng.');
    sendData(res, user);
  }));
  router.post('/users', csrf, asyncRoute(async (req, res) => sendData(res, await userDAL.createUser(req.body || {}, req.user.account), 201)));
  router.patch('/users/:account', csrf, asyncRoute(async (req, res) => sendData(res, await userDAL.updateUser(req.params.account, req.body || {}, req.user.account))));
  router.patch('/users/:account/status', csrf, asyncRoute(async (req, res) => sendData(res, await userDAL.setStatus(req.params.account, req.body?.status, req.user.account))));
  router.delete('/users/:account', csrf, asyncRoute(async (req, res) => {
    const replacementLecturerCode = String(req.body?.replacementLecturerCode || req.query?.replacementLecturerCode || '').trim();
    sendData(res, await userDAL.deleteUser(req.params.account, req.user.account, { replacementLecturerCode }));
  }));

  router.get('/me', requireAuth, asyncRoute(async (req, res) => sendData(res, req.user)));
  router.patch('/me', requireAuth, csrf, asyncRoute(async (req, res) => {
    if (!['student', 'lecturer'].includes(req.user.roleKey)) {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ sinh viên và giảng viên được cập nhật hồ sơ cá nhân tại đây.');
    }
    sendData(res, await userDAL.updateOwnProfile(req.user.account, req.body || {}));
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

  /* ---------- TV5 (Như): Quản lý Lớp học phần (SP2 2.3), Thành viên & Dashboard/Thông báo ---------- */
  router.get('/classes', requireAdmin, asyncRoute(async (req, res) => {
    const [classes, terms] = await Promise.all([
      classDAL.listAllClasses({
        hocKy: req.query.term ?? req.query.hocKy ?? '',
        trangThai: req.query.status ?? req.query.trangThai ?? '',
        tuKhoa: req.query.keyword ?? req.query.tuKhoa ?? '',
        minSiSo: req.query.minSiSo,
      }),
      classDAL.listDistinctTerms(),
    ]);
    sendData(res, { classes, terms, demoOnly: !['co2014', 'official'].includes(deps.schemaKind) });
  }));

  router.get('/classes/detail', requireAdmin, asyncRoute(async (req, res) => {
    const classKey = readClassParams(req.query);
    const detail = await classDAL.getClassDetail(classKey);
    if (!detail) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');
    sendData(res, detail);
  }));

  router.post('/classes', requireAdmin, csrf, asyncRoute(async (req, res) => {
    sendData(res, await classDAL.createClass(req.body || {}), 201);
  }));

  const handleClassUpdate = asyncRoute(async (req, res) => {
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body.subject || body.maMon ? body : req.query);
    sendData(res, await classDAL.updateClass(classKey, body));
  });
  router.patch('/classes', requireAdmin, csrf, handleClassUpdate);
  router.put('/classes', requireAdmin, csrf, handleClassUpdate);

  router.delete('/classes', requireAdmin, csrf, asyncRoute(async (req, res) => {
    const classKey = readClassBodyOrQuery(req.query.subject || req.query.maMon ? req.query : req.body);
    sendData(res, await classDAL.deleteClass(classKey));
  }));

  router.get('/classes/members', requireAuth, asyncRoute(async (req, res) => {
    if (!['lecturer', 'admin'].includes(req.user.roleKey)) {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên phụ trách hoặc quản trị viên xem được danh sách thành viên lớp.');
    }
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({
      role: req.user.roleKey,
      userCode: req.user.code,
      classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop],
    });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền xem thành viên lớp học phần này.');
    sendData(res, await classDAL.listClassMembers(classKey));
  }));

  router.get('/dashboard/admin', requireAdmin, asyncRoute(async (_req, res) => {
    sendData(res, await dashboardDAL.getAdminStats());
  }));

  router.get('/dashboard/student', requireAuth, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'student') {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ sinh viên xem được mốc thời gian học tập cá nhân.');
    }
    const timeline = await dashboardDAL.getStudentTimeline(req.user.code);
    sendData(res, { timeline, demoOnly: !['co2014', 'official'].includes(deps.schemaKind) });
  }));

  router.get('/dashboard/lecturer', requireAuth, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên xem được thống kê bài chờ chấm.');
    }
    sendData(res, await dashboardDAL.getLecturerPendingGrading(req.user.code, {
      hocKy: req.query.term ?? req.query.hocKy ?? '',
      minPending: req.query.minPending,
    }));
  }));

  router.get('/notifications', requireAuth, asyncRoute(async (req, res) => {
    sendData(res, await dashboardDAL.getNotificationsForUser(req.user));
  }));

  /* ---------- TV3 (Thư): Nộp bài file, Làm Quiz (fn_TinhDiemCuoiQuiz) & Chấm điểm hàng loạt ---------- */
  router.get('/submissions/file', requireAuth, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'student') {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ sinh viên xem được bài nộp cá nhân tại đây.');
    }
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({ role: 'student', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không thuộc lớp học phần này.');
    const maBaiTap = String(req.query.item || req.query.maBaiTap || '').trim() || null;
    sendData(res, await submissionQuizDAL.getFileSubmission({ ...classKey, maBaiTap }, req.user.code));
  }));

  router.post('/submissions/file', requireAuth, csrf, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'student') {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ sinh viên mới được nộp bài tập.');
    }
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body);
    const ok = await authDAL.checkClassAccess({ role: 'student', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không thuộc lớp học phần này.');
    const maBaiTap = String(body.item || body.maBaiTap || '').trim() || null;
    sendData(res, await submissionQuizDAL.upsertFileSubmission({ ...classKey, maBaiTap }, req.user.code, body), 201);
  }));

  router.delete('/submissions/file', requireAuth, csrf, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'student') {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ sinh viên mới được xóa bài nộp cá nhân.');
    }
    const source = req.query.subject || req.query.maMon ? req.query : req.body;
    const classKey = readClassBodyOrQuery(source);
    const ok = await authDAL.checkClassAccess({ role: 'student', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không thuộc lớp học phần này.');
    const maBaiTap = String(source?.item || source?.maBaiTap || '').trim();
    if (!maBaiTap) throw new AppError(422, 'VALIDATION_ERROR', 'Thiếu mã bài tập (item).');
    sendData(res, await submissionQuizDAL.deleteFileSubmission({ ...classKey, maBaiTap }, req.user.code));
  }));

  router.get('/quiz/attempts', requireAuth, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'student') {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ sinh viên xem được lịch sử làm bài Quiz tại đây.');
    }
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({ role: 'student', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không thuộc lớp học phần này.');
    const maBaiTap = String(req.query.item || req.query.maBaiTap || '').trim() || null;
    sendData(res, await submissionQuizDAL.listQuizAttempts({ ...classKey, maBaiTap }, req.user.code));
  }));

  router.post('/quiz/attempts', requireAuth, csrf, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'student') {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ sinh viên mới được thực hiện bài làm Quiz.');
    }
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body);
    const ok = await authDAL.checkClassAccess({ role: 'student', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không thuộc lớp học phần này.');
    const maBaiTap = String(body.item || body.maBaiTap || '').trim() || null;
    sendData(res, await submissionQuizDAL.createQuizAttempt({ ...classKey, maBaiTap }, req.user.code, body), 201);
  }));

  router.get('/submissions/grading', requireAuth, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên mới được xem trang chấm điểm lớp.');
    }
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({ role: 'lecturer', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    const base = await submissionQuizDAL.listClassItemsForGrading(classKey);
    if (base.demoOnly || !base.items.length) {
      return sendData(res, { ...base, selected: null, rows: [] });
    }
    const requestedItem = String(req.query.item || req.query.maBaiTap || '').trim();
    const chosen = (requestedItem && base.items.find((x) => x.maBaiTap === requestedItem))
      || base.items.find((x) => x.loaiBaiTap === 'BAI_NOP_FILE')
      || base.items[0];
    const detail = chosen.loaiBaiTap === 'QUIZ'
      ? await submissionQuizDAL.listQuizSummaryForGrading({ ...classKey, maBaiTap: chosen.maBaiTap })
      : await submissionQuizDAL.listFileSubmissionsForGrading({ ...classKey, maBaiTap: chosen.maBaiTap });
    sendData(res, {
      classInfo: base.classInfo,
      items: base.items,
      selected: detail.assignment,
      rows: detail.rows,
      demoOnly: false,
    });
  }));

  router.post('/submissions/grade-batch', requireAuth, csrf, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên mới được lưu bảng điểm chấm.');
    }
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body);
    const ok = await authDAL.checkClassAccess({ role: 'lecturer', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    const maBaiTap = String(body.item || body.maBaiTap || '').trim();
    if (!maBaiTap) throw new AppError(422, 'VALIDATION_ERROR', 'Thiếu mã bài tập/quiz cần chấm (item).');
    sendData(res, await submissionQuizDAL.saveGradesBatch({ ...classKey, maBaiTap }, body.grades));
  }));

  /* ---------- TV2 (Nhân): Học liệu, Thông báo, Diễn đàn & Tổng quan lớp học ---------- */
  router.get('/course/overview', requireAuth, asyncRoute(async (req, res) => {
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({
      role: req.user.roleKey, userCode: req.user.code,
      classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop],
    });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập lớp học phần này.');
    const [classInfo, announcements, materials, assignmentsData, forums] = await Promise.all([
      classDAL.getClassDetail(classKey),
      announcementDAL.listByClass(classKey),
      materialDAL.listByClass(classKey),
      assignmentDAL.listByClass(classKey, { loaiBaiTap: 'ALL', tuKhoa: '', sapXep: 'HAN_NOP' }),
      forumDAL.listForumsByClass(classKey),
    ]);
    sendData(res, {
      classInfo,
      announcements,
      materials,
      assignments: assignmentsData.items || [],
      totalWeight: assignmentsData.totalWeight ?? 0,
      forums,
      demoOnly: Boolean(assignmentsData.demoOnly),
    });
  }));

  router.get('/materials', requireAuth, asyncRoute(async (req, res) => {
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({ role: req.user.roleKey, userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập lớp học phần này.');
    const [classInfo, materials] = await Promise.all([
      classDAL.getClassDetail(classKey),
      materialDAL.listByClass(classKey),
    ]);
    sendData(res, { classInfo, materials, demoOnly: !['co2014', 'official'].includes(deps.schemaKind) });
  }));

  router.post('/materials', requireAuth, csrf, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên mới được tạo học liệu.');
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body);
    const ok = await authDAL.checkClassAccess({ role: 'lecturer', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    sendData(res, await materialDAL.create(classKey, body, req.user.code), 201);
  }));

  const handleMaterialUpdate = asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên mới được sửa học liệu.');
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body.subject || body.maMon ? body : req.query);
    const ok = await authDAL.checkClassAccess({ role: 'lecturer', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    sendData(res, await materialDAL.update({ ...classKey, maHocLieu: req.params.code }, body));
  });
  router.put('/materials/:code', requireAuth, csrf, handleMaterialUpdate);
  router.patch('/materials/:code', requireAuth, csrf, handleMaterialUpdate);

  router.delete('/materials/:code', requireAuth, csrf, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên mới được xóa học liệu.');
    const classKey = readClassBodyOrQuery(req.query.subject || req.query.maMon ? req.query : req.body);
    const ok = await authDAL.checkClassAccess({ role: 'lecturer', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    sendData(res, await materialDAL.delete({ ...classKey, maHocLieu: req.params.code }));
  }));

  router.get('/announcements', requireAuth, asyncRoute(async (req, res) => {
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({ role: req.user.roleKey, userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập lớp học phần này.');
    const [classInfo, announcements] = await Promise.all([
      classDAL.getClassDetail(classKey),
      announcementDAL.listByClass(classKey),
    ]);
    sendData(res, { classInfo, announcements, demoOnly: !['co2014', 'official'].includes(deps.schemaKind) });
  }));

  router.post('/announcements', requireAuth, csrf, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên mới được tạo thông báo.');
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body);
    const ok = await authDAL.checkClassAccess({ role: 'lecturer', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    sendData(res, await announcementDAL.create(classKey, body, req.user.code), 201);
  }));

  const handleAnnouncementUpdate = asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên mới được sửa thông báo.');
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body.subject || body.maMon ? body : req.query);
    const ok = await authDAL.checkClassAccess({ role: 'lecturer', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    sendData(res, await announcementDAL.update({ ...classKey, maThongBao: req.params.code }, body));
  });
  router.put('/announcements/:code', requireAuth, csrf, handleAnnouncementUpdate);
  router.patch('/announcements/:code', requireAuth, csrf, handleAnnouncementUpdate);

  router.delete('/announcements/:code', requireAuth, csrf, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên mới được xóa thông báo.');
    const classKey = readClassBodyOrQuery(req.query.subject || req.query.maMon ? req.query : req.body);
    const ok = await authDAL.checkClassAccess({ role: 'lecturer', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    sendData(res, await announcementDAL.delete({ ...classKey, maThongBao: req.params.code }));
  }));

  router.get('/forums', requireAuth, asyncRoute(async (req, res) => {
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({ role: req.user.roleKey, userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập diễn đàn lớp này.');
    const [classInfo, forums] = await Promise.all([
      classDAL.getClassDetail(classKey),
      forumDAL.listForumsByClass(classKey),
    ]);
    const requestedForum = String(req.query.forum || '').trim();
    const activeForum = (requestedForum && forums.find((f) => f.maForum === requestedForum)) || forums[0] || null;
    const posts = activeForum
      ? await forumDAL.listPostsByForum({ ...classKey, maForum: activeForum.maForum })
      : [];
    sendData(res, { classInfo, forums, activeForum, posts, demoOnly: !['co2014', 'official'].includes(deps.schemaKind) });
  }));

  router.post('/forums', requireAuth, csrf, asyncRoute(async (req, res) => {
    if (req.user.roleKey !== 'lecturer') throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên mới được tạo diễn đàn mới.');
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body);
    const ok = await authDAL.checkClassAccess({ role: 'lecturer', userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không phụ trách lớp học phần này.');
    sendData(res, await forumDAL.createForum(classKey, body, req.user.code), 201);
  }));

  router.get('/forums/post', requireAuth, asyncRoute(async (req, res) => {
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({ role: req.user.roleKey, userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền xem bài viết lớp này.');
    const maForum = String(req.query.forum || '').trim();
    const maBaiViet = String(req.query.post || '').trim();
    if (!maForum || !maBaiViet) throw new AppError(422, 'VALIDATION_ERROR', 'Thiếu mã diễn đàn (forum) hoặc mã bài viết (post).');
    const [classInfo, forums, detail] = await Promise.all([
      classDAL.getClassDetail(classKey),
      forumDAL.listForumsByClass(classKey),
      forumDAL.getPostDetail({ ...classKey, maForum, maBaiViet }),
    ]);
    if (!detail) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy bài viết trong diễn đàn.');
    sendData(res, {
      classInfo,
      forum: forums.find((f) => f.maForum === maForum) || null,
      ...detail,
    });
  }));

  router.post('/forums/posts', requireAuth, csrf, asyncRoute(async (req, res) => {
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body);
    const ok = await authDAL.checkClassAccess({ role: req.user.roleKey, userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền đăng bài trong lớp này.');
    const maForum = String(body.forum || body.maForum || '').trim();
    if (!maForum) throw new AppError(422, 'VALIDATION_ERROR', 'Thiếu mã diễn đàn (forum).');
    sendData(res, await forumDAL.createPost({ ...classKey, maForum }, body, req.user), 201);
  }));

  const handlePostUpdate = asyncRoute(async (req, res) => {
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body.subject || body.maMon ? body : req.query);
    const ok = await authDAL.checkClassAccess({ role: req.user.roleKey, userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền sửa bài viết lớp này.');
    const maForum = String(body.forum || body.maForum || req.query.forum || '').trim();
    if (!maForum) throw new AppError(422, 'VALIDATION_ERROR', 'Thiếu mã diễn đàn (forum).');
    sendData(res, await forumDAL.updatePost({ ...classKey, maForum, maBaiViet: req.params.code }, body, req.user));
  });
  router.put('/forums/posts/:code', requireAuth, csrf, handlePostUpdate);
  router.patch('/forums/posts/:code', requireAuth, csrf, handlePostUpdate);

  router.delete('/forums/posts/:code', requireAuth, csrf, asyncRoute(async (req, res) => {
    const source = req.query.subject || req.query.maMon ? req.query : req.body;
    const classKey = readClassBodyOrQuery(source);
    const ok = await authDAL.checkClassAccess({ role: req.user.roleKey, userCode: req.user.code, classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop] });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền xóa bài viết lớp này.');
    const maForum = String(source?.forum || source?.maForum || '').trim();
    if (!maForum) throw new AppError(422, 'VALIDATION_ERROR', 'Thiếu mã diễn đàn (forum).');
    sendData(res, await forumDAL.deletePost({ ...classKey, maForum, maBaiViet: req.params.code }, req.user));
  }));

  /* ---------- Tệp đính kèm & Học liệu: Tải về & Tải lên ---------- */
  router.get('/files/download', requireAuth, asyncRoute(async (req, res) => {
    const classKey = readClassParams(req.query);
    const ok = await authDAL.checkClassAccess({
      role: req.user.roleKey, userCode: req.user.code,
      classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop],
    });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền tải tệp của lớp học phần này.');

    const requestedFile = String(req.query.file || '').trim();
    const safeName = sanitizeBasename(requestedFile);
    if (!requestedFile || !safeName) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Tên tệp tải về không hợp lệ.');
    }

    const courseLabel = `${classKey.maMon} · HK${classKey.hocKy} · ${classKey.tenLop}`;
    const [assignmentsRes, materialsRes, announcementsRes] = await Promise.all([
      assignmentDAL?.listByClass ? assignmentDAL.listByClass(classKey, { loaiBaiTap: 'ALL', tuKhoa: '', sapXep: 'HAN_NOP' }) : { items: [] },
      materialDAL?.listByClass ? materialDAL.listByClass(classKey) : [],
      announcementDAL?.listByClass ? announcementDAL.listByClass(classKey) : [],
    ]);
    const items = assignmentsRes?.items || [];
    let matchMeta = null;

    const matchName = (entry) => String(entry || '').trim() === requestedFile || sanitizeBasename(entry) === safeName;

    for (const it of items) {
      if (Array.isArray(it.tepDinhKem) && it.tepDinhKem.some(matchName)) {
        matchMeta = {
          title: it.tenBaiTap,
          category: it.loaiBaiTap === 'QUIZ' ? 'Tệp đính kèm Quiz' : 'Đề bài / Tệp đính kèm bài tập',
          details: [
            `Bài tập: ${it.tenBaiTap}`,
            `Trọng số: ${it.trongSo}% | Hạn nộp: ${it.hanNop || '-'}`,
            it.moTa ? `Mô tả: ${it.moTa}` : '',
          ],
        };
        break;
      }
    }

    if (!matchMeta && Array.isArray(materialsRes)) {
      for (const m of materialsRes) {
        if (Array.isArray(m.contents) && m.contents.some(matchName)) {
          matchMeta = {
            title: m.title,
            category: 'Học liệu lớp học',
            details: [
              `Tiêu đề học liệu: ${m.title}`,
              m.teacherName ? `Giảng viên đăng: ${m.teacherName}` : '',
            ],
          };
          break;
        }
      }
    }

    if (!matchMeta && Array.isArray(announcementsRes)) {
      for (const a of announcementsRes) {
        if (Array.isArray(a.contents) && a.contents.some(matchName)) {
          matchMeta = {
            title: a.title,
            category: 'Đính kèm thông báo',
            details: [
              `Thông báo: ${a.title}`,
              a.teacherName ? `Giảng viên đăng: ${a.teacherName}` : '',
            ],
          };
          break;
        }
      }
    }

    if (!matchMeta && ['co2014', 'official'].includes(deps.schemaKind) && submissionQuizDAL) {
      const fileItems = items.filter((it) => it.loaiBaiTap === 'BAI_NOP_FILE');
      for (const it of fileItems) {
        if (req.user.roleKey === 'student' && submissionQuizDAL.getFileSubmission) {
          const subRes = await submissionQuizDAL.getFileSubmission({ ...classKey, maBaiTap: it.maBaiTap }, req.user.code);
          const contents = subRes?.submission?.contents || [];
          if (contents.some(matchName)) {
            matchMeta = {
              title: `${it.tenBaiTap} — Bài nộp của ${req.user.code}`,
              category: 'Tệp bài nộp sinh viên',
              details: [`Bài tập: ${it.tenBaiTap}`, `MSSV: ${req.user.code}`, `Thời gian nộp: ${subRes.submission.thoiGianNop || '-'}`],
            };
            break;
          }
        } else if ((req.user.roleKey === 'lecturer' || req.user.roleKey === 'admin') && submissionQuizDAL.listFileSubmissionsForGrading) {
          const gradeRes = await submissionQuizDAL.listFileSubmissionsForGrading({ ...classKey, maBaiTap: it.maBaiTap });
          const matchedStudent = (gradeRes?.rows || []).find((row) => Array.isArray(row.contents) && row.contents.some(matchName));
          if (matchedStudent) {
            matchMeta = {
              title: `${it.tenBaiTap} — Bài nộp ${matchedStudent.mssv}`,
              category: 'Tệp bài nộp sinh viên',
              details: [`Bài tập: ${it.tenBaiTap}`, `Sinh viên: ${matchedStudent.hoTen} (${matchedStudent.mssv})`],
            };
            break;
          }
        }
      }
    }

    if (!matchMeta) {
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy tệp trong dữ liệu lớp học phần này.');
    }

    const uploadedPath = resolveUploadedFilePath(deps.uploadsDir, classKey, safeName);
    let buffer;
    let contentType;
    if (uploadedPath) {
      buffer = fs.readFileSync(uploadedPath);
      const ext = path.extname(safeName).toLowerCase();
      contentType = MIME_MAP[ext] || 'application/octet-stream';
    } else {
      const generated = buildGeneratedFile({
        filename: safeName,
        title: matchMeta.title,
        courseLabel,
        category: matchMeta.category,
        details: matchMeta.details,
      });
      buffer = generated.buffer;
      contentType = generated.contentType;
    }

    const asciiFallback = safeName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\;\r\n]/g, '_');
    const disposition = req.query.inline === '1' ? 'inline' : 'attachment';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(safeName)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(buffer);
  }));

  router.post('/files/upload', requireAuth, csrf, asyncRoute(async (req, res) => {
    const body = req.body || {};
    const classKey = readClassBodyOrQuery(body);
    const ok = await authDAL.checkClassAccess({
      role: req.user.roleKey, userCode: req.user.code,
      classKey: [classKey.maMon, classKey.hocKy, classKey.tenLop],
    });
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền tải tệp lên lớp học phần này.');
    if (!deps.uploadsDir) throw new AppError(503, 'UPLOAD_DISABLED', 'Chưa cấu hình thư mục lưu tệp.');

    const safeName = sanitizeBasename(body.filename);
    if (!safeName) throw new AppError(422, 'VALIDATION_ERROR', 'Tên tệp không hợp lệ.');
    const rawBase64 = String(body.contentBase64 || '').trim();
    if (!rawBase64) throw new AppError(422, 'VALIDATION_ERROR', 'Thiếu nội dung tệp tải lên.');

    const buffer = Buffer.from(rawBase64, 'base64');
    if (!buffer.length || buffer.length > 5 * 1024 * 1024) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Dung lượng tệp không hợp lệ (tối đa 5 MB).');
    }

    const folderName = sanitizeBasename(`${classKey.maMon}_${classKey.hocKy}_${classKey.tenLop}`);
    const rootResolved = path.resolve(deps.uploadsDir);
    const targetDir = path.resolve(rootResolved, folderName);
    const targetFile = path.resolve(targetDir, safeName);
    if (!targetFile.startsWith(`${rootResolved}${path.sep}`)) {
      throw new AppError(400, 'BAD_PATH', 'Đường dẫn tệp không hợp lệ.');
    }
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(targetFile, buffer);
    sendData(res, { filename: safeName, size: buffer.length }, 201);
  }));

  return router;
}

module.exports = { buildApiRouter };

'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const path = require('node:path');

const { createGradebookDAL } = require('../server/dal/gradebook.dal');
const { createApp } = require('../server/app');
const { hashPassword } = require('../server/password');

function createCo2014MockPool(passwordHash) {
  const users = [
    { TenTaiKhoan: 'dieu.nguyenhuyendieu1009', Email: 'dieu@example.test', Ho: 'Nguyễn Huyền', Ten: 'Diệu', MatKhau: passwordHash, TrangThai: 'Active', studentCode: '240305', lecturerCode: null, adminCode: null },
    { TenTaiKhoan: 'vi.nguyenbk88', Email: 'vi@example.test', Ho: 'Nguyễn Khánh', Ten: 'Vi', MatKhau: passwordHash, TrangThai: 'Active', studentCode: '250001', lecturerCode: null, adminCode: null },
    { TenTaiKhoan: 'phong.vuvan12', Email: 'phong@example.test', Ho: 'Vũ Văn', Ten: 'Phong', MatKhau: passwordHash, TrangThai: 'Active', studentCode: null, lecturerCode: '180115', adminCode: null },
  ];
  const subjects = [{ MaMon: 'CO2013', TenMon: 'Hệ Cơ sở Dữ liệu' }];
  const classes = [{ MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', MaGiangVien: '180115', TrangThai: 'Đang học', SiSo: 2 }];
  const enrollments = [
    { MSSV: '240305', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', DiemTrungBinh: 8.25 },
    { MSSV: '250001', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', DiemTrungBinh: 9.0 },
  ];
  const items = [
    { MaMon_9: 'CO2013', HocKy: '261', TenLop: 'A01', MaBaiTap: 'CO2013_261_A01_BT01', TenBaiTap: 'Kiểm tra nhanh SQL Cơ bản', ThoiGianDang: '2026-10-15 08:00:00', HanNop: '2026-11-10 23:59:00', TrongSo: 20, CachTinhDiem: 'Lần cao nhất' },
    { MaMon_9: 'CO2013', HocKy: '261', TenLop: 'A01', MaBaiTap: 'CO2013_261_A01_BT02', TenBaiTap: 'BTL2: Cài đặt Trigger và Stored Procedure', ThoiGianDang: '2026-11-12 08:00:00', HanNop: '2026-12-05 23:59:00', TrongSo: 30, CachTinhDiem: null },
  ];
  const quizAttempts = [
    { MSSV_4: '240305', MaMon_14: 'CO2013', HocKy: '261', TenLop: 'A01', MaBaiTap: 'CO2013_261_A01_BT01', LanLamThu: 1, ThoiGianBatDau: '2026-11-10 20:00:00', DiemSo: 8.25 },
    { MSSV_4: '250001', MaMon_14: 'CO2013', HocKy: '261', TenLop: 'A01', MaBaiTap: 'CO2013_261_A01_BT01', LanLamThu: 1, ThoiGianBatDau: '2026-11-10 21:00:00', DiemSo: 9.0 },
  ];
  const submissions = [
    { MSSV_5: '250001', MaMon_15: 'CO2013', HocKy: '261', TenLop: 'A01', MaBaiTap: 'CO2013_261_A01_BT02', TrangThaiNop: 'Đã nộp', ThoiGianNop: '2026-12-04 18:00:00', DiemSo: 9.0 },
  ];

  async function execute(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();
    if (q.startsWith('SELECT fn_TinhDiemCuoiQuiz')) {
      const [mssv, maMon, hocKy, tenLop, maBaiTap] = params;
      const scores = quizAttempts
        .filter((a) => a.MSSV_4 === mssv && a.MaMon_14 === maMon && a.HocKy === hocKy && a.TenLop === tenLop && a.MaBaiTap === maBaiTap)
        .map((a) => a.DiemSo);
      return [[{ diemCuoi: scores.length ? Math.max(...scores) : null }]];
    }
    if (q.startsWith('SELECT fn_TinhDiemTrungBinhLop')) {
      const [mssv, maMon, hocKy, tenLop] = params;
      const enr = enrollments.find((e) => e.MSSV === mssv && e.MaMon === maMon && e.HocKy === hocKy && e.TenLop === tenLop);
      return [[{ diemTrungBinh: enr ? enr.DiemTrungBinh : null }]];
    }
    if (q.includes('SELECT u.TenTaiKhoan account FROM NGUOI_DUNG u LEFT JOIN')) {
      const [id] = params;
      const u = users.find((x) => x.TenTaiKhoan.toLowerCase() === String(id).toLowerCase() || x.studentCode === id || x.lecturerCode === id);
      return [u ? [{ account: u.TenTaiKhoan }] : []];
    }
    if (q.includes('a.MaCanBo adminCode,')) {
      const u = users.find((x) => x.TenTaiKhoan === params[0]);
      return [u ? [{ account: u.TenTaiKhoan, email: u.Email, ho: u.Ho, ten: u.Ten, passwordHash: u.MatKhau, status: u.TrangThai, adminCode: u.adminCode, lecturerCode: u.lecturerCode, studentCode: u.studentCode, managerAdminCode: null }] : []];
    }
    if (q.startsWith('SELECT SoDienThoai phone')) return [[]];
    if (q.startsWith('SELECT 1 FROM TV6_CO2014_CLASSES')) {
      const [m, t, n, g] = params;
      return [classes.some((c) => c.MaMon === m && c.HocKy === t && c.TenLop === n && c.MaGiangVien === g) ? [{ 1: 1 }] : []];
    }
    if (q.startsWith('SELECT 1 FROM TV6_CO2014_ENROLLMENTS')) {
      const [m, t, n, s] = params;
      return [enrollments.some((e) => e.MaMon === m && e.HocKy === t && e.TenLop === n && e.MSSV === s) ? [{ 1: 1 }] : []];
    }
    if (q.includes('FROM TV6_CO2014_CLASSES c JOIN MON_HOC m')) {
      if (q.includes('WHERE c.MaMon = ?')) {
        const c = classes.find((x) => x.MaMon === params[0] && x.HocKy === params[1] && x.TenLop === params[2]);
        if (!c) return [[]];
        const lec = users.find((u) => u.lecturerCode === c.MaGiangVien);
        const sub = subjects.find((s) => s.MaMon === c.MaMon);
        return [[{ subject: c.MaMon, term: c.HocKy, name: c.TenLop, status: c.TrangThai, classCount: c.SiSo, teacherCode: c.MaGiangVien, subjectName: sub.TenMon, teacherName: `${lec.Ho} ${lec.Ten}` }]];
      }
      return [classes.filter((c) => c.MaGiangVien === params[0]).map((c) => ({ subject: c.MaMon, term: c.HocKy, name: c.TenLop, status: c.TrangThai, classCount: c.SiSo, subjectName: subjects[0].TenMon }))];
    }
    if (q.includes('FROM TV6_CO2014_ENROLLMENTS t JOIN TV6_CO2014_CLASSES')) {
      return [enrollments.filter((e) => e.MSSV === params[0]).map((e) => ({ subject: e.MaMon, term: e.HocKy, name: e.TenLop, status: 'Đang học', classCount: 2, subjectName: subjects[0].TenMon, average: e.DiemTrungBinh }))];
    }
    if (q.includes('FROM TV6_CO2014_STUDENTS s JOIN NGUOI_DUNG u')) {
      const u = users.find((x) => x.studentCode === params[0]);
      return [u ? [{ mssv: u.studentCode, account: u.TenTaiKhoan, hoTen: `${u.Ho} ${u.Ten}`, email: u.Email }] : []];
    }
    if (q.includes('FROM BAI_TAP bt LEFT JOIN QUIZ q')) {
      return [items.filter((i) => i.MaMon_9 === params[0] && i.HocKy === params[1] && i.TenLop === params[2]).map((i) => ({
        MaBaiTap: i.MaBaiTap, TenBaiTap: i.TenBaiTap, ThoiGianDang: i.ThoiGianDang, HanNop: i.HanNop, TrongSo: i.TrongSo,
        Loai: i.CachTinhDiem ? 'Quiz' : 'Bài nộp', CachTinhDiem: i.CachTinhDiem,
      }))];
    }
    if (q.includes('FROM LAM_QUIZ WHERE MSSV_4')) {
      const [mssv, m, t, n, bt] = params;
      const rows = quizAttempts.filter((a) => a.MSSV_4 === mssv && a.MaMon_14 === m && a.HocKy === t && a.TenLop === n && a.MaBaiTap === bt);
      return [[{ soLan: rows.length, lanCuoi: rows[rows.length - 1]?.ThoiGianBatDau || null }]];
    }
    if (q.includes('FROM NOP_BAI WHERE MSSV_5')) {
      const [mssv, m, t, n, bt] = params;
      const s = submissions.find((x) => x.MSSV_5 === mssv && x.MaMon_15 === m && x.HocKy === t && x.TenLop === n && x.MaBaiTap === bt);
      return [s ? [{ TrangThaiNop: s.TrangThaiNop, ThoiGianNop: s.ThoiGianNop, DiemSo: s.DiemSo }] : []];
    }
    if (q.includes('FROM TV6_CO2014_ENROLLMENTS t JOIN TV6_CO2014_STUDENTS')) {
      return [enrollments.filter((e) => e.MaMon === params[0] && e.HocKy === params[1] && e.TenLop === params[2]).map((e) => {
        const u = users.find((x) => x.studentCode === e.MSSV);
        return { mssv: e.MSSV, hoTen: `${u.Ho} ${u.Ten}`, email: u.Email, diemTrungBinh: e.DiemTrungBinh };
      })];
    }
    if (q.includes('COUNT(*) AS tongSoLopThamGia')) {
      const list = enrollments.filter((e) => e.MSSV === params[0]);
      const avg = list.reduce((a, b) => a + b.DiemTrungBinh, 0) / (list.length || 1);
      return [[{ tongSoLopThamGia: list.length, soLopDaCoDiem: list.length, gpa: list.length ? avg.toFixed(2) : null }]];
    }
    throw new Error('Unexpected SQL in TV4 test pool: ' + q);
  }
  return { query: execute, execute };
}

test('TV4 GradebookDAL computes student report, class gradebook, and GPA using 2.4 functions', async () => {
  const hash = await hashPassword('Demo@12345');
  const pool = createCo2014MockPool(hash);
  const dal = createGradebookDAL(pool, { kind: 'co2014', database: 'tv6_co2014_test_1_1', demoAck: 'I_UNDERSTAND' });

  const report = await dal.getStudentGradeReport({ maMon: 'CO2013', hocKy: '261', tenLop: 'A01' }, '240305');
  assert.equal(report.diemTrungBinh, 8.25);
  assert.equal(report.items.length, 2);
  assert.equal(report.items[0].diem, 8.25);
  assert.equal(report.items[1].trangThai, 'Chưa nộp');

  const gb = await dal.getClassGradebook({ maMon: 'CO2013', hocKy: '261', tenLop: 'A01' });
  assert.equal(gb.students.length, 2);
  assert.equal(gb.students[0].diemThanhPhan.CO2013_261_A01_BT01, 8.25);
  assert.equal(gb.students[1].diemTrungBinh, 9.0);

  const gpa = await dal.computeStudentOverallGPA('240305');
  assert.equal(gpa.gpa, '8.25');
});

test('TV4 API endpoints enforce class access and role permissions', async () => {
  const hash = await hashPassword('Demo@12345');
  const pool = createCo2014MockPool(hash);
  const app = createApp({
    pool,
    config: {
      env: 'test',
      db: { database: 'tv6_co2014_test_1_1' },
      demoSchemaAck: 'I_UNDERSTAND',
      schemaKind: 'co2014',
      sessionSecret: 'tv4-test-session-secret-0123456789',
      sessionMaxAgeMs: 60_000,
    },
    rootDir: path.resolve(__dirname, '..'),
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((res, rej) => { server.once('listening', res); server.once('error', rej); });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    async function loginAndGetClient(identifier) {
      let cookie = '';
      let csrf = '';
      async function call(url, method = 'GET', body) {
        const res = await fetch(base + url, {
          method,
          headers: { ...(cookie ? { Cookie: cookie } : {}), ...(method !== 'GET' ? { 'X-CSRF-Token': csrf } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        const sc = res.headers.getSetCookie?.().find((v) => v.startsWith('lms.sid='));
        if (sc) cookie = sc.split(';', 1)[0];
        const json = await res.json();
        if (json.data?.csrfToken) csrf = json.data.csrfToken;
        return { status: res.status, json };
      }
      await call('/api/auth/session');
      const l = await call('/api/auth/login', 'POST', { identifier, password: 'Demo@12345' });
      assert.equal(l.status, 200);
      return call;
    }

    const stu = await loginAndGetClient('240305');
    assert.equal((await stu('/api/grades/gpa')).json.data.gpa, '8.25');
    assert.equal((await stu('/api/grades/student?subject=CO2013&term=261&name=A01')).json.data.diemTrungBinh, 8.25);
    assert.equal((await stu('/api/grades/class?subject=CO2013&term=261&name=A01')).status, 403);
    assert.equal((await stu('/api/grades/student?subject=OTHER&term=261&name=A01')).status, 403);

    const lec = await loginAndGetClient('180115');
    assert.equal((await lec('/api/grades/class?subject=CO2013&term=261&name=A01')).json.data.students.length, 2);
    assert.equal((await lec('/api/grades/detail?subject=CO2013&term=261&name=A01&mssv=240305')).json.data.diemTrungBinh, 8.25);
    assert.equal((await lec('/api/grades/detail?subject=CO2013&term=261&name=A01&mssv=999999')).status, 404);
  } finally {
    await new Promise((res) => server.close(res));
  }
});

test('TV4 UI templates render student/grades, lecturer/gradebook, lecturer/grade-detail, and student/profile GPA', async () => {
  const source = readFileSync(require.resolve('../assets/app.js'), 'utf8');
  async function render(role, page, user, routes) {
    const events = {};
    const body = { dataset: { role, page, root: '../' }, innerHTML: '' };
    const document = { body, querySelector: () => null, querySelectorAll: () => [], addEventListener: (n, fn) => { (events[n] ||= []).push(fn); } };
    const window = { LMS_API: { request: async (p) => routes[p] ?? { user, csrfToken: 't', schemaKind: 'co2014' } } };
    runInNewContext(source, { document, window, location: { search: '?c=CO2013_261_A01&s=240305', origin: 'http://127.0.0.1:3086', replace: () => {} }, URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, console });
    await events.DOMContentLoaded[0]();
    return body.innerHTML;
  }

  const student = { account: 'dieu', ho: 'Nguyễn Huyền', ten: 'Diệu', name: 'Nguyễn Huyền Diệu', role: 'Sinh viên', roleKey: 'student', code: '240305', phones: ['+84901234567'], status: 'Active', email: 'dieu@example.test' };
  const lecturer = { account: 'phong', ho: 'Vũ Văn', ten: 'Phong', name: 'Vũ Văn Phong', role: 'Giảng viên', roleKey: 'lecturer', code: '180115', phones: [], status: 'Active', email: 'phong@example.test' };
  const cls = [{ subject: 'CO2013', term: '261', name: 'A01', status: 'Đang học', classCount: 2, subjectName: 'Hệ Cơ sở Dữ liệu', average: 8.25 }];

  const sg = await render('student', 'grades', student, {
    '/my-classes': cls,
    '/grades/student?subject=CO2013&term=261&name=A01': {
      classInfo: { teacherName: 'Vũ Văn Phong', classCount: 2 },
      items: [{ maBaiTap: 'BT01', tenBaiTap: 'Quiz 1', loai: 'Quiz', trongSo: 20, trangThai: 'Đã làm', thoiGian: '2026-11-10', diem: 8.25 }],
      diemTrungBinh: 8.25,
      demoOnly: false,
    },
  });
  assert.match(sg, /8\.25/);
  assert.match(sg, /Quiz 1/);
  assert.doesNotMatch(sg, /undefined|NaN|Chức năng chưa tích hợp/);

  const lg = await render('lecturer', 'gradebook', lecturer, {
    '/my-classes': cls,
    '/grades/class?subject=CO2013&term=261&name=A01': {
      classInfo: { teacherName: 'Vũ Văn Phong', classCount: 2 },
      items: [{ maBaiTap: 'BT01', tenBaiTap: 'Quiz 1', trongSo: 20, loai: 'Quiz' }],
      students: [{ mssv: '240305', hoTen: 'Nguyễn Huyền Diệu', diemThanhPhan: { BT01: 8.25 }, diemTrungBinh: 8.25 }],
      demoOnly: false,
    },
  });
  assert.match(lg, /Nguyễn Huyền Diệu/);
  assert.match(lg, /grade-detail\.html/);

  const gd = await render('lecturer', 'grade-detail', lecturer, {
    '/my-classes': cls,
    '/grades/detail?subject=CO2013&term=261&name=A01&mssv=240305': {
      classInfo: { teacherName: 'Vũ Văn Phong', classCount: 2 },
      studentInfo: { mssv: '240305', hoTen: 'Nguyễn Huyền Diệu', email: 'dieu@example.test' },
      items: [{ maBaiTap: 'BT01', tenBaiTap: 'Quiz 1', loai: 'Quiz', trongSo: 20, trangThai: 'Đã làm', thoiGian: '2026-11-10', diem: 8.25 }],
      diemTrungBinh: 8.25,
      demoOnly: false,
    },
  });
  assert.match(gd, /Chi tiết điểm của Nguyễn Huyền Diệu/);
  assert.match(gd, /8\.25/);

  const sp = await render('student', 'profile', student, {
    '/me': student,
    '/grades/gpa': { tongSoLopThamGia: 1, soLopDaCoDiem: 1, gpa: '8.25', classes: cls },
  });
  assert.match(sp, /8\.25 \/ 10\.00/);
  assert.match(sp, /Hệ Cơ sở Dữ liệu/);
});

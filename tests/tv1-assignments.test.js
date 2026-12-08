'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const path = require('node:path');

const { createAssignmentDAL } = require('../server/dal/assignment.dal');
const { createApp } = require('../server/app');
const { hashPassword } = require('../server/password');

function createCo2014AssignmentMockPool(passwordHash) {
  const users = [
    { TenTaiKhoan: 'phong.vuvan12', Email: 'phong@example.test', Ho: 'Vũ Văn', Ten: 'Phong', MatKhau: passwordHash, TrangThai: 'Active', lecturerCode: '180115', studentCode: null, adminCode: null },
    { TenTaiKhoan: 'lap.maidoclaproi', Email: 'lap@example.test', Ho: 'Mai Độc', Ten: 'Lập', MatKhau: passwordHash, TrangThai: 'Active', lecturerCode: '180042', studentCode: null, adminCode: null },
    { TenTaiKhoan: 'dieu.nguyenhuyendieu1009', Email: 'dieu@example.test', Ho: 'Nguyễn Huyền', Ten: 'Diệu', MatKhau: passwordHash, TrangThai: 'Active', lecturerCode: null, studentCode: '240305', adminCode: null },
  ];
  const subjects = [{ MaMon: 'CO2013', TenMon: 'Hệ Cơ sở Dữ liệu' }];
  const classes = [
    { MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', MaGiangVien: '180115', TrangThai: 'Đang học', SiSo: 4 },
    { MaMon: 'CO2013', HocKy: '251', TenLop: 'A01', MaGiangVien: '180115', TrangThai: 'Đã kết thúc', SiSo: 3 },
  ];
  const enrollments = [
    { MSSV: '240305', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', DiemTrungBinh: 8.25 },
  ];
  const assignments = [
    {
      MaBaiTap: 'CO2013_261_A01_BT01', MaMon: 'CO2013', TenMon: 'Hệ Cơ sở Dữ liệu', HocKy: '261', TenLop: 'A01',
      TrangThaiLop: 'Đang học', LoaiBaiTap: 'QUIZ', TenBaiTap: 'Kiểm tra nhanh SQL Cơ bản',
      MoTa: 'Trắc nghiệm SQL.', ThoiGianDang: '2026-10-15 08:00:00', HanNop: '2026-11-10 23:59:00',
      TrongSo: 20, MaGiangVien: '180115', HoTenGiangVien: 'Vũ Văn Phong',
      ThoiLuong: 20, CachTinhDiem: 'Lần cao nhất', SoLanLamToiDa: 2,
      attachments: [], graded: true,
    },
    {
      MaBaiTap: 'CO2013_261_A01_BT02', MaMon: 'CO2013', TenMon: 'Hệ Cơ sở Dữ liệu', HocKy: '261', TenLop: 'A01',
      TrangThaiLop: 'Đang học', LoaiBaiTap: 'BAI_NOP_FILE', TenBaiTap: 'BTL2: Trigger & SP',
      MoTa: 'Nộp file SQL.', ThoiGianDang: '2026-11-12 08:00:00', HanNop: '2026-12-05 23:59:00',
      TrongSo: 30, MaGiangVien: '180115', HoTenGiangVien: 'Vũ Văn Phong',
      ThoiLuong: null, CachTinhDiem: null, SoLanLamToiDa: null,
      attachments: ['CO2013_261_BTL2_Description.pdf'], graded: false,
    },
  ];
  const txLog = [];

  function sqlSignal(message) {
    const err = new Error(message);
    err.errno = 1644;
    err.sqlState = '45000';
    err.sqlMessage = message;
    return err;
  }

  async function execute(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();
    if (q.startsWith('CALL sp_ThemBaiTap')) {
      const [maMon, hocKy, tenLop, maGv, loai, ten, moTa, posted, deadline, trongSo, thoiLuong, cachTinh, maxAtt, tepJson] = params;
      const cls = classes.find((c) => c.MaMon === maMon && c.HocKy === hocKy && c.TenLop === tenLop);
      if (!cls) throw sqlSignal('Lớp học phần không tồn tại trong hệ thống.');
      if (cls.TrangThai !== 'Đang học') throw sqlSignal('Không thể thêm bài tập vì lớp học phần đã kết thúc.');
      if (cls.MaGiangVien !== maGv) throw sqlSignal('Giảng viên không phải là người phụ trách lớp học phần này.');
      if (deadline <= posted) throw sqlSignal('Hạn nộp phải diễn ra sau thời gian đăng bài tập.');
      const curSum = assignments.filter((a) => a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop).reduce((s, x) => s + x.TrongSo, 0);
      if (curSum + Number(trongSo) > 100) throw sqlSignal('Tổng trọng số của lớp vượt 100%.');
      const nextNum = assignments.filter((a) => a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop).length + 1;
      const maBaiTap = `${maMon}_${hocKy}_${tenLop}_BT${String(nextNum).padStart(2, '0')}`;
      assignments.push({
        MaBaiTap: maBaiTap, MaMon: maMon, TenMon: 'Hệ Cơ sở Dữ liệu', HocKy: hocKy, TenLop: tenLop,
        TrangThaiLop: cls.TrangThai, LoaiBaiTap: loai, TenBaiTap: ten, MoTa: moTa,
        ThoiGianDang: posted, HanNop: deadline, TrongSo: Number(trongSo),
        MaGiangVien: maGv, HoTenGiangVien: 'Vũ Văn Phong',
        ThoiLuong: loai === 'QUIZ' ? Number(thoiLuong) : null,
        CachTinhDiem: loai === 'QUIZ' ? cachTinh : null,
        SoLanLamToiDa: loai === 'QUIZ' ? Number(maxAtt) : null,
        attachments: JSON.parse(tepJson || '[]'),
        graded: false,
      });
      return [[[{ MaBaiTap: maBaiTap, LoaiBaiTap: loai, MaMon: maMon, HocKy: hocKy, TenLop: tenLop }]]];
    }
    if (q.startsWith('CALL sp_CapNhatBaiTap')) {
      const [maMon, hocKy, tenLop, maBt, maGv, loai, ten, moTa, posted, deadline, trongSo, thoiLuong, cachTinh, maxAtt, tepJson] = params;
      const it = assignments.find((a) => a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop && a.MaBaiTap === maBt);
      if (!it) throw sqlSignal('Bài tập không tồn tại trong lớp học phần này.');
      if (loai && loai !== it.LoaiBaiTap) throw sqlSignal('Không được phép đổi loại bài tập (QUIZ <-> BAI_NOP_FILE) sau khi đã tạo.');
      const otherSum = assignments.filter((a) => a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop && a.MaBaiTap !== maBt).reduce((s, x) => s + x.TrongSo, 0);
      if (otherSum + Number(trongSo) > 100) throw sqlSignal('Tổng trọng số của lớp vượt 100%.');
      Object.assign(it, {
        TenBaiTap: ten, MoTa: moTa, ThoiGianDang: posted, HanNop: deadline, TrongSo: Number(trongSo),
        attachments: JSON.parse(tepJson || '[]'),
        ...(it.LoaiBaiTap === 'QUIZ' ? { ThoiLuong: Number(thoiLuong), CachTinhDiem: cachTinh, SoLanLamToiDa: Number(maxAtt) } : {}),
      });
      return [[[{ MaBaiTap: maBt, LoaiBaiTap: it.LoaiBaiTap }]]];
    }
    if (q.startsWith('CALL sp_XoaBaiTap')) {
      const [maMon, hocKy, tenLop, maBt] = params;
      const idx = assignments.findIndex((a) => a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop && a.MaBaiTap === maBt);
      if (idx < 0) throw sqlSignal('Bài tập không tồn tại trong lớp học phần này.');
      if (assignments[idx].graded) throw sqlSignal('Không thể xóa bài tập vì đã có sinh viên được chấm điểm Quiz (bảo toàn bảng điểm).');
      assignments.splice(idx, 1);
      return [[[{ MaBaiTap: maBt, DaXoa: 1 }]]];
    }
    if (q.startsWith('CALL sp_TimKiemBaiTapTheoLop')) {
      const [maMon, hocKy, tenLop, loai, keyword] = params;
      const rows = assignments.filter((a) =>
        a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop &&
        (loai === 'ALL' || a.LoaiBaiTap === loai) &&
        (!keyword || a.TenBaiTap.toLowerCase().includes(String(keyword).toLowerCase()))
      );
      return [[rows]];
    }
    if (q.includes('SELECT b.MaBaiTap,') && q.includes('WHERE b.MaMon_9 = ? AND b.HocKy = ? AND b.TenLop = ? AND b.MaBaiTap = ?')) {
      const [maMon, hocKy, tenLop, maBt] = params;
      const it = assignments.find((a) => a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop && a.MaBaiTap === maBt);
      return [it ? [it] : []];
    }
    if (q.includes('FROM TEP_BAI_TAP')) {
      const [maMon, hocKy, tenLop, maBt] = params;
      const matched = assignments.filter((a) => a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop && (!maBt || a.MaBaiTap === maBt));
      const rows = matched.flatMap((a) => a.attachments.map((f) => ({ MaBaiTap: a.MaBaiTap, TepDinhKem: f })));
      return [rows];
    }
    if (q.includes('FROM LAM_QUIZ') && q.includes('UNION')) {
      const [maMon, hocKy, tenLop] = params;
      return [assignments.filter((a) => a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop && a.graded).map((a) => ({ MaBaiTap: a.MaBaiTap }))];
    }
    if (q.includes('COALESCE(SUM(TrongSo), 0)')) {
      const [maMon, hocKy, tenLop] = params;
      const sum = assignments.filter((a) => a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop).reduce((s, x) => s + x.TrongSo, 0);
      return [[{ tongTrongSo: sum }]];
    }
    if (q.includes('SELECT u.TenTaiKhoan account FROM NGUOI_DUNG u LEFT JOIN')) {
      const [id] = params;
      const u = users.find((x) => x.TenTaiKhoan.toLowerCase() === String(id).toLowerCase() || x.lecturerCode === id || x.studentCode === id);
      return [u ? [{ account: u.TenTaiKhoan }] : []];
    }
    if (q.includes('a.MaCanBo adminCode,')) {
      const u = users.find((x) => x.TenTaiKhoan === params[0]);
      return [u ? [{ account: u.TenTaiKhoan, email: u.Email, ho: u.Ho, ten: u.Ten, passwordHash: u.MatKhau, status: u.TrangThai, adminCode: u.adminCode, lecturerCode: u.lecturerCode, studentCode: u.studentCode, managerAdminCode: null }] : []];
    }
    if (q.startsWith('SELECT SoDienThoai phone')) return [[]];
    if (q.startsWith('SELECT 1 FROM TV6_CO2014_CLASSES')) {
      const [m, t, n, g] = params;
      return [classes.some((c) => c.MaMon === m && c.HocKy === t && c.TenLop === n && (!g || c.MaGiangVien === g)) ? [{ 1: 1 }] : []];
    }
    if (q.startsWith('SELECT 1 FROM TV6_CO2014_ENROLLMENTS')) {
      const [m, t, n, s] = params;
      return [enrollments.some((e) => e.MaMon === m && e.HocKy === t && e.TenLop === n && e.MSSV === s) ? [{ 1: 1 }] : []];
    }
    if (q.includes('FROM TV6_CO2014_CLASSES c JOIN MON_HOC m')) {
      if (q.includes('WHERE c.MaMon = ?')) {
        const c = classes.find((x) => x.MaMon === params[0] && x.HocKy === params[1] && x.TenLop === params[2]);
        if (!c) return [[]];
        return [[{ subject: c.MaMon, term: c.HocKy, name: c.TenLop, status: c.TrangThai, classCount: c.SiSo, teacherCode: c.MaGiangVien, subjectName: subjects[0].TenMon, teacherName: 'Vũ Văn Phong' }]];
      }
      return [classes.filter((c) => c.MaGiangVien === params[0]).map((c) => ({ subject: c.MaMon, term: c.HocKy, name: c.TenLop, status: c.TrangThai, classCount: c.SiSo, subjectName: subjects[0].TenMon }))];
    }
    throw new Error('Unexpected SQL in TV1 mock pool: ' + q);
  }

  const conn = {
    query: execute,
    execute,
    beginTransaction: async () => txLog.push('begin'),
    commit: async () => txLog.push('commit'),
    rollback: async () => txLog.push('rollback'),
    release: () => txLog.push('release'),
  };
  return {
    query: execute,
    execute,
    getConnection: async () => conn,
    txLog,
  };
}

test('TV1 AssignmentDAL executes create/update/delete via 3 SPs inside transactions and rolls back on SIGNAL 45000', async () => {
  const hash = await hashPassword('Demo@12345');
  const pool = createCo2014AssignmentMockPool(hash);
  const dal = createAssignmentDAL(pool, { kind: 'co2014', database: 'tv6_co2014_test_1_1', demoAck: 'I_UNDERSTAND' });
  const cls = { maMon: 'CO2013', hocKy: '261', tenLop: 'A01' };

  const created = await dal.create(cls, {
    loaiBaiTap: 'BAI_NOP_FILE',
    tenBaiTap: 'Lab 3: Indexing',
    moTa: 'Tối ưu truy vấn.',
    thoiGianDang: '2026-11-20T08:00',
    hanNop: '2026-12-15T23:59',
    trongSo: 25,
    tepDinhKem: ['lab3.pdf', 'template.docx'],
  }, '180115');
  assert.equal(created.ok, true);
  assert.equal(created.assignment.maBaiTap, 'CO2013_261_A01_BT03');
  assert.deepEqual(created.assignment.tepDinhKem, ['lab3.pdf', 'template.docx']);
  assert.deepEqual(pool.txLog.slice(-3), ['begin', 'commit', 'release']);

  const updated = await dal.update(cls, 'CO2013_261_A01_BT03', {
    loaiBaiTap: 'BAI_NOP_FILE',
    tenBaiTap: 'Lab 3: Indexing (Updated)',
    moTa: 'Updated',
    thoiGianDang: '2026-11-20 08:00:00',
    hanNop: '2026-12-20 23:59:00',
    trongSo: 35,
    tepDinhKem: ['lab3_v2.pdf'],
  }, '180115');
  assert.equal(updated.assignment.trongSo, 35);
  assert.deepEqual(updated.assignment.tepDinhKem, ['lab3_v2.pdf']);

  // Violating total weight > 100 must roll back transaction and propagate SIGNAL 45000
  await assert.rejects(
    dal.update(cls, 'CO2013_261_A01_BT03', {
      loaiBaiTap: 'BAI_NOP_FILE',
      tenBaiTap: 'Overflow',
      thoiGianDang: '2026-11-20 08:00:00',
      hanNop: '2026-12-20 23:59:00',
      trongSo: 60,
    }, '180115'),
    (err) => err.errno === 1644 && err.sqlState === '45000'
  );
  assert.deepEqual(pool.txLog.slice(-3), ['begin', 'rollback', 'release']);

  const removed = await dal.delete(cls, 'CO2013_261_A01_BT03', '180115');
  assert.equal(removed.ok, true);
  assert.equal(await dal.getDetail({ ...cls, maBaiTap: 'CO2013_261_A01_BT03' }), null);
});

test('TV1 API endpoints enforce role, class access, CSRF, and surface MySQL SIGNAL 45000 messages', async () => {
  const hash = await hashPassword('Demo@12345');
  const pool = createCo2014AssignmentMockPool(hash);
  const app = createApp({
    pool,
    config: {
      env: 'test',
      db: { database: 'tv6_co2014_test_1_1' },
      demoSchemaAck: 'I_UNDERSTAND',
      schemaKind: 'co2014',
      sessionSecret: 'tv1-test-session-secret-0123456789',
      sessionMaxAgeMs: 60_000,
    },
    rootDir: path.resolve(__dirname, '..'),
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((res, rej) => { server.once('listening', res); server.once('error', rej); });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    async function loginAs(identifier) {
      let cookie = '';
      let csrf = '';
      async function call(url, method = 'GET', body) {
        const res = await fetch(base + url, {
          method,
          headers: {
            ...(cookie ? { Cookie: cookie } : {}),
            ...(method !== 'GET' ? { 'X-CSRF-Token': csrf } : {}),
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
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

    const stu = await loginAs('240305');
    assert.equal((await stu('/api/assignments?subject=CO2013&term=261&name=A01')).status, 200);
    assert.equal((await stu('/api/assignments', 'POST', { subject: 'CO2013', term: '261', name: 'A01', loaiBaiTap: 'QUIZ', tenBaiTap: 'Hack' })).status, 403);

    const otherLec = await loginAs('180042');
    assert.equal((await otherLec('/api/assignments', 'POST', { subject: 'CO2013', term: '261', name: 'A01', loaiBaiTap: 'QUIZ', tenBaiTap: 'Wrong class' })).status, 403);

    const lec = await loginAs('180115');
    const created = await lec('/api/assignments', 'POST', {
      subject: 'CO2013', term: '261', name: 'A01',
      loaiBaiTap: 'QUIZ', tenBaiTap: 'Quiz 2', moTa: 'Acid',
      thoiGianDang: '2026-11-20T08:00', hanNop: '2026-12-01T23:59',
      trongSo: 25, thoiLuong: 0, cachTinhDiem: 'Trung bình', soLanLamToiDa: 2,
      tepDinhKem: ['q2.pdf'],
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.data.assignment.maBaiTap, 'CO2013_261_A01_BT03');

    // Attempt to delete graded BT01 -> HTTP 409 BUSINESS_RULE with exact Vietnamese message
    const blocked = await lec('/api/assignments/CO2013_261_A01_BT01?subject=CO2013&term=261&name=A01', 'DELETE');
    assert.equal(blocked.status, 409);
    assert.equal(blocked.json.error.code, 'BUSINESS_RULE');
    assert.match(blocked.json.error.message, /đã có sinh viên được chấm điểm/i);

    // Attempt to switch QUIZ -> BAI_NOP_FILE -> HTTP 409
    const wrongType = await lec('/api/assignments/CO2013_261_A01_BT03', 'PUT', {
      subject: 'CO2013', term: '261', name: 'A01',
      loaiBaiTap: 'BAI_NOP_FILE', tenBaiTap: 'Quiz 2',
      thoiGianDang: '2026-11-20T08:00', hanNop: '2026-12-01T23:59', trongSo: 25,
    });
    assert.equal(wrongType.status, 409);
    assert.match(wrongType.json.error.message, /Không được phép đổi loại bài tập/);

    // Delete newly created ungraded quiz -> 200
    const del = await lec('/api/assignments/CO2013_261_A01_BT03?subject=CO2013&term=261&name=A01', 'DELETE');
    assert.equal(del.status, 200);
  } finally {
    await new Promise((res) => server.close(res));
  }
});

test('TV1 UI renders lecturer/assignments and lecturer/assignment-form and displays MySQL errors', async () => {
  const source = readFileSync(require.resolve('../assets/app.js'), 'utf8');
  const lecturer = { account: 'phong.vuvan12', ho: 'Vũ Văn', ten: 'Phong', name: 'Vũ Văn Phong', role: 'Giảng viên', roleKey: 'lecturer', code: '180115', phones: [], status: 'Active', email: 'phong@example.test' };
  const cls = [{ subject: 'CO2013', term: '261', name: 'A01', status: 'Đang học', classCount: 4, subjectName: 'Hệ Cơ sở Dữ liệu' }];
  const sampleItem = {
    maBaiTap: 'CO2013_261_A01_BT01', maMon: 'CO2013', hocKy: '261', tenLop: 'A01',
    loaiBaiTap: 'QUIZ', loaiLabel: 'Quiz', tenBaiTap: 'Kiểm tra nhanh SQL Cơ bản',
    moTa: 'Trắc nghiệm SQL.', thoiGianDang: '2026-10-15 08:00:00', hanNop: '2026-11-10 23:59:00',
    trongSo: 20, thoiLuong: 20, cachTinhDiem: 'Lần cao nhất', soLanLamToiDa: 2,
    tepDinhKem: ['on_tap.pdf'], tongTrongSoLop: 50, daChamDiem: true,
  };

  async function mountPage(page, search, requestFn) {
    const events = {};
    const body = { dataset: { role: 'lecturer', page, root: '../' }, innerHTML: '' };
    const errBox = { id: page === 'assignment-form' ? 'assignment-form-error' : 'assignments-error', textContent: '', classList: { add() {}, remove() {} } };
    const toastEl = { textContent: '', classList: { add() {}, remove() {} } };
    const document = {
      body,
      createElement: () => toastEl,
      querySelector: (sel) => {
        if (sel === '#assignment-form-error' && page === 'assignment-form') return errBox;
        if (sel === '#assignments-error' && page === 'assignments') return errBox;
        if (sel === '#toast') return toastEl;
        return null;
      },
      querySelectorAll: () => [],
      addEventListener: (name, fn) => { (events[name] ||= []).push(fn); },
    };
    const location = { search, origin: 'http://127.0.0.1:3086', href: '', replace(v) { this.href = v; } };
    const window = { LMS_API: { request: requestFn } };
    runInNewContext(source, { document, window, location, URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, console, confirm: () => true });
    await events.DOMContentLoaded[0]();
    return { body, errBox, toastEl, location, events };
  }

  // 1. Render lecturer/assignments
  const listUi = await mountPage('assignments', '?c=CO2013_261_A01', async (p) => {
    if (p === '/auth/session') return { user: lecturer, csrfToken: 't', schemaKind: 'co2014' };
    if (p === '/my-classes') return cls;
    if (p.startsWith('/assignments?')) return { classInfo: { teacherName: 'Vũ Văn Phong', classCount: 4 }, totalWeight: 50, demoOnly: false, items: [sampleItem] };
    throw new Error('Unexpected ' + p);
  });
  assert.match(listUi.body.innerHTML, /CO2013_261_A01_BT01/);
  assert.match(listUi.body.innerHTML, /50% \/ 100%/);
  assert.match(listUi.body.innerHTML, /data-delete-item="CO2013_261_A01_BT01"/);
  assert.doesNotMatch(listUi.body.innerHTML, /undefined|NaN|Chức năng chưa tích hợp/);

  // 2. Render lecturer/assignment-form (edit mode) and test MySQL error surfacing on submit
  const calls = [];
  const formUi = await mountPage('assignment-form', '?c=CO2013_261_A01&mode=edit&i=CO2013_261_A01_BT01', async (p, opts) => {
    calls.push({ p, opts });
    if (p === '/auth/session') return { user: lecturer, csrfToken: 't', schemaKind: 'co2014' };
    if (p === '/my-classes') return cls;
    if (p.startsWith('/assignments?')) return { classInfo: { teacherName: 'Vũ Văn Phong', classCount: 4 }, totalWeight: 50, demoOnly: false, items: [sampleItem] };
    if (p.startsWith('/assignments/CO2013_261_A01_BT01?')) return sampleItem;
    if (p === '/assignments/CO2013_261_A01_BT01' && opts?.method === 'PUT') {
      const err = new Error('Tổng trọng số của lớp vượt 100% (các bài khác 30%, bài này tối đa 70%).');
      err.status = 409;
      err.code = 'BUSINESS_RULE';
      throw err;
    }
    throw new Error('Unexpected ' + p);
  });
  assert.match(formUi.body.innerHTML, /Chỉnh sửa bài tập.*Kiểm tra nhanh SQL Cơ bản/);
  assert.match(formUi.body.innerHTML, /on_tap\.pdf/);
  assert.match(formUi.body.innerHTML, /<select[^>]*name="kind"[^>]*disabled/);

  const controls = {
    kind: { value: 'quiz' },
    name: { value: 'Quiz 1' },
    desc: { value: 'Desc' },
    weight: { value: '90' },
    posted: { value: '2026-10-15T08:00' },
    deadline: { value: '2026-11-10T23:59' },
    duration: { value: '20' },
    maxAttempts: { value: '2' },
    scoring: { value: 'Lần cao nhất' },
  };
  const fakeForm = {
    id: 'form-assignment',
    dataset: { class: 'CO2013_261_A01', subject: 'CO2013', term: '261', name: 'A01', editCode: 'CO2013_261_A01_BT01', editKind: 'QUIZ' },
    elements: { ...controls, namedItem: (n) => controls[n] || null },
    hasAttribute: () => false,
    matches: (s) => s === 'form',
    querySelectorAll: () => [{ value: 'on_tap.pdf' }],
  };
  formUi.events.submit[0]({ target: fakeForm, preventDefault() {}, stopImmediatePropagation() {} });
  await new Promise((r) => setImmediate(r));
  assert.match(formUi.errBox.textContent, /Tổng trọng số của lớp vượt 100%/);
  assert.equal(formUi.location.href, '');
});

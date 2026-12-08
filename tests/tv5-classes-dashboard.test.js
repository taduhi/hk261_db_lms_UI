'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const path = require('node:path');

const { createClassDAL } = require('../server/dal/class.dal');
const { createDashboardDAL } = require('../server/dal/dashboard.dal');
const { createApp } = require('../server/app');
const { hashPassword } = require('../server/password');

function createCo2014Tv5MockPool(passwordHash) {
  const users = [
    { TenTaiKhoan: 'phuong.buimilsia', Email: 'phuong@example.test', Ho: 'Bùi Thị Bích', Ten: 'Phương', MatKhau: passwordHash, TrangThai: 'Active', adminCode: '00001', lecturerCode: null, studentCode: null },
    { TenTaiKhoan: 'phong.vuvan12', Email: 'phong@example.test', Ho: 'Vũ Văn', Ten: 'Phong', MatKhau: passwordHash, TrangThai: 'Active', adminCode: null, lecturerCode: '180115', studentCode: null },
    { TenTaiKhoan: 'lap.maidoclaproi', Email: 'lap@example.test', Ho: 'Mai Độc', Ten: 'Lập', MatKhau: passwordHash, TrangThai: 'Active', adminCode: null, lecturerCode: '180042', studentCode: null },
    { TenTaiKhoan: 'dieu.nguyenhuyendieu1009', Email: 'dieu@example.test', Ho: 'Nguyễn Huyền', Ten: 'Diệu', MatKhau: passwordHash, TrangThai: 'Active', adminCode: null, lecturerCode: null, studentCode: '240305' },
    { TenTaiKhoan: 'vi.nguyenbk88', Email: 'vi@example.test', Ho: 'Nguyễn Khánh', Ten: 'Vi', MatKhau: passwordHash, TrangThai: 'Active', adminCode: null, lecturerCode: null, studentCode: '250915' },
    { TenTaiKhoan: 'thong.huynhduythong2k7', Email: 'thong@example.test', Ho: 'Huỳnh Duy', Ten: 'Thông', MatKhau: passwordHash, TrangThai: 'Inactive', adminCode: null, lecturerCode: null, studentCode: '250742' },
  ];
  const phones = [
    { TenTaiKhoan: 'dieu.nguyenhuyendieu1009', SoDienThoai: '+84761041286' },
    { TenTaiKhoan: 'vi.nguyenbk88', SoDienThoai: '+84362820153' },
  ];
  const subjects = [
    { MaMon: 'CO2013', TenMon: 'Hệ Cơ sở Dữ liệu' },
    { MaMon: 'CO1005', TenMon: 'Nhập môn Điện toán' },
  ];
  const classes = [
    { MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', MaGiangVien: '180115', TrangThai: 'Đang học', SiSo: 2 },
    { MaMon: 'CO2013', HocKy: '261', TenLop: 'A02', MaGiangVien: '180042', TrangThai: 'Đang học', SiSo: 1 },
    { MaMon: 'CO2013', HocKy: '251', TenLop: 'A01', MaGiangVien: '180115', TrangThai: 'Đã kết thúc', SiSo: 0 },
  ];
  const enrollments = [
    { MSSV: '240305', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', DiemTrungBinh: 8.25 },
    { MSSV: '250915', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', DiemTrungBinh: 9.0 },
    { MSSV: '250915', MaMon: 'CO2013', HocKy: '261', TenLop: 'A02', DiemTrungBinh: 7.5 },
  ];
  const forums = [];
  const deleteOrder = [];

  const syncSiSo = (maMon, hocKy, tenLop) => {
    const cls = classes.find((c) => c.MaMon === maMon && c.HocKy === hocKy && c.TenLop === tenLop);
    if (cls) {
      cls.SiSo = enrollments.filter((e) => e.MaMon === maMon && e.HocKy === hocKy && e.TenLop === tenLop).length;
    }
  };

  function sqlSignal(message) {
    const err = new Error(message);
    err.errno = 1644;
    err.sqlState = '45000';
    err.sqlMessage = message;
    return err;
  }

  async function execute(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q.startsWith('CALL sp_ThongKeLopHocTheoSiSo')) {
      const [hocKy, trangThai, tuKhoa, minSiSo] = params;
      if (minSiSo != null && Number(minSiSo) < 0) throw sqlSignal('Ngưỡng sĩ số tối thiểu phải >= 0.');
      const rows = classes
        .map((c) => {
          const sub = subjects.find((s) => s.MaMon === c.MaMon);
          const lec = users.find((u) => u.lecturerCode === c.MaGiangVien);
          const enr = enrollments.filter((e) => e.MaMon === c.MaMon && e.HocKy === c.HocKy && e.TenLop === c.TenLop);
          const graded = enr.filter((e) => e.DiemTrungBinh != null);
          const avg = graded.length ? Math.round((graded.reduce((s, x) => s + x.DiemTrungBinh, 0) / graded.length) * 100) / 100 : null;
          return {
            MaMon: c.MaMon,
            TenMon: sub ? sub.TenMon : c.MaMon,
            HocKy: c.HocKy,
            TenLop: c.TenLop,
            MaGiangVien: c.MaGiangVien,
            HoTenGiangVien: lec ? `${lec.Ho} ${lec.Ten}` : '',
            TrangThai: c.TrangThai,
            SiSoLuuTru: c.SiSo,
            SiSoThucTe: enr.length,
            DiemTrungBinhLop: avg,
          };
        })
        .filter((r) => (!hocKy || r.HocKy === hocKy)
          && (!trangThai || r.TrangThai === trangThai)
          && (!tuKhoa || `${r.MaMon} ${r.TenMon} ${r.TenLop} ${r.MaGiangVien} ${r.HoTenGiangVien}`.toLowerCase().includes(String(tuKhoa).toLowerCase()))
          && r.SiSoThucTe >= Number(minSiSo || 0))
        .sort((a, b) => b.HocKy.localeCompare(a.HocKy) || b.SiSoThucTe - a.SiSoThucTe);
      return [[rows]];
    }

    if (q.startsWith('CALL sp_ThongKeBaiChoCham')) {
      const [maGv, hocKy, minPending] = params;
      if (!users.some((u) => u.lecturerCode === maGv)) throw sqlSignal('Giảng viên không tồn tại.');
      const all = maGv === '180115'
        ? [{
            MaMon: 'CO2013', TenMon: 'Hệ Cơ sở Dữ liệu', HocKy: '261', TenLop: 'A01', TrangThaiLop: 'Đang học',
            MaBaiTap: 'CO2013_261_A01_BT02', TenBaiTap: 'BTL2: Trigger & SP', LoaiBaiTap: 'BAI_NOP_FILE',
            HanNop: '2026-12-05 23:59:00', TrongSo: 30, SoBaiChoCham: 2,
          }]
        : [];
      const rows = all.filter((r) => (!hocKy || r.HocKy === hocKy) && r.SoBaiChoCham >= Number(minPending ?? 1));
      return [[rows]];
    }

    if (q.includes('SELECT DISTINCT HocKy term FROM TV6_CO2014_CLASSES')) {
      const terms = [...new Set(classes.map((c) => c.HocKy))].sort().reverse().map((term) => ({ term }));
      return [terms];
    }

    if (q.startsWith('SELECT 1 FROM TV6_CO2014_CLASSES WHERE MaMon=?')) {
      if (q.includes('AND MaGiangVien=?')) {
        const [m, t, n, g] = params;
        return [classes.some((c) => c.MaMon === m && c.HocKy === t && c.TenLop === n && c.MaGiangVien === g) ? [{ 1: 1 }] : []];
      }
      const [m, t, n] = params;
      return [classes.some((c) => c.MaMon === m && c.HocKy === t && c.TenLop === n) ? [{ 1: 1 }] : []];
    }

    if (q.startsWith('SELECT 1 FROM MON_HOC WHERE MaMon=?')) {
      return [subjects.some((s) => s.MaMon === params[0]) ? [{ 1: 1 }] : []];
    }
    if (q.startsWith('SELECT 1 FROM TV6_CO2014_LECTURERS WHERE MaGiangVien=?')) {
      return [users.some((u) => u.lecturerCode === params[0]) ? [{ 1: 1 }] : []];
    }
    if (q.startsWith('SELECT 1 FROM TV6_CO2014_STUDENTS WHERE MSSV=?')) {
      return [users.some((u) => u.studentCode === params[0]) ? [{ 1: 1 }] : []];
    }

    if (q.startsWith('INSERT INTO TV6_CO2014_CLASSES')) {
      const [MaMon, HocKy, TenLop, MaGiangVien, TrangThai] = params;
      classes.push({ MaMon, HocKy, TenLop, MaGiangVien, TrangThai, SiSo: 0 });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO FORUM')) {
      const [MaMon, HocKy, TenLop, MaForum, TenForum, MaGiangVien] = params;
      forums.push({ MaMon, HocKy, TenLop, MaForum, TenForum, MaGiangVien });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO TV6_CO2014_ENROLLMENTS')) {
      const [MSSV, MaMon, HocKy, TenLop] = params;
      enrollments.push({ MSSV, MaMon, HocKy, TenLop, DiemTrungBinh: null });
      syncSiSo(MaMon, HocKy, TenLop);
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE TV6_CO2014_CLASSES SET MaGiangVien=?, TrangThai=?')) {
      const [MaGiangVien, TrangThai, maMon, hocKy, tenLop] = params;
      const cls = classes.find((c) => c.MaMon === maMon && c.HocKy === hocKy && c.TenLop === tenLop);
      if (cls) { cls.MaGiangVien = MaGiangVien; cls.TrangThai = TrangThai; }
      return [{ affectedRows: cls ? 1 : 0 }];
    }
    if (q.startsWith('SELECT MSSV mssv FROM TV6_CO2014_ENROLLMENTS WHERE MaMon=?')) {
      const [maMon, hocKy, tenLop] = params;
      return [enrollments.filter((e) => e.MaMon === maMon && e.HocKy === hocKy && e.TenLop === tenLop).map((e) => ({ mssv: e.MSSV }))];
    }
    if (q.startsWith('DELETE FROM TV6_CO2014_ENROLLMENTS WHERE MSSV=?')) {
      const [mssv, maMon, hocKy, tenLop] = params;
      const idx = enrollments.findIndex((e) => e.MSSV === mssv && e.MaMon === maMon && e.HocKy === hocKy && e.TenLop === tenLop);
      if (idx >= 0) enrollments.splice(idx, 1);
      syncSiSo(maMon, hocKy, tenLop);
      return [{ affectedRows: idx >= 0 ? 1 : 0 }];
    }
    if (q.startsWith('DELETE FROM TV6_CO2014_ENROLLMENTS WHERE MaMon=?')) {
      deleteOrder.push('THAM_GIA');
      const [maMon, hocKy, tenLop] = params;
      for (let i = enrollments.length - 1; i >= 0; i--) {
        if (enrollments[i].MaMon === maMon && enrollments[i].HocKy === hocKy && enrollments[i].TenLop === tenLop) {
          enrollments.splice(i, 1);
        }
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('DELETE FROM TV6_CO2014_CLASSES WHERE MaMon=?')) {
      deleteOrder.push('LOP_HOC');
      const [maMon, hocKy, tenLop] = params;
      const idx = classes.findIndex((c) => c.MaMon === maMon && c.HocKy === hocKy && c.TenLop === tenLop);
      if (idx >= 0) classes.splice(idx, 1);
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE BAI_VIET SET MaMon_Goc=NULL')) {
      deleteOrder.push('BAI_VIET_UNLINK');
      return [{ affectedRows: 0 }];
    }
    if (/^DELETE FROM (NOI_DUNG_BAI_NOP|NOP_BAI|BAI_NOP_FILE|LAM_QUIZ|QUIZ|TEP_BAI_TAP|BAI_TAP|BAI_VIET|FORUM|NOI_DUNG_HOC_LIEU|HOC_LIEU|NOI_DUNG_THONG_BAO|THONG_BAO)\b/.test(q)) {
      const tbl = q.match(/^DELETE FROM (\w+)/)[1];
      deleteOrder.push(tbl);
      return [{ affectedRows: 0 }];
    }

    if (q.includes('FROM TV6_CO2014_CLASSES c JOIN MON_HOC m')) {
      if (q.includes('WHERE c.MaMon = ?')) {
        const [maMon, hocKy, tenLop] = params;
        const c = classes.find((x) => x.MaMon === maMon && x.HocKy === hocKy && x.TenLop === tenLop);
        if (!c) return [[]];
        const sub = subjects.find((s) => s.MaMon === c.MaMon);
        const lec = users.find((u) => u.lecturerCode === c.MaGiangVien);
        return [[{
          subject: c.MaMon, term: c.HocKy, name: c.TenLop, status: c.TrangThai, classCount: c.SiSo,
          teacherCode: c.MaGiangVien, subjectName: sub?.TenMon || c.MaMon,
          teacherName: lec ? `${lec.Ho} ${lec.Ten}` : '',
        }]];
      }
      return [classes.filter((c) => c.MaGiangVien === params[0]).map((c) => ({
        subject: c.MaMon, term: c.HocKy, name: c.TenLop, status: c.TrangThai, classCount: c.SiSo,
        subjectName: subjects.find((s) => s.MaMon === c.MaMon)?.TenMon || c.MaMon,
      }))];
    }

    if (q.includes('FROM TV6_CO2014_ENROLLMENTS t JOIN TV6_CO2014_CLASSES')) {
      return [enrollments.filter((e) => e.MSSV === params[0]).map((e) => {
        const c = classes.find((x) => x.MaMon === e.MaMon && x.HocKy === e.HocKy && x.TenLop === e.TenLop);
        const lec = users.find((u) => u.lecturerCode === c?.MaGiangVien);
        return {
          subject: e.MaMon, term: e.HocKy, name: e.TenLop, status: c?.TrangThai || 'Đang học',
          classCount: c?.SiSo || 0, subjectName: subjects.find((s) => s.MaMon === e.MaMon)?.TenMon || e.MaMon,
          average: e.DiemTrungBinh, teacherCode: c?.MaGiangVien || '', teacherName: lec ? `${lec.Ho} ${lec.Ten}` : '',
        };
      })];
    }

    if (q.includes('FROM TV6_CO2014_ENROLLMENTS t JOIN TV6_CO2014_STUDENTS s')) {
      const [maMon, hocKy, tenLop] = params;
      return [enrollments.filter((e) => e.MaMon === maMon && e.HocKy === hocKy && e.TenLop === tenLop).map((e) => {
        const u = users.find((x) => x.studentCode === e.MSSV);
        return {
          mssv: e.MSSV, account: u.TenTaiKhoan, ho: u.Ho, ten: u.Ten,
          hoTen: `${u.Ho} ${u.Ten}`, email: u.Email, status: u.TrangThai, diemTrungBinh: e.DiemTrungBinh,
        };
      })];
    }

    if (q.includes('AS subjects,') && q.includes('AS activeClasses,')) {
      return [[{
        subjects: subjects.length,
        classes: classes.length,
        activeClasses: classes.filter((c) => c.TrangThai === 'Đang học').length,
        endedClasses: classes.filter((c) => c.TrangThai === 'Đã kết thúc').length,
        totalEnrollments: enrollments.length,
        admins: users.filter((u) => u.adminCode).length,
        lecturers: users.filter((u) => u.lecturerCode).length,
        students: users.filter((u) => u.studentCode).length,
        inactiveUsers: users.filter((u) => u.TrangThai === 'Inactive').length,
        totalUsers: users.length,
      }]];
    }

    if (q.includes('AS assignments,') && q.includes('AS pendingSubmissions')) {
      return [[{ assignments: 12, pendingSubmissions: 3, announcements: 8, forums: 6 }]];
    }

    if (q.includes('FROM THAM_GIA t JOIN LOP_HOC l') && q.includes('JOIN BAI_TAP bt')) {
      return [[{
        MaMon: 'CO2013', TenMon: 'Hệ Cơ sở Dữ liệu', HocKy: '261', TenLop: 'A01', TrangThaiLop: 'Đang học',
        MaBaiTap: 'CO2013_261_A01_BT02', TenBaiTap: 'BTL2: Trigger & SP', Loai: 'Bài nộp file',
        HanNop: '2026-12-05 23:59:00', TrongSo: 30, TrangThaiNop: 'Chưa nộp', DiemNop: null, SoLuotQuiz: 0,
      }]];
    }

    if (q.includes('FROM THAM_GIA t JOIN THONG_BAO tb')) {
      return [[{
        MaMon: 'CO2013', TenMon: 'Hệ Cơ sở Dữ liệu', HocKy: '261', TenLop: 'A01',
        MaThongBao: 'TB01', TieuDe: 'Nhắc nộp BTL2', TomTat: 'Nộp trước 23:59 ngày 05/12.',
      }]];
    }

    if (q.includes('SELECT u.TenTaiKhoan account FROM NGUOI_DUNG u LEFT JOIN')) {
      const [id] = params;
      const u = users.find((x) => x.TenTaiKhoan.toLowerCase() === String(id).toLowerCase() || x.adminCode === id || x.lecturerCode === id || x.studentCode === id);
      return [u ? [{ account: u.TenTaiKhoan }] : []];
    }
    if (q.includes('a.MaCanBo adminCode,')) {
      const u = users.find((x) => x.TenTaiKhoan === params[0]);
      return [u ? [{ account: u.TenTaiKhoan, email: u.Email, ho: u.Ho, ten: u.Ten, passwordHash: u.MatKhau, status: u.TrangThai, adminCode: u.adminCode, lecturerCode: u.lecturerCode, studentCode: u.studentCode, managerAdminCode: null }] : []];
    }
    if (q.startsWith('SELECT SoDienThoai phone')) {
      return [phones.filter((p) => p.TenTaiKhoan === params[0]).map((p) => ({ phone: p.SoDienThoai }))];
    }

    throw new Error('Unexpected SQL in TV5 mock pool: ' + q);
  }

  return {
    query: execute,
    execute,
    forums,
    deleteOrder,
    async getConnection() {
      return {
        query: execute,
        execute,
        async beginTransaction() {},
        async commit() {},
        async rollback() {},
        release() {},
      };
    },
  };
}

test('TV5 CourseClassDAL runs SP2 HAVING filter, creates class with default FORUM & SiSo, updates enrollments, and deletes in reverse FK order', async () => {
  const hash = await hashPassword('Demo@12345');
  const pool = createCo2014Tv5MockPool(hash);
  const cfg = { kind: 'co2014', database: 'tv6_co2014_test_1_1', demoAck: 'I_UNDERSTAND' };
  const tx = async (cb) => cb(await pool.getConnection());
  const dal = createClassDAL(pool, cfg, tx);

  const min2 = await dal.listAllClasses({ hocKy: '261', minSiSo: 2 });
  assert.equal(min2.length, 1);
  assert.equal(min2[0].code, 'CO2013_261_A01');
  assert.equal(min2[0].classCount, 2);
  assert.equal(min2[0].avgScore, 8.63);

  const terms = await dal.listDistinctTerms();
  assert.deepEqual(terms, ['261', '251']);

  const created = await dal.createClass({
    subject: 'CO1005', term: '261', name: 'A09', teacherCode: '180115',
    status: 'Đang học', studentCodes: ['240305', '250915'],
  });
  assert.equal(created.ok, true);
  assert.equal(created.classInfo.classCount, 2);
  assert.equal(pool.forums.length, 1);
  assert.equal(pool.forums[0].MaForum, 'CO1005_261_A09_FR01');

  const updated = await dal.updateClass(
    { maMon: 'CO1005', hocKy: '261', tenLop: 'A09' },
    { status: 'Đã kết thúc', teacherCode: '180042', studentCodes: ['240305'] }
  );
  assert.equal(updated.classInfo.status, 'Đã kết thúc');
  assert.equal(updated.classInfo.classCount, 1);

  const members = await dal.listClassMembers({ maMon: 'CO2013', hocKy: '261', tenLop: 'A01' });
  assert.equal(members.members.length, 2);
  assert.deepEqual(members.members[0].phones, ['+84761041286']);

  await dal.deleteClass({ maMon: 'CO1005', hocKy: '261', tenLop: 'A09' });
  assert.equal(await dal.existsClass({ maMon: 'CO1005', hocKy: '261', tenLop: 'A09' }), false);
  assert.ok(pool.deleteOrder.indexOf('BAI_VIET_UNLINK') < pool.deleteOrder.indexOf('BAI_VIET'));
  assert.ok(pool.deleteOrder.indexOf('BAI_VIET') < pool.deleteOrder.indexOf('FORUM'));
  assert.ok(pool.deleteOrder.indexOf('THAM_GIA') < pool.deleteOrder.indexOf('LOP_HOC'));
});

test('TV5 DashboardNotificationDAL computes admin stats, student timeline/notifications, and lecturer pending grading', async () => {
  const hash = await hashPassword('Demo@12345');
  const pool = createCo2014Tv5MockPool(hash);
  const cfg = { kind: 'co2014', database: 'tv6_co2014_test_1_1', demoAck: 'I_UNDERSTAND' };
  const dal = createDashboardDAL(pool, cfg);

  const stats = await dal.getAdminStats();
  assert.equal(stats.subjects, 2);
  assert.equal(stats.classes, 3);
  assert.equal(stats.activeClasses, 2);
  assert.equal(stats.pendingSubmissions, 3);
  assert.equal(stats.topClasses.length, 3);

  const timeline = await dal.getStudentTimeline('240305');
  assert.equal(timeline.length, 1);
  assert.equal(timeline[0].trangThai, 'Chưa nộp');

  const stuNotifs = await dal.getStudentNotifications('240305');
  assert.ok(stuNotifs.some((n) => n.type === 'deadline'));
  assert.ok(stuNotifs.some((n) => n.type === 'announcement'));

  const pending = await dal.getLecturerPendingGrading('180115', { hocKy: '261', minPending: 1 });
  assert.equal(pending.totalPending, 2);
  assert.equal(pending.items[0].maBaiTap, 'CO2013_261_A01_BT02');
});

test('TV5 API endpoints enforce admin/role permissions, class access, and CSRF', async () => {
  const hash = await hashPassword('Demo@12345');
  const pool = createCo2014Tv5MockPool(hash);
  const app = createApp({
    pool,
    config: {
      env: 'test',
      db: { database: 'tv6_co2014_test_1_1' },
      demoSchemaAck: 'I_UNDERSTAND',
      schemaKind: 'co2014',
      sessionSecret: 'tv5-test-session-secret-0123456789abcdef',
      sessionMaxAgeMs: 60_000,
    },
    rootDir: path.resolve(__dirname, '..'),
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((res, rej) => { server.once('listening', res); server.once('error', rej); });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    async function login(identifier) {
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

    const admin = await login('00001');
    const clsRes = await admin('/api/classes?minSiSo=2');
    assert.equal(clsRes.status, 200);
    assert.equal(clsRes.json.data.classes.length, 1);

    const dash = await admin('/api/dashboard/admin');
    assert.equal(dash.status, 200);
    assert.equal(dash.json.data.activeClasses, 2);

    const created = await admin('/api/classes', 'POST', {
      subject: 'CO1005', term: '261', name: 'A07', teacherCode: '180115', status: 'Đang học', studentCodes: ['240305'],
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.data.classInfo.classCount, 1);

    const del = await admin('/api/classes?subject=CO1005&term=261&name=A07', 'DELETE');
    assert.equal(del.status, 200);

    const lec = await login('180115');
    assert.equal((await lec('/api/classes')).status, 403);
    const ownMembers = await lec('/api/classes/members?subject=CO2013&term=261&name=A01');
    assert.equal(ownMembers.status, 200);
    assert.equal(ownMembers.json.data.members.length, 2);
    const otherMembers = await lec('/api/classes/members?subject=CO2013&term=261&name=A02');
    assert.equal(otherMembers.status, 403);
    const lecDash = await lec('/api/dashboard/lecturer');
    assert.equal(lecDash.json.data.totalPending, 2);

    const stu = await login('240305');
    assert.equal((await stu('/api/classes/members?subject=CO2013&term=261&name=A01')).status, 403);
    const stuDash = await stu('/api/dashboard/student');
    assert.equal(stuDash.json.data.timeline.length, 1);
    const stuNotifs = await stu('/api/notifications');
    assert.ok(stuNotifs.json.data.length >= 2);
    assert.ok(stuNotifs.json.data.every((n) => typeof n.id === 'string' && n.id.length > 0));
    assert.ok(stuNotifs.json.data.some((n) => n.type === 'deadline' && /submit\.html|quiz-intro\.html/.test(n.href)));
    assert.ok(stuNotifs.json.data.some((n) => n.type === 'announcement' && n.href.includes('announcements.html')));
  } finally {
    await new Promise((res) => server.close(res));
  }
});

test('TV5 UI templates render admin/dashboard, admin/courses (HAVING), course-create/edit, lecturer/members, courses timelines & Navbar notifications', async () => {
  const source = readFileSync(require.resolve('../assets/app.js'), 'utf8');
  async function render(role, page, user, routes, search = '') {
    const events = {};
    const body = { dataset: { role, page, root: '../' }, innerHTML: '' };
    const document = { body, querySelector: () => null, querySelectorAll: () => [], addEventListener: (n, fn) => { (events[n] ||= []).push(fn); } };
    const window = { LMS_API: { request: async (p) => routes[p] ?? { user, csrfToken: 't', schemaKind: 'co2014' } } };
    runInNewContext(source, { document, window, location: { search, origin: 'http://127.0.0.1:3087', replace: () => {} }, URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, console });
    await events.DOMContentLoaded[0]();
    return body.innerHTML;
  }

  const admin = { account: 'phuong.buimilsia', ho: 'Bùi Thị Bích', ten: 'Phương', name: 'Bùi Thị Bích Phương', role: 'Quản trị viên', roleKey: 'admin', code: '00001', phones: [], status: 'Active', email: 'phuong@example.test' };
  const lecturer = { account: 'phong.vuvan12', ho: 'Vũ Văn', ten: 'Phong', name: 'Vũ Văn Phong', role: 'Giảng viên', roleKey: 'lecturer', code: '180115', phones: [], status: 'Active', email: 'phong@example.test' };
  const student = { account: 'dieu.nguyenhuyendieu1009', ho: 'Nguyễn Huyền', ten: 'Diệu', name: 'Nguyễn Huyền Diệu', role: 'Sinh viên', roleKey: 'student', code: '240305', phones: [], status: 'Active', email: 'dieu@example.test' };

  const adminDash = await render('admin', 'dashboard', admin, {
    '/notifications': [{ title: '2 tài khoản Inactive', sub: 'Kiểm tra ngay', href: 'users.html' }],
    '/dashboard/admin': {
      subjects: 6, classes: 8, activeClasses: 4, endedClasses: 4, totalEnrollments: 23,
      admins: 6, lecturers: 5, students: 8, inactiveUsers: 3, pendingSubmissions: 3, demoOnly: false,
      topClasses: [{ code: 'CO2013_261_A01', subject: 'CO2013', subjectName: 'Hệ CSDL', term: '261', name: 'A01', teacherCode: '180115', teacherName: 'Vũ Văn Phong', classCount: 4, avgScore: 8.63, status: 'Đang học' }],
    },
  });
  assert.match(adminDash, /Thống kê lớp học phần nổi bật/);
  assert.match(adminDash, /2 tài khoản Inactive/);
  assert.doesNotMatch(adminDash, /Chức năng chưa tích hợp|undefined|NaN/);

  const adminCourses = await render('admin', 'courses', admin, {
    '/notifications': [],
    '/classes?minSiSo=3': {
      terms: ['261', '251'],
      classes: [{ code: 'CO2013_261_A01', subject: 'CO2013', subjectName: 'Hệ CSDL', term: '261', name: 'A01', teacherCode: '180115', teacherName: 'Vũ Văn Phong', classCount: 4, avgScore: 8.63, status: 'Đang học' }],
      demoOnly: false,
    },
  }, '?minSiSo=3');
  assert.match(adminCourses, /form-admin-courses-filter/);
  assert.match(adminCourses, /name="minSiSo"/);
  assert.match(adminCourses, /Sĩ số tối thiểu/);
  assert.match(adminCourses, /CO2013/);

  const lecMembers = await render('lecturer', 'members', lecturer, {
    '/notifications': [],
    '/my-classes': [{ subject: 'CO2013', term: '261', name: 'A01', status: 'Đang học', classCount: 2, subjectName: 'Hệ CSDL' }],
    '/classes/members?subject=CO2013&term=261&name=A01': {
      classInfo: { teacherName: 'Vũ Văn Phong', classCount: 2 },
      members: [{ mssv: '240305', hoTen: 'Nguyễn Huyền Diệu', email: 'dieu@example.test', phones: ['+84761041286'], status: 'Active', diemTrungBinh: 8.25 }],
    },
  }, '?c=CO2013_261_A01');
  assert.match(lecMembers, /Danh sách sinh viên tham gia/);
  assert.match(lecMembers, /Nguyễn Huyền Diệu/);
  assert.match(lecMembers, /\+84761041286/);

  const stuCourses = await render('student', 'courses', student, {
    '/notifications': [{ title: 'Nhắc nộp BTL2', sub: 'CO2013', href: 'grades.html?c=CO2013_261_A01' }],
    '/my-classes': [{ subject: 'CO2013', term: '261', name: 'A01', status: 'Đang học', classCount: 4, subjectName: 'Hệ CSDL', teacherName: 'Vũ Văn Phong', average: 8.25 }],
    '/dashboard/student': {
      timeline: [{ maMon: 'CO2013', hocKy: '261', tenLop: 'A01', classCode: 'CO2013_261_A01', tenBaiTap: 'BTL2: Trigger & SP', loai: 'Bài nộp file', hanNop: '2026-12-05', trongSo: 30, trangThai: 'Chưa nộp' }],
    },
  });
  assert.match(stuCourses, /Mốc thời gian \(1\)/);
  assert.match(stuCourses, /BTL2: Trigger &amp; SP/);
  assert.match(stuCourses, /Nhắc nộp BTL2/);

  const lecCourses = await render('lecturer', 'courses', lecturer, {
    '/notifications': [],
    '/my-classes': [{ subject: 'CO2013', term: '261', name: 'A01', status: 'Đang học', classCount: 4, subjectName: 'Hệ CSDL' }],
    '/dashboard/lecturer': {
      totalPending: 2,
      items: [{ maMon: 'CO2013', hocKy: '261', tenLop: 'A01', classCode: 'CO2013_261_A01', tenBaiTap: 'BTL2', loaiBaiTap: 'BAI_NOP_FILE', hanNop: '2026-12-05', soBaiChoCham: 2 }],
    },
  });
  assert.match(lecCourses, /Bài nộp chờ chấm \(2\)/);
  assert.match(lecCourses, /course-banner pat-0/);
  assert.match(lecCourses, /members\.html/);
});

test('Notification bell tracks read items per user and updates badge count', async () => {
  const source = readFileSync(require.resolve('../assets/app.js'), 'utf8');
  const student = { account: 'dieu.nguyenhuyendieu1009', ho: 'Nguyễn Huyền', ten: 'Diệu', name: 'Nguyễn Huyền Diệu', role: 'Sinh viên', roleKey: 'student', code: '240305', phones: [], status: 'Active', email: 'dieu@example.test' };
  const events = {};
  const lsStore = new Map();
  const makeEl = (id = '') => ({
    id,
    textContent: '',
    dataset: {},
    classList: {
      set: new Set(),
      add(c) { this.set.add(c); },
      remove(c) { this.set.delete(c); },
      toggle(c, force) { if (force === undefined) { if (this.set.has(c)) this.set.delete(c); else this.set.add(c); } else if (force) this.set.add(c); else this.set.delete(c); },
    },
    remove() {},
  });
  const badgeEl = makeEl('notif-badge');
  const titleEl = makeEl('notif-head-title');
  const readAllBtn = makeEl('read-all');
  const body = { dataset: { role: 'student', page: 'courses', root: '../' }, innerHTML: '' };
  const document = {
    body,
    querySelector: (sel) => (sel === '#notif-badge' ? badgeEl : sel === '#notif-head-title' ? titleEl : sel === '[data-notif-read-all]' ? readAllBtn : null),
    querySelectorAll: () => [],
    addEventListener: (n, fn) => { (events[n] ||= []).push(fn); },
  };
  const window = {
    localStorage: {
      getItem: (k) => (lsStore.has(k) ? lsStore.get(k) : null),
      setItem: (k, v) => { lsStore.set(k, String(v)); },
      removeItem: (k) => { lsStore.delete(k); },
    },
    LMS_API: {
      request: async (p) => {
        if (p === '/auth/session') return { user: student, csrfToken: 't', schemaKind: 'official' };
        if (p === '/notifications') {
          return [
            { id: 'n1', type: 'announcement', title: 'Thông báo 1', sub: 'CO1005', href: 'announcements.html?c=CO1005_261_A01' },
            { id: 'n2', type: 'deadline', title: 'Lab 1', sub: 'CO1005', href: 'submit.html?i=BT01&c=CO1005_261_A01' },
          ];
        }
        if (p === '/my-classes') return [{ subject: 'CO1005', term: '261', name: 'A01', status: 'Đang học', classCount: 3, subjectName: 'Nhập môn Điện toán', teacherName: 'Mai Độc Lập', average: null }];
        if (p === '/dashboard/student') return { timeline: [] };
        return {};
      },
    },
  };
  runInNewContext(source, { document, window, location: { search: '', origin: 'http://127.0.0.1:3087', replace: () => {} }, URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, console });
  await events.DOMContentLoaded[0]();

  assert.match(body.innerHTML, /id="notif-badge">2</);
  assert.match(body.innerHTML, /data-notif-open="n1"/);
  assert.match(body.innerHTML, /data-notif-read-all/);

  // Simulate clicking notification n1 -> badge becomes 1 and is saved in localStorage
  const dispatchClick = (evt) => events.click.forEach((fn) => fn(evt));
  dispatchClick({
    target: { closest: (sel) => (sel === '[data-notif-open]' ? { dataset: { notifOpen: 'n1' } } : null) },
    preventDefault() {},
    stopPropagation() {},
    stopImmediatePropagation() {},
  });
  assert.equal(badgeEl.textContent, '1');
  assert.equal(badgeEl.classList.set.has('hidden'), false);
  assert.ok(lsStore.get('lms_hcmut_notif_read_v1:dieu.nguyenhuyendieu1009').includes('n1'));

  // Simulate clicking "Đánh dấu đã đọc" -> badge hides and shows 0 unread
  dispatchClick({
    target: { closest: (sel) => (sel === '[data-notif-read-all]' ? { dataset: {} } : null) },
    preventDefault() {},
    stopPropagation() {},
    stopImmediatePropagation() {},
  });
  assert.equal(badgeEl.textContent, '0');
  assert.equal(badgeEl.classList.set.has('hidden'), true);
});

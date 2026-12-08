'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const path = require('node:path');

const { createSubmissionQuizDAL } = require('../server/dal/submission-quiz.dal');
const { createApp } = require('../server/app');
const { hashPassword } = require('../server/password');

function createCo2014Tv3MockPool(passwordHash) {
  const users = [
    { TenTaiKhoan: 'phong.vuvan12', Email: 'phong@example.test', Ho: 'Vũ Văn', Ten: 'Phong', MatKhau: passwordHash, TrangThai: 'Active', adminCode: null, lecturerCode: '180115', studentCode: null },
    { TenTaiKhoan: 'dieu.nguyenhuyendieu1009', Email: 'dieu@example.test', Ho: 'Nguyễn Huyền', Ten: 'Diệu', MatKhau: passwordHash, TrangThai: 'Active', adminCode: null, lecturerCode: null, studentCode: '240305' },
    { TenTaiKhoan: 'anh.trannguyentramanh', Email: 'anh@example.test', Ho: 'Trần Nguyễn Trâm', Ten: 'Anh', MatKhau: passwordHash, TrangThai: 'Active', adminCode: null, lecturerCode: null, studentCode: '240019' },
    { TenTaiKhoan: 'vi.nguyenbk88', Email: 'vi@example.test', Ho: 'Nguyễn Khánh', Ten: 'Vi', MatKhau: passwordHash, TrangThai: 'Active', adminCode: null, lecturerCode: null, studentCode: '250915' },
  ];
  const subjects = [{ MaMon: 'CO2013', TenMon: 'Hệ Cơ sở Dữ liệu' }];
  const classes = [
    { MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', MaGiangVien: '180115', TrangThai: 'Đang học', SiSo: 3 },
    { MaMon: 'CO2013', HocKy: '251', TenLop: 'A01', MaGiangVien: '180115', TrangThai: 'Đã kết thúc', SiSo: 1 },
  ];
  const enrollments = [
    { MSSV: '240305', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', DiemTrungBinh: 8.25 },
    { MSSV: '240019', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', DiemTrungBinh: 8.5 },
    { MSSV: '250915', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', DiemTrungBinh: null },
    { MSSV: '240305', MaMon: 'CO2013', HocKy: '251', TenLop: 'A01', DiemTrungBinh: 8.0 },
  ];
  const items = [
    {
      MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', MaBaiTap: 'CO2013_261_A01_BT01',
      TenBaiTap: 'Kiểm tra nhanh SQL Cơ bản', MoTa: 'Trắc nghiệm SQL.',
      ThoiGianDang: '2026-10-15 08:00:00', HanNop: '2026-12-30 23:59:00', TrongSo: 20, MaGiangVien_6: '180115',
      LoaiBaiTap: 'QUIZ', ThoiLuong: 20, CachTinhDiem: 'Lần cao nhất', SoLanLamToiDa: 2, ConHanNop: 1,
      attachments: ['sql_review.pdf'],
    },
    {
      MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', MaBaiTap: 'CO2013_261_A01_BT02',
      TenBaiTap: 'BTL2: Trigger & SP', MoTa: 'Nộp file SQL.',
      ThoiGianDang: '2026-11-12 08:00:00', HanNop: '2026-12-30 23:59:00', TrongSo: 30, MaGiangVien_6: '180115',
      LoaiBaiTap: 'BAI_NOP_FILE', ThoiLuong: null, CachTinhDiem: null, SoLanLamToiDa: null, ConHanNop: 1,
      attachments: ['btl2_spec.pdf'],
    },
  ];
  const quizAttempts = [
    { MSSV: '240305', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', MaBaiTap: 'CO2013_261_A01_BT01', LanLamThu: 1, ThoiGianBatDau: '2026-11-10 23:45:00', NoiDungBaiLam: '1A-2C-3B', DiemSo: 8.25 },
    { MSSV: '240019', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', MaBaiTap: 'CO2013_261_A01_BT01', LanLamThu: 1, ThoiGianBatDau: '2026-10-22 15:00:00', NoiDungBaiLam: '1A-2B', DiemSo: 7.0 },
    { MSSV: '240019', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', MaBaiTap: 'CO2013_261_A01_BT01', LanLamThu: 2, ThoiGianBatDau: '2026-10-22 16:00:00', NoiDungBaiLam: '1A-2C', DiemSo: 8.5 },
  ];
  const submissions = [
    { MSSV: '250915', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', MaBaiTap: 'CO2013_261_A01_BT02', TrangThaiNop: 'Đã nộp', ThoiGianNop: '2026-11-27 11:45:00', DiemSo: null },
  ];
  const subContents = [
    { MSSV: '250915', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', MaBaiTap: 'CO2013_261_A01_BT02', NoiDungBaiNop: '250915_MySQL_BTL2.sql' },
  ];

  function sqlSignal(message) {
    const err = new Error(message);
    err.errno = 1644;
    err.sqlState = '45000';
    err.sqlMessage = message;
    return err;
  }

  async function execute(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q.startsWith('SELECT fn_TinhDiemCuoiQuiz')) {
      const [mssv, maMon, hocKy, tenLop, maBt] = params;
      const qz = items.find((x) => x.MaMon === maMon && x.HocKy === hocKy && x.TenLop === tenLop && x.MaBaiTap === maBt && x.LoaiBaiTap === 'QUIZ');
      if (!qz) throw sqlSignal('Bài Quiz không tồn tại.');
      const scores = quizAttempts
        .filter((a) => a.MSSV === mssv && a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop && a.MaBaiTap === maBt && a.DiemSo != null)
        .map((a) => a.DiemSo);
      if (!scores.length) return [[{ diemCuoi: null }]];
      const val = qz.CachTinhDiem === 'Lần cao nhất'
        ? Math.max(...scores)
        : scores.reduce((s, x) => s + x, 0) / scores.length;
      return [[{ diemCuoi: Math.round(val * 100) / 100 }]];
    }

    if (q.includes('FROM BAI_TAP bt LEFT JOIN QUIZ q') && q.includes('LEFT JOIN BAI_NOP_FILE f')) {
      const [maMon, hocKy, tenLop, maBt] = params;
      const reqQuiz = q.includes('AND q.MaBaiTap IS NOT NULL');
      const reqFile = q.includes('AND f.MaBaiTap IS NOT NULL');
      const found = items.find((x) =>
        x.MaMon === maMon && x.HocKy === hocKy && x.TenLop === tenLop
        && (!maBt || x.MaBaiTap === maBt)
        && (!reqQuiz || x.LoaiBaiTap === 'QUIZ')
        && (!reqFile || x.LoaiBaiTap === 'BAI_NOP_FILE')
      );
      return [found ? [found] : []];
    }

    if (q.includes('FROM BAI_TAP bt LEFT JOIN QUIZ q') && q.includes('ORDER BY bt.ThoiGianDang ASC')) {
      const [maMon, hocKy, tenLop] = params;
      return [items.filter((x) => x.MaMon === maMon && x.HocKy === hocKy && x.TenLop === tenLop)];
    }

    if (q.startsWith('SELECT TepDinhKem FROM TEP_BAI_TAP')) {
      const [maMon, hocKy, tenLop, maBt] = params;
      const it = items.find((x) => x.MaMon === maMon && x.HocKy === hocKy && x.TenLop === tenLop && x.MaBaiTap === maBt);
      return [(it?.attachments || []).map((TepDinhKem) => ({ TepDinhKem }))];
    }

    if (q.startsWith('SELECT TrangThaiNop, ThoiGianNop, DiemSo FROM NOP_BAI')) {
      const [mssv, maMon, hocKy, tenLop, maBt] = params;
      const sub = submissions.find((s) => s.MSSV === mssv && s.MaMon === maMon && s.HocKy === hocKy && s.TenLop === tenLop && s.MaBaiTap === maBt);
      return [sub ? [sub] : []];
    }

    if (q.startsWith('SELECT TrangThaiNop, DiemSo FROM NOP_BAI') || q.startsWith('SELECT TrangThaiNop FROM NOP_BAI')) {
      const [mssv, maMon, hocKy, tenLop, maBt] = params;
      const sub = submissions.find((s) => s.MSSV === mssv && s.MaMon === maMon && s.HocKy === hocKy && s.TenLop === tenLop && s.MaBaiTap === maBt);
      return [sub ? [sub] : []];
    }

    if (q.startsWith('SELECT NoiDungBaiNop FROM NOI_DUNG_BAI_NOP')) {
      const [mssv, maMon, hocKy, tenLop, maBt] = params;
      return [subContents.filter((c) => c.MSSV === mssv && c.MaMon === maMon && c.HocKy === hocKy && c.TenLop === tenLop && c.MaBaiTap === maBt)];
    }

    if (q.startsWith('SELECT MSSV_6 AS mssv, NoiDungBaiNop AS content FROM NOI_DUNG_BAI_NOP')) {
      const [maMon, hocKy, tenLop, maBt] = params;
      return [subContents.filter((c) => c.MaMon === maMon && c.HocKy === hocKy && c.TenLop === tenLop && c.MaBaiTap === maBt).map((c) => ({ mssv: c.MSSV, content: c.NoiDungBaiNop }))];
    }

    if (q.startsWith('INSERT INTO NOP_BAI')) {
      let mssv, maMon, hocKy, tenLop, maBt, status, time, score;
      if (q.includes("'Chưa nộp', NULL, ?")) {
        [mssv, maMon, hocKy, tenLop, maBt, score] = params;
        status = 'Chưa nộp';
        time = null;
      } else {
        [mssv, maMon, hocKy, tenLop, maBt, status] = params;
        time = '2026-12-01 10:00:00';
        score = null;
      }
      // Simulate chk_nop_bai_thoi_gian & trg_nop_bai_hop_le
      if (status === 'Chưa nộp' && time !== null) throw new Error('chk_nop_bai_thoi_gian violated');
      const cls = classes.find((c) => c.MaMon === maMon && c.HocKy === hocKy && c.TenLop === tenLop);
      if (cls.TrangThai !== 'Đang học' && !(status === 'Chưa nộp' && score != null)) {
        throw sqlSignal('Lớp học phần đã kết thúc, sinh viên không thể tạo bài nộp mới.');
      }
      submissions.push({ MSSV: mssv, MaMon: maMon, HocKy: hocKy, TenLop: tenLop, MaBaiTap: maBt, TrangThaiNop: status, ThoiGianNop: time, DiemSo: score });
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE NOP_BAI SET TrangThaiNop = ?, ThoiGianNop = NOW()')) {
      const [status, mssv, maMon, hocKy, tenLop, maBt] = params;
      const sub = submissions.find((s) => s.MSSV === mssv && s.MaMon === maMon && s.HocKy === hocKy && s.TenLop === tenLop && s.MaBaiTap === maBt);
      if (sub) { sub.TrangThaiNop = status; sub.ThoiGianNop = '2026-12-01 12:00:00'; }
      return [{ affectedRows: sub ? 1 : 0 }];
    }

    if (q.startsWith('UPDATE NOP_BAI SET DiemSo = ?')) {
      const [score, mssv, maMon, hocKy, tenLop, maBt] = params;
      const sub = submissions.find((s) => s.MSSV === mssv && s.MaMon === maMon && s.HocKy === hocKy && s.TenLop === tenLop && s.MaBaiTap === maBt);
      if (sub) sub.DiemSo = score;
      return [{ affectedRows: sub ? 1 : 0 }];
    }

    if (q.startsWith('DELETE FROM NOI_DUNG_BAI_NOP')) {
      const [mssv, maMon, hocKy, tenLop, maBt] = params;
      for (let i = subContents.length - 1; i >= 0; i--) {
        const c = subContents[i];
        if (c.MSSV === mssv && c.MaMon === maMon && c.HocKy === hocKy && c.TenLop === tenLop && c.MaBaiTap === maBt) subContents.splice(i, 1);
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO NOI_DUNG_BAI_NOP')) {
      const [mssv, maMon, hocKy, tenLop, maBt, NoiDungBaiNop] = params;
      subContents.push({ MSSV: mssv, MaMon: maMon, HocKy: hocKy, TenLop: tenLop, MaBaiTap: maBt, NoiDungBaiNop });
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('DELETE FROM NOP_BAI')) {
      const [mssv, maMon, hocKy, tenLop, maBt] = params;
      const idx = submissions.findIndex((s) => s.MSSV === mssv && s.MaMon === maMon && s.HocKy === hocKy && s.TenLop === tenLop && s.MaBaiTap === maBt);
      if (idx >= 0) submissions.splice(idx, 1);
      return [{ affectedRows: idx >= 0 ? 1 : 0 }];
    }

    if (q.startsWith('SELECT LanLamThu, ThoiGianBatDau, NoiDungBaiLam, DiemSo FROM LAM_QUIZ')) {
      const [mssv, maMon, hocKy, tenLop, maBt] = params;
      return [quizAttempts.filter((a) => a.MSSV === mssv && a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop && a.MaBaiTap === maBt)];
    }

    if (q.startsWith('SELECT COALESCE(MAX(LanLamThu), 0) AS maxLan FROM LAM_QUIZ')) {
      const [mssv, maMon, hocKy, tenLop, maBt] = params;
      const list = quizAttempts.filter((a) => a.MSSV === mssv && a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop && a.MaBaiTap === maBt);
      return [[{ maxLan: list.length ? Math.max(...list.map((x) => x.LanLamThu)) : 0 }]];
    }

    if (q.startsWith('INSERT INTO LAM_QUIZ')) {
      let mssv, maMon, hocKy, tenLop, maBt, lan, startedAt, bodyText, score;
      if (q.includes("'Chấm trực tiếp bởi giảng viên'")) {
        [mssv, maMon, hocKy, tenLop, maBt, score] = params;
        lan = 1;
        startedAt = '2026-12-08 19:30:00';
        bodyText = 'Chấm trực tiếp bởi giảng viên';
      } else if (q.includes('NOW()')) {
        [mssv, maMon, hocKy, tenLop, maBt, lan, bodyText, score] = params;
        startedAt = '2026-12-08 19:30:00';
      } else {
        [mssv, maMon, hocKy, tenLop, maBt, lan, startedAt, bodyText, score] = params;
      }
      // Simulate trg_lam_quiz_max_attempts
      const qz = items.find((x) => x.MaMon === maMon && x.HocKy === hocKy && x.TenLop === tenLop && x.MaBaiTap === maBt);
      const existing = quizAttempts.filter((a) => a.MSSV === mssv && a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop && a.MaBaiTap === maBt);
      if (existing.length >= qz.SoLanLamToiDa) {
        throw sqlSignal(`Sinh viên đã đạt số lần làm Quiz tối đa (${qz.SoLanLamToiDa} lần), không thể làm thêm.`);
      }
      quizAttempts.push({ MSSV: mssv, MaMon: maMon, HocKy: hocKy, TenLop: tenLop, MaBaiTap: maBt, LanLamThu: lan, ThoiGianBatDau: startedAt, NoiDungBaiLam: bodyText, DiemSo: score });
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE LAM_QUIZ SET DiemSo = ?')) {
      const [score, mssv, maMon, hocKy, tenLop, maBt, lan] = params;
      const att = quizAttempts.find((a) => a.MSSV === mssv && a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop && a.MaBaiTap === maBt && a.LanLamThu === lan);
      if (att) att.DiemSo = score;
      return [{ affectedRows: att ? 1 : 0 }];
    }

    if (q.startsWith('UPDATE LAM_QUIZ SET DiemSo = NULL')) {
      const [mssv, maMon, hocKy, tenLop, maBt] = params;
      quizAttempts.forEach((a) => {
        if (a.MSSV === mssv && a.MaMon === maMon && a.HocKy === hocKy && a.TenLop === tenLop && a.MaBaiTap === maBt) a.DiemSo = null;
      });
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('SELECT 1 FROM THAM_GIA WHERE MSSV_2 = ?')) {
      const [mssv, maMon, hocKy, tenLop] = params;
      return [enrollments.some((e) => e.MSSV === mssv && e.MaMon === maMon && e.HocKy === hocKy && e.TenLop === tenLop) ? [{ 1: 1 }] : []];
    }

    if (q.includes('FROM THAM_GIA t JOIN SINH_VIEN sv')) {
      if (q.includes('LEFT JOIN NOP_BAI nb')) {
        const [maBt, maMon, hocKy, tenLop] = params;
        return [enrollments.filter((e) => e.MaMon === maMon && e.HocKy === hocKy && e.TenLop === tenLop).map((e) => {
          const u = users.find((x) => x.studentCode === e.MSSV);
          const sub = submissions.find((s) => s.MSSV === e.MSSV && s.MaMon === maMon && s.HocKy === hocKy && s.TenLop === tenLop && s.MaBaiTap === maBt);
          return { mssv: e.MSSV, hoTen: `${u.Ho} ${u.Ten}`, email: u.Email, trangThaiNop: sub?.TrangThaiNop || null, thoiGianNop: sub?.ThoiGianNop || null, diemSo: sub?.DiemSo ?? null };
        })];
      }
      const [maMon, hocKy, tenLop] = params;
      return [enrollments.filter((e) => e.MaMon === maMon && e.HocKy === hocKy && e.TenLop === tenLop).map((e) => {
        const u = users.find((x) => x.studentCode === e.MSSV);
        return { mssv: e.MSSV, hoTen: `${u.Ho} ${u.Ten}`, email: u.Email };
      })];
    }

    if (q.includes('FROM TV6_CO2014_CLASSES c JOIN MON_HOC m')) {
      const [maMon, hocKy, tenLop] = params;
      const c = classes.find((x) => x.MaMon === maMon && x.HocKy === hocKy && x.TenLop === tenLop);
      if (!c) return [[]];
      const lec = users.find((u) => u.lecturerCode === c.MaGiangVien);
      return [[{ subject: c.MaMon, term: c.HocKy, name: c.TenLop, status: c.TrangThai, classCount: c.SiSo, teacherCode: c.MaGiangVien, subjectName: subjects[0].TenMon, teacherName: `${lec.Ho} ${lec.Ten}` }]];
    }

    if (q.startsWith('SELECT 1 FROM TV6_CO2014_CLASSES WHERE MaMon=?')) {
      const [m, t, n, g] = params;
      return [classes.some((c) => c.MaMon === m && c.HocKy === t && c.TenLop === n && (!g || c.MaGiangVien === g)) ? [{ 1: 1 }] : []];
    }

    if (q.startsWith('SELECT 1 FROM TV6_CO2014_ENROLLMENTS WHERE MaMon=?')) {
      const [m, t, n, s] = params;
      return [enrollments.some((e) => e.MaMon === m && e.HocKy === t && e.TenLop === n && e.MSSV === s) ? [{ 1: 1 }] : []];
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

    throw new Error('Unexpected SQL in TV3 mock pool: ' + q);
  }

  return {
    query: execute,
    execute,
    submissions,
    quizAttempts,
    async getConnection() {
      return { query: execute, execute, async beginTransaction() {}, async commit() {}, async rollback() {}, release() {} };
    },
  };
}

test('TV3 SubmissionAndQuizDAL handles file submission CRUD, quiz attempts with fn_TinhDiemCuoiQuiz, trigger max attempts, and saveGradesBatch', async () => {
  const hash = await hashPassword('Demo@12345');
  const pool = createCo2014Tv3MockPool(hash);
  const cfg = { kind: 'co2014', database: 'tv6_co2014_test_1_1', demoAck: 'I_UNDERSTAND' };
  const tx = async (cb) => cb(await pool.getConnection());
  const dal = createSubmissionQuizDAL(pool, cfg, tx);

  // File submission upsert + get + delete
  const upserted = await dal.upsertFileSubmission(
    { maMon: 'CO2013', hocKy: '261', tenLop: 'A01', maBaiTap: 'CO2013_261_A01_BT02' },
    '240305',
    { contents: ['240305_report.pdf', '240305_sql.sql'] }
  );
  assert.equal(upserted.ok, true);
  assert.equal(upserted.submission.trangThaiNop, 'Đã nộp');
  assert.deepEqual(upserted.submission.contents, ['240305_report.pdf', '240305_sql.sql']);

  await dal.deleteFileSubmission({ maMon: 'CO2013', hocKy: '261', tenLop: 'A01', maBaiTap: 'CO2013_261_A01_BT02' }, '240305');
  const afterDel = await dal.getFileSubmission({ maMon: 'CO2013', hocKy: '261', tenLop: 'A01', maBaiTap: 'CO2013_261_A01_BT02' }, '240305');
  assert.equal(afterDel.submission.trangThaiNop, 'Chưa nộp');

  // Quiz attempt creation + fn_TinhDiemCuoiQuiz + max-attempts SIGNAL 45000
  const quizBefore = await dal.listQuizAttempts({ maMon: 'CO2013', hocKy: '261', tenLop: 'A01', maBaiTap: 'CO2013_261_A01_BT01' }, '240305');
  assert.equal(quizBefore.diemCuoi, 8.25);
  assert.equal(quizBefore.attemptsLeft, 1);

  const attempt2 = await dal.createQuizAttempt(
    { maMon: 'CO2013', hocKy: '261', tenLop: 'A01', maBaiTap: 'CO2013_261_A01_BT01' },
    '240305',
    { noiDungBaiLam: '1A-2C-3B-4D', diemSo: 9.5 }
  );
  assert.equal(attempt2.lanLamThu, 2);
  assert.equal(attempt2.diemCuoi, 9.5);
  assert.equal(attempt2.attemptsLeft, 0);

  await assert.rejects(
    dal.createQuizAttempt({ maMon: 'CO2013', hocKy: '261', tenLop: 'A01', maBaiTap: 'CO2013_261_A01_BT01' }, '240305', { noiDungBaiLam: 'Attempt 3', diemSo: 10 }),
    (e) => e?.errno === 1644 && e?.sqlState === '45000' && /tối đa/.test(e.sqlMessage)
  );

  // saveGradesBatch on BAI_NOP_FILE: updates submitted student + inserts 'Chưa nộp' with NULL ThoiGianNop for unsubmitted student
  const batchFile = await dal.saveGradesBatch(
    { maMon: 'CO2013', hocKy: '261', tenLop: 'A01', maBaiTap: 'CO2013_261_A01_BT02' },
    [
      { mssv: '250915', diemSo: 9.25 },
      { mssv: '240305', diemSo: 0 },
    ]
  );
  assert.equal(batchFile.updatedCount, 2);
  const directRow = pool.submissions.find((s) => s.MSSV === '240305' && s.MaBaiTap === 'CO2013_261_A01_BT02');
  assert.equal(directRow.TrangThaiNop, 'Chưa nộp');
  assert.equal(directRow.ThoiGianNop, null);
  assert.equal(directRow.DiemSo, 0);

  // saveGradesBatch on QUIZ: inserts direct-graded attempt with ThoiGianBatDau for student who hadn't taken quiz
  const batchQuiz = await dal.saveGradesBatch(
    { maMon: 'CO2013', hocKy: '261', tenLop: 'A01', maBaiTap: 'CO2013_261_A01_BT01' },
    [{ mssv: '250915', diemSo: 7.5 }]
  );
  assert.equal(batchQuiz.updatedCount, 1);
  const directQuiz = pool.quizAttempts.find((a) => a.MSSV === '250915' && a.MaBaiTap === 'CO2013_261_A01_BT01');
  assert.equal(directQuiz.LanLamThu, 1);
  assert.ok(directQuiz.ThoiGianBatDau);
  assert.equal(directQuiz.DiemSo, 7.5);
});

test('TV3 API endpoints enforce role/class access and surface max-attempt SIGNAL 45000 as HTTP 409', async () => {
  const hash = await hashPassword('Demo@12345');
  const pool = createCo2014Tv3MockPool(hash);
  const app = createApp({
    pool,
    config: {
      env: 'test',
      db: { database: 'tv6_co2014_test_1_1' },
      demoSchemaAck: 'I_UNDERSTAND',
      schemaKind: 'co2014',
      sessionSecret: 'tv3-test-session-secret-0123456789abcdef',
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

    // Student 240019 already has 2/2 attempts on CO2013_261_A01_BT01 -> POST must return 409 BUSINESS_RULE
    const stuMaxed = await login('240019');
    const overRes = await stuMaxed('/api/quiz/attempts', 'POST', {
      subject: 'CO2013', term: '261', name: 'A01', item: 'CO2013_261_A01_BT01', noiDungBaiLam: 'Over limit', diemSo: 9,
    });
    assert.equal(overRes.status, 409);
    assert.equal(overRes.json.error.code, 'BUSINESS_RULE');
    assert.match(overRes.json.error.message, /tối đa/);

    // Student cannot call lecturer grading endpoint
    assert.equal((await stuMaxed('/api/submissions/grading?subject=CO2013&term=261&name=A01')).status, 403);

    // Lecturer loads grading table and saves batch grades
    const lec = await login('180115');
    const grading = await lec('/api/submissions/grading?subject=CO2013&term=261&name=A01&item=CO2013_261_A01_BT02');
    assert.equal(grading.status, 200);
    assert.equal(grading.json.data.rows.length, 3);

    const saved = await lec('/api/submissions/grade-batch', 'POST', {
      subject: 'CO2013', term: '261', name: 'A01', item: 'CO2013_261_A01_BT02',
      grades: [{ mssv: '250915', diemSo: 8.75 }],
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.data.updatedCount, 1);
  } finally {
    await new Promise((res) => server.close(res));
  }
});

test('TV3 UI templates render student/submit, submit-success, quiz-intro, quiz (with trigger error), and lecturer/submissions', async () => {
  const source = readFileSync(require.resolve('../assets/app.js'), 'utf8');
  async function render(role, page, user, routes, search = '?c=CO2013_261_A01&i=CO2013_261_A01_BT01') {
    const events = {};
    const body = { dataset: { role, page, root: '../' }, innerHTML: '', appendChild() {} };
    const quizErr = { textContent: '', classList: { add() {}, remove() {} } };
    const document = {
      body,
      createElement: () => ({ id: '', className: '', textContent: '', classList: { add() {}, remove() {} } }),
      querySelector: (sel) => (sel === '#quiz-error' ? quizErr : null),
      querySelectorAll: () => [],
      addEventListener: (n, fn) => { (events[n] ||= []).push(fn); },
    };
    const window = { LMS_API: { request: async (p, opts) => {
      if (typeof routes[p] === 'function') return routes[p](opts);
      return routes[p] ?? { user, csrfToken: 't', schemaKind: 'co2014' };
    } } };
    runInNewContext(source, { document, window, location: { search, origin: 'http://127.0.0.1:3087', href: '', replace: () => {} }, URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, console });
    await events.DOMContentLoaded[0]();
    return { html: body.innerHTML, events, quizErr };
  }

  const student = { account: 'dieu', ho: 'Nguyễn Huyền', ten: 'Diệu', name: 'Nguyễn Huyền Diệu', role: 'Sinh viên', roleKey: 'student', code: '240305', phones: [], status: 'Active', email: 'dieu@example.test' };
  const lecturer = { account: 'phong', ho: 'Vũ Văn', ten: 'Phong', name: 'Vũ Văn Phong', role: 'Giảng viên', roleKey: 'lecturer', code: '180115', phones: [], status: 'Active', email: 'phong@example.test' };
  const cls = [{ subject: 'CO2013', term: '261', name: 'A01', status: 'Đang học', classCount: 3, subjectName: 'Hệ Cơ sở Dữ liệu', average: 8.25 }];

  const subPage = await render('student', 'submit', student, {
    '/notifications': [],
    '/my-classes': cls,
    '/submissions/file?subject=CO2013&term=261&name=A01&item=CO2013_261_A01_BT02': {
      classInfo: { teacherName: 'Vũ Văn Phong', classCount: 3 },
      assignment: { maBaiTap: 'CO2013_261_A01_BT02', tenBaiTap: 'BTL2', moTa: 'Nộp file', thoiGianDang: '2026-11-12', hanNop: '2026-12-05', trongSo: 30, tepDinhKem: ['spec.pdf'] },
      submission: { trangThaiNop: 'Đã nộp', thoiGianNop: '2026-11-27 11:45:00', diemSo: null, contents: ['report.pdf'] },
      demoOnly: false,
    },
  }, '?c=CO2013_261_A01&i=CO2013_261_A01_BT02');
  assert.match(subPage.html, /form-file-submit/);
  assert.match(subPage.html, /data-remove-submission/);
  assert.match(subPage.html, /report\.pdf/);

  const okPage = await render('student', 'submit-success', student, {
    '/notifications': [],
    '/my-classes': cls,
    '/submissions/file?subject=CO2013&term=261&name=A01&item=CO2013_261_A01_BT02': {
      classInfo: { teacherName: 'Vũ Văn Phong', classCount: 3 },
      assignment: { maBaiTap: 'CO2013_261_A01_BT02', tenBaiTap: 'BTL2', hanNop: '2026-12-05' },
      submission: { trangThaiNop: 'Đã nộp', thoiGianNop: '2026-11-27 11:45:00', contents: ['report.pdf'] },
      demoOnly: false,
    },
  }, '?c=CO2013_261_A01&i=CO2013_261_A01_BT02');
  assert.match(okPage.html, /Nộp bài thành công/);
  assert.match(okPage.html, /report\.pdf/);

  const qIntro = await render('student', 'quiz-intro', student, {
    '/notifications': [],
    '/my-classes': cls,
    '/quiz/attempts?subject=CO2013&term=261&name=A01&item=CO2013_261_A01_BT01': {
      classInfo: { teacherName: 'Vũ Văn Phong', classCount: 3 },
      quiz: { maBaiTap: 'CO2013_261_A01_BT01', tenBaiTap: 'Quiz SQL', moTa: 'SQL', thoiGianDang: '2026-10-15', hanNop: '2026-11-10', trongSo: 20, thoiLuong: 20, soLanLamToiDa: 2, cachTinhDiem: 'Lần cao nhất', tepDinhKem: [] },
      attempts: [{ lanLamThu: 1, thoiGianBatDau: '2026-11-10 23:45:00', noiDungBaiLam: '1A-2C', diemSo: 8.25 }],
      diemCuoi: 8.25,
      attemptsLeft: 1,
      demoOnly: false,
    },
  });
  assert.match(qIntro.html, /fn_TinhDiemCuoiQuiz/);
  assert.match(qIntro.html, /8\.25 \/ 10\.00/);

  const qTake = await render('student', 'quiz', student, {
    '/notifications': [],
    '/my-classes': cls,
    '/quiz/attempts?subject=CO2013&term=261&name=A01&item=CO2013_261_A01_BT01': {
      classInfo: { teacherName: 'Vũ Văn Phong', classCount: 3 },
      quiz: { maBaiTap: 'CO2013_261_A01_BT01', tenBaiTap: 'Quiz SQL', moTa: 'SQL', hanNop: '2026-11-10', thoiLuong: 20, soLanLamToiDa: 2, tepDinhKem: [] },
      attempts: [{ lanLamThu: 1 }, { lanLamThu: 2 }],
      attemptsLeft: 0,
      demoOnly: false,
    },
    '/quiz/attempts': () => {
      const err = new Error('Sinh viên đã đạt số lần làm Quiz tối đa (2 lần), không thể làm thêm.');
      err.status = 409;
      throw err;
    },
  });
  assert.match(qTake.html, /trg_lam_quiz_max_attempts/);
  assert.match(qTake.html, /form-quiz-submit/);
  // Simulate submitting quiz over attempt limit -> verify MySQL trigger message shown in #quiz-error
  const mockForm = {
    id: 'form-quiz-submit',
    dataset: { class: 'CO2013_261_A01', subject: 'CO2013', term: '261', name: 'A01', item: 'CO2013_261_A01_BT01' },
    elements: {
      namedItem: (k) => (k === 'answer' ? { value: '1A-2B' } : k === 'startedAt' ? { value: '2026-12-08 19:00:00' } : null),
    },
    hasAttribute: () => false,
    matches: (s) => s === 'form',
    querySelectorAll: () => [],
  };
  qTake.events.submit[0]({ target: mockForm, preventDefault() {}, stopImmediatePropagation() {} });
  await new Promise((r) => setImmediate(r));
  assert.match(qTake.quizErr.textContent, /số lần làm Quiz tối đa/);

  const lecSub = await render('lecturer', 'submissions', lecturer, {
    '/notifications': [],
    '/my-classes': cls,
    '/submissions/grading?subject=CO2013&term=261&name=A01&item=CO2013_261_A01_BT02': {
      classInfo: { teacherName: 'Vũ Văn Phong', classCount: 3 },
      items: [{ maBaiTap: 'CO2013_261_A01_BT02', tenBaiTap: 'BTL2', loaiBaiTap: 'BAI_NOP_FILE', loaiLabel: 'Bài nộp file', trongSo: 30 }],
      selected: { maBaiTap: 'CO2013_261_A01_BT02', tenBaiTap: 'BTL2', loaiBaiTap: 'BAI_NOP_FILE', loaiLabel: 'Bài nộp file', trongSo: 30, hanNop: '2026-12-05' },
      rows: [{ mssv: '240305', hoTen: 'Nguyễn Huyền Diệu', trangThaiNop: 'Chưa nộp', thoiGianNop: null, contents: [], diemSo: null }],
      demoOnly: false,
    },
  }, '?c=CO2013_261_A01&i=CO2013_261_A01_BT02');
  assert.match(lecSub.html, /form-grades/);
  assert.match(lecSub.html, /saveGradesBatch/);
  assert.match(lecSub.html, /Nguyễn Huyền Diệu/);
});

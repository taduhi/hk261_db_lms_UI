'use strict';

const { TABLES, CO2014_TABLES, isCo2014Kind, isConfiguredSchema } = require('../schema-contract');
const { AppError, schemaNotConfigured } = require('../errors');

function round2(val) {
  if (val == null || Number.isNaN(Number(val))) return null;
  return Math.round((Number(val) + 1e-12) * 100) / 100;
}

function extractCallRows(result) {
  if (!Array.isArray(result)) return [];
  if (Array.isArray(result[0])) return result[0];
  return result;
}

/**
 * DashboardNotificationDAL (TV5 - Như):
 * - getAdminStats: tổng quan thống kê hệ thống cho admin/dashboard
 * - getStudentTimeline: mốc thời gian bài tập / quiz chưa hoàn thành cho student/courses
 * - getStudentNotifications: thông báo lớp học + hạn nộp cho chuông Navbar của sinh viên
 * - getLecturerPendingGrading: gọi SP sp_ThongKeBaiChoCham (GROUP BY + HAVING) cho lecturer/courses & Navbar
 */
function createDashboardDAL(pool, config = {}) {
  const officialCopy = isCo2014Kind(config);
  const tables = officialCopy ? CO2014_TABLES : TABLES;

  const assertConfigured = () => {
    if (!isConfiguredSchema(config)) {
      throw schemaNotConfigured();
    }
  };

  async function getAdminStats() {
    assertConfigured();
    const [[counts]] = await pool.query(`SELECT
      (SELECT COUNT(*) FROM ${tables.subjects}) AS subjects,
      (SELECT COUNT(*) FROM ${tables.classes}) AS classes,
      (SELECT COUNT(*) FROM ${tables.classes} WHERE TrangThai = 'Đang học') AS activeClasses,
      (SELECT COUNT(*) FROM ${tables.classes} WHERE TrangThai = 'Đã kết thúc') AS endedClasses,
      (SELECT COUNT(*) FROM ${tables.enrollments}) AS totalEnrollments,
      (SELECT COUNT(*) FROM ${tables.admins}) AS admins,
      (SELECT COUNT(*) FROM ${tables.lecturers}) AS lecturers,
      (SELECT COUNT(*) FROM ${tables.students}) AS students,
      (SELECT COUNT(*) FROM ${tables.users} WHERE TrangThai = 'Inactive') AS inactiveUsers,
      (SELECT COUNT(*) FROM ${tables.users}) AS totalUsers`);

    let topClasses = [];
    if (officialCopy) {
      try {
        const [spRes] = await pool.query('CALL sp_ThongKeLopHocTheoSiSo(NULL, NULL, NULL, 0)');
        topClasses = extractCallRows(spRes).slice(0, 8).map((r) => ({
          code: `${r.MaMon}_${r.HocKy}_${r.TenLop}`,
          subject: r.MaMon,
          subjectName: r.TenMon,
          term: r.HocKy,
          name: r.TenLop,
          teacherCode: r.MaGiangVien,
          teacherName: r.HoTenGiangVien,
          status: r.TrangThai,
          classCount: Number(r.SiSoLuuTru ?? r.SiSoThucTe ?? 0),
          avgScore: r.DiemTrungBinhLop != null ? round2(r.DiemTrungBinhLop) : null,
        }));
      } catch (err) {
        if (err?.errno !== 1305 && err?.code !== 'ER_SP_DOES_NOT_EXIST') throw err;
      }
    } else {
      const [rows] = await pool.execute(
        `SELECT c.MaMon subject, m.TenMon subjectName, c.HocKy term, c.TenLop name,
                c.MaGiangVien teacherCode, CONCAT_WS(' ', u.Ho, u.Ten) teacherName,
                c.TrangThai status, c.SiSo classCount
         FROM ${tables.classes} c
         JOIN ${tables.subjects} m ON m.MaMon = c.MaMon
         LEFT JOIN ${tables.lecturers} g ON g.MaGiangVien = c.MaGiangVien
         LEFT JOIN ${tables.users} u ON u.TenTaiKhoan = g.TenTaiKhoan
         ORDER BY c.HocKy DESC, c.SiSo DESC, c.MaMon ASC
         LIMIT 8`
      );
      topClasses = rows.map((r) => ({
        ...r,
        code: `${r.subject}_${r.term}_${r.name}`,
        classCount: Number(r.classCount ?? 0),
        avgScore: null,
      }));
    }

    let extraStats = { assignments: 0, pendingSubmissions: 0, announcements: 0, forums: 0 };
    if (officialCopy) {
      const [[ext]] = await pool.query(`SELECT
        (SELECT COUNT(*) FROM BAI_TAP) AS assignments,
        (SELECT COUNT(*) FROM NOP_BAI WHERE TrangThaiNop IN ('Đã nộp', 'Nộp trễ') AND DiemSo IS NULL) AS pendingSubmissions,
        (SELECT COUNT(*) FROM THONG_BAO) AS announcements,
        (SELECT COUNT(*) FROM FORUM) AS forums`);
      extraStats = {
        assignments: Number(ext.assignments || 0),
        pendingSubmissions: Number(ext.pendingSubmissions || 0),
        announcements: Number(ext.announcements || 0),
        forums: Number(ext.forums || 0),
      };
    }

    return {
      subjects: Number(counts.subjects || 0),
      classes: Number(counts.classes || 0),
      activeClasses: Number(counts.activeClasses || 0),
      endedClasses: Number(counts.endedClasses || 0),
      totalEnrollments: Number(counts.totalEnrollments || 0),
      admins: Number(counts.admins || 0),
      lecturers: Number(counts.lecturers || 0),
      students: Number(counts.students || 0),
      inactiveUsers: Number(counts.inactiveUsers || 0),
      totalUsers: Number(counts.totalUsers || 0),
      ...extraStats,
      topClasses,
      demoOnly: !officialCopy,
    };
  }

  async function getStudentTimeline(mssv) {
    assertConfigured();
    if (!officialCopy) return [];

    const [rows] = await pool.query(
      `SELECT
          bt.MaMon_9 AS MaMon,
          m.TenMon,
          bt.HocKy,
          bt.TenLop,
          l.TrangThai AS TrangThaiLop,
          bt.MaBaiTap,
          bt.TenBaiTap,
          IF(q.MaBaiTap IS NOT NULL, 'Quiz', 'Bài nộp file') AS Loai,
          bt.HanNop,
          bt.TrongSo,
          nb.TrangThaiNop,
          nb.DiemSo AS DiemNop,
          (
            SELECT COUNT(*)
            FROM LAM_QUIZ lq
            WHERE lq.MSSV_4 = t.MSSV_2
              AND lq.MaMon_14 = bt.MaMon_9
              AND lq.HocKy = bt.HocKy
              AND lq.TenLop = bt.TenLop
              AND lq.MaBaiTap = bt.MaBaiTap
          ) AS SoLuotQuiz
       FROM THAM_GIA t
       JOIN LOP_HOC l
         ON l.MaMon_3 = t.MaMon_2 AND l.HocKy = t.HocKy AND l.TenLop = t.TenLop
       JOIN MON_HOC m
         ON m.MaMon = l.MaMon_3
       JOIN BAI_TAP bt
         ON bt.MaMon_9 = l.MaMon_3 AND bt.HocKy = l.HocKy AND bt.TenLop = l.TenLop
       LEFT JOIN QUIZ q
         ON q.MaMon_12 = bt.MaMon_9 AND q.HocKy = bt.HocKy AND q.TenLop = bt.TenLop AND q.MaBaiTap = bt.MaBaiTap
       LEFT JOIN NOP_BAI nb
         ON nb.MSSV_5 = t.MSSV_2 AND nb.MaMon_15 = bt.MaMon_9 AND nb.HocKy = bt.HocKy AND nb.TenLop = bt.TenLop AND nb.MaBaiTap = bt.MaBaiTap
       WHERE t.MSSV_2 = ?
         AND l.TrangThai = 'Đang học'
       ORDER BY bt.HanNop ASC, bt.MaBaiTap ASC`,
      [mssv]
    );

    const timeline = [];
    for (const r of rows) {
      const isQuiz = r.Loai === 'Quiz';
      const status = isQuiz
        ? (Number(r.SoLuotQuiz || 0) > 0 ? 'Đã làm' : 'Chưa làm')
        : (r.TrangThaiNop || 'Chưa nộp');
      if (status === 'Chưa làm' || status === 'Chưa nộp') {
        timeline.push({
          maMon: r.MaMon,
          tenMon: r.TenMon,
          hocKy: r.HocKy,
          tenLop: r.TenLop,
          classCode: `${r.MaMon}_${r.HocKy}_${r.TenLop}`,
          maBaiTap: r.MaBaiTap,
          tenBaiTap: r.TenBaiTap,
          loai: r.Loai,
          hanNop: r.HanNop,
          trongSo: round2(r.TrongSo),
          trangThai: status,
        });
      }
    }
    return timeline;
  }

  async function getStudentNotifications(mssv) {
    assertConfigured();
    if (!officialCopy) return [];

    const [annRows] = await pool.query(
      `SELECT
          tb.MaMon_4 AS MaMon,
          m.TenMon,
          tb.HocKy,
          tb.TenLop,
          tb.MaThongBao,
          tb.TieuDe,
          GROUP_CONCAT(ndtb.NoiDung ORDER BY ndtb.NoiDung SEPARATOR ' · ') AS TomTat
       FROM THAM_GIA t
       JOIN THONG_BAO tb
         ON tb.MaMon_4 = t.MaMon_2 AND tb.HocKy = t.HocKy AND tb.TenLop = t.TenLop
       JOIN MON_HOC m
         ON m.MaMon = tb.MaMon_4
       LEFT JOIN NOI_DUNG_THONG_BAO ndtb
         ON ndtb.MaMon_6 = tb.MaMon_4 AND ndtb.HocKy = tb.HocKy AND ndtb.TenLop = tb.TenLop AND ndtb.MaThongBao_1 = tb.MaThongBao
       WHERE t.MSSV_2 = ?
       GROUP BY tb.MaMon_4, m.TenMon, tb.HocKy, tb.TenLop, tb.MaThongBao, tb.TieuDe
       ORDER BY tb.HocKy DESC, tb.MaThongBao DESC
       LIMIT 8`,
      [mssv]
    );

    const timeline = await getStudentTimeline(mssv);
    const notifs = [];

    for (const item of timeline.slice(0, 5)) {
      const targetPage = item.loai === 'Quiz' ? 'quiz-intro.html' : 'submit.html';
      notifs.push({
        id: `deadline:${item.classCode}:${item.maBaiTap}`,
        type: 'deadline',
        title: `${item.loai}: ${item.tenBaiTap}`,
        sub: `${item.maMon} · HK${item.hocKy} · ${item.tenLop} · Hạn: ${item.hanNop} (${item.trangThai})`,
        href: `${targetPage}?i=${encodeURIComponent(item.maBaiTap)}&c=${encodeURIComponent(item.classCode)}`,
        classCode: item.classCode,
      });
    }

    for (const ann of annRows) {
      const cc = `${ann.MaMon}_${ann.HocKy}_${ann.TenLop}`;
      notifs.push({
        id: `announcement:${cc}:${ann.MaThongBao}`,
        type: 'announcement',
        title: ann.TieuDe,
        sub: `${ann.MaMon} · HK${ann.HocKy} · ${ann.TenLop}${ann.TomTat ? ' — ' + String(ann.TomTat).slice(0, 72) : ''}`,
        href: `announcements.html?c=${encodeURIComponent(cc)}`,
        classCode: cc,
      });
    }

    return notifs.slice(0, 10);
  }

  async function getLecturerPendingGrading(maGiangVien, filters = {}) {
    assertConfigured();
    if (!officialCopy) {
      return { items: [], totalPending: 0, demoOnly: true };
    }

    const hocKy = String(filters.hocKy ?? filters.term ?? '').trim();
    const minPendingRaw = filters.minPending;
    let minPending = 1;
    if (minPendingRaw !== undefined && minPendingRaw !== null && minPendingRaw !== '') {
      minPending = Number(minPendingRaw);
      if (!Number.isInteger(minPending) || minPending < 0) {
        throw new AppError(422, 'VALIDATION_ERROR', 'Ngưỡng số bài chờ chấm tối thiểu phải là số nguyên >= 0.');
      }
    }

    try {
      const [result] = await pool.query(
        'CALL sp_ThongKeBaiChoCham(?, ?, ?)',
        [maGiangVien, hocKy || null, minPending]
      );
      const rows = extractCallRows(result).map((r) => ({
        maMon: r.MaMon,
        tenMon: r.TenMon,
        hocKy: r.HocKy,
        tenLop: r.TenLop,
        trangThaiLop: r.TrangThaiLop,
        classCode: `${r.MaMon}_${r.HocKy}_${r.TenLop}`,
        maBaiTap: r.MaBaiTap,
        tenBaiTap: r.TenBaiTap,
        loaiBaiTap: r.LoaiBaiTap,
        loaiLabel: r.LoaiBaiTap === 'QUIZ' ? 'Quiz' : 'Bài nộp file',
        hanNop: r.HanNop,
        trongSo: round2(r.TrongSo),
        soBaiChoCham: Number(r.SoBaiChoCham || 0),
      }));
      const totalPending = rows.reduce((sum, x) => sum + x.soBaiChoCham, 0);
      return { items: rows, totalPending, demoOnly: false };
    } catch (error) {
      if (error?.errno === 1305 || error?.code === 'ER_SP_DOES_NOT_EXIST') {
        return { items: [], totalPending: 0, demoOnly: false, spMissing: true };
      }
      throw error;
    }
  }

  async function getNotificationsForUser(user) {
    assertConfigured();
    if (!user) return [];
    if (user.roleKey === 'student') {
      return getStudentNotifications(user.code);
    }
    if (user.roleKey === 'lecturer') {
      const pending = await getLecturerPendingGrading(user.code);
      return pending.items.slice(0, 10).map((it) => ({
        id: `grading:${it.classCode}:${it.maBaiTap}`,
        type: 'grading',
        title: `${it.tenBaiTap} (${it.soBaiChoCham} bài chờ chấm)`,
        sub: `${it.maMon} · HK${it.hocKy} · ${it.tenLop} · Hạn: ${it.hanNop}`,
        href: `submissions.html?i=${encodeURIComponent(it.maBaiTap)}&c=${encodeURIComponent(it.classCode)}`,
        classCode: it.classCode,
      }));
    }
    if (user.roleKey === 'admin') {
      const stats = await getAdminStats();
      const notifs = [];
      if (stats.inactiveUsers > 0) {
        notifs.push({
          id: `admin:inactive:${stats.inactiveUsers}`,
          type: 'admin',
          title: `${stats.inactiveUsers} tài khoản đang ở trạng thái Inactive`,
          sub: 'Kiểm tra danh sách người dùng để quản lý trạng thái khóa/mở khóa.',
          href: 'users.html',
        });
      }
      if (stats.pendingSubmissions > 0) {
        notifs.push({
          id: `admin:pending:${stats.pendingSubmissions}`,
          type: 'admin',
          title: `${stats.pendingSubmissions} bài nộp đang chờ giảng viên chấm điểm`,
          sub: `Hiện có ${stats.activeClasses} lớp đang học và ${stats.totalEnrollments} lượt đăng ký.`,
          href: 'courses.html',
        });
      }
      const emptyClasses = (stats.topClasses || []).filter((c) => c.classCount === 0);
      if (emptyClasses.length > 0) {
        notifs.push({
          id: `admin:empty:${emptyClasses.length}`,
          type: 'admin',
          title: `${emptyClasses.length} lớp học phần chưa có sinh viên tham gia`,
          sub: 'Bấm để mở danh sách lớp học và gán sinh viên.',
          href: 'courses.html',
        });
      }
      return notifs;
    }
    return [];
  }

  return {
    getAdminStats,
    getStudentTimeline,
    getStudentNotifications,
    getLecturerPendingGrading,
    getNotificationsForUser,
  };
}

module.exports = { createDashboardDAL };

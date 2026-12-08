'use strict';

const { TABLES, CO2014_TABLES, DEMO_SCHEMA_NAME } = require('../schema-contract');
const { AppError, schemaNotConfigured } = require('../errors');

function round2(val) {
  if (val == null || Number.isNaN(Number(val))) return null;
  return Math.round((Number(val) + 1e-12) * 100) / 100;
}

/**
 * GradebookDAL (TV4 - Khoa): Đọc bảng điểm, GPA và gọi Stored Functions Mục 2.4.
 * Hỗ trợ chế độ `co2014` đầy đủ (BAI_TAP, QUIZ, LAM_QUIZ, NOP_BAI, fn_TinhDiemCuoiQuiz,
 * fn_TinhDiemTrungBinhLop) và đọc THAM_GIA an toàn trên fixture `lms_tv6_demo`.
 */
function createGradebookDAL(pool, config = {}) {
  const officialCopy = config.kind === 'co2014';
  const tables = officialCopy ? CO2014_TABLES : TABLES;

  const assertConfigured = () => {
    const isolatedDemo = !officialCopy && config.database === DEMO_SCHEMA_NAME;
    const copiedCo2014 = officialCopy && /^tv6_co2014_test_\d+_\d+$/.test(config.database || '');
    if ((!isolatedDemo && !copiedCo2014) || config.demoAck !== 'I_UNDERSTAND') {
      throw schemaNotConfigured();
    }
  };

  const formatMysqlFnError = (error) => {
    if (error?.errno === 1305 || error?.code === 'ER_SP_DOES_NOT_EXIST') {
      return new AppError(
        503,
        'FUNCTIONS_NOT_INSTALLED',
        'Chưa cài đặt Stored Functions (29_part2_4_functions.sql) trong database.'
      );
    }
    return error;
  };

  async function getClassInfo({ maMon, hocKy, tenLop }) {
    const [rows] = await pool.execute(
      `SELECT c.MaMon subject, c.HocKy term, c.TenLop name, c.TrangThai status, c.SiSo classCount,
              c.MaGiangVien teacherCode, m.TenMon subjectName,
              CONCAT_WS(' ', u.Ho, u.Ten) teacherName
       FROM ${tables.classes} c
       JOIN ${tables.subjects} m ON m.MaMon = c.MaMon
       LEFT JOIN ${tables.lecturers} g ON g.MaGiangVien = c.MaGiangVien
       LEFT JOIN ${tables.users} u ON u.TenTaiKhoan = g.TenTaiKhoan
       WHERE c.MaMon = ? AND c.HocKy = ? AND c.TenLop = ?
       LIMIT 1`,
      [maMon, hocKy, tenLop]
    );
    return rows[0] || null;
  }

  async function getStudentHeader(mssv) {
    const [rows] = await pool.execute(
      `SELECT s.MSSV mssv, u.TenTaiKhoan account, CONCAT_WS(' ', u.Ho, u.Ten) hoTen, u.Email email
       FROM ${tables.students} s
       JOIN ${tables.users} u ON u.TenTaiKhoan = s.TenTaiKhoan
       WHERE s.MSSV = ?
       LIMIT 1`,
      [mssv]
    );
    return rows[0] || null;
  }

  async function computeQuizFinalScore({ maMon, hocKy, tenLop, maBaiTap }, mssv) {
    assertConfigured();
    if (!officialCopy) return null;
    try {
      const [rows] = await pool.query(
        'SELECT fn_TinhDiemCuoiQuiz(?, ?, ?, ?, ?) AS diemCuoi',
        [mssv, maMon, hocKy, tenLop, maBaiTap]
      );
      const val = rows[0] ? rows[0].diemCuoi : null;
      return val != null ? round2(val) : null;
    } catch (error) {
      throw formatMysqlFnError(error);
    }
  }

  async function computeStudentClassAvg({ maMon, hocKy, tenLop }, mssv) {
    assertConfigured();
    if (!officialCopy) {
      const [rows] = await pool.execute(
        `SELECT DiemTrungBinh FROM ${tables.enrollments} WHERE MSSV=? AND MaMon=? AND HocKy=? AND TenLop=? LIMIT 1`,
        [mssv, maMon, hocKy, tenLop]
      );
      const val = rows[0]?.DiemTrungBinh;
      return val != null ? round2(val) : null;
    }
    try {
      const [rows] = await pool.query(
        'SELECT fn_TinhDiemTrungBinhLop(?, ?, ?, ?) AS diemTrungBinh',
        [mssv, maMon, hocKy, tenLop]
      );
      const val = rows[0] ? rows[0].diemTrungBinh : null;
      return val != null ? round2(val) : null;
    } catch (error) {
      throw formatMysqlFnError(error);
    }
  }

  async function getStudentGradeReport(classKey, mssv) {
    assertConfigured();
    const { maMon, hocKy, tenLop } = classKey;
    const classInfo = await getClassInfo(classKey);
    if (!classInfo) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');

    let targetMssv = mssv;
    if (!targetMssv) {
      const [firstRows] = await pool.execute(
        `SELECT MSSV mssv FROM ${tables.enrollments} WHERE MaMon=? AND HocKy=? AND TenLop=? ORDER BY MSSV ASC LIMIT 1`,
        [maMon, hocKy, tenLop]
      );
      targetMssv = firstRows[0]?.mssv || null;
    }
    if (!targetMssv) {
      return { classInfo, studentInfo: null, items: [], diemTrungBinh: null, demoOnly: !officialCopy };
    }

    const studentInfo = await getStudentHeader(targetMssv);
    if (!officialCopy) {
      const diemTrungBinh = await computeStudentClassAvg(classKey, targetMssv);
      return { classInfo, studentInfo, items: [], diemTrungBinh, demoOnly: true };
    }

    const [items] = await pool.query(
      `SELECT bt.MaBaiTap, bt.TenBaiTap, bt.ThoiGianDang, bt.HanNop, bt.TrongSo,
              IF(q.MaBaiTap IS NOT NULL, 'Quiz', 'Bài nộp') AS Loai,
              q.CachTinhDiem
       FROM BAI_TAP bt
       LEFT JOIN QUIZ q
         ON q.MaMon_12 = bt.MaMon_9 AND q.HocKy = bt.HocKy AND q.TenLop = bt.TenLop AND q.MaBaiTap = bt.MaBaiTap
       WHERE bt.MaMon_9 = ? AND bt.HocKy = ? AND bt.TenLop = ?
       ORDER BY bt.ThoiGianDang ASC, bt.MaBaiTap ASC`,
      [maMon, hocKy, tenLop]
    );

    const rows = [];
    for (const it of items) {
      if (it.Loai === 'Quiz') {
        const [attRows] = await pool.query(
          `SELECT COUNT(*) AS soLan, MAX(ThoiGianBatDau) AS lanCuoi
           FROM LAM_QUIZ
           WHERE MSSV_4 = ? AND MaMon_14 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?`,
          [targetMssv, maMon, hocKy, tenLop, it.MaBaiTap]
        );
        const score = await computeQuizFinalScore({ maMon, hocKy, tenLop, maBaiTap: it.MaBaiTap }, targetMssv);
        const soLan = Number(attRows[0]?.soLan || 0);
        rows.push({
          maBaiTap: it.MaBaiTap,
          tenBaiTap: it.TenBaiTap,
          loai: 'Quiz',
          trongSo: Number(it.TrongSo),
          trangThai: soLan > 0 ? 'Đã làm' : 'Chưa làm',
          thoiGian: attRows[0]?.lanCuoi || null,
          diem: score,
        });
      } else {
        const [subRows] = await pool.query(
          `SELECT TrangThaiNop, ThoiGianNop, DiemSo
           FROM NOP_BAI
           WHERE MSSV_5 = ? AND MaMon_15 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?`,
          [targetMssv, maMon, hocKy, tenLop, it.MaBaiTap]
        );
        const sub = subRows[0];
        rows.push({
          maBaiTap: it.MaBaiTap,
          tenBaiTap: it.TenBaiTap,
          loai: 'Bài nộp',
          trongSo: Number(it.TrongSo),
          trangThai: sub ? sub.TrangThaiNop : 'Chưa nộp',
          thoiGian: sub ? sub.ThoiGianNop : null,
          diem: sub && sub.DiemSo != null ? round2(sub.DiemSo) : null,
        });
      }
    }

    const diemTrungBinh = await computeStudentClassAvg(classKey, targetMssv);
    return { classInfo, studentInfo, items: rows, diemTrungBinh, demoOnly: false };
  }

  async function getClassGradebook(classKey) {
    assertConfigured();
    const { maMon, hocKy, tenLop } = classKey;
    const classInfo = await getClassInfo(classKey);
    if (!classInfo) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');

    const [students] = await pool.execute(
      `SELECT t.MSSV mssv, CONCAT_WS(' ', u.Ho, u.Ten) hoTen, u.Email email, t.DiemTrungBinh diemTrungBinh
       FROM ${tables.enrollments} t
       JOIN ${tables.students} s ON s.MSSV = t.MSSV
       JOIN ${tables.users} u ON u.TenTaiKhoan = s.TenTaiKhoan
       WHERE t.MaMon = ? AND t.HocKy = ? AND t.TenLop = ?
       ORDER BY t.MSSV ASC`,
      [maMon, hocKy, tenLop]
    );

    if (!officialCopy) {
      return {
        classInfo,
        items: [],
        students: students.map((st) => ({
          ...st,
          diemThanhPhan: {},
          diemTrungBinh: st.diemTrungBinh != null ? round2(st.diemTrungBinh) : null,
        })),
        demoOnly: true,
      };
    }

    const [items] = await pool.query(
      `SELECT bt.MaBaiTap, bt.TenBaiTap, bt.TrongSo, bt.ThoiGianDang,
              IF(q.MaBaiTap IS NOT NULL, 'Quiz', 'Bài nộp') AS Loai
       FROM BAI_TAP bt
       LEFT JOIN QUIZ q
         ON q.MaMon_12 = bt.MaMon_9 AND q.HocKy = bt.HocKy AND q.TenLop = bt.TenLop AND q.MaBaiTap = bt.MaBaiTap
       WHERE bt.MaMon_9 = ? AND bt.HocKy = ? AND bt.TenLop = ?
       ORDER BY bt.ThoiGianDang ASC, bt.MaBaiTap ASC`,
      [maMon, hocKy, tenLop]
    );

    const enrichedStudents = [];
    for (const st of students) {
      const diemThanhPhan = {};
      for (const it of items) {
        if (it.Loai === 'Quiz') {
          diemThanhPhan[it.MaBaiTap] = await computeQuizFinalScore(
            { maMon, hocKy, tenLop, maBaiTap: it.MaBaiTap },
            st.mssv
          );
        } else {
          const [subRows] = await pool.query(
            `SELECT DiemSo FROM NOP_BAI
             WHERE MSSV_5 = ? AND MaMon_15 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?`,
            [st.mssv, maMon, hocKy, tenLop, it.MaBaiTap]
          );
          const raw = subRows[0]?.DiemSo;
          diemThanhPhan[it.MaBaiTap] = raw != null ? round2(raw) : null;
        }
      }
      enrichedStudents.push({
        mssv: st.mssv,
        hoTen: st.hoTen,
        email: st.email,
        diemThanhPhan,
        diemTrungBinh: st.diemTrungBinh != null ? round2(st.diemTrungBinh) : null,
      });
    }

    return {
      classInfo,
      items: items.map((it) => ({
        maBaiTap: it.MaBaiTap,
        tenBaiTap: it.TenBaiTap,
        trongSo: Number(it.TrongSo),
        loai: it.Loai,
      })),
      students: enrichedStudents,
      demoOnly: false,
    };
  }

  async function computeStudentOverallGPA(mssv) {
    assertConfigured();
    const [rows] = await pool.execute(
      `SELECT COUNT(*) AS tongSoLopThamGia,
              COUNT(DiemTrungBinh) AS soLopDaCoDiem,
              ROUND(AVG(DiemTrungBinh), 2) AS gpa
       FROM ${tables.enrollments}
       WHERE MSSV = ?`,
      [mssv]
    );
    const r = rows[0] || {};
    return {
      tongSoLopThamGia: Number(r.tongSoLopThamGia || 0),
      soLopDaCoDiem: Number(r.soLopDaCoDiem || 0),
      gpa: r.gpa != null ? Number(r.gpa).toFixed(2) : '—',
    };
  }

  return {
    computeQuizFinalScore,
    computeStudentClassAvg,
    getStudentGradeReport,
    getClassGradebook,
    computeStudentOverallGPA,
  };
}

module.exports = { createGradebookDAL };

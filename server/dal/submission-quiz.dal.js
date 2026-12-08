'use strict';

const { TABLES, CO2014_TABLES, isCo2014Kind, isConfiguredSchema } = require('../schema-contract');
const { AppError, schemaNotConfigured } = require('../errors');
const { withTransaction } = require('../db');

function round2(val) {
  if (val == null || Number.isNaN(Number(val))) return null;
  return Math.round((Number(val) + 1e-12) * 100) / 100;
}

function normalizeContents(input) {
  if (!Array.isArray(input)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Nội dung bài nộp phải là một mảng chuỗi.');
  }
  if (input.some((x) => typeof x !== 'string')) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Mỗi mục nội dung bài nộp phải là chuỗi.');
  }
  const unique = [...new Set(input.map((x) => x.trim()).filter(Boolean))];
  if (!unique.length) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Vui lòng nhập ít nhất một nội dung hoặc tên tệp bài nộp.');
  }
  if (unique.some((x) => x.length > 500)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Mỗi nội dung bài nộp không được vượt quá 500 ký tự.');
  }
  return unique;
}

function parseOptionalGrade(value) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 10) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Điểm số phải nằm trong khoảng từ 0 đến 10.');
  }
  return round2(num);
}

/**
 * SubmissionAndQuizDAL (TV3 - Thư):
 * - Nộp file (getFileSubmission, upsertFileSubmission, deleteFileSubmission, listFileSubmissionsForGrading)
 * - Làm Quiz & Điểm cuối Quiz (listQuizAttempts, createQuizAttempt, listQuizSummaryForGrading — gọi fn_TinhDiemCuoiQuiz)
 * - Chấm điểm hàng loạt saveGradesBatch (đúng chk_nop_bai_thoi_gian khi chấm SV 'Chưa nộp',
 *   và ThoiGianBatDau = NOW() khi tạo lượt Quiz chấm trực tiếp -> kích hoạt trigger TV4 DiemTrungBinh).
 */
function createSubmissionQuizDAL(pool, config = {}, transaction = withTransaction) {
  const officialCopy = isCo2014Kind(config);
  const tables = officialCopy ? CO2014_TABLES : TABLES;

  const assertConfigured = () => {
    if (!isConfiguredSchema(config)) {
      throw schemaNotConfigured();
    }
  };

  const assertCo2014 = () => {
    assertConfigured();
    if (!officialCopy) {
      throw new AppError(
        503,
        'CO2014_SCHEMA_REQUIRED',
        'Chức năng Nộp bài, Làm Quiz và Chấm điểm (TV3) cần chạy với bản sao schema CO2014.'
      );
    }
  };

  async function getClassInfo({ maMon, hocKy, tenLop }, executor = pool) {
    const [rows] = await executor.execute(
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

  async function getAttachments({ maMon, hocKy, tenLop, maBaiTap }, executor = pool) {
    const [rows] = await executor.query(
      `SELECT TepDinhKem FROM TEP_BAI_TAP
       WHERE MaMon_10 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?
       ORDER BY TepDinhKem ASC`,
      [maMon, hocKy, tenLop, maBaiTap]
    );
    return rows.map((r) => r.TepDinhKem);
  }

  async function resolveAssignment({ maMon, hocKy, tenLop, maBaiTap }, requiredKind = null, executor = pool) {
    const [rows] = await executor.query(
      `SELECT bt.MaBaiTap, bt.TenBaiTap, bt.MoTa, bt.ThoiGianDang, bt.HanNop, bt.TrongSo, bt.MaGiangVien_6,
              q.ThoiLuong, q.CachTinhDiem, q.SoLanLamToiDa,
              IF(q.MaBaiTap IS NOT NULL, 'QUIZ', IF(f.MaBaiTap IS NOT NULL, 'BAI_NOP_FILE', NULL)) AS LoaiBaiTap,
              (NOW() <= bt.HanNop) AS ConHanNop
       FROM BAI_TAP bt
       LEFT JOIN QUIZ q
         ON q.MaMon_12 = bt.MaMon_9 AND q.HocKy = bt.HocKy AND q.TenLop = bt.TenLop AND q.MaBaiTap = bt.MaBaiTap
       LEFT JOIN BAI_NOP_FILE f
         ON f.MaMon_13 = bt.MaMon_9 AND f.HocKy = bt.HocKy AND f.TenLop = bt.TenLop AND f.MaBaiTap = bt.MaBaiTap
       WHERE bt.MaMon_9 = ? AND bt.HocKy = ? AND bt.TenLop = ?
         ${maBaiTap ? 'AND bt.MaBaiTap = ?' : ''}
         ${requiredKind === 'QUIZ' ? 'AND q.MaBaiTap IS NOT NULL' : ''}
         ${requiredKind === 'BAI_NOP_FILE' ? 'AND f.MaBaiTap IS NOT NULL' : ''}
       ORDER BY bt.ThoiGianDang ASC, bt.MaBaiTap ASC
       LIMIT 1`,
      maBaiTap ? [maMon, hocKy, tenLop, maBaiTap] : [maMon, hocKy, tenLop]
    );
    if (!rows.length) return null;
    const r = rows[0];
    const attachments = await getAttachments({ maMon, hocKy, tenLop, maBaiTap: r.MaBaiTap }, executor);
    return {
      maBaiTap: r.MaBaiTap,
      tenBaiTap: r.TenBaiTap,
      moTa: r.MoTa ?? '',
      thoiGianDang: r.ThoiGianDang,
      hanNop: r.HanNop,
      trongSo: round2(r.TrongSo),
      loaiBaiTap: r.LoaiBaiTap,
      loaiLabel: r.LoaiBaiTap === 'QUIZ' ? 'Quiz' : 'Bài nộp file',
      thoiLuong: r.LoaiBaiTap === 'QUIZ' ? Number(r.ThoiLuong ?? 0) : null,
      cachTinhDiem: r.LoaiBaiTap === 'QUIZ' ? r.CachTinhDiem : null,
      soLanLamToiDa: r.LoaiBaiTap === 'QUIZ' ? Number(r.SoLanLamToiDa ?? 1) : null,
      conHanNop: Boolean(Number(r.ConHanNop)),
      tepDinhKem: attachments,
    };
  }

  async function computeQuizFinalScore({ maMon, hocKy, tenLop, maBaiTap }, mssv, executor = pool) {
    try {
      const [rows] = await executor.query(
        'SELECT fn_TinhDiemCuoiQuiz(?, ?, ?, ?, ?) AS diemCuoi',
        [mssv, maMon, hocKy, tenLop, maBaiTap]
      );
      const val = rows[0] ? rows[0].diemCuoi : null;
      return val != null ? round2(val) : null;
    } catch (error) {
      if (error?.errno === 1305 || error?.code === 'ER_SP_DOES_NOT_EXIST') {
        throw new AppError(
          503,
          'FUNCTIONS_NOT_INSTALLED',
          'Chưa cài đặt Stored Function fn_TinhDiemCuoiQuiz (29_part2_4_functions.sql) trong database.'
        );
      }
      throw error;
    }
  }

  async function getFileSubmission({ maMon, hocKy, tenLop, maBaiTap }, mssv) {
    assertConfigured();
    const classInfo = await getClassInfo({ maMon, hocKy, tenLop });
    if (!classInfo) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');
    if (!officialCopy) {
      return { classInfo, assignment: null, submission: null, demoOnly: true };
    }

    const assignment = await resolveAssignment({ maMon, hocKy, tenLop, maBaiTap }, 'BAI_NOP_FILE');
    if (!assignment) {
      return { classInfo, assignment: null, submission: null, demoOnly: false };
    }

    const [subRows] = await pool.query(
      `SELECT TrangThaiNop, ThoiGianNop, DiemSo
       FROM NOP_BAI
       WHERE MSSV_5 = ? AND MaMon_15 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?
       LIMIT 1`,
      [mssv, maMon, hocKy, tenLop, assignment.maBaiTap]
    );
    const [contentRows] = await pool.query(
      `SELECT NoiDungBaiNop
       FROM NOI_DUNG_BAI_NOP
       WHERE MSSV_6 = ? AND MaMon_16 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?
       ORDER BY NoiDungBaiNop ASC`,
      [mssv, maMon, hocKy, tenLop, assignment.maBaiTap]
    );

    const sub = subRows[0];
    return {
      classInfo,
      assignment,
      submission: {
        trangThaiNop: sub ? sub.TrangThaiNop : 'Chưa nộp',
        thoiGianNop: sub ? sub.ThoiGianNop : null,
        diemSo: sub && sub.DiemSo != null ? round2(sub.DiemSo) : null,
        contents: contentRows.map((c) => c.NoiDungBaiNop),
      },
      demoOnly: false,
    };
  }

  async function upsertFileSubmission({ maMon, hocKy, tenLop, maBaiTap }, mssv, input = {}) {
    assertCo2014();
    const contents = normalizeContents(input.contents);
    let resolvedCode = maBaiTap;

    await transaction(async (conn) => {
      const assignment = await resolveAssignment({ maMon, hocKy, tenLop, maBaiTap }, 'BAI_NOP_FILE', conn);
      if (!assignment) {
        throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy bài tập nộp file trong lớp học phần này.');
      }
      resolvedCode = assignment.maBaiTap;
      const trangThaiNop = assignment.conHanNop ? 'Đã nộp' : 'Nộp trễ';

      const [existing] = await conn.query(
        `SELECT TrangThaiNop, DiemSo FROM NOP_BAI
         WHERE MSSV_5 = ? AND MaMon_15 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?
         FOR UPDATE`,
        [mssv, maMon, hocKy, tenLop, resolvedCode]
      );

      if (existing.length) {
        await conn.execute(
          `UPDATE NOP_BAI
           SET TrangThaiNop = ?, ThoiGianNop = NOW()
           WHERE MSSV_5 = ? AND MaMon_15 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?`,
          [trangThaiNop, mssv, maMon, hocKy, tenLop, resolvedCode]
        );
      } else {
        await conn.execute(
          `INSERT INTO NOP_BAI (MSSV_5, MaMon_15, HocKy, TenLop, MaBaiTap, TrangThaiNop, ThoiGianNop, DiemSo)
           VALUES (?, ?, ?, ?, ?, ?, NOW(), NULL)`,
          [mssv, maMon, hocKy, tenLop, resolvedCode, trangThaiNop]
        );
      }

      await conn.execute(
        `DELETE FROM NOI_DUNG_BAI_NOP
         WHERE MSSV_6 = ? AND MaMon_16 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?`,
        [mssv, maMon, hocKy, tenLop, resolvedCode]
      );
      for (const item of contents) {
        await conn.execute(
          `INSERT INTO NOI_DUNG_BAI_NOP (MSSV_6, MaMon_16, HocKy, TenLop, MaBaiTap, NoiDungBaiNop)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [mssv, maMon, hocKy, tenLop, resolvedCode, item]
        );
      }
    }, pool);

    const fresh = await getFileSubmission({ maMon, hocKy, tenLop, maBaiTap: resolvedCode }, mssv);
    return { ok: true, ...fresh };
  }

  async function deleteFileSubmission({ maMon, hocKy, tenLop, maBaiTap }, mssv) {
    assertCo2014();
    await transaction(async (conn) => {
      const classInfo = await getClassInfo({ maMon, hocKy, tenLop }, conn);
      if (!classInfo) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');
      if (classInfo.status !== 'Đang học') {
        throw new AppError(409, 'BUSINESS_RULE', 'Lớp học phần đã kết thúc, không thể xóa bài nộp.');
      }

      const [rows] = await conn.query(
        `SELECT TrangThaiNop, DiemSo FROM NOP_BAI
         WHERE MSSV_5 = ? AND MaMon_15 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?
         FOR UPDATE`,
        [mssv, maMon, hocKy, tenLop, maBaiTap]
      );
      if (!rows.length) {
        throw new AppError(404, 'NOT_FOUND', 'Chưa có bài nộp để xóa.');
      }
      if (rows[0].DiemSo != null) {
        throw new AppError(409, 'BUSINESS_RULE', 'Bài nộp đã được giảng viên chấm điểm, không thể xóa.');
      }

      await conn.execute(
        `DELETE FROM NOI_DUNG_BAI_NOP
         WHERE MSSV_6 = ? AND MaMon_16 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?`,
        [mssv, maMon, hocKy, tenLop, maBaiTap]
      );
      await conn.execute(
        `DELETE FROM NOP_BAI
         WHERE MSSV_5 = ? AND MaMon_15 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?`,
        [mssv, maMon, hocKy, tenLop, maBaiTap]
      );
    }, pool);

    return { ok: true };
  }

  async function listFileSubmissionsForGrading({ maMon, hocKy, tenLop, maBaiTap }) {
    assertCo2014();
    const classInfo = await getClassInfo({ maMon, hocKy, tenLop });
    if (!classInfo) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');
    const assignment = await resolveAssignment({ maMon, hocKy, tenLop, maBaiTap }, 'BAI_NOP_FILE');
    if (!assignment) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy bài nộp file trong lớp học phần này.');

    const [students] = await pool.query(
      `SELECT t.MSSV_2 AS mssv, CONCAT_WS(' ', u.Ho, u.Ten) AS hoTen, u.Email AS email,
              nb.TrangThaiNop AS trangThaiNop, nb.ThoiGianNop AS thoiGianNop, nb.DiemSo AS diemSo
       FROM THAM_GIA t
       JOIN SINH_VIEN sv ON sv.MSSV = t.MSSV_2
       JOIN NGUOI_DUNG u ON u.TenTaiKhoan = sv.TenTaiKhoan_3
       LEFT JOIN NOP_BAI nb
         ON nb.MSSV_5 = t.MSSV_2 AND nb.MaMon_15 = t.MaMon_2
        AND nb.HocKy = t.HocKy AND nb.TenLop = t.TenLop AND nb.MaBaiTap = ?
       WHERE t.MaMon_2 = ? AND t.HocKy = ? AND t.TenLop = ?
       ORDER BY t.MSSV_2 ASC`,
      [assignment.maBaiTap, maMon, hocKy, tenLop]
    );

    const [contentRows] = await pool.query(
      `SELECT MSSV_6 AS mssv, NoiDungBaiNop AS content
       FROM NOI_DUNG_BAI_NOP
       WHERE MaMon_16 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?
       ORDER BY MSSV_6 ASC, NoiDungBaiNop ASC`,
      [maMon, hocKy, tenLop, assignment.maBaiTap]
    );
    const contentMap = new Map();
    for (const r of contentRows) {
      if (!contentMap.has(r.mssv)) contentMap.set(r.mssv, []);
      contentMap.get(r.mssv).push(r.content);
    }

    return {
      classInfo,
      assignment,
      rows: students.map((st) => ({
        mssv: String(st.mssv),
        hoTen: st.hoTen,
        email: st.email,
        trangThaiNop: st.trangThaiNop || 'Chưa nộp',
        thoiGianNop: st.thoiGianNop || null,
        contents: contentMap.get(String(st.mssv)) || [],
        diemSo: st.diemSo != null ? round2(st.diemSo) : null,
      })),
    };
  }

  async function listQuizAttempts({ maMon, hocKy, tenLop, maBaiTap }, mssv) {
    assertConfigured();
    const classInfo = await getClassInfo({ maMon, hocKy, tenLop });
    if (!classInfo) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');
    if (!officialCopy) {
      return { classInfo, quiz: null, attempts: [], diemCuoi: null, attemptsLeft: 0, demoOnly: true };
    }

    const quiz = await resolveAssignment({ maMon, hocKy, tenLop, maBaiTap }, 'QUIZ');
    if (!quiz) {
      return { classInfo, quiz: null, attempts: [], diemCuoi: null, attemptsLeft: 0, demoOnly: false };
    }

    const [attempts] = await pool.query(
      `SELECT LanLamThu, ThoiGianBatDau, NoiDungBaiLam, DiemSo
       FROM LAM_QUIZ
       WHERE MSSV_4 = ? AND MaMon_14 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?
       ORDER BY LanLamThu ASC`,
      [mssv, maMon, hocKy, tenLop, quiz.maBaiTap]
    );

    const diemCuoi = await computeQuizFinalScore({ maMon, hocKy, tenLop, maBaiTap: quiz.maBaiTap }, mssv);
    const maxAttempts = Number(quiz.soLanLamToiDa || 1);
    return {
      classInfo,
      quiz,
      attempts: attempts.map((a) => ({
        lanLamThu: Number(a.LanLamThu),
        thoiGianBatDau: a.ThoiGianBatDau,
        noiDungBaiLam: a.NoiDungBaiLam ?? '',
        diemSo: a.DiemSo != null ? round2(a.DiemSo) : null,
      })),
      diemCuoi,
      attemptsLeft: Math.max(0, maxAttempts - attempts.length),
      demoOnly: false,
    };
  }

  async function createQuizAttempt({ maMon, hocKy, tenLop, maBaiTap }, mssv, input = {}) {
    assertCo2014();
    const noiDungBaiLam = typeof input.noiDungBaiLam === 'string' ? input.noiDungBaiLam.trim() : '';
    if (!noiDungBaiLam) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Vui lòng nhập nội dung bài làm Quiz.');
    }
    const diemSo = input.diemSo === undefined ? null : parseOptionalGrade(input.diemSo);
    let resolvedCode = maBaiTap;
    let nextAttempt = 1;

    await transaction(async (conn) => {
      const quiz = await resolveAssignment({ maMon, hocKy, tenLop, maBaiTap }, 'QUIZ', conn);
      if (!quiz) {
        throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy bài Quiz trong lớp học phần này.');
      }
      resolvedCode = quiz.maBaiTap;

      const [[agg]] = await conn.query(
        `SELECT COALESCE(MAX(LanLamThu), 0) AS maxLan
         FROM LAM_QUIZ
         WHERE MSSV_4 = ? AND MaMon_14 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?
         FOR UPDATE`,
        [mssv, maMon, hocKy, tenLop, resolvedCode]
      );
      nextAttempt = Number(agg?.maxLan || 0) + 1;

      // Để trigger trg_lam_quiz_max_attempts trong MySQL kiểm tra & bắn SIGNAL 45000
      // khi vượt SoLanLamToiDa, lớp đã kết thúc, hoặc SV không thuộc THAM_GIA.
      const startedAt = input.thoiGianBatDau && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(String(input.thoiGianBatDau).trim())
        ? String(input.thoiGianBatDau).trim().replace('T', ' ')
        : null;

      if (startedAt) {
        await conn.execute(
          `INSERT INTO LAM_QUIZ (MSSV_4, MaMon_14, HocKy, TenLop, MaBaiTap, LanLamThu, ThoiGianBatDau, NoiDungBaiLam, DiemSo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [mssv, maMon, hocKy, tenLop, resolvedCode, nextAttempt, startedAt, noiDungBaiLam, diemSo]
        );
      } else {
        await conn.execute(
          `INSERT INTO LAM_QUIZ (MSSV_4, MaMon_14, HocKy, TenLop, MaBaiTap, LanLamThu, ThoiGianBatDau, NoiDungBaiLam, DiemSo)
           VALUES (?, ?, ?, ?, ?, ?, NOW(), ?, ?)`,
          [mssv, maMon, hocKy, tenLop, resolvedCode, nextAttempt, noiDungBaiLam, diemSo]
        );
      }
    }, pool);

    const fresh = await listQuizAttempts({ maMon, hocKy, tenLop, maBaiTap: resolvedCode }, mssv);
    return { ok: true, lanLamThu: nextAttempt, ...fresh };
  }

  async function listQuizSummaryForGrading({ maMon, hocKy, tenLop, maBaiTap }) {
    assertCo2014();
    const classInfo = await getClassInfo({ maMon, hocKy, tenLop });
    if (!classInfo) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');
    const quiz = await resolveAssignment({ maMon, hocKy, tenLop, maBaiTap }, 'QUIZ');
    if (!quiz) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy bài Quiz trong lớp học phần này.');

    const [students] = await pool.query(
      `SELECT t.MSSV_2 AS mssv, CONCAT_WS(' ', u.Ho, u.Ten) AS hoTen, u.Email AS email
       FROM THAM_GIA t
       JOIN SINH_VIEN sv ON sv.MSSV = t.MSSV_2
       JOIN NGUOI_DUNG u ON u.TenTaiKhoan = sv.TenTaiKhoan_3
       WHERE t.MaMon_2 = ? AND t.HocKy = ? AND t.TenLop = ?
       ORDER BY t.MSSV_2 ASC`,
      [maMon, hocKy, tenLop]
    );

    const rows = [];
    for (const st of students) {
      const [attempts] = await pool.query(
        `SELECT LanLamThu, ThoiGianBatDau, NoiDungBaiLam, DiemSo
         FROM LAM_QUIZ
         WHERE MSSV_4 = ? AND MaMon_14 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?
         ORDER BY LanLamThu ASC`,
        [st.mssv, maMon, hocKy, tenLop, quiz.maBaiTap]
      );
      const diemCuoi = await computeQuizFinalScore({ maMon, hocKy, tenLop, maBaiTap: quiz.maBaiTap }, st.mssv);
      const latest = attempts.length ? attempts[attempts.length - 1] : null;
      rows.push({
        mssv: String(st.mssv),
        hoTen: st.hoTen,
        email: st.email,
        trangThai: attempts.length > 0 ? 'Đã làm' : 'Chưa làm',
        attemptsCount: attempts.length,
        maxAttempts: Number(quiz.soLanLamToiDa || 1),
        latestAttempt: latest
          ? {
              lanLamThu: Number(latest.LanLamThu),
              thoiGianBatDau: latest.ThoiGianBatDau,
              noiDungBaiLam: latest.NoiDungBaiLam ?? '',
              diemSo: latest.DiemSo != null ? round2(latest.DiemSo) : null,
            }
          : null,
        diemCuoi,
      });
    }

    return { classInfo, assignment: quiz, quiz, rows };
  }

  async function listClassItemsForGrading({ maMon, hocKy, tenLop }) {
    assertConfigured();
    const classInfo = await getClassInfo({ maMon, hocKy, tenLop });
    if (!classInfo) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');
    if (!officialCopy) {
      return { classInfo, items: [], selected: null, rows: [], demoOnly: true };
    }

    const [items] = await pool.query(
      `SELECT bt.MaBaiTap, bt.TenBaiTap, bt.HanNop, bt.TrongSo, bt.ThoiGianDang,
              IF(q.MaBaiTap IS NOT NULL, 'QUIZ', 'BAI_NOP_FILE') AS LoaiBaiTap,
              q.CachTinhDiem, q.SoLanLamToiDa
       FROM BAI_TAP bt
       LEFT JOIN QUIZ q
         ON q.MaMon_12 = bt.MaMon_9 AND q.HocKy = bt.HocKy AND q.TenLop = bt.TenLop AND q.MaBaiTap = bt.MaBaiTap
       WHERE bt.MaMon_9 = ? AND bt.HocKy = ? AND bt.TenLop = ?
       ORDER BY bt.ThoiGianDang ASC, bt.MaBaiTap ASC`,
      [maMon, hocKy, tenLop]
    );
    return {
      classInfo,
      items: items.map((it) => ({
        maBaiTap: it.MaBaiTap,
        tenBaiTap: it.TenBaiTap,
        hanNop: it.HanNop,
        trongSo: round2(it.TrongSo),
        loaiBaiTap: it.LoaiBaiTap,
        loaiLabel: it.LoaiBaiTap === 'QUIZ' ? 'Quiz' : 'Bài nộp file',
        cachTinhDiem: it.CachTinhDiem || null,
        soLanLamToiDa: it.SoLanLamToiDa != null ? Number(it.SoLanLamToiDa) : null,
      })),
      demoOnly: false,
    };
  }

  async function saveGradesBatch({ maMon, hocKy, tenLop, maBaiTap }, grades = []) {
    assertCo2014();
    if (!Array.isArray(grades) || !grades.length) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Danh sách điểm chấm không được để trống.');
    }

    const normalized = grades.map((g) => {
      const mssv = String(g?.mssv || '').trim();
      if (!mssv) throw new AppError(422, 'VALIDATION_ERROR', 'Thiếu MSSV trong danh sách chấm điểm.');
      return { mssv, diemSo: parseOptionalGrade(g?.diemSo) };
    });

    let updatedCount = 0;

    await transaction(async (conn) => {
      const assignment = await resolveAssignment({ maMon, hocKy, tenLop, maBaiTap }, null, conn);
      if (!assignment) {
        throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy bài tập hoặc quiz cần chấm.');
      }

      for (const entry of normalized) {
        const [enr] = await conn.execute(
          'SELECT 1 FROM THAM_GIA WHERE MSSV_2 = ? AND MaMon_2 = ? AND HocKy = ? AND TenLop = ? LIMIT 1',
          [entry.mssv, maMon, hocKy, tenLop]
        );
        if (!enr.length) {
          throw new AppError(400, 'INVALID_REFERENCE', `Sinh viên ${entry.mssv} không thuộc lớp học phần này.`);
        }

        if (assignment.loaiBaiTap === 'QUIZ') {
          const [[agg]] = await conn.query(
            `SELECT COALESCE(MAX(LanLamThu), 0) AS maxLan
             FROM LAM_QUIZ
             WHERE MSSV_4 = ? AND MaMon_14 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?
             FOR UPDATE`,
            [entry.mssv, maMon, hocKy, tenLop, assignment.maBaiTap]
          );
          const maxLan = Number(agg?.maxLan || 0);

          if (maxLan > 0) {
            if (entry.diemSo === null) {
              await conn.execute(
                `UPDATE LAM_QUIZ SET DiemSo = NULL
                 WHERE MSSV_4 = ? AND MaMon_14 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?`,
                [entry.mssv, maMon, hocKy, tenLop, assignment.maBaiTap]
              );
            } else {
              await conn.execute(
                `UPDATE LAM_QUIZ SET DiemSo = ?
                 WHERE MSSV_4 = ? AND MaMon_14 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ? AND LanLamThu = ?`,
                [entry.diemSo, entry.mssv, maMon, hocKy, tenLop, assignment.maBaiTap, maxLan]
              );
            }
            updatedCount++;
          } else if (entry.diemSo !== null) {
            // Tạo lượt Quiz chấm trực tiếp -> gán ThoiGianBatDau = NOW() theo đúng phân công TV3
            await conn.execute(
              `INSERT INTO LAM_QUIZ (MSSV_4, MaMon_14, HocKy, TenLop, MaBaiTap, LanLamThu, ThoiGianBatDau, NoiDungBaiLam, DiemSo)
               VALUES (?, ?, ?, ?, ?, 1, NOW(), 'Chấm trực tiếp bởi giảng viên', ?)`,
              [entry.mssv, maMon, hocKy, tenLop, assignment.maBaiTap, entry.diemSo]
            );
            updatedCount++;
          }
        } else {
          const [subRows] = await conn.query(
            `SELECT TrangThaiNop FROM NOP_BAI
             WHERE MSSV_5 = ? AND MaMon_15 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?
             FOR UPDATE`,
            [entry.mssv, maMon, hocKy, tenLop, assignment.maBaiTap]
          );

          if (subRows.length) {
            await conn.execute(
              `UPDATE NOP_BAI SET DiemSo = ?
               WHERE MSSV_5 = ? AND MaMon_15 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?`,
              [entry.diemSo, entry.mssv, maMon, hocKy, tenLop, assignment.maBaiTap]
            );
            updatedCount++;
          } else if (entry.diemSo !== null) {
            // Tuân thủ chk_nop_bai_thoi_gian: TrangThaiNop = 'Chưa nộp' => ThoiGianNop = NULL
            await conn.execute(
              `INSERT INTO NOP_BAI (MSSV_5, MaMon_15, HocKy, TenLop, MaBaiTap, TrangThaiNop, ThoiGianNop, DiemSo)
               VALUES (?, ?, ?, ?, ?, 'Chưa nộp', NULL, ?)`,
              [entry.mssv, maMon, hocKy, tenLop, assignment.maBaiTap, entry.diemSo]
            );
            updatedCount++;
          }
        }
      }
    }, pool);

    return { ok: true, updatedCount };
  }

  return {
    getFileSubmission,
    upsertFileSubmission,
    deleteFileSubmission,
    listFileSubmissionsForGrading,
    listQuizAttempts,
    createQuizAttempt,
    listQuizSummaryForGrading,
    listClassItemsForGrading,
    saveGradesBatch,
  };
}

module.exports = { createSubmissionQuizDAL };

'use strict';

const { TABLES, CO2014_TABLES, isCo2014Kind, isConfiguredSchema } = require('../schema-contract');
const { AppError, schemaNotConfigured } = require('../errors');
const { withTransaction } = require('../db');

const VALID_CLASS_STATUSES = new Set(['Đang học', 'Đã kết thúc']);

function round2(val) {
  if (val == null || Number.isNaN(Number(val))) return null;
  return Math.round((Number(val) + 1e-12) * 100) / 100;
}

function extractCallRows(result) {
  if (!Array.isArray(result)) return [];
  if (Array.isArray(result[0])) return result[0];
  return result;
}

function normalizeStudentCodes(input) {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Danh sách sinh viên (studentCodes) phải là một mảng mã số.');
  }
  if (input.some((x) => typeof x !== 'string')) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Mỗi mã số sinh viên phải là chuỗi hợp lệ.');
  }
  return [...new Set(input.map((x) => x.trim()).filter(Boolean))];
}

function parseMinSiSo(value) {
  if (value === undefined || value === null || value === '') return 0;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Ngưỡng sĩ số tối thiểu (minSiSo) phải là số nguyên >= 0.');
  }
  return num;
}

/**
 * CourseClassDAL (TV5 - Như):
 * - listAllClasses gọi trực tiếp SP2 (Mục 2.3): sp_ThongKeLopHocTheoSiSo (Aggregate + GROUP BY + HAVING)
 * - CRUD lớp học phần (createClass tự tạo FORUM mặc định, updateClass đồng bộ THAM_GIA kích hoạt
 *   trigger LOP_HOC.SiSo, deleteClass xóa tuần tự ngược chiều FK)
 * - listDistinctTerms, listClassesByStudent, listClassesByLecturer, getClassDetail, existsClass, listClassMembers
 */
function createClassDAL(pool, config = {}, transaction = withTransaction, contentOrderStore = null) {
  const officialCopy = isCo2014Kind(config);
  const tables = officialCopy ? CO2014_TABLES : TABLES;

  const assertConfigured = () => {
    if (!isConfiguredSchema(config)) {
      throw schemaNotConfigured();
    }
  };

  const formatMysqlSpError = (error) => {
    if (error?.errno === 1305 || error?.code === 'ER_SP_DOES_NOT_EXIST') {
      return new AppError(
        503,
        'SP_NOT_INSTALLED',
        'Chưa cài đặt Stored Procedure sp_ThongKeLopHocTheoSiSo (32_part2_3_sp_queries.sql) trong database.'
      );
    }
    return error;
  };

  const toClassSummaryDto = (row) => {
    const subject = row.MaMon ?? row.subject;
    const term = row.HocKy ?? row.term;
    const name = row.TenLop ?? row.name;
    const storedCount = row.SiSoLuuTru ?? row.SiSo ?? row.classCount ?? 0;
    const actualCount = row.SiSoThucTe ?? storedCount;
    return {
      code: `${subject}_${term}_${name}`,
      subject,
      subjectName: row.TenMon ?? row.subjectName ?? subject,
      term,
      name,
      teacherCode: row.MaGiangVien ?? row.teacherCode ?? '',
      teacherName: row.HoTenGiangVien ?? row.teacherName ?? '',
      status: row.TrangThai ?? row.status ?? '',
      classCount: Number(storedCount),
      actualCount: Number(actualCount),
      avgScore: row.DiemTrungBinhLop != null ? round2(row.DiemTrungBinhLop) : null,
    };
  };

  async function listAllClasses(filters = {}) {
    assertConfigured();
    const hocKy = String(filters.hocKy ?? filters.term ?? '').trim();
    const trangThai = String(filters.trangThai ?? filters.status ?? '').trim();
    const tuKhoa = String(filters.tuKhoa ?? filters.keyword ?? '').trim();
    const minSiSo = parseMinSiSo(filters.minSiSo);

    if (trangThai && trangThai.toUpperCase() !== 'ALL' && !VALID_CLASS_STATUSES.has(trangThai)) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Trạng thái lớp phải là Đang học hoặc Đã kết thúc.');
    }

    if (officialCopy) {
      try {
        const [result] = await pool.query(
          'CALL sp_ThongKeLopHocTheoSiSo(?, ?, ?, ?)',
          [hocKy || null, trangThai || null, tuKhoa || null, minSiSo]
        );
        return extractCallRows(result).map(toClassSummaryDto);
      } catch (error) {
        throw formatMysqlSpError(error);
      }
    }

    // Fallback cho fixture lms_tv6_demo (không có SP2) — vẫn dùng GROUP BY + HAVING tương đương
    const kw = tuKhoa || '';
    const [rows] = await pool.execute(
      `SELECT
          c.MaMon,
          m.TenMon,
          c.HocKy,
          c.TenLop,
          c.MaGiangVien,
          CONCAT_WS(' ', u.Ho, u.Ten) AS HoTenGiangVien,
          c.TrangThai,
          c.SiSo AS SiSoLuuTru,
          COUNT(t.MSSV) AS SiSoThucTe,
          ROUND(AVG(t.DiemTrungBinh), 2) AS DiemTrungBinhLop
       FROM ${tables.classes} c
       JOIN ${tables.subjects} m ON m.MaMon = c.MaMon
       JOIN ${tables.lecturers} g ON g.MaGiangVien = c.MaGiangVien
       JOIN ${tables.users} u ON u.TenTaiKhoan = g.TenTaiKhoan
       LEFT JOIN ${tables.enrollments} t
         ON t.MaMon = c.MaMon AND t.HocKy = c.HocKy AND t.TenLop = c.TenLop
       WHERE (? = '' OR c.HocKy = ?)
         AND (? = '' OR c.TrangThai = ?)
         AND (
           ? = ''
           OR LOCATE(?, c.MaMon) > 0
           OR LOCATE(?, m.TenMon) > 0
           OR LOCATE(?, c.TenLop) > 0
           OR LOCATE(?, c.MaGiangVien) > 0
           OR LOCATE(?, CONCAT_WS(' ', u.Ho, u.Ten)) > 0
         )
       GROUP BY c.MaMon, m.TenMon, c.HocKy, c.TenLop, c.MaGiangVien, u.Ho, u.Ten, c.TrangThai, c.SiSo
       HAVING COUNT(t.MSSV) >= ?
       ORDER BY c.HocKy DESC, COUNT(t.MSSV) DESC, c.MaMon ASC, c.TenLop ASC`,
      [hocKy, hocKy, trangThai, trangThai, kw, kw, kw, kw, kw, kw, minSiSo]
    );
    return rows.map(toClassSummaryDto);
  }

  async function listDistinctTerms() {
    assertConfigured();
    const [rows] = await pool.execute(
      `SELECT DISTINCT HocKy term FROM ${tables.classes} ORDER BY HocKy DESC`
    );
    return rows.map((r) => String(r.term));
  }

  async function listClassesByLecturer(maGiangVien) {
    assertConfigured();
    const [rows] = await pool.execute(
      `SELECT c.MaMon subject,c.HocKy term,c.TenLop name,c.TrangThai status,c.SiSo classCount,m.TenMon subjectName
        FROM ${tables.classes} c JOIN ${tables.subjects} m ON m.MaMon=c.MaMon
        WHERE c.MaGiangVien=? ORDER BY c.HocKy DESC,c.MaMon,c.TenLop`,
      [maGiangVien]
    );
    return rows.map((r) => ({
      ...r,
      classCount: Number(r.classCount ?? 0),
      teacherCode: String(maGiangVien),
    }));
  }

  async function listClassesByStudent(mssv) {
    assertConfigured();
    const [rows] = await pool.execute(
      `SELECT c.MaMon subject,c.HocKy term,c.TenLop name,c.TrangThai status,c.SiSo classCount,
          m.TenMon subjectName,t.DiemTrungBinh average,c.MaGiangVien teacherCode,
          CONCAT_WS(' ', u.Ho, u.Ten) teacherName
        FROM ${tables.enrollments} t
        JOIN ${tables.classes} c USING (MaMon,HocKy,TenLop)
        JOIN ${tables.subjects} m ON m.MaMon=c.MaMon
        LEFT JOIN ${tables.lecturers} g ON g.MaGiangVien=c.MaGiangVien
        LEFT JOIN ${tables.users} u ON u.TenTaiKhoan=g.TenTaiKhoan
        WHERE t.MSSV=? ORDER BY c.HocKy DESC,c.MaMon,c.TenLop`,
      [mssv]
    );
    return rows.map((r) => ({
      ...r,
      classCount: Number(r.classCount ?? 0),
      average: r.average != null ? round2(r.average) : null,
    }));
  }

  async function listForUser(user) {
    assertConfigured();
    if (!user || user.roleKey === 'admin') return [];
    if (user.roleKey === 'lecturer') return listClassesByLecturer(user.code);
    if (user.roleKey === 'student') return listClassesByStudent(user.code);
    return [];
  }

  async function existsClass({ maMon, hocKy, tenLop }, executor = pool) {
    assertConfigured();
    const [rows] = await executor.execute(
      `SELECT 1 FROM ${tables.classes} WHERE MaMon=? AND HocKy=? AND TenLop=? LIMIT 1`,
      [maMon, hocKy, tenLop]
    );
    return rows.length > 0;
  }

  async function getClassDetail({ maMon, hocKy, tenLop }, executor = pool) {
    assertConfigured();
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
    if (!rows.length) return null;
    const row = rows[0];
    const [enrRows] = await executor.execute(
      `SELECT MSSV mssv FROM ${tables.enrollments} WHERE MaMon=? AND HocKy=? AND TenLop=? ORDER BY MSSV ASC`,
      [maMon, hocKy, tenLop]
    );
    return {
      code: `${row.subject}_${row.term}_${row.name}`,
      subject: row.subject,
      subjectName: row.subjectName,
      term: row.term,
      name: row.name,
      status: row.status,
      classCount: Number(row.classCount ?? enrRows.length),
      teacherCode: row.teacherCode,
      teacherName: row.teacherName || '',
      studentCodes: enrRows.map((x) => String(x.mssv)),
    };
  }

  async function validateReferences(conn, { maMon, maGiangVien, studentCodes }) {
    if (maMon) {
      const [subRows] = await conn.execute(
        `SELECT 1 FROM ${tables.subjects} WHERE MaMon=? LIMIT 1`,
        [maMon]
      );
      if (!subRows.length) {
        throw new AppError(400, 'INVALID_REFERENCE', `Môn học "${maMon}" không tồn tại trong hệ thống.`);
      }
    }
    if (maGiangVien) {
      const [lecRows] = await conn.execute(
        `SELECT 1 FROM ${tables.lecturers} WHERE MaGiangVien=? LIMIT 1`,
        [maGiangVien]
      );
      if (!lecRows.length) {
        throw new AppError(400, 'INVALID_REFERENCE', `Giảng viên mã "${maGiangVien}" không tồn tại trong hệ thống.`);
      }
    }
    for (const mssv of studentCodes || []) {
      const [stuRows] = await conn.execute(
        `SELECT 1 FROM ${tables.students} WHERE MSSV=? LIMIT 1`,
        [mssv]
      );
      if (!stuRows.length) {
        throw new AppError(400, 'INVALID_REFERENCE', `Sinh viên MSSV "${mssv}" không tồn tại trong hệ thống.`);
      }
    }
  }

  async function createClass(input = {}) {
    assertConfigured();
    const maMon = String(input.maMon ?? input.subject ?? '').trim();
    const hocKy = String(input.hocKy ?? input.term ?? '').trim();
    const tenLop = String(input.tenLop ?? input.name ?? '').trim();
    const maGiangVien = String(input.maGiangVien ?? input.teacherCode ?? '').trim();
    const trangThai = String(input.trangThai ?? input.status ?? 'Đang học').trim();
    const studentCodes = normalizeStudentCodes(input.studentCodes ?? []);

    if (!maMon || maMon.length > 20) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Mã môn học không hợp lệ (1–20 ký tự).');
    }
    if (!hocKy || hocKy.length > 20 || !/^[A-Za-z0-9_-]{1,20}$/.test(hocKy)) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Học kỳ không hợp lệ (VD: 261).');
    }
    if (!tenLop || tenLop.length > 50 || !/^[A-Za-z0-9_-]{1,50}$/.test(tenLop)) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Tên lớp không hợp lệ (VD: A01, A03).');
    }
    if (!maGiangVien) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Vui lòng chọn giảng viên phụ trách lớp.');
    }
    if (!VALID_CLASS_STATUSES.has(trangThai)) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Trạng thái lớp phải là Đang học hoặc Đã kết thúc.');
    }

    await transaction(async (conn) => {
      if (await existsClass({ maMon, hocKy, tenLop }, conn)) {
        throw new AppError(409, 'DUPLICATE', `Lớp học phần (${maMon}, HK${hocKy}, ${tenLop}) đã tồn tại.`);
      }
      await validateReferences(conn, { maMon, maGiangVien, studentCodes });

      await conn.execute(
        `INSERT INTO ${tables.classes} (MaMon, HocKy, TenLop, MaGiangVien, TrangThai, SiSo)
         VALUES (?, ?, ?, ?, ?, 0)`,
        [maMon, hocKy, tenLop, maGiangVien, trangThai]
      );

      // Trên schema CO2014: tự động tạo FORUM thảo luận chung mặc định cho lớp mới
      if (officialCopy) {
        const defaultForumCode = `${maMon}_${hocKy}_${tenLop}_FR01`.slice(0, 50);
        await conn.execute(
          `INSERT INTO FORUM (MaMon_8, HocKy, TenLop, MaForum, TenForum, MaGiangVien_5)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [maMon, hocKy, tenLop, defaultForumCode, 'Diễn đàn thảo luận chung', maGiangVien]
        );
      }

      for (const mssv of studentCodes) {
        await conn.execute(
          `INSERT INTO ${tables.enrollments} (MSSV, MaMon, HocKy, TenLop) VALUES (?, ?, ?, ?)`,
          [mssv, maMon, hocKy, tenLop]
        );
      }

      // Trên bản demo không có trigger SiSo: đồng bộ thủ công.
      // Trên CO2014: Trigger trg_tham_gia_siso_ins đã tự động cập nhật LOP_HOC.SiSo.
      if (!officialCopy) {
        await conn.execute(
          `UPDATE ${tables.classes} SET SiSo = ? WHERE MaMon=? AND HocKy=? AND TenLop=?`,
          [studentCodes.length, maMon, hocKy, tenLop]
        );
      }
    }, pool);

    return { ok: true, classInfo: await getClassDetail({ maMon, hocKy, tenLop }) };
  }

  async function updateClass(classKey, input = {}) {
    assertConfigured();
    const { maMon, hocKy, tenLop } = classKey;
    const current = await getClassDetail(classKey);
    if (!current) {
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');
    }

    const maGiangVien = input.maGiangVien !== undefined || input.teacherCode !== undefined
      ? String(input.maGiangVien ?? input.teacherCode ?? '').trim()
      : current.teacherCode;
    const trangThai = input.trangThai !== undefined || input.status !== undefined
      ? String(input.trangThai ?? input.status ?? '').trim()
      : current.status;
    const hasStudents = input.studentCodes !== undefined;
    const desiredStudents = hasStudents ? normalizeStudentCodes(input.studentCodes) : null;

    if (!maGiangVien) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Giảng viên phụ trách không được để trống.');
    }
    if (!VALID_CLASS_STATUSES.has(trangThai)) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Trạng thái lớp phải là Đang học hoặc Đã kết thúc.');
    }

    await transaction(async (conn) => {
      await validateReferences(conn, { maGiangVien, studentCodes: desiredStudents || [] });

      await conn.execute(
        `UPDATE ${tables.classes} SET MaGiangVien=?, TrangThai=? WHERE MaMon=? AND HocKy=? AND TenLop=?`,
        [maGiangVien, trangThai, maMon, hocKy, tenLop]
      );

      if (hasStudents) {
        const [existingRows] = await conn.execute(
          `SELECT MSSV mssv FROM ${tables.enrollments} WHERE MaMon=? AND HocKy=? AND TenLop=? FOR UPDATE`,
          [maMon, hocKy, tenLop]
        );
        const existingSet = new Set(existingRows.map((r) => String(r.mssv)));
        const desiredSet = new Set(desiredStudents);

        for (const mssv of existingSet) {
          if (!desiredSet.has(mssv)) {
            await conn.execute(
              `DELETE FROM ${tables.enrollments} WHERE MSSV=? AND MaMon=? AND HocKy=? AND TenLop=?`,
              [mssv, maMon, hocKy, tenLop]
            );
          }
        }
        for (const mssv of desiredSet) {
          if (!existingSet.has(mssv)) {
            await conn.execute(
              `INSERT INTO ${tables.enrollments} (MSSV, MaMon, HocKy, TenLop) VALUES (?, ?, ?, ?)`,
              [mssv, maMon, hocKy, tenLop]
            );
          }
        }

        if (!officialCopy) {
          await conn.execute(
            `UPDATE ${tables.classes} SET SiSo=? WHERE MaMon=? AND HocKy=? AND TenLop=?`,
            [desiredSet.size, maMon, hocKy, tenLop]
          );
        }
      }
    }, pool);

    return { ok: true, classInfo: await getClassDetail(classKey) };
  }

  async function deleteClass(classKey) {
    assertConfigured();
    const { maMon, hocKy, tenLop } = classKey;
    if (!(await existsClass(classKey))) {
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');
    }

    await transaction(async (conn) => {
      if (officialCopy) {
        // Xóa tuần tự ngược chiều khóa ngoại trên toàn bộ bảng con của LOP_HOC
        await conn.execute(
          'DELETE FROM NOI_DUNG_BAI_NOP WHERE MaMon_16=? AND HocKy=? AND TenLop=?',
          [maMon, hocKy, tenLop]
        );
        await conn.execute(
          'DELETE FROM NOP_BAI WHERE MaMon_15=? AND HocKy=? AND TenLop=?',
          [maMon, hocKy, tenLop]
        );
        await conn.execute(
          'DELETE FROM BAI_NOP_FILE WHERE MaMon_13=? AND HocKy=? AND TenLop=?',
          [maMon, hocKy, tenLop]
        );
        await conn.execute(
          'DELETE FROM LAM_QUIZ WHERE MaMon_14=? AND HocKy=? AND TenLop=?',
          [maMon, hocKy, tenLop]
        );
        await conn.execute(
          'DELETE FROM QUIZ WHERE MaMon_12=? AND HocKy=? AND TenLop=?',
          [maMon, hocKy, tenLop]
        );
        await conn.execute(
          'DELETE FROM TEP_BAI_TAP WHERE MaMon_10=? AND HocKy=? AND TenLop=?',
          [maMon, hocKy, tenLop]
        );
        await conn.execute(
          'DELETE FROM BAI_TAP WHERE MaMon_9=? AND HocKy=? AND TenLop=?',
          [maMon, hocKy, tenLop]
        );
        // Gỡ tự tham chiếu phản hồi trên BAI_VIET trước khi xóa để không vướng FK tự tham chiếu
        await conn.execute(
          `UPDATE BAI_VIET
           SET MaMon_Goc=NULL, HocKy_Goc=NULL, TenLop_Goc=NULL, MaForum_Goc=NULL, MaBaiViet_Goc=NULL
           WHERE MaMon_11=? AND HocKy=? AND TenLop=?`,
          [maMon, hocKy, tenLop]
        );
        await conn.execute(
          'DELETE FROM BAI_VIET WHERE MaMon_11=? AND HocKy=? AND TenLop=?',
          [maMon, hocKy, tenLop]
        );
        await conn.execute(
          'DELETE FROM FORUM WHERE MaMon_8=? AND HocKy=? AND TenLop=?',
          [maMon, hocKy, tenLop]
        );
        await conn.execute(
          'DELETE FROM NOI_DUNG_HOC_LIEU WHERE MaMon_7=? AND HocKy=? AND TenLop=?',
          [maMon, hocKy, tenLop]
        );
        await conn.execute(
          'DELETE FROM HOC_LIEU WHERE MaMon_5=? AND HocKy=? AND TenLop=?',
          [maMon, hocKy, tenLop]
        );
        await conn.execute(
          'DELETE FROM NOI_DUNG_THONG_BAO WHERE MaMon_6=? AND HocKy=? AND TenLop=?',
          [maMon, hocKy, tenLop]
        );
        await conn.execute(
          'DELETE FROM THONG_BAO WHERE MaMon_4=? AND HocKy=? AND TenLop=?',
          [maMon, hocKy, tenLop]
        );
      }

      await conn.execute(
        `DELETE FROM ${tables.enrollments} WHERE MaMon=? AND HocKy=? AND TenLop=?`,
        [maMon, hocKy, tenLop]
      );
      await conn.execute(
        `DELETE FROM ${tables.classes} WHERE MaMon=? AND HocKy=? AND TenLop=?`,
        [maMon, hocKy, tenLop]
      );
    }, pool);

    if (contentOrderStore) {
      contentOrderStore.removeClassOrders(classKey);
    }

    return { ok: true, deleted: `${maMon}_${hocKy}_${tenLop}` };
  }

  async function listClassMembers(classKey) {
    assertConfigured();
    const { maMon, hocKy, tenLop } = classKey;
    const classInfo = await getClassDetail(classKey);
    if (!classInfo) {
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');
    }

    const [rows] = await pool.execute(
      `SELECT t.MSSV mssv, u.TenTaiKhoan account, u.Ho ho, u.Ten ten,
              CONCAT_WS(' ', u.Ho, u.Ten) hoTen, u.Email email, u.TrangThai status,
              t.DiemTrungBinh diemTrungBinh
       FROM ${tables.enrollments} t
       JOIN ${tables.students} s ON s.MSSV = t.MSSV
       JOIN ${tables.users} u ON u.TenTaiKhoan = s.TenTaiKhoan
       WHERE t.MaMon = ? AND t.HocKy = ? AND t.TenLop = ?
       ORDER BY t.MSSV ASC`,
      [maMon, hocKy, tenLop]
    );

    const members = await Promise.all(
      rows.map(async (r) => {
        const [phoneRows] = await pool.execute(
          `SELECT SoDienThoai phone FROM ${tables.phones} WHERE TenTaiKhoan = ? ORDER BY SoDienThoai ASC`,
          [r.account]
        );
        return {
          mssv: String(r.mssv),
          account: r.account,
          ho: r.ho,
          ten: r.ten,
          hoTen: r.hoTen,
          email: r.email,
          status: r.status,
          phones: phoneRows.map((p) => p.phone),
          diemTrungBinh: r.diemTrungBinh != null ? round2(r.diemTrungBinh) : null,
        };
      })
    );

    return { classInfo, members };
  }

  return {
    listAllClasses,
    listDistinctTerms,
    listClassesByStudent,
    listClassesByLecturer,
    listForUser,
    getClassDetail,
    existsClass,
    createClass,
    updateClass,
    deleteClass,
    listClassMembers,
  };
}

module.exports = { createClassDAL };

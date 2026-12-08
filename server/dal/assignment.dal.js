'use strict';

const { TABLES, CO2014_TABLES, DEMO_SCHEMA_NAME } = require('../schema-contract');
const { AppError, schemaNotConfigured } = require('../errors');
const { withTransaction } = require('../db');

function round2(val) {
  if (val == null || Number.isNaN(Number(val))) return null;
  return Math.round((Number(val) + 1e-12) * 100) / 100;
}

function normalizeDatetime(value) {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const replaced = raw.replace('T', ' ');
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(replaced)) {
    return `${replaced}:00`;
  }
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(replaced)) {
    return replaced;
  }
  throw new AppError(422, 'VALIDATION_ERROR', 'Định dạng ngày giờ không hợp lệ (cần YYYY-MM-DD HH:MM).');
}

function normalizeLoaiBaiTap(value) {
  if (value === undefined || value === null) return '';
  const raw = String(value).trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  if (lower === 'quiz') return 'QUIZ';
  if (lower === 'file' || lower === 'bai_nop_file' || lower === 'bài nộp file') return 'BAI_NOP_FILE';
  return raw.toUpperCase();
}

function normalizeAttachments(value) {
  if (value === undefined || value === null) return [];
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    return [...new Set(trimmed.split(/[;|\r\n]+/).map((s) => s.trim()).filter(Boolean))];
  }
  if (!Array.isArray(value)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Danh sách tệp đính kèm phải là mảng chuỗi.');
  }
  if (value.some((item) => typeof item !== 'string')) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Mỗi tên tệp đính kèm phải là chuỗi hợp lệ.');
  }
  return [...new Set(value.map((s) => s.trim()).filter(Boolean))];
}

function parseOptionalNumber(value, fieldLabel) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new AppError(422, 'VALIDATION_ERROR', `${fieldLabel} phải là số hợp lệ.`);
  }
  return num;
}

function extractCallRows(result) {
  if (!Array.isArray(result)) return [];
  if (Array.isArray(result[0])) return result[0];
  return result;
}

function toDto(row, attachments = [], extras = {}) {
  const loai = row.LoaiBaiTap || (row.CachTinhDiem != null || row.ThoiLuong != null ? 'QUIZ' : 'BAI_NOP_FILE');
  const maMon = row.MaMon ?? row.MaMon_9;
  const hocKy = row.HocKy;
  const tenLop = row.TenLop;
  return {
    maBaiTap: row.MaBaiTap,
    maMon,
    hocKy,
    tenLop,
    classCode: `${maMon}_${hocKy}_${tenLop}`,
    loaiBaiTap: loai,
    loaiLabel: loai === 'QUIZ' ? 'Quiz' : 'Bài nộp file',
    tenBaiTap: row.TenBaiTap,
    moTa: row.MoTa ?? '',
    thoiGianDang: row.ThoiGianDang,
    hanNop: row.HanNop,
    trongSo: round2(row.TrongSo),
    maGiangVien: row.MaGiangVien ?? row.MaGiangVien_6 ?? '',
    hoTenGiangVien: row.HoTenGiangVien ?? '',
    tenMon: row.TenMon ?? '',
    trangThaiLop: row.TrangThaiLop ?? '',
    thoiLuong: loai === 'QUIZ' ? (row.ThoiLuong != null ? Number(row.ThoiLuong) : 0) : null,
    cachTinhDiem: loai === 'QUIZ' ? (row.CachTinhDiem ?? null) : null,
    soLanLamToiDa: loai === 'QUIZ' ? (row.SoLanLamToiDa != null ? Number(row.SoLanLamToiDa) : 1) : null,
    tepDinhKem: attachments,
    ...extras,
  };
}

/**
 * AssignmentDAL (TV1 - Mai): Phần Ghi (create, update, delete, getDetail) gọi trực tiếp
 * 3 Stored Procedures Mục 2.1 (sp_ThemBaiTap, sp_CapNhatBaiTap, sp_XoaBaiTap) trong Transaction,
 * đồng thời hỗ trợ listByClass gọi sp_TimKiemBaiTapTheoLop (phối hợp TV2).
 */
function createAssignmentDAL(pool, config = {}, transaction = withTransaction) {
  const officialCopy = config.kind === 'co2014';
  const tables = officialCopy ? CO2014_TABLES : TABLES;

  const assertConfigured = () => {
    const isolatedDemo = !officialCopy && config.database === DEMO_SCHEMA_NAME;
    const copiedCo2014 = officialCopy && /^tv6_co2014_test_\d+_\d+$/.test(config.database || '');
    if ((!isolatedDemo && !copiedCo2014) || config.demoAck !== 'I_UNDERSTAND') {
      throw schemaNotConfigured();
    }
  };

  const assertCo2014Schema = () => {
    assertConfigured();
    if (!officialCopy) {
      throw new AppError(
        503,
        'CO2014_SCHEMA_REQUIRED',
        'Chức năng CRUD Bài tập (TV1) cần chạy với bản sao schema CO2014 (có bảng BAI_TAP, QUIZ, BAI_NOP_FILE và 3 SP 2.1).'
      );
    }
  };

  const formatMysqlSpError = (error) => {
    if (error?.errno === 1305 || error?.code === 'ER_SP_DOES_NOT_EXIST') {
      return new AppError(
        503,
        'SP_NOT_INSTALLED',
        'Chưa cài đặt Stored Procedures Bài tập (28_part2_1_sp_bai_tap.sql / 32_part2_3_sp_queries.sql) trong database.'
      );
    }
    return error;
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

  async function fetchAttachmentsMap({ maMon, hocKy, tenLop }, executor = pool) {
    const [rows] = await executor.query(
      `SELECT MaBaiTap, TepDinhKem
       FROM TEP_BAI_TAP
       WHERE MaMon_10 = ? AND HocKy = ? AND TenLop = ?
       ORDER BY MaBaiTap ASC, TepDinhKem ASC`,
      [maMon, hocKy, tenLop]
    );
    const map = new Map();
    for (const r of rows) {
      if (!map.has(r.MaBaiTap)) map.set(r.MaBaiTap, []);
      map.get(r.MaBaiTap).push(r.TepDinhKem);
    }
    return map;
  }

  async function fetchGradedSet({ maMon, hocKy, tenLop }, executor = pool) {
    const [rows] = await executor.query(
      `SELECT DISTINCT MaBaiTap
       FROM LAM_QUIZ
       WHERE MaMon_14 = ? AND HocKy = ? AND TenLop = ? AND DiemSo IS NOT NULL
       UNION
       SELECT DISTINCT MaBaiTap
       FROM NOP_BAI
       WHERE MaMon_15 = ? AND HocKy = ? AND TenLop = ? AND DiemSo IS NOT NULL`,
      [maMon, hocKy, tenLop, maMon, hocKy, tenLop]
    );
    return new Set(rows.map((r) => r.MaBaiTap));
  }

  async function getClassTotalWeight({ maMon, hocKy, tenLop }, executor = pool) {
    const [rows] = await executor.query(
      `SELECT COALESCE(SUM(TrongSo), 0) AS tongTrongSo
       FROM BAI_TAP
       WHERE MaMon_9 = ? AND HocKy = ? AND TenLop = ?`,
      [maMon, hocKy, tenLop]
    );
    return round2(rows[0]?.tongTrongSo ?? 0) ?? 0;
  }

  async function listByClass(classKey, filters = {}) {
    assertConfigured();
    const { maMon, hocKy, tenLop } = classKey;
    const classInfo = await getClassInfo(classKey);
    if (!classInfo) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');
    if (!officialCopy) {
      return { classInfo, items: [], totalWeight: 0, demoOnly: true };
    }

    const loai = filters.loaiBaiTap ? String(filters.loaiBaiTap).trim().toUpperCase() : 'ALL';
    const tuKhoa = filters.tuKhoa != null && String(filters.tuKhoa).trim() !== '' ? String(filters.tuKhoa).trim() : null;
    const sapXep = filters.sapXep ? String(filters.sapXep).trim().toUpperCase() : 'HAN_NOP';

    let rawRows;
    try {
      const [callResult] = await pool.query(
        'CALL sp_TimKiemBaiTapTheoLop(?, ?, ?, ?, ?, ?)',
        [maMon, hocKy, tenLop, loai, tuKhoa, sapXep]
      );
      rawRows = extractCallRows(callResult);
    } catch (error) {
      if (error?.errno === 1305 || error?.code === 'ER_SP_DOES_NOT_EXIST') {
        const [fallbackRows] = await pool.query(
          `SELECT b.MaBaiTap,
                  CASE WHEN q.MaBaiTap IS NOT NULL THEN 'QUIZ' WHEN f.MaBaiTap IS NOT NULL THEN 'BAI_NOP_FILE' END AS LoaiBaiTap,
                  b.TenBaiTap, b.MoTa, b.ThoiGianDang, b.HanNop, b.TrongSo,
                  l.MaMon_3 AS MaMon, m.TenMon, l.HocKy, l.TenLop, l.TrangThai AS TrangThaiLop,
                  g.MaGiangVien, CONCAT_WS(' ', n.Ho, n.Ten) AS HoTenGiangVien,
                  q.ThoiLuong, q.CachTinhDiem, q.SoLanLamToiDa
           FROM BAI_TAP b
           JOIN LOP_HOC l ON (l.MaMon_3, l.HocKy, l.TenLop) = (b.MaMon_9, b.HocKy, b.TenLop)
           JOIN MON_HOC m ON m.MaMon = l.MaMon_3
           JOIN GIANG_VIEN g ON g.MaGiangVien = b.MaGiangVien_6
           JOIN NGUOI_DUNG n ON n.TenTaiKhoan = g.TenTaiKhoan_2
           LEFT JOIN QUIZ q ON (q.MaMon_12, q.HocKy, q.TenLop, q.MaBaiTap) = (b.MaMon_9, b.HocKy, b.TenLop, b.MaBaiTap)
           LEFT JOIN BAI_NOP_FILE f ON (f.MaMon_13, f.HocKy, f.TenLop, f.MaBaiTap) = (b.MaMon_9, b.HocKy, b.TenLop, b.MaBaiTap)
           WHERE b.MaMon_9 = ? AND b.HocKy = ? AND b.TenLop = ?
           ORDER BY b.HanNop ASC, b.MaBaiTap ASC`,
          [maMon, hocKy, tenLop]
        );
        rawRows = fallbackRows;
      } else {
        throw error;
      }
    }

    const [attMap, gradedSet, totalWeight] = await Promise.all([
      fetchAttachmentsMap(classKey),
      fetchGradedSet(classKey),
      getClassTotalWeight(classKey),
    ]);

    return {
      classInfo,
      totalWeight,
      demoOnly: false,
      items: rawRows.map((row) =>
        toDto(row, attMap.get(row.MaBaiTap) || [], { daChamDiem: gradedSet.has(row.MaBaiTap) })
      ),
    };
  }

  async function getDetail({ maMon, hocKy, tenLop, maBaiTap }, executor = pool) {
    assertCo2014Schema();
    const [rows] = await executor.query(
      `SELECT b.MaBaiTap,
              CASE WHEN q.MaBaiTap IS NOT NULL THEN 'QUIZ' WHEN f.MaBaiTap IS NOT NULL THEN 'BAI_NOP_FILE' END AS LoaiBaiTap,
              b.TenBaiTap, b.MoTa, b.ThoiGianDang, b.HanNop, b.TrongSo,
              l.MaMon_3 AS MaMon, m.TenMon, l.HocKy, l.TenLop, l.TrangThai AS TrangThaiLop,
              g.MaGiangVien, CONCAT_WS(' ', n.Ho, n.Ten) AS HoTenGiangVien,
              q.ThoiLuong, q.CachTinhDiem, q.SoLanLamToiDa
       FROM BAI_TAP b
       JOIN LOP_HOC l ON (l.MaMon_3, l.HocKy, l.TenLop) = (b.MaMon_9, b.HocKy, b.TenLop)
       JOIN MON_HOC m ON m.MaMon = l.MaMon_3
       JOIN GIANG_VIEN g ON g.MaGiangVien = b.MaGiangVien_6
       JOIN NGUOI_DUNG n ON n.TenTaiKhoan = g.TenTaiKhoan_2
       LEFT JOIN QUIZ q ON (q.MaMon_12, q.HocKy, q.TenLop, q.MaBaiTap) = (b.MaMon_9, b.HocKy, b.TenLop, b.MaBaiTap)
       LEFT JOIN BAI_NOP_FILE f ON (f.MaMon_13, f.HocKy, f.TenLop, f.MaBaiTap) = (b.MaMon_9, b.HocKy, b.TenLop, b.MaBaiTap)
       WHERE b.MaMon_9 = ? AND b.HocKy = ? AND b.TenLop = ? AND b.MaBaiTap = ?
       LIMIT 1`,
      [maMon, hocKy, tenLop, maBaiTap]
    );
    if (!rows.length) return null;

    const [attRows] = await executor.query(
      `SELECT TepDinhKem
       FROM TEP_BAI_TAP
       WHERE MaMon_10 = ? AND HocKy = ? AND TenLop = ? AND MaBaiTap = ?
       ORDER BY TepDinhKem ASC`,
      [maMon, hocKy, tenLop, maBaiTap]
    );
    const totalWeight = await getClassTotalWeight({ maMon, hocKy, tenLop }, executor);
    const gradedSet = await fetchGradedSet({ maMon, hocKy, tenLop }, executor);
    return toDto(
      rows[0],
      attRows.map((r) => r.TepDinhKem),
      {
        tongTrongSoLop: totalWeight,
        daChamDiem: gradedSet.has(maBaiTap),
      }
    );
  }

  function buildSpPayload(input = {}) {
    const loaiBaiTap = normalizeLoaiBaiTap(input.loaiBaiTap ?? input.kind);
    const tenBaiTap = String(input.tenBaiTap ?? input.title ?? '').trim();
    const moTa = input.moTa !== undefined ? String(input.moTa ?? '') : String(input.desc ?? '');
    const thoiGianDang = normalizeDatetime(input.thoiGianDang ?? input.posted);
    const hanNop = normalizeDatetime(input.hanNop ?? input.deadline);
    const trongSo = parseOptionalNumber(input.trongSo ?? input.weight, 'Trọng số');
    const isQuiz = loaiBaiTap === 'QUIZ';
    const hasQuizFields =
      isQuiz ||
      (loaiBaiTap === '' &&
        (input.thoiLuong !== undefined ||
          input.duration !== undefined ||
          input.cachTinhDiem !== undefined ||
          input.scoring !== undefined ||
          input.soLanLamToiDa !== undefined ||
          input.maxAttempts !== undefined));
    const rawDuration = input.thoiLuong !== undefined ? input.thoiLuong : input.duration;
    const thoiLuong = hasQuizFields
      ? (rawDuration === '' || rawDuration === null || rawDuration === undefined ? 0 : parseOptionalNumber(rawDuration, 'Thời lượng Quiz'))
      : null;
    const cachTinhDiem = hasQuizFields ? String(input.cachTinhDiem ?? input.scoring ?? '').trim() : null;
    const rawMaxAttempts = input.soLanLamToiDa !== undefined ? input.soLanLamToiDa : input.maxAttempts;
    const soLanLamToiDa = hasQuizFields ? parseOptionalNumber(rawMaxAttempts, 'Số lần làm tối đa') : null;
    const tepDinhKem = normalizeAttachments(input.tepDinhKem !== undefined ? input.tepDinhKem : input.attachments);
    const tepJson = tepDinhKem.length ? JSON.stringify(tepDinhKem) : '[]';

    return {
      loaiBaiTap,
      tenBaiTap,
      moTa,
      thoiGianDang,
      hanNop,
      trongSo,
      thoiLuong,
      cachTinhDiem,
      soLanLamToiDa,
      tepJson,
    };
  }

  async function create(classKey, input = {}, lecturerCode = '') {
    assertCo2014Schema();
    const { maMon, hocKy, tenLop } = classKey;
    const p = buildSpPayload(input);
    try {
      const assignment = await transaction(async (conn) => {
        const [callResult] = await conn.query(
          'CALL sp_ThemBaiTap(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            maMon,
            hocKy,
            tenLop,
            String(lecturerCode || '').trim(),
            p.loaiBaiTap,
            p.tenBaiTap,
            p.moTa,
            p.thoiGianDang,
            p.hanNop,
            p.trongSo,
            p.thoiLuong,
            p.cachTinhDiem,
            p.soLanLamToiDa,
            p.tepJson,
          ]
        );
        const rows = extractCallRows(callResult);
        const createdCode = rows[0]?.MaBaiTap;
        if (!createdCode) {
          throw new AppError(500, 'INTERNAL_ERROR', 'Không nhận được mã bài tập sau khi gọi sp_ThemBaiTap.');
        }
        return getDetail({ maMon, hocKy, tenLop, maBaiTap: createdCode }, conn);
      }, pool);
      return { ok: true, assignment };
    } catch (error) {
      throw formatMysqlSpError(error);
    }
  }

  async function update(classKey, maBaiTap, input = {}, lecturerCode = '') {
    assertCo2014Schema();
    const { maMon, hocKy, tenLop } = classKey;
    const p = buildSpPayload(input);
    try {
      const assignment = await transaction(async (conn) => {
        await conn.query(
          'CALL sp_CapNhatBaiTap(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            maMon,
            hocKy,
            tenLop,
            String(maBaiTap || '').trim(),
            String(lecturerCode || '').trim(),
            p.loaiBaiTap || null,
            p.tenBaiTap,
            p.moTa,
            p.thoiGianDang,
            p.hanNop,
            p.trongSo,
            p.thoiLuong,
            p.cachTinhDiem,
            p.soLanLamToiDa,
            p.tepJson,
          ]
        );
        return getDetail({ maMon, hocKy, tenLop, maBaiTap: String(maBaiTap || '').trim() }, conn);
      }, pool);
      return { ok: true, assignment };
    } catch (error) {
      throw formatMysqlSpError(error);
    }
  }

  async function remove(classKey, maBaiTap, lecturerCode = '') {
    assertCo2014Schema();
    const { maMon, hocKy, tenLop } = classKey;
    const targetCode = String(maBaiTap || '').trim();
    try {
      await transaction(async (conn) => {
        await conn.query(
          'CALL sp_XoaBaiTap(?, ?, ?, ?, ?)',
          [maMon, hocKy, tenLop, targetCode, String(lecturerCode || '').trim()]
        );
      }, pool);
      return { ok: true, maBaiTap: targetCode };
    } catch (error) {
      throw formatMysqlSpError(error);
    }
  }

  return {
    listByClass,
    getDetail,
    create,
    update,
    delete: remove,
    remove,
  };
}

module.exports = { createAssignmentDAL };

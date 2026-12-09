'use strict';

const { TABLES, CO2014_TABLES, isCo2014Kind, isConfiguredSchema } = require('../schema-contract');
const { AppError, schemaNotConfigured } = require('../errors');
const { withTransaction } = require('../db');

function normalizeContents(input) {
  if (!Array.isArray(input)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Nội dung học liệu phải là một mảng chuỗi.');
  }
  if (input.some((x) => typeof x !== 'string')) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Mỗi mục nội dung học liệu phải là chuỗi.');
  }
  const unique = [...new Set(input.map((x) => x.trim()).filter(Boolean))];
  if (!unique.length) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Cần nhập ít nhất một mục nội dung cho học liệu.');
  }
  if (unique.some((x) => x.length > 500)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Mỗi nội dung học liệu tối đa 500 ký tự.');
  }
  return unique;
}

function nextSequenceCode(prefix, existingCodes) {
  let maxNum = 0;
  for (const code of existingCodes) {
    const m = String(code || '').match(/(\d+)$/);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `${prefix}${String(maxNum + 1).padStart(2, '0')}`.slice(0, 50);
}

/**
 * MaterialDAL (TV2 - Nhân): CRUD bảng HOC_LIEU & NOI_DUNG_HOC_LIEU (thuộc tính đa trị).
 */
function createMaterialDAL(pool, config = {}, transaction = withTransaction, contentOrderStore = null) {
  const officialCopy = isCo2014Kind(config);
  const tables = officialCopy ? CO2014_TABLES : TABLES;

  const assertConfigured = () => {
    if (!isConfiguredSchema(config)) throw schemaNotConfigured();
  };

  const assertCo2014 = () => {
    assertConfigured();
    if (!officialCopy) {
      throw new AppError(503, 'CO2014_SCHEMA_REQUIRED', 'Chức năng Học liệu (TV2) cần chạy với schema CO2014 / group_project.');
    }
  };

  async function listByClass({ maMon, hocKy, tenLop }) {
    assertConfigured();
    if (!officialCopy) return [];

    const [rows] = await pool.query(
      `SELECT hl.MaHocLieu, hl.TieuDe, hl.MaGiangVien_4 AS MaGiangVien,
              CONCAT_WS(' ', u.Ho, u.Ten) AS HoTenGiangVien
       FROM HOC_LIEU hl
       LEFT JOIN GIANG_VIEN g ON g.MaGiangVien = hl.MaGiangVien_4
       LEFT JOIN NGUOI_DUNG u ON u.TenTaiKhoan = g.TenTaiKhoan_2
       WHERE hl.MaMon_5 = ? AND hl.HocKy = ? AND hl.TenLop = ?
       ORDER BY hl.MaHocLieu ASC`,
      [maMon, hocKy, tenLop]
    );

    const [contentRows] = await pool.query(
      `SELECT MaHocLieu_1 AS MaHocLieu, NoiDung
       FROM NOI_DUNG_HOC_LIEU
       WHERE MaMon_7 = ? AND HocKy = ? AND TenLop = ?
       ORDER BY MaHocLieu_1 ASC, NoiDung ASC`,
      [maMon, hocKy, tenLop]
    );
    const contentMap = new Map();
    for (const r of contentRows) {
      if (!contentMap.has(r.MaHocLieu)) contentMap.set(r.MaHocLieu, []);
      contentMap.get(r.MaHocLieu).push(r.NoiDung);
    }

    return rows.map((r) => {
      const rawContents = contentMap.get(r.MaHocLieu) || [];
      return {
        code: r.MaHocLieu,
        maHocLieu: r.MaHocLieu,
        title: r.TieuDe,
        tieuDe: r.TieuDe,
        teacherCode: r.MaGiangVien,
        teacherName: r.HoTenGiangVien || '',
        contents: contentOrderStore
          ? contentOrderStore.applyOrder('material', { maMon, hocKy, tenLop }, r.MaHocLieu, rawContents)
          : rawContents,
      };
    });
  }

  async function getDetail({ maMon, hocKy, tenLop, maHocLieu }) {
    const list = await listByClass({ maMon, hocKy, tenLop });
    return list.find((x) => x.maHocLieu === maHocLieu) || null;
  }

  async function create({ maMon, hocKy, tenLop }, input = {}, maGiangVien) {
    assertCo2014();
    const tieuDe = typeof (input.tieuDe ?? input.title) === 'string' ? String(input.tieuDe ?? input.title).trim() : '';
    if (!tieuDe || tieuDe.length > 255) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Tiêu đề học liệu không được để trống (tối đa 255 ký tự).');
    }
    const contents = normalizeContents(input.contents);
    let maHocLieu = '';

    await transaction(async (conn) => {
      const [cls] = await conn.execute(
        `SELECT MaGiangVien FROM ${tables.classes} WHERE MaMon=? AND HocKy=? AND TenLop=? LIMIT 1`,
        [maMon, hocKy, tenLop]
      );
      if (!cls.length) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');

      const [existing] = await conn.query(
        'SELECT MaHocLieu FROM HOC_LIEU WHERE MaMon_5=? AND HocKy=? AND TenLop=? FOR UPDATE',
        [maMon, hocKy, tenLop]
      );
      maHocLieu = nextSequenceCode(`${maMon}_${hocKy}_${tenLop}_HL`, existing.map((x) => x.MaHocLieu));

      await conn.execute(
        `INSERT INTO HOC_LIEU (MaMon_5, HocKy, TenLop, MaHocLieu, TieuDe, MaGiangVien_4)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [maMon, hocKy, tenLop, maHocLieu, tieuDe, maGiangVien]
      );
      for (const item of contents) {
        await conn.execute(
          `INSERT INTO NOI_DUNG_HOC_LIEU (MaMon_7, HocKy, TenLop, MaHocLieu_1, NoiDung)
           VALUES (?, ?, ?, ?, ?)`,
          [maMon, hocKy, tenLop, maHocLieu, item]
        );
      }
    }, pool);

    if (contentOrderStore) {
      contentOrderStore.saveOrder('material', { maMon, hocKy, tenLop }, maHocLieu, contents);
    }

    return { ok: true, material: await getDetail({ maMon, hocKy, tenLop, maHocLieu }) };
  }

  async function update({ maMon, hocKy, tenLop, maHocLieu }, input = {}) {
    assertCo2014();
    const tieuDe = typeof (input.tieuDe ?? input.title) === 'string' ? String(input.tieuDe ?? input.title).trim() : '';
    if (!tieuDe || tieuDe.length > 255) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Tiêu đề học liệu không được để trống (tối đa 255 ký tự).');
    }
    const contents = normalizeContents(input.contents);

    await transaction(async (conn) => {
      const [rows] = await conn.query(
        'SELECT MaHocLieu FROM HOC_LIEU WHERE MaMon_5=? AND HocKy=? AND TenLop=? AND MaHocLieu=? FOR UPDATE',
        [maMon, hocKy, tenLop, maHocLieu]
      );
      if (!rows.length) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy học liệu.');

      await conn.execute(
        'UPDATE HOC_LIEU SET TieuDe=? WHERE MaMon_5=? AND HocKy=? AND TenLop=? AND MaHocLieu=?',
        [tieuDe, maMon, hocKy, tenLop, maHocLieu]
      );
      await conn.execute(
        'DELETE FROM NOI_DUNG_HOC_LIEU WHERE MaMon_7=? AND HocKy=? AND TenLop=? AND MaHocLieu_1=?',
        [maMon, hocKy, tenLop, maHocLieu]
      );
      for (const item of contents) {
        await conn.execute(
          `INSERT INTO NOI_DUNG_HOC_LIEU (MaMon_7, HocKy, TenLop, MaHocLieu_1, NoiDung)
           VALUES (?, ?, ?, ?, ?)`,
          [maMon, hocKy, tenLop, maHocLieu, item]
        );
      }
    }, pool);

    if (contentOrderStore) {
      contentOrderStore.saveOrder('material', { maMon, hocKy, tenLop }, maHocLieu, contents);
    }

    return { ok: true, material: await getDetail({ maMon, hocKy, tenLop, maHocLieu }) };
  }

  async function remove({ maMon, hocKy, tenLop, maHocLieu }) {
    assertCo2014();
    await transaction(async (conn) => {
      const [rows] = await conn.query(
        'SELECT MaHocLieu FROM HOC_LIEU WHERE MaMon_5=? AND HocKy=? AND TenLop=? AND MaHocLieu=? FOR UPDATE',
        [maMon, hocKy, tenLop, maHocLieu]
      );
      if (!rows.length) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy học liệu.');

      await conn.execute(
        'DELETE FROM NOI_DUNG_HOC_LIEU WHERE MaMon_7=? AND HocKy=? AND TenLop=? AND MaHocLieu_1=?',
        [maMon, hocKy, tenLop, maHocLieu]
      );
      await conn.execute(
        'DELETE FROM HOC_LIEU WHERE MaMon_5=? AND HocKy=? AND TenLop=? AND MaHocLieu=?',
        [maMon, hocKy, tenLop, maHocLieu]
      );
    }, pool);

    if (contentOrderStore) {
      contentOrderStore.removeOrder('material', { maMon, hocKy, tenLop }, maHocLieu);
    }

    return { ok: true, deleted: maHocLieu };
  }

  return { listByClass, getDetail, create, update, delete: remove };
}

module.exports = { createMaterialDAL };

'use strict';

const { TABLES, CO2014_TABLES, isCo2014Kind, isConfiguredSchema } = require('../schema-contract');
const { AppError, schemaNotConfigured } = require('../errors');
const { withTransaction } = require('../db');

function normalizeContents(input) {
  if (!Array.isArray(input)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Nội dung thông báo phải là một mảng chuỗi.');
  }
  if (input.some((x) => typeof x !== 'string')) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Mỗi mục nội dung thông báo phải là chuỗi.');
  }
  const unique = [...new Set(input.map((x) => x.trim()).filter(Boolean))];
  if (!unique.length) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Cần nhập ít nhất một mục nội dung cho thông báo.');
  }
  if (unique.some((x) => x.length > 500)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Mỗi nội dung thông báo tối đa 500 ký tự.');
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
 * AnnouncementDAL (TV2 - Nhân): CRUD bảng THONG_BAO & NOI_DUNG_THONG_BAO (thuộc tính đa trị).
 */
function createAnnouncementDAL(pool, config = {}, transaction = withTransaction, contentOrderStore = null) {
  const officialCopy = isCo2014Kind(config);
  const tables = officialCopy ? CO2014_TABLES : TABLES;

  const assertConfigured = () => {
    if (!isConfiguredSchema(config)) throw schemaNotConfigured();
  };

  const assertCo2014 = () => {
    assertConfigured();
    if (!officialCopy) {
      throw new AppError(503, 'CO2014_SCHEMA_REQUIRED', 'Chức năng Thông báo (TV2) cần chạy với schema CO2014 / group_project.');
    }
  };

  async function listByClass({ maMon, hocKy, tenLop }) {
    assertConfigured();
    if (!officialCopy) return [];

    const [rows] = await pool.query(
      `SELECT tb.MaThongBao, tb.TieuDe, tb.MaGiangVien_3 AS MaGiangVien,
              CONCAT_WS(' ', u.Ho, u.Ten) AS HoTenGiangVien
       FROM THONG_BAO tb
       LEFT JOIN GIANG_VIEN g ON g.MaGiangVien = tb.MaGiangVien_3
       LEFT JOIN NGUOI_DUNG u ON u.TenTaiKhoan = g.TenTaiKhoan_2
       WHERE tb.MaMon_4 = ? AND tb.HocKy = ? AND tb.TenLop = ?
       ORDER BY tb.MaThongBao ASC`,
      [maMon, hocKy, tenLop]
    );

    const [contentRows] = await pool.query(
      `SELECT MaThongBao_1 AS MaThongBao, NoiDung
       FROM NOI_DUNG_THONG_BAO
       WHERE MaMon_6 = ? AND HocKy = ? AND TenLop = ?
       ORDER BY MaThongBao_1 ASC, NoiDung ASC`,
      [maMon, hocKy, tenLop]
    );
    const contentMap = new Map();
    for (const r of contentRows) {
      if (!contentMap.has(r.MaThongBao)) contentMap.set(r.MaThongBao, []);
      contentMap.get(r.MaThongBao).push(r.NoiDung);
    }

    return rows.map((r) => {
      const rawContents = contentMap.get(r.MaThongBao) || [];
      return {
        code: r.MaThongBao,
        maThongBao: r.MaThongBao,
        title: r.TieuDe,
        tieuDe: r.TieuDe,
        teacherCode: r.MaGiangVien,
        teacherName: r.HoTenGiangVien || '',
        contents: contentOrderStore
          ? contentOrderStore.applyOrder('announcement', { maMon, hocKy, tenLop }, r.MaThongBao, rawContents)
          : rawContents,
      };
    });
  }

  async function getDetail({ maMon, hocKy, tenLop, maThongBao }) {
    const list = await listByClass({ maMon, hocKy, tenLop });
    return list.find((x) => x.maThongBao === maThongBao) || null;
  }

  async function create({ maMon, hocKy, tenLop }, input = {}, maGiangVien) {
    assertCo2014();
    const tieuDe = typeof (input.tieuDe ?? input.title) === 'string' ? String(input.tieuDe ?? input.title).trim() : '';
    if (!tieuDe || tieuDe.length > 255) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Tiêu đề thông báo không được để trống (tối đa 255 ký tự).');
    }
    const contents = normalizeContents(input.contents);
    let maThongBao = '';

    await transaction(async (conn) => {
      const [cls] = await conn.execute(
        `SELECT MaGiangVien FROM ${tables.classes} WHERE MaMon=? AND HocKy=? AND TenLop=? LIMIT 1`,
        [maMon, hocKy, tenLop]
      );
      if (!cls.length) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lớp học phần.');

      const [existing] = await conn.query(
        'SELECT MaThongBao FROM THONG_BAO WHERE MaMon_4=? AND HocKy=? AND TenLop=? FOR UPDATE',
        [maMon, hocKy, tenLop]
      );
      maThongBao = nextSequenceCode(`${maMon}_${hocKy}_${tenLop}_TB`, existing.map((x) => x.MaThongBao));

      await conn.execute(
        `INSERT INTO THONG_BAO (MaMon_4, HocKy, TenLop, MaThongBao, TieuDe, MaGiangVien_3)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [maMon, hocKy, tenLop, maThongBao, tieuDe, maGiangVien]
      );
      for (const item of contents) {
        await conn.execute(
          `INSERT INTO NOI_DUNG_THONG_BAO (MaMon_6, HocKy, TenLop, MaThongBao_1, NoiDung)
           VALUES (?, ?, ?, ?, ?)`,
          [maMon, hocKy, tenLop, maThongBao, item]
        );
      }
    }, pool);

    if (contentOrderStore) {
      contentOrderStore.saveOrder('announcement', { maMon, hocKy, tenLop }, maThongBao, contents);
    }

    return { ok: true, announcement: await getDetail({ maMon, hocKy, tenLop, maThongBao }) };
  }

  async function update({ maMon, hocKy, tenLop, maThongBao }, input = {}) {
    assertCo2014();
    const tieuDe = typeof (input.tieuDe ?? input.title) === 'string' ? String(input.tieuDe ?? input.title).trim() : '';
    if (!tieuDe || tieuDe.length > 255) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Tiêu đề thông báo không được để trống (tối đa 255 ký tự).');
    }
    const contents = normalizeContents(input.contents);

    await transaction(async (conn) => {
      const [rows] = await conn.query(
        'SELECT MaThongBao FROM THONG_BAO WHERE MaMon_4=? AND HocKy=? AND TenLop=? AND MaThongBao=? FOR UPDATE',
        [maMon, hocKy, tenLop, maThongBao]
      );
      if (!rows.length) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy thông báo.');

      await conn.execute(
        'UPDATE THONG_BAO SET TieuDe=? WHERE MaMon_4=? AND HocKy=? AND TenLop=? AND MaThongBao=?',
        [tieuDe, maMon, hocKy, tenLop, maThongBao]
      );
      await conn.execute(
        'DELETE FROM NOI_DUNG_THONG_BAO WHERE MaMon_6=? AND HocKy=? AND TenLop=? AND MaThongBao_1=?',
        [maMon, hocKy, tenLop, maThongBao]
      );
      for (const item of contents) {
        await conn.execute(
          `INSERT INTO NOI_DUNG_THONG_BAO (MaMon_6, HocKy, TenLop, MaThongBao_1, NoiDung)
           VALUES (?, ?, ?, ?, ?)`,
          [maMon, hocKy, tenLop, maThongBao, item]
        );
      }
    }, pool);

    if (contentOrderStore) {
      contentOrderStore.saveOrder('announcement', { maMon, hocKy, tenLop }, maThongBao, contents);
    }

    return { ok: true, announcement: await getDetail({ maMon, hocKy, tenLop, maThongBao }) };
  }

  async function remove({ maMon, hocKy, tenLop, maThongBao }) {
    assertCo2014();
    await transaction(async (conn) => {
      const [rows] = await conn.query(
        'SELECT MaThongBao FROM THONG_BAO WHERE MaMon_4=? AND HocKy=? AND TenLop=? AND MaThongBao=? FOR UPDATE',
        [maMon, hocKy, tenLop, maThongBao]
      );
      if (!rows.length) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy thông báo.');

      await conn.execute(
        'DELETE FROM NOI_DUNG_THONG_BAO WHERE MaMon_6=? AND HocKy=? AND TenLop=? AND MaThongBao_1=?',
        [maMon, hocKy, tenLop, maThongBao]
      );
      await conn.execute(
        'DELETE FROM THONG_BAO WHERE MaMon_4=? AND HocKy=? AND TenLop=? AND MaThongBao=?',
        [maMon, hocKy, tenLop, maThongBao]
      );
    }, pool);

    if (contentOrderStore) {
      contentOrderStore.removeOrder('announcement', { maMon, hocKy, tenLop }, maThongBao);
    }

    return { ok: true, deleted: maThongBao };
  }

  return { listByClass, getDetail, create, update, delete: remove };
}

module.exports = { createAnnouncementDAL };

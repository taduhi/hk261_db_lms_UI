'use strict';

const { TABLES, CO2014_TABLES, isCo2014Kind, isConfiguredSchema } = require('../schema-contract');
const { AppError, schemaNotConfigured } = require('../errors');
const { withTransaction } = require('../db');

function createSubjectDAL(pool, config = {}, transaction = withTransaction) {
  const officialCopy = isCo2014Kind(config);
  const usesTestMutex = config.kind !== 'official';
  const tables = officialCopy ? CO2014_TABLES : TABLES;
  const assertDemo = () => {
    if (!isConfiguredSchema(config)) throw schemaNotConfigured();
  };
  async function listSubjects() {
    assertDemo();
    const [rows] = officialCopy
      ? await pool.execute(`SELECT m.MaMon code,m.TenMon name,
          (SELECT COUNT(*) FROM ${tables.classes} c WHERE c.MaMon=m.MaMon) classCount
          FROM ${tables.subjects} m ORDER BY m.MaMon`)
      : await pool.execute(`SELECT m.MaMon code,m.TenMon name,m.MaKhoa departmentCode,k.TenKhoa department,
          (SELECT COUNT(*) FROM ${tables.classes} c WHERE c.MaMon=m.MaMon) classCount
          FROM ${tables.subjects} m LEFT JOIN ${tables.departments} k ON k.MaKhoa=m.MaKhoa ORDER BY m.MaMon`);
    return Promise.all(rows.map(async (row) => {
      const [admins] = await pool.execute(`SELECT MaCanBo code FROM ${tables.subjectAdmins} WHERE MaMon=? ORDER BY MaCanBo`, [row.code]);
      return { ...row, departmentCode: row.departmentCode || null, department: row.department || null,
        khoa: row.department || null, classCount: Number(row.classCount), admins: admins.map((item) => item.code) };
    }));
  }
  async function getByCode(code) { return (await listSubjects()).find((subject) => subject.code === code) || null; }
  async function lockDemoMutex(conn) {
    if (!usesTestMutex) return;
    await conn.execute('SELECT Id FROM TV6_TEST_MUTEX WHERE Id=1 FOR UPDATE');
  }
  async function setAdmins(conn, code, adminCodes) {
    if (!Array.isArray(adminCodes) || adminCodes.some((x) => typeof x !== 'string')) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Danh sách quản trị viên phải là một mảng mã số.', { admins: 'Expected an array of code strings.' });
    }
    const desired = [...new Set(adminCodes.map((x) => x.trim()).filter(Boolean))];
    if (!desired.length) throw new AppError(422, 'VALIDATION_ERROR', 'Mỗi môn học phải có ít nhất một quản trị viên phụ trách.', { admins: 'At least one administrator is required.' });
    if (desired.some((codeValue) => !/^\d{5}$/.test(codeValue))) throw new AppError(422, 'VALIDATION_ERROR', 'Mã quản trị viên phải gồm 5 chữ số.', { admins: 'Administrator codes must be five digits.' });
    const [currentRows] = await conn.execute(`SELECT MaCanBo code FROM ${tables.subjectAdmins} WHERE MaMon=? FOR UPDATE`, [code]);
    const current = new Set(currentRows.map((row) => row.code));
    const wanted = new Set(desired);
    // Insert additions before removals so the last-admin trigger sees a valid owner throughout.
    for (const admin of wanted) if (!current.has(admin)) {
      await conn.execute(`INSERT INTO ${tables.subjectAdmins} (MaCanBo,MaMon) VALUES (?,?)`, [admin, code]);
    }
    for (const admin of current) if (!wanted.has(admin)) {
      await conn.execute(`DELETE FROM ${tables.subjectAdmins} WHERE MaCanBo=? AND MaMon=?`, [admin, code]);
    }
  }
  async function createSubject(input = {}, adminCodes) {
    assertDemo();
    const code = typeof input.code === 'string' ? input.code.trim() : '';
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const departmentCode = typeof input.departmentCode === 'string' ? input.departmentCode.trim() : '';
    if (!code || code.length > (officialCopy ? 20 : 32) || !name || name.length > (officialCopy ? 255 : 160) ||
      (!officialCopy && (!departmentCode || departmentCode.length > 32))) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Mã môn, tên môn và mã khoa phải là chuỗi hợp lệ trong giới hạn độ dài.');
    }
    await transaction(async (conn) => {
      await lockDemoMutex(conn);
      if (officialCopy) await conn.execute(`INSERT INTO ${tables.subjects} (MaMon,TenMon) VALUES (?,?)`, [code, name]);
      else await conn.execute(`INSERT INTO ${tables.subjects} (MaMon,TenMon,MaKhoa) VALUES (?,?,?)`, [code, name, departmentCode]);
      await setAdmins(conn, code, adminCodes);
    }, pool);
    return { ok: true, subject: await getByCode(code) };
  }
  async function updateSubject(code, input = {}, adminCodes) {
    assertDemo();
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name || name.length > (officialCopy ? 255 : 160)) throw new AppError(422, 'VALIDATION_ERROR', 'Tên môn học không hợp lệ.');
    if (!officialCopy && input.departmentCode !== undefined && (typeof input.departmentCode !== 'string' || !input.departmentCode.trim() || input.departmentCode.trim().length > 32)) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Mã khoa phải là chuỗi có từ 1 đến 32 ký tự.');
    }
    await transaction(async (conn) => {
      await lockDemoMutex(conn);
      const [rows] = await conn.execute(`SELECT MaMon FROM ${tables.subjects} WHERE MaMon=? FOR UPDATE`, [code]);
      if (!rows.length) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy môn học.');
      if (officialCopy) await conn.execute(`UPDATE ${tables.subjects} SET TenMon=? WHERE MaMon=?`, [name, code]);
      else {
        const departmentCode = input.departmentCode === undefined
          ? (await conn.execute(`SELECT MaKhoa FROM ${tables.subjects} WHERE MaMon=?`, [code]))[0][0].MaKhoa
          : input.departmentCode.trim();
        await conn.execute(`UPDATE ${tables.subjects} SET TenMon=?,MaKhoa=? WHERE MaMon=?`, [name, departmentCode, code]);
      }
      await setAdmins(conn, code, adminCodes);
    }, pool);
    return { ok: true, subject: await getByCode(code) };
  }
  async function deleteSubject(code) {
    assertDemo();
    await transaction(async (conn) => {
      await lockDemoMutex(conn);
      const [rows] = await conn.execute(`SELECT MaMon FROM ${tables.subjects} WHERE MaMon=? FOR UPDATE`, [code]);
      if (!rows.length) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy môn học.');
      const [classes] = await conn.execute(`SELECT 1 FROM ${tables.classes} WHERE MaMon=? LIMIT 1`, [code]);
      if (classes.length) throw new AppError(409, 'SUBJECT_HAS_CLASSES', 'Không thể xóa môn học đang có lớp trực thuộc.');
      if (config.kind === 'official') {
        // Đồng bộ với trigger trg_quan_ly_mon_last_admin_bd trong 30_part2_2_1_triggers_business.sql
        await conn.query('SET @bypass_last_admin_check = 1');
        try {
          await conn.execute(`DELETE FROM ${tables.subjectAdmins} WHERE MaMon=?`, [code]);
          await conn.execute(`DELETE FROM ${tables.subjects} WHERE MaMon=?`, [code]);
        } finally {
          await conn.query('SET @bypass_last_admin_check = 0');
        }
      } else {
        await conn.execute(`DELETE FROM ${tables.subjects} WHERE MaMon=?`, [code]);
      }
    }, pool);
    return { ok: true };
  }
  async function listDepartments() {
    assertDemo();
    if (officialCopy) return [];
    const [rows] = await pool.execute(`SELECT MaKhoa code,TenKhoa name FROM ${tables.departments} ORDER BY MaKhoa`);
    return rows;
  }
  return { listSubjects, getByCode, createSubject, updateSubject, deleteSubject, listDepartments };
}

module.exports = { createSubjectDAL };

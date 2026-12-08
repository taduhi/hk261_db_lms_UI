'use strict';
const { TABLES, CO2014_TABLES, ROLES, DEMO_SCHEMA_NAME } = require('../schema-contract');
const { AppError, schemaNotConfigured } = require('../errors');

function createAuthDAL(db, config = {}) {
  const pool = db;
  const tables = config.kind === 'co2014' ? CO2014_TABLES : TABLES;
  const requireDemo = () => {
    const isolatedDemo = config.kind !== 'co2014' && config.database === DEMO_SCHEMA_NAME;
    const copiedCo2014 = config.kind === 'co2014' && /^tv6_co2014_test_\d+_\d+$/.test(config.database || '');
    if ((!isolatedDemo && !copiedCo2014) || config.demoAck !== 'I_UNDERSTAND') throw schemaNotConfigured();
  };
  async function getByAccount(account, executor = pool) {
    requireDemo();
    const [rows] = await executor.execute(`
      SELECT u.TenTaiKhoan account, u.Email email, u.Ho ho, u.Ten ten,
             u.MatKhau passwordHash, u.TrangThai status,
             a.MaCanBo adminCode, g.MaGiangVien lecturerCode, s.MSSV studentCode,
             (SELECT q.MaCapTren FROM ${tables.adminManagers} q WHERE q.MaCapDuoi = a.MaCanBo LIMIT 1) managerAdminCode
      FROM ${tables.users} u
      LEFT JOIN ${tables.admins} a ON a.TenTaiKhoan = u.TenTaiKhoan
      LEFT JOIN ${tables.lecturers} g ON g.TenTaiKhoan = u.TenTaiKhoan
      LEFT JOIN ${tables.students} s ON s.TenTaiKhoan = u.TenTaiKhoan
      WHERE u.TenTaiKhoan = ? LIMIT 2`, [account]);
    if (!rows.length) return null;
    if (rows.length > 1) throw new Error('Account identity is ambiguous in the demo schema.');
    const row = rows[0];
    const roles = [['admin', row.adminCode], ['lecturer', row.lecturerCode], ['student', row.studentCode]].filter(([, code]) => code != null);
    if (roles.length !== 1) throw new Error('Account must have exactly one role row in the demo schema.');
    const [roleKey, code] = roles[0];
    const [phoneRows] = await executor.execute(`SELECT SoDienThoai phone FROM ${tables.phones} WHERE TenTaiKhoan = ? ORDER BY SoDienThoai`, [account]);
    return { account: row.account, email: row.email, ho: row.ho, ten: row.ten, name: `${row.ho} ${row.ten}`.trim(), status: row.status, roleKey, role: ROLES[roleKey].label, code: String(code), phones: phoneRows.map((x) => x.phone), managerAdminCode: row.managerAdminCode || null, passwordHash: row.passwordHash };
  }
  async function findAccountForLogin(identifier) {
    requireDemo();
    const value = String(identifier || '').trim();
    const [rows] = await pool.execute(`
      SELECT u.TenTaiKhoan account FROM ${tables.users} u
      LEFT JOIN ${tables.admins} a ON a.TenTaiKhoan=u.TenTaiKhoan
      LEFT JOIN ${tables.lecturers} g ON g.TenTaiKhoan=u.TenTaiKhoan
      LEFT JOIN ${tables.students} s ON s.TenTaiKhoan=u.TenTaiKhoan
      WHERE LOWER(u.TenTaiKhoan)=LOWER(?) OR LOWER(u.Email)=LOWER(?) OR a.MaCanBo=? OR g.MaGiangVien=? OR s.MSSV=? LIMIT 3`, [value, value, value, value, value]);
    if (rows.length > 1) throw new AppError(409, 'AMBIGUOUS_IDENTIFIER', 'Mã đăng nhập trùng với nhiều tài khoản. Hãy đăng nhập bằng tên tài khoản hoặc email.');
    return rows.length ? getByAccount(rows[0].account) : null;
  }
  async function getActiveSessionUser(account) {
    const user = await getByAccount(account);
    if (!user || user.status !== 'Active') return null;
    const { passwordHash, ...publicUser } = user;
    return publicUser;
  }
  async function checkClassAccess({ role, userCode, classKey }) {
    requireDemo();
    const [subject, term, name] = Array.isArray(classKey) ? classKey : [];
    if (![subject, term, name].every((value) => typeof value === 'string' && value.length > 0)) return false;
    if (role === 'admin') {
      const [rows] = await pool.execute(`SELECT 1 FROM ${tables.classes} WHERE MaMon=? AND HocKy=? AND TenLop=? LIMIT 1`, [subject, term, name]);
      return rows.length > 0;
    }
    if (role === 'lecturer') {
      const [rows] = await pool.execute(`SELECT 1 FROM ${tables.classes} WHERE MaMon=? AND HocKy=? AND TenLop=? AND MaGiangVien=? LIMIT 1`, [subject, term, name, userCode]);
      return rows.length > 0;
    }
    if (role === 'student') {
      const [rows] = await pool.execute(`SELECT 1 FROM ${tables.enrollments} WHERE MaMon=? AND HocKy=? AND TenLop=? AND MSSV=? LIMIT 1`, [subject, term, name, userCode]);
      return rows.length > 0;
    }
    return false;
  }
  return { findAccountForLogin, getByAccount, getActiveSessionUser, checkClassAccess };
}
module.exports = { createAuthDAL };

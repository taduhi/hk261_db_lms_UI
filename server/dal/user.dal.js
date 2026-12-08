'use strict';

const { TABLES, CO2014_TABLES, ROLES, DEMO_SCHEMA_NAME } = require('../schema-contract');
const { AppError, schemaNotConfigured } = require('../errors');
const { hashPassword } = require('../password');
const { withTransaction } = require('../db');

function createUserDAL(pool, config = {}, transaction = withTransaction) {
  const officialCopy = config.kind === 'co2014';
  const tables = config.kind === 'co2014' ? CO2014_TABLES : TABLES;
  const assertDemo = () => {
    const isolatedDemo = config.kind !== 'co2014' && config.database === DEMO_SCHEMA_NAME;
    const copiedCo2014 = config.kind === 'co2014' && /^tv6_co2014_test_\d+_\d+$/.test(config.database || '');
    if ((!isolatedDemo && !copiedCo2014) || config.demoAck !== 'I_UNDERSTAND') throw schemaNotConfigured();
  };
  const roleKeyFor = (input) => {
    const role = input?.roleKey || input?.role;
    if (ROLES[role]) return role;
    return Object.keys(ROLES).find((key) => ROLES[key].label === role) || null;
  };
  const publicUser = async (account, executor = pool) => {
    const [rows] = await executor.execute(`
      SELECT u.TenTaiKhoan account,u.Email email,u.Ho ho,u.Ten ten,u.TrangThai status,
        a.MaCanBo adminCode,g.MaGiangVien lecturerCode,s.MSSV studentCode,
        a.MaCapTren managerAdminCode
      FROM ${tables.users} u
      LEFT JOIN ${tables.admins} a ON a.TenTaiKhoan=u.TenTaiKhoan
      LEFT JOIN ${tables.lecturers} g ON g.TenTaiKhoan=u.TenTaiKhoan
      LEFT JOIN ${tables.students} s ON s.TenTaiKhoan=u.TenTaiKhoan
      WHERE u.TenTaiKhoan=? LIMIT 1`, [account]);
    if (!rows.length) return null;
    const row = rows[0];
    const roles = [['admin', row.adminCode], ['lecturer', row.lecturerCode], ['student', row.studentCode]].filter(([, code]) => code != null);
    if (roles.length !== 1) throw new Error('Account must have exactly one role association in the TV6 demo schema.');
    const [roleKey, code] = roles[0];
    const [phoneRows] = await executor.execute(`SELECT SoDienThoai phone FROM ${tables.phones} WHERE TenTaiKhoan=? ORDER BY SoDienThoai`, [account]);
    return {
      account: row.account, email: row.email, ho: row.ho, ten: row.ten,
      name: `${row.ho} ${row.ten}`.trim(), role: ROLES[roleKey].label, roleKey,
      code: String(code), phones: phoneRows.map((x) => x.phone), status: row.status,
      managerAdminCode: row.managerAdminCode || null,
    };
  };
  async function listUsers({ keyword = '', role = '', status = '' } = {}) {
    assertDemo();
    const roleKey = role ? roleKeyFor({ role }) : null;
    if (role && !roleKey) throw new AppError(422, 'VALIDATION_ERROR', 'Vai trò người dùng không hợp lệ.');
    const needle = `%${String(keyword).trim().toLocaleLowerCase()}%`;
    const [rows] = await pool.execute(`
      SELECT u.TenTaiKhoan account FROM ${tables.users} u
      WHERE (?='' OR u.TrangThai=?)
        AND (?='' OR LOWER(CONCAT_WS(' ',u.TenTaiKhoan,u.Email,u.Ho,u.Ten)) LIKE ?)
      ORDER BY u.TenTaiKhoan`, [status, status, String(keyword).trim(), needle]);
    const users = await Promise.all(rows.map((row) => publicUser(row.account)));
    return users.filter((user) => user && (!roleKey || user.roleKey === roleKey));
  }
  async function getByAccount(account) {
    assertDemo();
    return publicUser(account);
  }
  async function listByRole(role) { return listUsers({ role }); }
  async function writePhones(conn, account, input = []) {
    if (!Array.isArray(input)) throw new AppError(422, 'VALIDATION_ERROR', 'Danh sách số điện thoại phải là một mảng.', { phones: 'Expected an array.' });
    if (input.some((raw) => typeof raw !== 'string')) throw new AppError(422, 'VALIDATION_ERROR', 'Mỗi số điện thoại phải là chuỗi.', { phones: 'Phone numbers must be strings.' });
    const phones = [...new Set(input.map((raw) => {
      let phone = String(raw ?? '').trim().replace(/[\s.-]/g, '');
      if (/^0\d{9}$/.test(phone)) phone = `+84${phone.slice(1)}`;
      return phone;
    }).filter(Boolean))];
    if (phones.some((phone) => !/^\+84\d{9}$/.test(phone))) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Số điện thoại phải có dạng +84xxxxxxxxx.', { phones: 'Invalid phone number.' });
    }
    await conn.execute(`DELETE FROM ${tables.phones} WHERE TenTaiKhoan=?`, [account]);
    for (const phone of phones) await conn.execute(`INSERT INTO ${tables.phones} (TenTaiKhoan,SoDienThoai) VALUES (?,?)`, [account, phone]);
  }
  async function lockDemoMutex(conn) {
    await conn.execute('SELECT Id FROM TV6_TEST_MUTEX WHERE Id=1 FOR UPDATE');
  }
  async function insertRole(conn, account, roleKey, code, managerAdminCode = null) {
    const role = ROLES[roleKey];
    const roleTable = tables[roleKey === 'admin' ? 'admins' : roleKey === 'lecturer' ? 'lecturers' : 'students'];
    if (roleKey === 'admin') {
      await conn.execute(`INSERT INTO ${roleTable} (${role.code},TenTaiKhoan,MaCapTren) VALUES (?,?,?)`, [code, account, managerAdminCode || null]);
    } else {
      await conn.execute(`INSERT INTO ${roleTable} (${role.code},TenTaiKhoan) VALUES (?,?)`, [code, account]);
    }
  }
  function validateCode(roleKey, code) {
    const digits = roleKey === 'admin' ? 5 : 6;
    if (!new RegExp(`^\\d{${digits}}$`).test(String(code || ''))) {
      throw new AppError(422, 'VALIDATION_ERROR', `Mã ${ROLES[roleKey].label.toLocaleLowerCase()} phải gồm ${digits} chữ số.`, { code: `Expected ${digits} digits.` });
    }
  }
  function validateIdentity({ account, email, ho, ten, password, roleKey, code }, requirePassword = true) {
    if (typeof account !== 'string' || typeof email !== 'string' || typeof ho !== 'string' || typeof ten !== 'string' || (password !== undefined && typeof password !== 'string')) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Thông tin tài khoản phải có đúng kiểu dữ liệu.');
    }
    if (!new RegExp(`^[A-Za-z0-9][A-Za-z0-9._-]{0,${officialCopy ? 49 : 63}}$`).test(String(account || ''))) throw new AppError(422, 'VALIDATION_ERROR', 'Tên tài khoản không hợp lệ.', { account: 'Use letters, digits, dots, underscores or hyphens within the schema limit.' });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || ''))) throw new AppError(422, 'VALIDATION_ERROR', 'Email không đúng định dạng.', { email: 'Invalid email.' });
    if (!String(ho || '').trim() || String(ho).trim().length > 100) throw new AppError(422, 'VALIDATION_ERROR', 'Họ không được để trống và tối đa 100 ký tự.', { ho: 'Required, at most 100 characters.' });
    if (!String(ten || '').trim() || String(ten).trim().length > 100) throw new AppError(422, 'VALIDATION_ERROR', 'Tên không được để trống và tối đa 100 ký tự.', { ten: 'Required, at most 100 characters.' });
    if (!roleKey) throw new AppError(422, 'VALIDATION_ERROR', 'Vai trò người dùng không hợp lệ.', { roleKey: 'Unknown role.' });
    validateCode(roleKey, code);
    if (requirePassword && (!/^[!-~]{8,200}$/.test(password || ''))) throw new AppError(422, 'VALIDATION_ERROR', 'Mật khẩu phải có từ 8 đến 200 ký tự ASCII, không chứa khoảng trắng.', { password: '8–200 printable ASCII characters without spaces.' });
    if (password && !/^[!-~]{8,200}$/.test(password)) throw new AppError(422, 'VALIDATION_ERROR', 'Mật khẩu phải có từ 8 đến 200 ký tự ASCII, không chứa khoảng trắng.', { password: '8–200 printable ASCII characters without spaces.' });
  }
  async function createUser(input = {}) {
    assertDemo();
    const roleKey = roleKeyFor(input);
    validateIdentity({ ...input, roleKey });
    if (!['Active', 'Inactive'].includes(input.status || 'Active')) throw new AppError(422, 'VALIDATION_ERROR', 'Trạng thái phải là Active hoặc Inactive.');
    const phones = input.phones ?? [];
    if (input.managerAdminCode && (typeof input.managerAdminCode !== 'string' || !/^\d{5}$/.test(input.managerAdminCode))) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Mã quản trị viên quản lý phải gồm 5 chữ số.', { managerAdminCode: 'Expected five digits.' });
    }
    await transaction(async (conn) => {
      await lockDemoMutex(conn);
      await conn.execute(`INSERT INTO ${tables.users} (TenTaiKhoan,Email,Ho,Ten,MatKhau,TrangThai) VALUES (?,?,?,?,?,?)`, [input.account, input.email.trim(), input.ho.trim(), input.ten.trim(), await hashPassword(input.password), input.status || 'Active']);
      if (roleKey === 'admin' && input.managerAdminCode && String(input.managerAdminCode) === String(input.code)) {
        throw new AppError(422, 'VALIDATION_ERROR', 'Quản trị viên không thể tự quản lý chính mình.');
      }
      await insertRole(conn, input.account, roleKey, String(input.code), roleKey === 'admin' ? (input.managerAdminCode || null) : null);
      if (input.managerAdminCode && roleKey !== 'admin') {
        if (roleKey === 'lecturer') {
          await conn.execute(`INSERT INTO ${tables.lecturerManagers} (MaCanBo,MaGiangVien) VALUES (?,?)`, [input.managerAdminCode, input.code]);
        } else {
          await conn.execute(`INSERT INTO ${tables.studentManagers} (MaCanBo,MSSV) VALUES (?,?)`, [input.managerAdminCode, input.code]);
        }
      }
      await writePhones(conn, input.account, phones);
    }, pool);
    return { ok: true, user: await getByAccount(input.account) };
  }
  async function updateUser(account, input = {}, actorAccount = '') {
    assertDemo();
    const current = await getByAccount(account);
    if (!current) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy người dùng.');
    account = current.account;
    const ho = input.ho === undefined ? current.ho : input.ho;
    const ten = input.ten === undefined ? current.ten : input.ten;
    const status = input.status === undefined ? current.status : input.status;
    const password = input.password;
    const phones = input.phones === undefined ? current.phones : input.phones;
    if (String(actorAccount).toLocaleLowerCase() === current.account.toLocaleLowerCase() && status === 'Inactive') throw new AppError(409, 'SELF_LOCK', 'Không thể tự khóa tài khoản đang đăng nhập.');
    if (!['Active', 'Inactive'].includes(status)) throw new AppError(422, 'VALIDATION_ERROR', 'Trạng thái phải là Active hoặc Inactive.');
    validateIdentity({ ...current, ho, ten, password: password || undefined, roleKey: current.roleKey, code: current.code }, false);
    await transaction(async (conn) => {
      await lockDemoMutex(conn);
      const assignments = ['Ho=?', 'Ten=?', 'TrangThai=?'];
      const values = [String(ho).trim(), String(ten).trim(), status];
      if (password) {
        if (typeof password !== 'string' || !/^[!-~]{8,200}$/.test(password)) throw new AppError(422, 'VALIDATION_ERROR', 'Mật khẩu phải có từ 8 đến 200 ký tự ASCII, không chứa khoảng trắng.', { password: '8–200 printable ASCII characters without spaces.' });
        assignments.push('MatKhau=?'); values.push(await hashPassword(password));
      }
      values.push(account);
      await conn.execute(`UPDATE ${tables.users} SET ${assignments.join(',')} WHERE TenTaiKhoan=?`, values);
      await writePhones(conn, account, phones);
      if (current.roleKey === 'admin' && input.managerAdminCode !== undefined) {
        const manager = String(input.managerAdminCode || '');
        if (manager) {
          if (!/^\d{5}$/.test(manager)) throw new AppError(422, 'VALIDATION_ERROR', 'Mã quản trị viên cấp trên phải gồm 5 chữ số.', { managerAdminCode: 'Expected five digits.' });
          if (manager === current.code) throw new AppError(422, 'VALIDATION_ERROR', 'Quản trị viên không thể tự quản lý chính mình.');
          const [ancestors] = await conn.execute(`WITH RECURSIVE hierarchy(code, parent) AS (
            SELECT MaCanBo, MaCapTren FROM ${tables.admins} WHERE MaCanBo=?
            UNION DISTINCT SELECT q.MaCanBo, q.MaCapTren FROM ${tables.admins} q JOIN hierarchy h ON q.MaCanBo=h.parent WHERE h.parent IS NOT NULL
          ) SELECT 1 FROM hierarchy WHERE code=? LIMIT 1`, [manager, current.code]);
          if (ancestors.length) throw new AppError(409, 'MANAGEMENT_CYCLE', 'Không thể chọn cấp trên vì sẽ tạo chu trình phân cấp quản trị.');
        }
        await conn.execute(`UPDATE ${tables.admins} SET MaCapTren=? WHERE MaCanBo=?`, [manager || null, current.code]);
      }
    }, pool);
    return { ok: true, user: await getByAccount(account) };
  }
  async function setStatus(account, status, actorAccount) {
    if (!['Active', 'Inactive'].includes(status)) throw new AppError(422, 'VALIDATION_ERROR', 'Trạng thái phải là Active hoặc Inactive.');
    await updateUser(account, { status }, actorAccount);
    return { ok: true, status };
  }
  async function updateStudentProfile(account, input = {}) {
    const current = await getByAccount(account);
    if (!current || current.roleKey !== 'student') throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ sinh viên.');
    const safe = { ho: input.ho, ten: input.ten, password: input.password, phones: input.phones };
    return updateUser(account, safe, account);
  }
  async function deleteUser(account, actorAccount) {
    assertDemo();
    const user = await getByAccount(account);
    if (!user) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy người dùng.');
    if (String(user.account).toLocaleLowerCase() === String(actorAccount).toLocaleLowerCase()) throw new AppError(409, 'SELF_DELETE', 'Không thể tự xóa tài khoản đang đăng nhập.');
    account = user.account;
    await transaction(async (conn) => {
      await lockDemoMutex(conn);
      await conn.execute(`DELETE FROM ${tables.phones} WHERE TenTaiKhoan=?`, [account]);
      if (user.roleKey === 'admin') {
        await conn.execute(`DELETE FROM ${tables.subjectAdmins} WHERE MaCanBo=?`, [user.code]);
        await conn.execute(`UPDATE ${tables.admins} SET MaCapTren=NULL WHERE MaCapTren=?`, [user.code]);
        await conn.execute(`DELETE FROM ${tables.lecturerManagers} WHERE MaCanBo=?`, [user.code]);
        await conn.execute(`DELETE FROM ${tables.studentManagers} WHERE MaCanBo=?`, [user.code]);
      } else if (user.roleKey === 'lecturer') {
        await conn.execute(`DELETE FROM ${tables.lecturerManagers} WHERE MaGiangVien=?`, [user.code]);
      } else {
        await conn.execute(`DELETE FROM ${tables.studentManagers} WHERE MSSV=?`, [user.code]);
      }
      const roleTable = tables[user.roleKey === 'admin' ? 'admins' : user.roleKey === 'lecturer' ? 'lecturers' : 'students'];
      await conn.execute(`DELETE FROM ${roleTable} WHERE TenTaiKhoan=?`, [account]);
      await conn.execute(`DELETE FROM ${tables.users} WHERE TenTaiKhoan=?`, [account]);
    }, pool);
    return { ok: true };
  }
  async function toggleStatus(account, actorAccount) {
    const user = await getByAccount(account);
    if (!user) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy người dùng.');
    return setStatus(account, user.status === 'Active' ? 'Inactive' : 'Active', actorAccount);
  }
  return { listUsers, listByRole, getByAccount, createUser, updateUser, setStatus, toggleStatus, updateStudentProfile, deleteUser };
}

module.exports = { createUserDAL };

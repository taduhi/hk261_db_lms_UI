'use strict';

const { TABLES, CO2014_TABLES, ROLES, isCo2014Kind, isConfiguredSchema } = require('../schema-contract');
const { AppError, schemaNotConfigured } = require('../errors');
const { hashPassword } = require('../password');
const { withTransaction } = require('../db');

function createUserDAL(pool, config = {}, transaction = withTransaction) {
  const officialCopy = isCo2014Kind(config);
  const usesTestMutex = config.kind !== 'official';
  const tables = officialCopy ? CO2014_TABLES : TABLES;
  const assertDemo = () => {
    if (!isConfiguredSchema(config)) throw schemaNotConfigured();
  };
  const roleKeyFor = (input) => {
    const role = input?.roleKey || input?.role;
    if (ROLES[role]) return role;
    return Object.keys(ROLES).find((key) => ROLES[key].label === role) || null;
  };
  const isTopAdmin = (user) => Boolean(user && user.roleKey === 'admin' && !user.managerAdminCode);
  const getTopAdmin = async (executor = pool) => {
    const [rows] = await executor.execute(
      `SELECT MaCanBo code, TenTaiKhoan account FROM ${tables.admins} WHERE MaCapTren IS NULL ORDER BY MaCanBo ASC LIMIT 1`
    );
    return rows.length ? { code: String(rows[0].code), account: rows[0].account } : null;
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
    if (!usesTestMutex) return;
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
  async function createUser(input = {}, actorAccount = '') {
    assertDemo();
    const roleKey = roleKeyFor(input);
    validateIdentity({ ...input, roleKey });
    if (!['Active', 'Inactive'].includes(input.status || 'Active')) throw new AppError(422, 'VALIDATION_ERROR', 'Trạng thái phải là Active hoặc Inactive.');
    const phones = input.phones ?? [];
    if (input.managerAdminCode && (typeof input.managerAdminCode !== 'string' || !/^\d{5}$/.test(input.managerAdminCode))) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Mã quản trị viên quản lý phải gồm 5 chữ số.', { managerAdminCode: 'Expected five digits.' });
    }
    const actor = actorAccount ? await publicUser(actorAccount) : null;
    if (roleKey === 'admin' && actor && !isTopAdmin(actor)) {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ quản trị viên cấp cao nhất mới có quyền tạo quản trị viên mới.');
    }
    await transaction(async (conn) => {
      await lockDemoMutex(conn);
      let resolvedManager = input.managerAdminCode ? String(input.managerAdminCode) : null;
      if (roleKey === 'admin') {
        const topAdmin = await getTopAdmin(conn);
        if (topAdmin) {
          if (!resolvedManager) {
            throw new AppError(409, 'TWO_TIER_VIOLATION', 'Hệ thống chỉ có duy nhất một quản trị viên cấp cao nhất. Quản trị viên mới phải trực thuộc quản trị viên cấp cao nhất.');
          }
          if (resolvedManager === String(input.code)) {
            throw new AppError(422, 'VALIDATION_ERROR', 'Quản trị viên không thể tự quản lý chính mình.');
          }
          if (resolvedManager !== topAdmin.code) {
            throw new AppError(409, 'TWO_TIER_VIOLATION', 'Chỉ quản trị viên cấp cao nhất mới quản lý được quản trị viên khác (hệ thống chỉ gồm 2 phân tầng).');
          }
        } else if (resolvedManager && resolvedManager === String(input.code)) {
          throw new AppError(422, 'VALIDATION_ERROR', 'Quản trị viên không thể tự quản lý chính mình.');
        }
      }
      await conn.execute(`INSERT INTO ${tables.users} (TenTaiKhoan,Email,Ho,Ten,MatKhau,TrangThai) VALUES (?,?,?,?,?,?)`, [input.account, input.email.trim(), input.ho.trim(), input.ten.trim(), await hashPassword(input.password), input.status || 'Active']);
      await insertRole(conn, input.account, roleKey, String(input.code), roleKey === 'admin' ? resolvedManager : null);
      const linkAdminCode = resolvedManager || (actor?.roleKey === 'admin' ? actor.code : null);
      if (linkAdminCode && roleKey !== 'admin') {
        if (roleKey === 'lecturer') {
          await conn.execute(`INSERT INTO ${tables.lecturerManagers} (MaCanBo,MaGiangVien) VALUES (?,?)`, [linkAdminCode, input.code]);
        } else {
          await conn.execute(`INSERT INTO ${tables.studentManagers} (MaCanBo,MSSV) VALUES (?,?)`, [linkAdminCode, input.code]);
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
    const isSelf = Boolean(actorAccount && String(actorAccount).toLocaleLowerCase() === current.account.toLocaleLowerCase());
    if (current.roleKey === 'admin') {
      if (actorAccount && !isSelf) {
        const actor = await publicUser(actorAccount);
        if (!actor || !isTopAdmin(actor)) {
          throw new AppError(403, 'FORBIDDEN', 'Chỉ quản trị viên cấp cao nhất mới có quyền chỉnh sửa hoặc khóa/mở khóa quản trị viên khác.');
        }
        if (isTopAdmin(current)) {
          throw new AppError(403, 'FORBIDDEN', 'Không thể chỉnh sửa tài khoản của quản trị viên cấp cao nhất.');
        }
      }
      if (isSelf && input.managerAdminCode !== undefined && String(input.managerAdminCode || '') !== String(current.managerAdminCode || '')) {
        throw new AppError(403, 'FORBIDDEN', 'Không thể tự thay đổi quản trị viên cấp trên của chính mình.');
      }
    }
    const ho = input.ho === undefined ? current.ho : input.ho;
    const ten = input.ten === undefined ? current.ten : input.ten;
    const status = input.status === undefined ? current.status : input.status;
    const password = input.password;
    const phones = input.phones === undefined ? current.phones : input.phones;
    if (isSelf && status === 'Inactive') throw new AppError(409, 'SELF_LOCK', 'Không thể tự khóa tài khoản đang đăng nhập.');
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
        if (isTopAdmin(current)) {
          if (manager) {
            throw new AppError(409, 'TWO_TIER_VIOLATION', 'Không thể gán cấp trên cho quản trị viên cấp cao nhất.');
          }
        } else {
          if (!manager) {
            throw new AppError(409, 'TWO_TIER_VIOLATION', 'Hệ thống chỉ có duy nhất một quản trị viên cấp cao nhất.');
          }
          if (!/^\d{5}$/.test(manager)) throw new AppError(422, 'VALIDATION_ERROR', 'Mã quản trị viên cấp trên phải gồm 5 chữ số.', { managerAdminCode: 'Expected five digits.' });
          if (manager === current.code) throw new AppError(422, 'VALIDATION_ERROR', 'Quản trị viên không thể tự quản lý chính mình.');
          const topAdmin = await getTopAdmin(conn);
          if (topAdmin && manager !== topAdmin.code) {
            throw new AppError(409, 'TWO_TIER_VIOLATION', 'Chỉ quản trị viên cấp cao nhất mới quản lý được quản trị viên khác (hệ thống chỉ gồm 2 phân tầng).');
          }
        }
        if (manager !== String(current.managerAdminCode || '')) {
          await conn.execute(`UPDATE ${tables.admins} SET MaCapTren=? WHERE MaCanBo=?`, [manager || null, current.code]);
        }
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
  async function updateOwnProfile(account, input = {}) {
    const current = await getByAccount(account);
    if (!current || !['student', 'lecturer'].includes(current.roleKey)) {
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ cá nhân.');
    }
    const safe = { ho: input.ho, ten: input.ten, password: input.password, phones: input.phones };
    return updateUser(account, safe, account);
  }
  function collectForumDeleteOrder(targetCodes, allRows) {
    const childrenMap = new Map();
    for (const r of allRows) {
      const parent = r.MaBaiViet_Goc || null;
      if (parent) {
        if (!childrenMap.has(parent)) childrenMap.set(parent, []);
        childrenMap.get(parent).push(r.MaBaiViet);
      }
    }
    const order = [];
    const visited = new Set();
    function dfsPostOrder(node) {
      if (visited.has(node)) return;
      visited.add(node);
      for (const child of childrenMap.get(node) || []) {
        dfsPostOrder(child);
      }
      order.push(node);
    }
    for (const codeVal of targetCodes) {
      dfsPostOrder(codeVal);
    }
    return order;
  }
  async function countQuery(executor, sql, params) {
    const [rows] = await executor.execute(sql, params);
    return Number(rows[0]?.n || 0);
  }
  async function collectLecturerCounts(executor, lecturerCode) {
    const classes = await countQuery(executor, `SELECT COUNT(*) AS n FROM ${tables.classes} WHERE MaGiangVien=?`, [lecturerCode]);
    if (!officialCopy) {
      return { classes, announcements: 0, materials: 0, forums: 0, assignments: 0, posts: 0, total: classes };
    }
    const announcements = await countQuery(executor, 'SELECT COUNT(*) AS n FROM THONG_BAO WHERE MaGiangVien_3=?', [lecturerCode]);
    const materials = await countQuery(executor, 'SELECT COUNT(*) AS n FROM HOC_LIEU WHERE MaGiangVien_4=?', [lecturerCode]);
    const forums = await countQuery(executor, 'SELECT COUNT(*) AS n FROM FORUM WHERE MaGiangVien_5=?', [lecturerCode]);
    const assignments = await countQuery(executor, 'SELECT COUNT(*) AS n FROM BAI_TAP WHERE MaGiangVien_6=?', [lecturerCode]);
    const posts = await countQuery(executor, 'SELECT COUNT(*) AS n FROM BAI_VIET WHERE MaGiangVien_7=?', [lecturerCode]);
    return {
      classes, announcements, materials, forums, assignments, posts,
      total: classes + announcements + materials + forums + assignments + posts,
    };
  }
  async function getDeleteInfo(account, actorAccount = '') {
    assertDemo();
    const user = await getByAccount(account);
    if (!user) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy người dùng.');
    if (user.roleKey === 'admin') {
      if (actorAccount && String(user.account).toLocaleLowerCase() === String(actorAccount).toLocaleLowerCase()) {
        throw new AppError(409, 'SELF_DELETE', 'Không thể tự xóa tài khoản đang đăng nhập.');
      }
      if (isTopAdmin(user)) {
        throw new AppError(403, 'FORBIDDEN', 'Không thể xóa quản trị viên cấp cao nhất của hệ thống.');
      }
      if (actorAccount) {
        const actor = await publicUser(actorAccount);
        if (!actor || !isTopAdmin(actor)) {
          throw new AppError(403, 'FORBIDDEN', 'Chỉ quản trị viên cấp cao nhất mới có quyền xóa quản trị viên khác.');
        }
      }
    }
    if (user.roleKey === 'lecturer') {
      const counts = await collectLecturerCounts(pool, user.code);
      const [candRows] = await pool.execute(
        `SELECT g.MaGiangVien code, u.TenTaiKhoan account, CONCAT_WS(' ', u.Ho, u.Ten) name, u.Email email
         FROM ${tables.lecturers} g
         JOIN ${tables.users} u ON u.TenTaiKhoan = g.TenTaiKhoan
         WHERE g.MaGiangVien <> ? AND u.TrangThai = 'Active'
         ORDER BY g.MaGiangVien ASC`,
        [user.code]
      );
      return {
        user,
        requiresReplacement: counts.total > 0,
        counts,
        replacementCandidates: candRows.map((r) => ({
          code: String(r.code),
          account: r.account,
          name: r.name,
          email: r.email,
        })),
      };
    }
    if (user.roleKey === 'student') {
      const classes = await countQuery(pool, `SELECT COUNT(*) AS n FROM ${tables.enrollments} WHERE MSSV=?`, [user.code]);
      let submissions = 0;
      let quizAttempts = 0;
      let posts = 0;
      if (officialCopy) {
        [submissions, quizAttempts, posts] = await Promise.all([
          countQuery(pool, 'SELECT COUNT(*) AS n FROM NOP_BAI WHERE MSSV_5=?', [user.code]),
          countQuery(pool, 'SELECT COUNT(*) AS n FROM LAM_QUIZ WHERE MSSV_4=?', [user.code]),
          countQuery(pool, 'SELECT COUNT(*) AS n FROM BAI_VIET WHERE MSSV_3=?', [user.code]),
        ]);
      }
      return {
        user,
        requiresReplacement: false,
        counts: { classes, submissions, quizAttempts, posts, total: classes + submissions + quizAttempts + posts },
      };
    }
    const [soleRows] = await pool.execute(
      `SELECT s1.MaMon
       FROM ${tables.subjectAdmins} s1
       WHERE s1.MaCanBo=?
         AND NOT EXISTS (
           SELECT 1 FROM ${tables.subjectAdmins} s2
           WHERE s2.MaMon=s1.MaMon AND s2.MaCanBo<>s1.MaCanBo
         )`,
      [user.code]
    );
    const subordinates = await countQuery(pool, `SELECT COUNT(*) AS n FROM ${tables.admins} WHERE MaCapTren=?`, [user.code]);
    return {
      user,
      requiresReplacement: false,
      counts: {
        soleSubjects: soleRows.length,
        soleSubjectCodes: soleRows.map((r) => r.MaMon),
        subordinates,
        total: soleRows.length + subordinates,
      },
    };
  }
  async function deleteUser(account, actorAccount, options = {}) {
    assertDemo();
    const user = await getByAccount(account);
    if (!user) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy người dùng.');
    if (String(user.account).toLocaleLowerCase() === String(actorAccount).toLocaleLowerCase()) throw new AppError(409, 'SELF_DELETE', 'Không thể tự xóa tài khoản đang đăng nhập.');
    if (user.roleKey === 'admin') {
      if (isTopAdmin(user)) {
        throw new AppError(403, 'FORBIDDEN', 'Không thể xóa quản trị viên cấp cao nhất của hệ thống.');
      }
      if (actorAccount) {
        const actor = await publicUser(actorAccount);
        if (!actor || !isTopAdmin(actor)) {
          throw new AppError(403, 'FORBIDDEN', 'Chỉ quản trị viên cấp cao nhất mới có quyền xóa quản trị viên khác.');
        }
      }
    }
    account = user.account;
    let replacedBy = null;
    await transaction(async (conn) => {
      await lockDemoMutex(conn);
      if (user.roleKey === 'admin') {
        const [actorRows] = await conn.execute(`SELECT MaCanBo FROM ${tables.admins} WHERE TenTaiKhoan=? LIMIT 1`, [actorAccount]);
        const actorAdminCode = actorRows[0]?.MaCanBo ? String(actorRows[0].MaCanBo) : null;
        const [soleSubjects] = await conn.execute(
          `SELECT s1.MaMon
           FROM ${tables.subjectAdmins} s1
           WHERE s1.MaCanBo=?
             AND NOT EXISTS (
               SELECT 1 FROM ${tables.subjectAdmins} s2
               WHERE s2.MaMon=s1.MaMon AND s2.MaCanBo<>s1.MaCanBo
             )`,
          [user.code]
        );
        if (soleSubjects.length) {
          if (!actorAdminCode || actorAdminCode === user.code) {
            throw new AppError(409, 'LAST_ADMIN', 'Không tìm thấy quản trị viên thay thế để tiếp quản các môn học do tài khoản này quản lý duy nhất.');
          }
          for (const row of soleSubjects) {
            await conn.execute(
              `INSERT INTO ${tables.subjectAdmins} (MaCanBo, MaMon) VALUES (?, ?)`,
              [actorAdminCode, row.MaMon]
            );
          }
        }
        await conn.execute(`DELETE FROM ${tables.subjectAdmins} WHERE MaCanBo=?`, [user.code]);
        await conn.execute(`UPDATE ${tables.admins} SET MaCapTren=? WHERE MaCapTren=?`, [user.managerAdminCode || actorAdminCode || null, user.code]);
        await conn.execute(`DELETE FROM ${tables.lecturerManagers} WHERE MaCanBo=?`, [user.code]);
        await conn.execute(`DELETE FROM ${tables.studentManagers} WHERE MaCanBo=?`, [user.code]);
      } else if (user.roleKey === 'lecturer') {
        const counts = await collectLecturerCounts(conn, user.code);
        if (counts.total > 0) {
          const replacementCode = String(options?.replacementLecturerCode || '').trim();
          if (!replacementCode) {
            throw new AppError(
              422,
              'REPLACEMENT_REQUIRED',
              'Giảng viên này đang có lớp học phần hoặc dữ liệu giảng dạy liên kết. Vui lòng chọn một giảng viên thay thế trước khi xóa.'
            );
          }
          if (replacementCode === user.code) {
            throw new AppError(422, 'VALIDATION_ERROR', 'Giảng viên thay thế phải khác giảng viên đang cần xóa.');
          }
          const [repRows] = await conn.execute(
            `SELECT g.MaGiangVien code, u.TrangThai status
             FROM ${tables.lecturers} g
             JOIN ${tables.users} u ON u.TenTaiKhoan = g.TenTaiKhoan
             WHERE g.MaGiangVien=? LIMIT 1`,
            [replacementCode]
          );
          if (!repRows.length) {
            throw new AppError(400, 'INVALID_REFERENCE', `Không tìm thấy giảng viên thay thế mã "${replacementCode}".`);
          }
          if (repRows[0].status !== 'Active') {
            throw new AppError(422, 'VALIDATION_ERROR', 'Giảng viên thay thế phải đang ở trạng thái hoạt động (Active).');
          }
          await conn.execute(`UPDATE ${tables.classes} SET MaGiangVien=? WHERE MaGiangVien=?`, [replacementCode, user.code]);
          if (officialCopy) {
            await conn.execute('UPDATE THONG_BAO SET MaGiangVien_3=? WHERE MaGiangVien_3=?', [replacementCode, user.code]);
            await conn.execute('UPDATE HOC_LIEU SET MaGiangVien_4=? WHERE MaGiangVien_4=?', [replacementCode, user.code]);
            await conn.execute('UPDATE FORUM SET MaGiangVien_5=? WHERE MaGiangVien_5=?', [replacementCode, user.code]);
            await conn.execute('UPDATE BAI_TAP SET MaGiangVien_6=? WHERE MaGiangVien_6=?', [replacementCode, user.code]);
            await conn.execute('UPDATE BAI_VIET SET MaGiangVien_7=? WHERE MaGiangVien_7=?', [replacementCode, user.code]);
          }
          replacedBy = replacementCode;
        }
        await conn.execute(`DELETE FROM ${tables.lecturerManagers} WHERE MaGiangVien=?`, [user.code]);
      } else {
        if (officialCopy) {
          await conn.execute('DELETE FROM NOI_DUNG_BAI_NOP WHERE MSSV_6=?', [user.code]);
          await conn.execute('DELETE FROM NOP_BAI WHERE MSSV_5=?', [user.code]);
          await conn.execute('DELETE FROM LAM_QUIZ WHERE MSSV_4=?', [user.code]);
          const [postForums] = await conn.execute(
            `SELECT DISTINCT MaMon_11, HocKy, TenLop, MaForum
             FROM BAI_VIET
             WHERE MSSV_3=?`,
            [user.code]
          );
          for (const pf of postForums) {
            const [allPosts] = await conn.execute(
              `SELECT MaBaiViet, MaBaiViet_Goc, MSSV_3
               FROM BAI_VIET
               WHERE MaMon_11=? AND HocKy=? AND TenLop=? AND MaForum=?
               FOR UPDATE`,
              [pf.MaMon_11, pf.HocKy, pf.TenLop, pf.MaForum]
            );
            const studentPostCodes = allPosts
              .filter((r) => String(r.MSSV_3 || '') === user.code)
              .map((r) => r.MaBaiViet);
            const deleteOrder = collectForumDeleteOrder(studentPostCodes, allPosts);
            for (const postCode of deleteOrder) {
              await conn.execute(
                `DELETE FROM BAI_VIET
                 WHERE MaMon_11=? AND HocKy=? AND TenLop=? AND MaForum=? AND MaBaiViet=?`,
                [pf.MaMon_11, pf.HocKy, pf.TenLop, pf.MaForum, postCode]
              );
            }
          }
          await conn.execute('DELETE FROM THAM_GIA WHERE MSSV_2=?', [user.code]);
        } else {
          const [enrolledClasses] = await conn.execute(
            `SELECT MaMon, HocKy, TenLop FROM ${tables.enrollments} WHERE MSSV=?`,
            [user.code]
          );
          await conn.execute(`DELETE FROM ${tables.enrollments} WHERE MSSV=?`, [user.code]);
          for (const cls of enrolledClasses) {
            const cnt = await countQuery(
              conn,
              `SELECT COUNT(*) AS n FROM ${tables.enrollments} WHERE MaMon=? AND HocKy=? AND TenLop=?`,
              [cls.MaMon, cls.HocKy, cls.TenLop]
            );
            await conn.execute(
              `UPDATE ${tables.classes} SET SiSo=? WHERE MaMon=? AND HocKy=? AND TenLop=?`,
              [cnt, cls.MaMon, cls.HocKy, cls.TenLop]
            );
          }
        }
        await conn.execute(`DELETE FROM ${tables.studentManagers} WHERE MSSV=?`, [user.code]);
      }
      await conn.execute(`DELETE FROM ${tables.phones} WHERE TenTaiKhoan=?`, [account]);
      const roleTable = tables[user.roleKey === 'admin' ? 'admins' : user.roleKey === 'lecturer' ? 'lecturers' : 'students'];
      await conn.execute(`DELETE FROM ${roleTable} WHERE TenTaiKhoan=?`, [account]);
      await conn.execute(`DELETE FROM ${tables.users} WHERE TenTaiKhoan=?`, [account]);
    }, pool);
    return { ok: true, ...(replacedBy ? { replacedBy } : {}) };
  }
  async function toggleStatus(account, actorAccount) {
    const user = await getByAccount(account);
    if (!user) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy người dùng.');
    return setStatus(account, user.status === 'Active' ? 'Inactive' : 'Active', actorAccount);
  }
  return {
    listUsers, listByRole, getByAccount, createUser, updateUser, setStatus, toggleStatus,
    updateStudentProfile, updateOwnProfile, getDeleteInfo, deleteUser,
  };
}

module.exports = { createUserDAL };

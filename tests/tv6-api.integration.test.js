'use strict';

const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const path = require('node:path');

const enabled = process.env.TV6_TEST_DB === '1'
  && process.env.DB_NAME === 'lms_tv6_demo'
  && process.env.DEMO_SCHEMA_ACK === 'I_UNDERSTAND';

describe('TV6 demo API CRUD, authorization, and session behavior', { skip: !enabled }, () => {
  let pool;
  let server;
  let base;

  before(async () => {
    pool = mysql.createPool({
      host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER, password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME, charset: 'utf8mb4', connectionLimit: 6,
      allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
    });
    const { createApp } = require('../server/app');
    const app = createApp({
      pool,
      config: {
        env: 'test', db: { database: process.env.DB_NAME }, demoSchemaAck: process.env.DEMO_SCHEMA_ACK,
        sessionSecret: 'tv6-test-only-session-secret-0123456789', sessionMaxAgeMs: 60_000,
      },
      rootDir: path.resolve(__dirname, '..'),
    });
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (pool) await pool.end();
  });

  function makeClient() {
    let cookie = '';
    let csrfToken = '';
    async function request(url, options = {}) {
      const headers = { ...(cookie ? { Cookie: cookie } : {}), ...(options.headers || {}) };
      if (options.method && options.method !== 'GET' && csrfToken && !headers['X-CSRF-Token']) headers['X-CSRF-Token'] = csrfToken;
      const response = await fetch(`${base}${url}`, {
        ...options, headers,
        ...(options.body === undefined ? {} : { body: JSON.stringify(options.body), headers: { ...headers, 'Content-Type': 'application/json' } }),
      });
      const setCookies = response.headers.getSetCookie?.() || [];
      const sessionCookie = setCookies.find((value) => value.startsWith('lms.sid='));
      if (sessionCookie) cookie = sessionCookie.split(';', 1)[0];
      const body = await response.json();
      if (body.data?.csrfToken) csrfToken = body.data.csrfToken;
      return { response, body };
    }
    async function login(identifier, password = 'Demo@12345') {
      const session = await request('/api/auth/session');
      assert.equal(session.response.status, 200);
      const result = await request('/api/auth/login', { method: 'POST', body: { identifier, password } });
      assert.equal(result.response.status, 200, JSON.stringify(result.body));
      return result.body.data.user;
    }
    return { request, login };
  }

  test('CRUD works for all three roles; profile payload cannot change identity or status; sessions revoke on deactivation', async () => {
    const admin = makeClient();
    const adminUser = await admin.login('demo.admin01');
    assert.equal(adminUser.roleKey, 'admin');
    assert.equal(Object.hasOwn(adminUser, 'passwordHash'), false);
    assert.equal((await makeClient().login('admin01@example.test')).account, 'demo.admin01');
    assert.equal((await makeClient().login('00001')).account, 'demo.admin01');

    // A case variation of the actor's own account must not bypass self-delete or self-lock.
    const selfDelete = await admin.request('/api/users/DEMO.ADMIN01', { method: 'DELETE' });
    assert.equal(selfDelete.response.status, 409);
    const selfLock = await admin.request('/api/users/DEMO.ADMIN01/status', { method: 'PATCH', body: { status: 'Inactive' } });
    assert.equal(selfLock.response.status, 409);

    const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    const codes = {
      admin: String(10000 + (Number(stamp.slice(-5)) % 89999)),
      lecturer: String(180000 + (Number(stamp.slice(-5)) % 89999)),
      student: String(230000 + (Number(stamp.slice(-5)) % 89999)),
    };
    const accounts = {
      admin: `tv6.admin.${stamp}`,
      lecturer: `tv6.teacher.${stamp}`,
      student: `tv6.student.${stamp}`,
    };
    const roleInputs = [
      { roleKey: 'admin', account: accounts.admin, code: codes.admin },
      { roleKey: 'lecturer', account: accounts.lecturer, code: codes.lecturer },
      { roleKey: 'student', account: accounts.student, code: codes.student },
    ];
    for (const item of roleInputs) {
      const result = await admin.request('/api/users', {
        method: 'POST',
        body: {
          ...item, email: `${item.account}@example.test`, ho: 'API', ten: 'Created',
          password: 'Demo@12345', status: 'Active', phones: ['0900000000'], managerAdminCode: '00001',
        },
      });
      assert.equal(result.response.status, 201, JSON.stringify(result.body));
      assert.equal(result.body.data.user.roleKey, item.roleKey);
      assert.deepEqual(result.body.data.user.phones, ['+84900000000']);
      assert.equal(Object.hasOwn(result.body.data.user, 'passwordHash'), false);
    }

    const updated = await admin.request(`/api/users/${accounts.lecturer}`, {
      method: 'PATCH', body: { ho: 'Updated', ten: 'Lecturer', status: 'Active', phones: ['0912345678'] },
    });
    assert.equal(updated.response.status, 200, JSON.stringify(updated.body));
    assert.equal(updated.body.data.user.ho, 'Updated');
    assert.deepEqual(updated.body.data.user.phones, ['+84912345678']);
    const status = await admin.request(`/api/users/${accounts.lecturer}/status`, { method: 'PATCH', body: { status: 'Inactive' } });
    assert.equal(status.response.status, 200);
    assert.equal(status.body.data.status, 'Inactive');
    const reactivated = await admin.request(`/api/users/${accounts.lecturer}/status`, { method: 'PATCH', body: { status: 'Active' } });
    assert.equal(reactivated.response.status, 200);

    const teacher = makeClient();
    const teacherUser = await teacher.login('demo.teacher');
    assert.equal(teacherUser.roleKey, 'lecturer');
    const teacherDenied = await teacher.request('/api/users', { method: 'POST', body: { account: 'should-not-exist' } });
    assert.equal(teacherDenied.response.status, 403);
    const invalidSubject = await admin.request('/api/subjects', {
      method: 'POST', body: { code: 'BAD', name: 'Invalid', departmentCode: { code: 'DEMO-KHOA' }, admins: ['00001'] },
    });
    assert.equal(invalidSubject.response.status, 422);
    const teacherClasses = await teacher.request('/api/my-classes');
    assert.equal(teacherClasses.response.status, 200);
    assert.ok(teacherClasses.body.data.some((row) => row.subject === 'TV6-SUBJ-1'));

    const student = makeClient();
    await student.login(accounts.student);
    const me = await student.request('/api/me');
    assert.equal(me.response.status, 200);
    const profile = await student.request('/api/me', {
      method: 'PATCH', body: {
        ho: 'Profile', ten: 'Changed', phones: ['0922222222'], status: 'Inactive',
        roleKey: 'admin', account: accounts.admin, code: '00001', email: 'attacker@example.test', managerAdminCode: '00002',
      },
    });
    assert.equal(profile.response.status, 200, JSON.stringify(profile.body));
    assert.equal(profile.body.data.user.roleKey, 'student');
    assert.equal(profile.body.data.user.account, accounts.student);
    assert.equal(profile.body.data.user.status, 'Active');
    assert.equal(profile.body.data.user.email, `${accounts.student}@example.test`);
    const deniedProfile = await admin.request('/api/me', { method: 'PATCH', body: { ho: 'Nope', ten: 'Nope' } });
    assert.equal(deniedProfile.response.status, 403);

    // Replace one of two administrators without ever removing the last relationship.
    const newSubjectCode = `HTTP-${stamp}`.slice(0, 32);
    const createdSubject = await admin.request('/api/subjects', {
      method: 'POST', body: { code: newSubjectCode, name: 'API manager diff', departmentCode: 'DEMO-KHOA', admins: ['00001', '00002'] },
    });
    assert.equal(createdSubject.response.status, 201, JSON.stringify(createdSubject.body));
    const replaced = await admin.request(`/api/subjects/${newSubjectCode}`, {
      method: 'PATCH', body: { name: 'API manager diff updated', departmentCode: 'DEMO-KHOA', admins: ['00001', '00003'] },
    });
    assert.equal(replaced.response.status, 200, JSON.stringify(replaced.body));
    assert.deepEqual(replaced.body.data.subject.admins, ['00001', '00003']);
    const deletedSubject = await admin.request(`/api/subjects/${newSubjectCode}`, { method: 'DELETE' });
    assert.equal(deletedSubject.response.status, 200);

    const revoked = makeClient();
    await revoked.login(accounts.student);
    await pool.execute('UPDATE NGUOI_DUNG SET TrangThai=\'Inactive\' WHERE TenTaiKhoan=?', [accounts.student]);
    const revokedRequest = await revoked.request('/api/me');
    assert.equal(revokedRequest.response.status, 401);
    await pool.execute('UPDATE NGUOI_DUNG SET TrangThai=\'Active\' WHERE TenTaiKhoan=?', [accounts.student]);

    const enrolledStudent = makeClient();
    await enrolledStudent.login('demo.student');
    const classes = await enrolledStudent.request('/api/my-classes');
    assert.equal(classes.response.status, 200);
    assert.ok(classes.body.data.some((row) => row.subject === 'TV6-SUBJ-1'));
    const classAccess = await enrolledStudent.request('/api/classes/access?subject=TV6-SUBJ-1&term=HK_DEMO&name=01');
    assert.equal(classAccess.response.status, 200);
    assert.deepEqual(classAccess.body.data, { allowed: true });
    const outsideClass = await enrolledStudent.request('/api/classes/access?subject=TV6-SUBJ-1&term=HK_DEMO&name=missing');
    assert.equal(outsideClass.body.data.allowed, false);

    for (const account of Object.values(accounts)) {
      const deleted = await admin.request(`/api/users/${account}`, { method: 'DELETE' });
      assert.equal(deleted.response.status, 200, JSON.stringify(deleted.body));
    }
  });
});

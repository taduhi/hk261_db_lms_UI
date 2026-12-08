'use strict';

const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const path = require('node:path');

const dbName = process.env.DB_NAME || '';
const enabled = process.env.TV6_TEST_DB === '1'
  && dbName === 'lms_tv6_demo'
  && process.env.DEMO_SCHEMA_ACK === 'I_UNDERSTAND';
let pool;
let suffix = `${process.pid}_${Date.now().toString(36)}`;

describe('TV6 MySQL demo fixture', { skip: !enabled }, () => {
  before(async () => {
    pool = mysql.createPool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD || '',
      database: dbName,
      charset: 'utf8mb4',
      connectionLimit: 6,
      dateStrings: true,
      allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
    });
    const [[identity]] = await pool.query('SELECT DATABASE() AS databaseName');
    assert.equal(identity.databaseName, dbName);
    const [[marker]] = await pool.query('SELECT COUNT(*) AS count FROM TV6_TEST_MUTEX WHERE Id = 1');
    assert.equal(Number(marker.count), 1, 'demo fixture mutex must exist before writes');
    const [[demo]] = await pool.query(
      `SELECT COUNT(*) AS count FROM TV6_DEMO_METADATA
        WHERE DemoKey = 'TV6_DEMO_SCHEMA' AND SchemaVersion = '1'`,
    );
    assert.equal(Number(demo.count), 1, 'synthetic demo schema marker must match');
    const [triggers] = await pool.query(
      `SELECT TRIGGER_NAME FROM information_schema.TRIGGERS
        WHERE TRIGGER_SCHEMA = DATABASE()
          AND TRIGGER_NAME IN ('trg_quan_ly_qtv_no_cycle_bi', 'trg_quan_ly_qtv_no_cycle_bu',
                               'trg_quan_ly_mon_last_admin_bd', 'trg_quan_ly_mon_last_admin_bu')`,
    );
    assert.equal(triggers.length, 4, 'all four TV6 demo triggers must be installed');
  });

  after(async () => { if (pool) await pool.end(); });

  function isSignal(error) {
    return error?.errno === 1644 && error?.sqlState === '45000';
  }

  async function assertMirrorsMatch() {
    {
      const [[counts]] = await pool.query(`SELECT
        (SELECT COUNT(*) FROM QUAN_TRI_VIEN) AS original,
        (SELECT COUNT(*) FROM TV6_QTV_HIERARCHY_MIRROR) AS copy,
        (SELECT COUNT(*) FROM QUAN_TRI_VIEN b LEFT JOIN TV6_QTV_HIERARCHY_MIRROR m
          ON b.MaCanBo=m.MaCanBo AND b.MaCapTren<=>m.MaCapTren
          WHERE m.MaCanBo IS NULL) AS missing`);
      assert.equal(Number(counts.original), Number(counts.copy), 'TV6_QTV_HIERARCHY_MIRROR count');
      assert.equal(Number(counts.missing), 0, 'TV6_QTV_HIERARCHY_MIRROR rows');
    }
    {
      const [[counts]] = await pool.query(`SELECT
        (SELECT COUNT(*) FROM QUAN_LY_MON) AS original,
        (SELECT COUNT(*) FROM TV6_SUBJECT_ADMIN_MIRROR) AS copy,
        (SELECT COUNT(*) FROM QUAN_LY_MON b LEFT JOIN TV6_SUBJECT_ADMIN_MIRROR m
          ON b.MaCanBo=m.MaCanBo AND b.MaMon=m.MaMon
          WHERE m.MaCanBo IS NULL) AS missing`);
      assert.equal(Number(counts.original), Number(counts.copy), 'TV6_SUBJECT_ADMIN_MIRROR count');
      assert.equal(Number(counts.missing), 0, 'TV6_SUBJECT_ADMIN_MIRROR rows');
    }
  }

  async function makeSubject() {
    const code = `TV6-${suffix}`.slice(0, 32);
    suffix = `${process.pid}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    await pool.execute('INSERT INTO MON_HOC (MaMon, TenMon, MaKhoa) VALUES (?, ?, ?)', [code, 'Môn kiểm thử TV6', 'DEMO-KHOA']);
    return code;
  }

  test('QTV UPDATE rejects self-links and multi-hop cycles in 1:N hierarchy', async () => {
    await assert.rejects(
      pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00001', '00001']),
      (error) => isSignal(error) && /tự quản lý/.test(error.sqlMessage),
    );
    await pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00001', '00002']);
    await pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00002', '00003']);
    await assert.rejects(
      pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00003', '00001']),
      (error) => isSignal(error) && /chu trình/.test(error.sqlMessage),
    );
    await pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = NULL WHERE MaCanBo IN (?, ?)', ['00002', '00003']);
  });

  test('QTV UPDATE rejects a cycle when re-parenting a node', async () => {
    await pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00001', '00002']);
    await pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00002', '00003']);
    await pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00004', '00001']);
    await assert.rejects(
      pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00003', '00001']),
      (error) => isSignal(error) && /chu trình/.test(error.sqlMessage),
    );
    await pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = NULL WHERE MaCanBo IN (?, ?, ?)', ['00001', '00002', '00003']);
  });

  test('concurrent QTV hierarchy updates cannot both close a cycle', async () => {
    const [first, second] = await Promise.allSettled([
      pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00003', '00004']),
      pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00004', '00003']),
    ]);
    assert.equal([first, second].filter((result) => result.status === 'fulfilled').length, 1);
    const rejected = [first, second].find((result) => result.status === 'rejected');
    assert.ok(isSignal(rejected.reason), `expected SQLSTATE 45000, got ${rejected.reason?.code}`);
    await pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = NULL WHERE MaCanBo IN (?, ?)', ['00003', '00004']);
  });

  test('QTV cycle check remains current after a repeatable-read snapshot predates another commit', async () => {
    const snapshotConn = await pool.getConnection();
    try {
      await snapshotConn.beginTransaction();
      await snapshotConn.query('SELECT MaCanBo, MaCapTren FROM QUAN_TRI_VIEN');
      await pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00001', '00002']);
      let result;
      try {
        await snapshotConn.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00002', '00001']);
        result = 'updated';
      } catch (error) { result = error; }
      assert.ok(isSignal(result), 'opposing parent link must be rejected even when caller opened an older RR snapshot');
    } finally {
      await snapshotConn.rollback();
      snapshotConn.release();
      await pool.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = NULL WHERE MaCanBo IN (?, ?)', ['00001', '00002']);
    }
  });

  test('last-admin DELETE and UPDATE are rejected, while a subject delete cascades safely', async () => {
    const code = await makeSubject();
    await pool.execute('INSERT INTO QUAN_LY_MON (MaCanBo, MaMon) VALUES (?, ?)', ['00001', code]);
    await assert.rejects(
      pool.execute('DELETE FROM QUAN_LY_MON WHERE MaCanBo = ? AND MaMon = ?', ['00001', code]),
      (error) => isSignal(error) && /ít nhất một/.test(error.sqlMessage),
    );
    await pool.execute('UPDATE QUAN_LY_MON SET MaCanBo = ? WHERE MaCanBo = ? AND MaMon = ?', ['00002', '00001', code]);
    const targetCode = await makeSubject();
    await pool.execute('INSERT INTO QUAN_LY_MON (MaCanBo, MaMon) VALUES (?, ?)', ['00003', targetCode]);
    await assert.rejects(
      pool.execute('UPDATE QUAN_LY_MON SET MaMon = ? WHERE MaCanBo = ? AND MaMon = ?', [targetCode, '00002', code]),
      (error) => isSignal(error) && /ít nhất một/.test(error.sqlMessage),
    );
    await pool.execute('DELETE FROM MON_HOC WHERE MaMon IN (?, ?)', [code, targetCode]);
    const [[links]] = await pool.execute('SELECT COUNT(*) AS count FROM QUAN_LY_MON WHERE MaMon = ?', [code]);
    assert.equal(Number(links.count), 0);
  });

  test('last-admin delete check remains current after a repeatable-read snapshot predates another commit', async () => {
    const code = await makeSubject();
    await pool.execute('INSERT INTO QUAN_LY_MON (MaCanBo, MaMon) VALUES (?, ?), (?, ?)', ['00001', code, '00002', code]);
    const snapshotConn = await pool.getConnection();
    try {
      await snapshotConn.beginTransaction();
      await snapshotConn.query('SELECT MaCanBo FROM QUAN_LY_MON WHERE MaMon = ?', [code]);
      await pool.execute('DELETE FROM QUAN_LY_MON WHERE MaCanBo = ? AND MaMon = ?', ['00001', code]);
      let result;
      try {
        await snapshotConn.execute('DELETE FROM QUAN_LY_MON WHERE MaCanBo = ? AND MaMon = ?', ['00002', code]);
        result = 'deleted';
      } catch (error) { result = error; }
      assert.ok(isSignal(result), 'last manager must be retained despite the stale caller snapshot');
    } finally {
      await snapshotConn.rollback();
      snapshotConn.release();
      await pool.execute('DELETE FROM MON_HOC WHERE MaMon = ?', [code]);
    }
  });

  test('mirrors track multirow changes, rollbacks, and parent cascades', async () => {
    const code = await makeSubject();
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00001', '00003']);
      await connection.execute('UPDATE QUAN_TRI_VIEN SET MaCapTren = ? WHERE MaCanBo = ?', ['00002', '00004']);
      await connection.execute('INSERT INTO QUAN_LY_MON (MaCanBo, MaMon) VALUES (?, ?), (?, ?)',
        ['00001', code, '00002', code]);
      const [[inside]] = await connection.query('SELECT COUNT(*) AS n FROM TV6_SUBJECT_ADMIN_MIRROR WHERE MaMon=?', [code]);
      assert.equal(Number(inside.n), 2);
      await connection.rollback();
      await assertMirrorsMatch();

      await pool.execute('INSERT INTO QUAN_LY_MON (MaCanBo, MaMon) VALUES (?, ?), (?, ?)',
        ['00001', code, '00002', code]);
      await assert.rejects(
        pool.execute('DELETE FROM QUAN_LY_MON WHERE MaMon=?', [code]),
        isSignal,
      );
      await assertMirrorsMatch();
      await pool.execute('DELETE FROM MON_HOC WHERE MaMon=?', [code]);
      await assertMirrorsMatch();
      const [[gone]] = await pool.query('SELECT COUNT(*) AS n FROM TV6_SUBJECT_ADMIN_MIRROR WHERE MaMon=?', [code]);
      assert.equal(Number(gone.n), 0);
      await assert.rejects(
        pool.execute('DELETE FROM NGUOI_DUNG WHERE TenTaiKhoan=?', ['demo.admin01']),
        (error) => error?.errno === 1451,
      );
      await assert.rejects(
        pool.execute('DELETE FROM MON_HOC WHERE MaMon=?', ['TV6-SUBJ-1']),
        (error) => error?.errno === 1451,
      );
      await assertMirrorsMatch();
    } finally {
      await connection.rollback();
      connection.release();
    }
  });

  test('HTTP login, role guards, CSRF, and safe subject deletion work against the demo DB', async (context) => {
    const { createApp } = require('../server/app');
    const app = createApp({
      pool,
      config: {
        env: 'test',
        db: { database: dbName },
        demoSchemaAck: 'I_UNDERSTAND',
        sessionSecret: 'tv6-test-only-session-secret-0123456789',
        sessionMaxAgeMs: 60_000,
      },
      rootDir: path.resolve(__dirname, '..'),
    });
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    context.after(() => new Promise((resolve) => server.close(resolve)));
    const base = `http://127.0.0.1:${server.address().port}`;
    let cookie = '';
    async function call(url, options = {}) {
      const response = await fetch(`${base}${url}`, {
        ...options,
        headers: { ...(cookie ? { Cookie: cookie } : {}), ...(options.headers || {}) },
      });
      const setCookies = response.headers.getSetCookie?.() || [];
      const nextCookie = setCookies.find((value) => value.startsWith('lms.sid='));
      if (nextCookie) cookie = nextCookie.split(';', 1)[0];
      return { response, body: await response.json() };
    }

    const blocked = await call('/api/users');
    assert.equal(blocked.response.status, 401);
    const session = await call('/api/auth/session');
    assert.equal(session.response.status, 200);
    assert.equal(session.body.data.user, null);
    const csrfToken = session.body.data.csrfToken;
    const noCsrf = await call('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(noCsrf.response.status, 403);
    const unicodeCsrf = await call('/api/auth/logout', { method: 'POST', headers: { 'X-CSRF-Token': '\u00e9'.repeat(64) } });
    assert.equal(unicodeCsrf.response.status, 403);
    const malformedLogin = await call('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ identifier: { account: 'demo.admin01' }, password: ['Demo@12345'] }),
    });
    assert.equal(malformedLogin.response.status, 422);
    for (const [identifier, password] of [['demo.admin01', 'wrong-password'], ['demo.inactive', 'Demo@12345']]) {
      const denied = await call('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
        body: JSON.stringify({ identifier, password }),
      });
      assert.equal(denied.response.status, 401);
    }
    const login = await call('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ identifier: 'demo.admin01', password: 'Demo@12345' }),
    });
    assert.equal(login.response.status, 200, JSON.stringify(login.body));
    assert.equal(login.body.data.user.roleKey, 'admin');
    assert.equal(Object.hasOwn(login.body.data.user, 'passwordHash'), false);

    const users = await call('/api/users');
    assert.equal(users.response.status, 200);
    assert.ok(users.body.data.some((user) => user.account === 'demo.student'));
    const authState = await call('/api/auth/session');
    assert.equal(authState.body.data.user.account, 'demo.admin01');
    const writeToken = authState.body.data.csrfToken;
    const code = `HTTP-${Date.now().toString(36)}`.slice(0, 32);
    const created = await call('/api/subjects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': writeToken },
      body: JSON.stringify({ code, name: 'Subject API test', departmentCode: 'DEMO-KHOA', admins: ['00001'] }),
    });
    assert.equal(created.response.status, 201, JSON.stringify(created.body));
    const deleted = await call(`/api/subjects/${encodeURIComponent(code)}`, {
      method: 'DELETE', headers: { 'X-CSRF-Token': writeToken },
    });
    assert.equal(deleted.response.status, 200, JSON.stringify(deleted.body));
    const [[remaining]] = await pool.execute('SELECT COUNT(*) AS count FROM QUAN_LY_MON WHERE MaMon=?', [code]);
    assert.equal(Number(remaining.count), 0);
    const logout = await call('/api/auth/logout', { method: 'POST', headers: { 'X-CSRF-Token': writeToken } });
    assert.equal(logout.response.status, 200);
    const afterLogout = await call('/api/users');
    assert.equal(afterLogout.response.status, 401);
  });
});

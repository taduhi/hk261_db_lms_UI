'use strict';

const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const path = require('node:path');

const name = process.env.TV6_CO2014_TEST_DB || '';
const enabled = /^tv6_co2014_test_\d+_\d+$/.test(name) && process.env.DEMO_SCHEMA_ACK === 'I_UNDERSTAND';

describe('TV6 against isolated CO2014 SQL copy', { skip: !enabled }, () => {
  let pool;
  let server;
  let base;

  before(async () => {
    pool = mysql.createPool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: name, charset: 'utf8mb4', connectionLimit: 6,
      allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1' });
    const [[marker]] = await pool.query("SELECT COUNT(*) AS n FROM TV6_DEMO_METADATA WHERE DemoKey='TV6_CO2014_TEST_COPY' AND SchemaVersion='1'");
    assert.equal(Number(marker.n), 1);
    const { createApp } = require('../server/app');
    const app = createApp({ pool, config: { env: 'test', db: { database: name }, schemaKind: 'co2014',
      demoSchemaAck: 'I_UNDERSTAND', sessionSecret: 'tv6-co2014-test-session-secret-0123456789', sessionMaxAgeMs: 60_000 },
    rootDir: path.resolve(__dirname, '..') });
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (pool) await pool.end();
  });

  test('CO2014 login, reads, subject CRUD and source-table triggers work', async () => {
    let cookie = '';
    let csrf = '';
    async function call(url, method = 'GET', body) {
      const response = await fetch(`${base}${url}`, {
        method, headers: { ...(cookie ? { Cookie: cookie } : {}),
          ...(method !== 'GET' ? { 'X-CSRF-Token': csrf } : {}),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const nextCookie = response.headers.getSetCookie?.().find((value) => value.startsWith('lms.sid='));
      if (nextCookie) cookie = nextCookie.split(';', 1)[0];
      const data = await response.json();
      if (data.data?.csrfToken) csrf = data.data.csrfToken;
      return { status: response.status, body: data };
    }
    const session = await call('/api/auth/session');
    assert.equal(session.body.data.schemaKind, 'co2014');
    const login = await call('/api/auth/login', 'POST', { identifier: 'phuong.buimilsia', password: 'Demo@12345' });
    assert.equal(login.status, 200, JSON.stringify(login.body));
    assert.equal(login.body.data.user.roleKey, 'admin');
    const users = await call('/api/users');
    assert.equal(users.status, 200, JSON.stringify(users.body));
    assert.ok(users.body.data.length >= 19);
    const subjects = await call('/api/subjects');
    assert.equal(subjects.status, 200, JSON.stringify(subjects.body));
    assert.ok(subjects.body.data.some((item) => item.code === 'CO2013'));
    assert.equal((await call('/api/departments')).body.data.length, 0);

    const code = `TV6-${process.pid}`;
    const account = `tv6.co2014.${process.pid}`;
    let createdSubject = false;
    let createdUser = false;
    try {
      const created = await call('/api/subjects', 'POST', { code, name: 'TV6 copied schema test', admins: ['00001'] });
      assert.equal(created.status, 201, JSON.stringify(created.body));
      createdSubject = true;
      const [[link]] = await pool.execute('SELECT COUNT(*) AS n FROM QUAN_LY_MON WHERE MaMon_1=?', [code]);
      assert.equal(Number(link.n), 1);

      const user = await call('/api/users', 'POST', { account, email: `${account}@example.test`, ho: 'TV6', ten: 'Test',
        password: 'Demo@12345', roleKey: 'student', code: '999998', status: 'Active', phones: ['0900000000'], managerAdminCode: '00001' });
      assert.equal(user.status, 201, JSON.stringify(user.body));
      createdUser = true;
      assert.equal(user.body.data.user.roleKey, 'student');

      await assert.rejects(pool.execute('INSERT INTO QUAN_LY_QTV (MaCanBo_QuanLy,MaCanBo_BiQuanLy) VALUES (?,?)', ['00006', '00001']),
        (error) => error?.errno === 1644 && error?.sqlState === '45000');
      await assert.rejects(pool.execute('DELETE FROM QUAN_LY_MON WHERE MaCanBo_1=? AND MaMon_1=?', ['00004', 'PH1003']),
        (error) => error?.errno === 1644 && error?.sqlState === '45000');
      const [[mirror]] = await pool.query(`SELECT
        (SELECT COUNT(*) FROM QUAN_LY_QTV) AS edges,
        (SELECT COUNT(*) FROM TV6_QTV_EDGE_MIRROR) AS mirroredEdges,
        (SELECT COUNT(*) FROM QUAN_LY_MON) AS links,
        (SELECT COUNT(*) FROM TV6_SUBJECT_ADMIN_MIRROR) AS mirroredLinks`);
      assert.equal(Number(mirror.edges), Number(mirror.mirroredEdges));
      assert.equal(Number(mirror.links), Number(mirror.mirroredLinks));
    } finally {
      if (createdUser) await call(`/api/users/${account}`, 'DELETE');
      if (createdSubject) await call(`/api/subjects/${code}`, 'DELETE');
    }
    const [[removed]] = await pool.execute('SELECT COUNT(*) AS n FROM TV6_SUBJECT_ADMIN_MIRROR WHERE MaMon=?', [code]);
    assert.equal(Number(removed.n), 0);
    assert.equal((await call('/api/auth/logout', 'POST')).status, 200);
  });
});

'use strict';

const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const path = require('node:path');

const name = process.env.TV6_CO2014_TEST_DB || '';
const enabled = /^tv6_co2014_test_\d+_\d+$/.test(name) && process.env.DEMO_SCHEMA_ACK === 'I_UNDERSTAND';

describe('TV5 against isolated CO2014 MySQL copy (Triggers SiSo, SP2 HAVING, sp_ThongKeBaiChoCham & API)', { skip: !enabled }, () => {
  let pool;
  let server;
  let base;

  before(async () => {
    pool = mysql.createPool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: name,
      charset: 'utf8mb4',
      connectionLimit: 6,
      dateStrings: true,
      decimalNumbers: true,
      allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
    });
    const { createApp } = require('../server/app');
    const app = createApp({
      pool,
      config: {
        env: 'test',
        db: { database: name },
        schemaKind: 'co2014',
        demoSchemaAck: 'I_UNDERSTAND',
        sessionSecret: 'tv5-co2014-test-session-secret-0123456789',
        sessionMaxAgeMs: 60_000,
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

  test('SQL Triggers trg_tham_gia_siso_ins/upd/del and SP2 sp_ThongKeLopHocTheoSiSo work on real MySQL', async () => {
    // 1. Verify SP2 returns consistent SiSoLuuTru == SiSoThucTe and applies WHERE + HAVING
    const [spAll] = await pool.query('CALL sp_ThongKeLopHocTheoSiSo(NULL, NULL, NULL, 0)');
    assert.ok(spAll[0].length >= 8);
    for (const row of spAll[0]) {
      assert.equal(Number(row.SiSoLuuTru), Number(row.SiSoThucTe));
    }

    const [spHaving] = await pool.query("CALL sp_ThongKeLopHocTheoSiSo('261', 'Đang học', NULL, 4)");
    assert.equal(spHaving[0].length, 1);
    assert.equal(spHaving[0][0].MaMon, 'CO2013');
    assert.equal(spHaving[0][0].TenLop, 'A01');

    // Validation errors in SP2
    await assert.rejects(
      pool.query('CALL sp_ThongKeLopHocTheoSiSo(NULL, NULL, NULL, -1)'),
      (e) => e?.errno === 1644 && e?.sqlState === '45000'
    );
    await assert.rejects(
      pool.query("CALL sp_ThongKeLopHocTheoSiSo('261', 'SaiTrangThai', NULL, 0)"),
      (e) => e?.errno === 1644 && e?.sqlState === '45000'
    );

    // 2. Verify sp_ThongKeBaiChoCham
    const [spPending] = await pool.query("CALL sp_ThongKeBaiChoCham('180115', '261', 1)");
    assert.equal(spPending[0].length, 1);
    assert.equal(spPending[0][0].MaBaiTap, 'CO2013_261_A01_BT02');
    assert.equal(Number(spPending[0][0].SoBaiChoCham), 2);

    // 3. Verify all 3 derived SiSo triggers inside a rollback transaction
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const getSizes = async () => {
        const [rows] = await conn.query(
          "SELECT TenLop, SiSo FROM LOP_HOC WHERE MaMon_3='CO2013' AND HocKy='261' AND TenLop IN ('A01','A02') ORDER BY TenLop"
        );
        return Object.fromEntries(rows.map((r) => [r.TenLop, Number(r.SiSo)]));
      };

      assert.deepEqual(await getSizes(), { A01: 4, A02: 2 });

      // AFTER INSERT
      await conn.execute("INSERT INTO THAM_GIA (MSSV_2, MaMon_2, HocKy, TenLop) VALUES ('250511', 'CO2013', '261', 'A01')");
      assert.deepEqual(await getSizes(), { A01: 5, A02: 2 });

      // AFTER UPDATE (move student across classes -> updates BOTH old and new class)
      await conn.execute("UPDATE THAM_GIA SET TenLop='A02' WHERE MSSV_2='240305' AND MaMon_2='CO2013' AND HocKy='261' AND TenLop='A01'");
      assert.deepEqual(await getSizes(), { A01: 4, A02: 3 });

      // AFTER DELETE
      await conn.execute("DELETE FROM THAM_GIA WHERE MSSV_2='250511' AND MaMon_2='CO2013' AND HocKy='261' AND TenLop='A01'");
      assert.deepEqual(await getSizes(), { A01: 3, A02: 3 });

      await conn.rollback();
    } finally {
      conn.release();
    }
  });

  test('End-to-end HTTP CRUD on /api/classes triggers SiSo, creates default FORUM, and cleans up in reverse FK order', async () => {
    async function login(identifier) {
      let cookie = '';
      let csrf = '';
      async function call(url, method = 'GET', body) {
        const res = await fetch(base + url, {
          method,
          headers: {
            ...(cookie ? { Cookie: cookie } : {}),
            ...(method !== 'GET' ? { 'X-CSRF-Token': csrf } : {}),
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        const sc = res.headers.getSetCookie?.().find((v) => v.startsWith('lms.sid='));
        if (sc) cookie = sc.split(';', 1)[0];
        const json = await res.json();
        if (json.data?.csrfToken) csrf = json.data.csrfToken;
        return { status: res.status, json };
      }
      await call('/api/auth/session');
      const l = await call('/api/auth/login', 'POST', { identifier, password: 'Demo@12345' });
      assert.equal(l.status, 200);
      return call;
    }

    const admin = await login('phuong.buimilsia');
    const testClassName = `T5${String(process.pid).slice(-3)}`;

    try {
      const created = await admin('/api/classes', 'POST', {
        subject: 'CO2013',
        term: '261',
        name: testClassName,
        teacherCode: '180115',
        status: 'Đang học',
        studentCodes: ['240305', '250915'],
      });
      assert.equal(created.status, 201, JSON.stringify(created.json));
      assert.equal(created.json.data.classInfo.classCount, 2);

      // Verify default FORUM created in MySQL
      const [[forumRow]] = await pool.query(
        'SELECT COUNT(*) AS n FROM FORUM WHERE MaMon_8=? AND HocKy=? AND TenLop=?',
        ['CO2013', '261', testClassName]
      );
      assert.equal(Number(forumRow.n), 1);

      // Update enrollments -> add 1 student -> trigger sets SiSo = 3
      const updated = await admin('/api/classes', 'PATCH', {
        subject: 'CO2013',
        term: '261',
        name: testClassName,
        teacherCode: '180115',
        status: 'Đang học',
        studentCodes: ['240305', '250915', '230420'],
      });
      assert.equal(updated.status, 200);
      assert.equal(updated.json.data.classInfo.classCount, 3);

      // Filter via SP2 HAVING minSiSo=3 -> finds our new class!
      const filtered = await admin(`/api/classes?term=261&keyword=${testClassName}&minSiSo=3`);
      assert.equal(filtered.status, 200);
      assert.equal(filtered.json.data.classes.length, 1);
      assert.equal(filtered.json.data.classes[0].classCount, 3);

      // Check members endpoint
      const members = await admin(`/api/classes/members?subject=CO2013&term=261&name=${testClassName}`);
      assert.equal(members.status, 200);
      assert.equal(members.json.data.members.length, 3);
    } finally {
      const del = await admin(`/api/classes?subject=CO2013&term=261&name=${testClassName}`, 'DELETE');
      assert.equal(del.status, 200);
    }
  });
});

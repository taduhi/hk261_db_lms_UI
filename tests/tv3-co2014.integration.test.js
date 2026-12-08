'use strict';

const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const path = require('node:path');

const name = process.env.TV6_CO2014_TEST_DB || '';
const enabled = /^tv6_co2014_test_\d+_\d+$/.test(name) && process.env.DEMO_SCHEMA_ACK === 'I_UNDERSTAND';

describe('TV3 against isolated CO2014 MySQL copy (Triggers Quiz/NopBai, fn_TinhDiemCuoiQuiz, TV4 synergy & API)', { skip: !enabled }, () => {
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
        sessionSecret: 'tv3-co2014-test-session-secret-0123456789',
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

  test('fn_TinhDiemCuoiQuiz and Triggers trg_lam_quiz_max_attempts / trg_nop_bai_hop_le enforce all business rules on real MySQL', async () => {
    const expect45000 = (err, rx) => err?.errno === 1644 && err?.sqlState === '45000' && rx.test(err.sqlMessage);

    // 1. fn_TinhDiemCuoiQuiz
    const [[maxScore]] = await pool.query("SELECT fn_TinhDiemCuoiQuiz('240019', 'CO2013', '261', 'A01', 'CO2013_261_A01_BT01') AS s");
    assert.equal(Number(maxScore.s), 8.5);
    const [[avgScore]] = await pool.query("SELECT fn_TinhDiemCuoiQuiz('230618', 'CO2013', '261', 'A02', 'CO2013_261_A02_BT01') AS s");
    assert.equal(Number(avgScore.s), 8.5);
    const [[noAttempt]] = await pool.query("SELECT fn_TinhDiemCuoiQuiz('250915', 'CO2013', '261', 'A01', 'CO2013_261_A01_BT01') AS s");
    assert.equal(noAttempt.s, null);
    await assert.rejects(
      pool.query("SELECT fn_TinhDiemCuoiQuiz('999999', 'CO2013', '261', 'A01', 'CO2013_261_A01_BT01')"),
      (e) => expect45000(e, /Sinh viên không tồn tại/)
    );

    // 2. Triggers inside rollback transaction
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // Exceed max attempts (240019 already has 2/2 on CO2013_261_A01_BT01)
      await assert.rejects(
        conn.execute("INSERT INTO LAM_QUIZ VALUES ('240019','CO2013','261','A01','CO2013_261_A01_BT01',3,NOW(),'over',9.0)"),
        (e) => expect45000(e, /tối đa/)
      );
      // Out-of-sequence attempt (250915 has 0 attempts -> attempt 2 rejected)
      await assert.rejects(
        conn.execute("INSERT INTO LAM_QUIZ VALUES ('250915','CO2013','261','A01','CO2013_261_A01_BT01',2,NOW(),'skip',8.0)"),
        (e) => expect45000(e, /tuần tự/)
      );
      // Student not in class (230618 is in A02, not A01)
      await assert.rejects(
        conn.execute("INSERT INTO LAM_QUIZ VALUES ('230618','CO2013','261','A01','CO2013_261_A01_BT01',1,NOW(),'wrong class',8.0)"),
        (e) => expect45000(e, /chưa tham gia/)
      );
      // Ended class (CO2013 251 A01)
      await assert.rejects(
        conn.execute("INSERT INTO LAM_QUIZ VALUES ('230420','CO2013','251','A01','CO2013_251_A01_BT01',2,NOW(),'ended',8.0)"),
        (e) => expect45000(e, /đã kết thúc/)
      );

      // Valid attempt 2 for 240305 -> triggers TV4 DiemTrungBinh to 9.50
      await conn.execute("INSERT INTO LAM_QUIZ VALUES ('240305','CO2013','261','A01','CO2013_261_A01_BT01',2,NOW(),'valid',9.50)");
      const [[avgAfter]] = await conn.query("SELECT DiemTrungBinh FROM THAM_GIA WHERE MSSV_2='240305' AND MaMon_2='CO2013' AND HocKy='261' AND TenLop='A01'");
      assert.equal(Number(avgAfter.DiemTrungBinh), 9.5);

      // NOP_BAI trigger: student not in class rejected
      await assert.rejects(
        conn.execute("INSERT INTO NOP_BAI VALUES ('230618','CO2013','261','A01','CO2013_261_A01_BT02','Đã nộp',NOW(),NULL)"),
        (e) => expect45000(e, /chưa tham gia/)
      );
      // NOP_BAI trigger: changing submission status on ended class rejected, but grading DiemSo ALLOWED
      await assert.rejects(
        conn.execute("UPDATE NOP_BAI SET TrangThaiNop='Đã nộp', ThoiGianNop=NOW() WHERE MSSV_5='240019' AND MaMon_15='CO2013' AND HocKy='251' AND TenLop='A01' AND MaBaiTap='CO2013_251_A01_BT02'"),
        (e) => expect45000(e, /đã kết thúc/)
      );
      await conn.execute("UPDATE NOP_BAI SET DiemSo=8.75 WHERE MSSV_5='230085' AND MaMon_15='CO2013' AND HocKy='251' AND TenLop='A01' AND MaBaiTap='CO2013_251_A01_BT02'");

      await conn.rollback();
    } finally {
      conn.release();
    }
  });
});

'use strict';

const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const path = require('node:path');

const name = process.env.TV6_CO2014_TEST_DB || '';
const enabled = /^tv6_co2014_test_\d+_\d+$/.test(name) && process.env.DEMO_SCHEMA_ACK === 'I_UNDERSTAND';

describe('TV1 against isolated CO2014 MySQL copy (SP 2.1, Triggers 2.2.1, TV4 synergy & API)', { skip: !enabled }, () => {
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
        sessionSecret: 'tv1-co2014-test-session-secret-0123456789',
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

  test('SQL 2.1 SPs and 2.2.1 Triggers enforce all business rules and interoperate smoothly with TV4 triggers', async () => {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // 1. Valid sp_ThemBaiTap (BAI_NOP_FILE) -> auto-generates CO2013_261_A01_BT03 + TEP_BAI_TAP
      const [resFile] = await conn.query(
        'CALL sp_ThemBaiTap(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          'CO2013', '261', 'A01', '180115', 'BAI_NOP_FILE',
          'Lab 3: Indexing', 'Phân tích EXPLAIN',
          '2026-11-20 08:00:00', '2026-12-15 23:59:00', 25,
          null, null, null, '["lab3_spec.pdf", "lab3_template.docx"]',
        ]
      );
      const codeFile = resFile[0][0].MaBaiTap;
      assert.equal(codeFile, 'CO2013_261_A01_BT03');
      const [atts1] = await conn.query('SELECT TepDinhKem FROM TEP_BAI_TAP WHERE MaBaiTap=? ORDER BY TepDinhKem', [codeFile]);
      assert.deepEqual(atts1.map((r) => r.TepDinhKem), ['lab3_spec.pdf', 'lab3_template.docx']);

      // 2. Valid sp_ThemBaiTap (QUIZ) -> CO2013_261_A01_BT04
      const [resQuiz] = await conn.query(
        'CALL sp_ThemBaiTap(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          'CO2013', '261', 'A01', '180115', 'QUIZ',
          'Quiz 2: ACID', 'Kiểm tra Transaction',
          '2026-11-22 08:00:00', '2026-12-18 23:59:00', 25,
          0, 'Trung bình', 2, '["acid_review.pdf"]',
        ]
      );
      const codeQuiz = resQuiz[0][0].MaBaiTap;
      assert.equal(codeQuiz, 'CO2013_261_A01_BT04');

      // 3. Rejections in sp_ThemBaiTap (all must raise errno 1644 / SQLSTATE 45000)
      const expect45000 = (err, rx) => err?.errno === 1644 && err?.sqlState === '45000' && rx.test(err.sqlMessage);

      // Total weight > 100 (currently 20+30+25+25 = 100, adding 1 fails)
      await assert.rejects(
        conn.query('CALL sp_ThemBaiTap(?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
          'CO2013', '261', 'A01', '180115', 'BAI_NOP_FILE', 'Over', 'x',
          '2026-11-25 08:00:00', '2026-12-20 23:59:00', 1, null, null, null, null,
        ]),
        (e) => expect45000(e, /Tổng trọng số/)
      );
      // Ended class
      await assert.rejects(
        conn.query('CALL sp_ThemBaiTap(?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
          'CO2013', '251', 'A01', '180115', 'QUIZ', 'Ended', 'x',
          '2025-11-25 08:00:00', '2025-12-20 23:59:00', 5, 10, 'Lần cao nhất', 1, null,
        ]),
        (e) => expect45000(e, /đã kết thúc/)
      );
      // Wrong lecturer
      await assert.rejects(
        conn.query('CALL sp_ThemBaiTap(?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
          'CO2013', '261', 'A01', '180042', 'BAI_NOP_FILE', 'WrongGV', 'x',
          '2026-11-25 08:00:00', '2026-12-20 23:59:00', 1, null, null, null, null,
        ]),
        (e) => expect45000(e, /không phải là người phụ trách/)
      );
      // HanNop <= ThoiGianDang
      await assert.rejects(
        conn.query('CALL sp_ThemBaiTap(?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
          'CO2013', '261', 'A02', '180042', 'BAI_NOP_FILE', 'BadDate', 'x',
          '2026-12-20 08:00:00', '2026-11-20 23:59:00', 10, null, null, null, null,
        ]),
        (e) => expect45000(e, /Hạn nộp phải diễn ra sau/)
      );
      // Bad Quiz config
      await assert.rejects(
        conn.query('CALL sp_ThemBaiTap(?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
          'CO2013', '261', 'A02', '180042', 'QUIZ', 'BadQuiz', 'x',
          '2026-11-20 08:00:00', '2026-12-20 23:59:00', 10, -5, 'Lần cao nhất', 1, null,
        ]),
        (e) => expect45000(e, /Thời lượng Quiz/)
      );

      // 4. sp_CapNhatBaiTap: forbid type change + sync TEP_BAI_TAP + trigger TV4 DiemTrungBinh smoothly
      await assert.rejects(
        conn.query('CALL sp_CapNhatBaiTap(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
          'CO2013', '261', 'A01', codeQuiz, '180115', 'BAI_NOP_FILE', 'Switch', 'x',
          '2026-11-22 08:00:00', '2026-12-18 23:59:00', 25, null, null, null, null,
        ]),
        (e) => expect45000(e, /Không được phép đổi loại bài tập/)
      );

      await conn.query('CALL sp_CapNhatBaiTap(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
        'CO2013', '261', 'A01', codeQuiz, '180115', 'QUIZ', 'Quiz 2 Updated', 'Updated',
        '2026-11-22 08:00:00', '2026-12-25 23:59:00', 15, 30, 'Lần cao nhất', 3, '["acid_v2.pdf"]',
      ]);
      const [atts2] = await conn.query('SELECT TepDinhKem FROM TEP_BAI_TAP WHERE MaBaiTap=?', [codeQuiz]);
      assert.deepEqual(atts2.map((r) => r.TepDinhKem), ['acid_v2.pdf']);

      // Update weight of graded BT01 (20 -> 15) -> TV4 trigger runs cleanly without error!
      await conn.query('CALL sp_CapNhatBaiTap(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
        'CO2013', '261', 'A01', 'CO2013_261_A01_BT01', '180115', 'QUIZ',
        'Kiểm tra nhanh SQL Cơ bản (Basic SQL Quick Quiz)', 'SQL',
        '2026-10-15 08:00:00', '2026-11-10 23:59:00', 15, 20, 'Lần cao nhất', 2, null,
      ]);
      const [[avgRow]] = await conn.query(
        "SELECT DiemTrungBinh FROM THAM_GIA WHERE MSSV_2='240305' AND MaMon_2='CO2013' AND HocKy='261' AND TenLop='A01'"
      );
      assert.equal(Number(avgRow.DiemTrungBinh), 8.25);

      // 5. sp_XoaBaiTap: block ended class, block graded quiz, block graded file, allow ungraded delete (cleans child tables)
      await assert.rejects(
        conn.query('CALL sp_XoaBaiTap(?,?,?,?,?)', ['CO2013', '251', 'A01', 'CO2013_251_A01_BT01', '180115']),
        (e) => expect45000(e, /đã kết thúc/)
      );
      await assert.rejects(
        conn.query('CALL sp_XoaBaiTap(?,?,?,?,?)', ['CO2013', '261', 'A01', 'CO2013_261_A01_BT01', '180115']),
        (e) => expect45000(e, /đã có sinh viên được chấm điểm Quiz/)
      );
      await assert.rejects(
        conn.query('CALL sp_XoaBaiTap(?,?,?,?,?)', ['CO1005', '261', 'A01', 'CO1005_261_A01_BT01', '180042']),
        (e) => expect45000(e, /đã có sinh viên được chấm điểm bài nộp/)
      );

      // Delete ungraded BT02 (which has rows in NOI_DUNG_BAI_NOP, NOP_BAI, BAI_NOP_FILE, TEP_BAI_TAP) + BT03 + BT04
      await conn.query('CALL sp_XoaBaiTap(?,?,?,?,?)', ['CO2013', '261', 'A01', codeFile, '180115']);
      await conn.query('CALL sp_XoaBaiTap(?,?,?,?,?)', ['CO2013', '261', 'A01', codeQuiz, '180115']);
      await conn.query('CALL sp_XoaBaiTap(?,?,?,?,?)', ['CO2013', '261', 'A01', 'CO2013_261_A01_BT02', '180115']);
      // Delete ungraded PH1003_261_A01_BT01 (the ONLY assignment in PH1003 261 A01) -> verify TV4 trigger handles 0 remaining items (no div-by-0!)
      await conn.query('CALL sp_XoaBaiTap(?,?,?,?,?)', ['PH1003', '261', 'A01', 'PH1003_261_A01_BT01', '220017']);

      // 6. Direct DML Triggers 2.2.1
      // trg_bai_tap_tong_trong_so_ins
      await assert.rejects(
        conn.query(
          "INSERT INTO BAI_TAP (MaMon_9,HocKy,TenLop,MaBaiTap,TenBaiTap,MoTa,ThoiGianDang,HanNop,TrongSo,MaGiangVien_6) VALUES ('CO2013','261','A01','CO2013_261_A01_BT99','Overflow','x','2026-11-20 08:00:00','2026-12-01 23:59:00',90,'180115')"
        ),
        (e) => expect45000(e, /Tổng trọng số/)
      );
      // trg_bai_tap_tong_trong_so_upd
      await assert.rejects(
        conn.query("UPDATE BAI_TAP SET TrongSo=80 WHERE MaMon_9='CO2013' AND HocKy='251' AND TenLop='A01' AND MaBaiTap='CO2013_251_A01_BT01'"),
        (e) => expect45000(e, /Tổng trọng số/)
      );
      // trg_quiz_disjoint
      await assert.rejects(
        conn.query("INSERT INTO QUIZ (MaMon_12,HocKy,TenLop,MaBaiTap,ThoiLuong,CachTinhDiem,SoLanLamToiDa) VALUES ('CO2013','251','A01','CO2013_251_A01_BT02',30,'Lần cao nhất',1)"),
        (e) => expect45000(e, /đã là Bài nộp file/)
      );
      // trg_bai_nop_file_disjoint
      await assert.rejects(
        conn.query("INSERT INTO BAI_NOP_FILE (MaMon_13,HocKy,TenLop,MaBaiTap) VALUES ('CO2013','261','A01','CO2013_261_A01_BT01')"),
        (e) => expect45000(e, /đã là Quiz/)
      );

      await conn.rollback();
    } finally {
      conn.release();
    }
  });

  test('Full HTTP API CRUD flow on real MySQL CO2014 copy leaves database clean', async () => {
    let cookie = '';
    let csrf = '';
    async function call(url, method = 'GET', body) {
      const res = await fetch(`${base}${url}`, {
        method,
        headers: {
          ...(cookie ? { Cookie: cookie } : {}),
          ...(method !== 'GET' ? { 'X-CSRF-Token': csrf } : {}),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const sc = res.headers.getSetCookie?.().find((v) => v.startsWith('lms.sid='));
      if (sc) cookie = sc.split(';', 1)[0];
      const json = await res.json();
      if (json.data?.csrfToken) csrf = json.data.csrfToken;
      return { status: res.status, json };
    }

    await call('/api/auth/session');
    const login = await call('/api/auth/login', 'POST', { identifier: '180115', password: 'Demo@12345' });
    assert.equal(login.status, 200, JSON.stringify(login.json));

    const list1 = await call('/api/assignments?subject=CO2013&term=261&name=A01');
    assert.equal(list1.status, 200);
    assert.equal(list1.json.data.totalWeight, 50);

    let createdCode = '';
    try {
      const createRes = await call('/api/assignments', 'POST', {
        subject: 'CO2013', term: '261', name: 'A01',
        loaiBaiTap: 'QUIZ', tenBaiTap: 'TV1 Live Integration Quiz',
        moTa: 'Testing full stack MySQL sync',
        thoiGianDang: '2026-11-25T08:00', hanNop: '2026-12-20T23:59',
        trongSo: 25, thoiLuong: 15, cachTinhDiem: 'Trung bình', soLanLamToiDa: 2,
        tepDinhKem: ['tv1_guide.pdf'],
      });
      assert.equal(createRes.status, 201, JSON.stringify(createRes.json));
      createdCode = createRes.json.data.assignment.maBaiTap;
      assert.equal(createdCode, 'CO2013_261_A01_BT03');

      const detailRes = await call(`/api/assignments/${createdCode}?subject=CO2013&term=261&name=A01`);
      assert.equal(detailRes.status, 200);
      assert.deepEqual(detailRes.json.data.tepDinhKem, ['tv1_guide.pdf']);

      const updateRes = await call(`/api/assignments/${createdCode}`, 'PUT', {
        subject: 'CO2013', term: '261', name: 'A01',
        loaiBaiTap: 'QUIZ', tenBaiTap: 'TV1 Live Quiz Edited',
        moTa: 'Edited desc',
        thoiGianDang: '2026-11-25T08:00', hanNop: '2026-12-22T23:59',
        trongSo: 30, thoiLuong: 0, cachTinhDiem: 'Lần cao nhất', soLanLamToiDa: 3,
        tepDinhKem: ['tv1_guide_v2.pdf', 'extra.docx'],
      });
      assert.equal(updateRes.status, 200, JSON.stringify(updateRes.json));
      assert.equal(updateRes.json.data.assignment.trongSo, 30);
      assert.deepEqual(updateRes.json.data.assignment.tepDinhKem, ['extra.docx', 'tv1_guide_v2.pdf']);

      // Exceeding 100% -> 409 with Vietnamese message
      const overflowRes = await call(`/api/assignments/${createdCode}`, 'PUT', {
        subject: 'CO2013', term: '261', name: 'A01',
        loaiBaiTap: 'QUIZ', tenBaiTap: 'Overflow',
        thoiGianDang: '2026-11-25T08:00', hanNop: '2026-12-22T23:59',
        trongSo: 60, thoiLuong: 0, cachTinhDiem: 'Lần cao nhất', soLanLamToiDa: 3,
      });
      assert.equal(overflowRes.status, 409);
      assert.match(overflowRes.json.error.message, /Tổng trọng số/);

      // Graded delete -> 409
      const gradedDel = await call('/api/assignments/CO2013_261_A01_BT01?subject=CO2013&term=261&name=A01', 'DELETE');
      assert.equal(gradedDel.status, 409);
      assert.match(gradedDel.json.error.message, /đã có sinh viên được chấm điểm/);
    } finally {
      if (createdCode) {
        const delRes = await call(`/api/assignments/${createdCode}?subject=CO2013&term=261&name=A01`, 'DELETE');
        assert.equal(delRes.status, 200, JSON.stringify(delRes.json));
      }
    }

    const listAfter = await call('/api/assignments?subject=CO2013&term=261&name=A01');
    assert.equal(listAfter.json.data.totalWeight, 50);
  });
});

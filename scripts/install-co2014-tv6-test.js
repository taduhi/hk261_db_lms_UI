'use strict';

// Installs TV6 compatibility views and triggers only into an isolated SQL copy.
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { hashPassword } = require('../server/password');

async function main() {
  const name = process.argv[2];
  if (!/^tv6_co2014_test_\d+_\d+$/.test(name || '') || process.env.DEMO_SCHEMA_ACK !== 'I_UNDERSTAND') {
    throw new Error('Pass the isolated CO2014 test database name and demo acknowledgement.');
  }
  const db = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: name,
    charset: 'utf8mb4', allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
  });
  try {
    const [[identity]] = await db.query('SELECT DATABASE() AS db');
    const [[guard]] = await db.query('SELECT COUNT(*) AS n FROM NGUOI_DUNG');
    if (identity.db !== name || guard.n < 1) throw new Error('Not an imported CO2014 test copy.');

    const views = {
      TV6_CO2014_ADMINS: 'SELECT MaCanBo,TenTaiKhoan_1 AS TenTaiKhoan,MaCanBo_QuanLy AS MaCapTren FROM QUAN_TRI_VIEN',
      TV6_CO2014_LECTURERS: 'SELECT MaGiangVien,TenTaiKhoan_2 AS TenTaiKhoan FROM GIANG_VIEN',
      TV6_CO2014_STUDENTS: 'SELECT MSSV,TenTaiKhoan_3 AS TenTaiKhoan FROM SINH_VIEN',
      TV6_CO2014_PHONES: 'SELECT TenTaiKhoan_4 AS TenTaiKhoan,SoDienThoai FROM SO_DIEN_THOAI',
      TV6_CO2014_SUBJECT_ADMINS: 'SELECT MaCanBo_1 AS MaCanBo,MaMon_1 AS MaMon FROM QUAN_LY_MON',
      TV6_CO2014_LECTURER_ADMINS: 'SELECT MaCanBo_2 AS MaCanBo,MaGiangVien_1 AS MaGiangVien FROM QUAN_LY_GIANG_VIEN',
      TV6_CO2014_STUDENT_ADMINS: 'SELECT MaCanBo_3 AS MaCanBo,MSSV_1 AS MSSV FROM QUAN_LY_SINH_VIEN',
      TV6_CO2014_CLASSES: 'SELECT MaMon_3 AS MaMon,HocKy,TenLop,MaGiangVien_2 AS MaGiangVien,TrangThai,SiSo FROM LOP_HOC',
      TV6_CO2014_ENROLLMENTS: 'SELECT MSSV_2 AS MSSV,MaMon_2 AS MaMon,HocKy,TenLop,DiemTrungBinh FROM THAM_GIA',
    };
    for (const [view, select] of Object.entries(views)) await db.query(`CREATE OR REPLACE VIEW ${view} AS ${select}`);
    await db.query(`CREATE TABLE IF NOT EXISTS TV6_TEST_MUTEX (Id TINYINT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB`);
    await db.query('INSERT IGNORE INTO TV6_TEST_MUTEX (Id) VALUES (1)');
    await db.query(`CREATE TABLE IF NOT EXISTS TV6_DEMO_METADATA (
      DemoKey VARCHAR(64) NOT NULL PRIMARY KEY, SchemaVersion VARCHAR(16) NOT NULL,
      WarningText VARCHAR(255) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    await db.query(`INSERT INTO TV6_DEMO_METADATA (DemoKey,SchemaVersion,WarningText)
      VALUES ('TV6_CO2014_TEST_COPY','1','Isolated copy of CO2014 SQL 01-27 with TV6 test adapter')
      ON DUPLICATE KEY UPDATE SchemaVersion=VALUES(SchemaVersion)`);
    await db.query(`CREATE TABLE IF NOT EXISTS TV6_QTV_HIERARCHY_MIRROR (
      MaCanBo VARCHAR(20) NOT NULL PRIMARY KEY, MaCapTren VARCHAR(20) NULL,
      KEY ix_tv6_qtv_mirror_parent (MaCapTren)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await db.query(`CREATE TABLE IF NOT EXISTS TV6_SUBJECT_ADMIN_MIRROR (
      MaCanBo VARCHAR(20) NOT NULL, MaMon VARCHAR(20) NOT NULL,
      PRIMARY KEY (MaCanBo,MaMon), KEY ix_tv6_subject_admin_mirror_subject (MaMon)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await db.query('ALTER TABLE TV6_QTV_HIERARCHY_MIRROR CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    await db.query('ALTER TABLE TV6_SUBJECT_ADMIN_MIRROR CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    await db.query(`INSERT IGNORE INTO TV6_QTV_HIERARCHY_MIRROR
      SELECT MaCanBo,MaCanBo_QuanLy FROM QUAN_TRI_VIEN`);
    await db.query(`INSERT IGNORE INTO TV6_SUBJECT_ADMIN_MIRROR
      SELECT MaCanBo_1,MaMon_1 FROM QUAN_LY_MON`);
    {
      const [[row]] = await db.query(`SELECT
        (SELECT COUNT(*) FROM QUAN_TRI_VIEN) AS original,
        (SELECT COUNT(*) FROM TV6_QTV_HIERARCHY_MIRROR) AS mirrored,
        (SELECT COUNT(*) FROM QUAN_TRI_VIEN b LEFT JOIN TV6_QTV_HIERARCHY_MIRROR m ON b.MaCanBo=m.MaCanBo
          AND b.MaCanBo_QuanLy<=>m.MaCapTren WHERE m.MaCanBo IS NULL) AS missing`);
      if (row.original !== row.mirrored || row.missing !== 0) throw new Error('TV6_QTV_HIERARCHY_MIRROR differs from QUAN_TRI_VIEN');
    }
    {
      const [[row]] = await db.query(`SELECT
        (SELECT COUNT(*) FROM QUAN_LY_MON) AS original,
        (SELECT COUNT(*) FROM TV6_SUBJECT_ADMIN_MIRROR) AS mirrored,
        (SELECT COUNT(*) FROM QUAN_LY_MON b LEFT JOIN TV6_SUBJECT_ADMIN_MIRROR m ON b.MaCanBo_1=m.MaCanBo
          AND b.MaMon_1=m.MaMon WHERE m.MaCanBo IS NULL) AS missing`);
      if (row.original !== row.mirrored || row.missing !== 0) throw new Error('TV6_SUBJECT_ADMIN_MIRROR differs from QUAN_LY_MON');
    }
    const [[subjectFk]] = await db.query(`SELECT CONSTRAINT_NAME AS name,DELETE_RULE AS deletion
      FROM information_schema.REFERENTIAL_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='QUAN_LY_MON' AND REFERENCED_TABLE_NAME='MON_HOC'`);
    if (!subjectFk || !/^[A-Za-z0-9_]+$/.test(subjectFk.name)) throw new Error('Cannot identify the subject-manager foreign key.');
    if (subjectFk.deletion !== 'CASCADE') {
      await db.query(`ALTER TABLE QUAN_LY_MON DROP FOREIGN KEY \`${subjectFk.name}\``);
      await db.query(`ALTER TABLE QUAN_LY_MON ADD CONSTRAINT \`${subjectFk.name}\`
        FOREIGN KEY (MaMon_1) REFERENCES MON_HOC(MaMon) ON DELETE CASCADE`);
    }

    const source = fs.readFileSync(path.join(__dirname, '../sql/contributions/tv6/30_tv6_demo_admin_triggers.sql'), 'utf8');
    const definitions = [...source.matchAll(/CREATE TRIGGER\s+([a-zA-Z0-9_]+)[\s\S]*?END\$\$/g)];
    if (definitions.length !== 13) throw new Error(`Expected 13 TV6 triggers, found ${definitions.length}`);
    for (const match of definitions) await db.query(`DROP TRIGGER IF EXISTS \`${match[1]}\``);
    for (const match of definitions) {
      let definition = match[0].slice(0, -2);
      definition = definition.replaceAll('utf8mb4_0900_ai_ci', 'utf8mb4_unicode_ci');
      if (match[1].startsWith('trg_quan_ly_qtv_')) {
        definition = definition.replace(/\b(NEW|OLD)\.MaCapTren\b/g, '$1.MaCanBo_QuanLy');
      }
      if (match[1].startsWith('trg_quan_ly_mon_')) {
        definition = definition.replace(/\b(NEW|OLD)\.MaCanBo\b/g, '$1.MaCanBo_1')
          .replace(/\b(NEW|OLD)\.MaMon\b/g, '$1.MaMon_1');
      }
      await db.query(definition);
    }
    if (process.argv.includes('--reset-test-passwords')) {
      const hash = await hashPassword('Demo@12345');
      await db.execute('UPDATE NGUOI_DUNG SET MatKhau=?', [hash]);
      console.log('Reset passwords in this isolated copy to the synthetic demo password.');
    }
    console.log(`Installed ${Object.keys(views).length} views and ${definitions.length} TV6 triggers in ${name}.`);
  } finally { await db.end(); }
}

main().catch((error) => { console.error(error.code || error.message); process.exitCode = 1; });

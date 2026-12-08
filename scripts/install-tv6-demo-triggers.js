'use strict';

// Installs only the TV6 synthetic fixture triggers into its marked demo DB.
// It preserves existing rows. DDL auto-commits, so rerun after an interruption.
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

async function main() {
  if (process.env.DB_NAME !== 'lms_tv6_demo' || process.env.DEMO_SCHEMA_ACK !== 'I_UNDERSTAND') {
    throw new Error('Refusing to modify a database without the TV6 demo name and acknowledgement.');
  }
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER, password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME, charset: 'utf8mb4',
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
  });
  try {
    const [[identity]] = await connection.query('SELECT DATABASE() AS name');
    const [[marker]] = await connection.query("SELECT COUNT(*) AS n FROM TV6_DEMO_METADATA WHERE DemoKey='TV6_DEMO_SCHEMA' AND SchemaVersion='1'");
    if (identity.name !== 'lms_tv6_demo' || Number(marker.n) !== 1) throw new Error('TV6 demo marker missing.');

    await connection.query(`CREATE TABLE IF NOT EXISTS TV6_QTV_HIERARCHY_MIRROR (
      MaCanBo VARCHAR(32) NOT NULL PRIMARY KEY, MaCapTren VARCHAR(32) NULL,
      KEY ix_tv6_qtv_mirror_parent (MaCapTren)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
    await connection.query(`CREATE TABLE IF NOT EXISTS TV6_SUBJECT_ADMIN_MIRROR (
      MaCanBo VARCHAR(32) NOT NULL, MaMon VARCHAR(32) NOT NULL,
      PRIMARY KEY (MaCanBo, MaMon), KEY ix_tv6_subject_admin_mirror_subject (MaMon)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
    await connection.query(`INSERT IGNORE INTO TV6_QTV_HIERARCHY_MIRROR SELECT MaCanBo,MaCapTren FROM QUAN_TRI_VIEN`);
    await connection.query(`INSERT IGNORE INTO TV6_SUBJECT_ADMIN_MIRROR SELECT MaCanBo,MaMon FROM QUAN_LY_MON`);
    {
      const [[row]] = await connection.query(`SELECT
        (SELECT COUNT(*) FROM QUAN_TRI_VIEN) AS baseCount,
        (SELECT COUNT(*) FROM TV6_QTV_HIERARCHY_MIRROR) AS mirrorCount,
        (SELECT COUNT(*) FROM QUAN_TRI_VIEN b LEFT JOIN TV6_QTV_HIERARCHY_MIRROR m
          ON b.MaCanBo=m.MaCanBo AND b.MaCapTren<=>m.MaCapTren
          WHERE m.MaCanBo IS NULL) AS missingCount`);
      if (row.baseCount !== row.mirrorCount || row.missingCount !== 0) throw new Error('TV6_QTV_HIERARCHY_MIRROR does not match QUAN_TRI_VIEN; inspect before installing.');
    }
    {
      const [[row]] = await connection.query(`SELECT
        (SELECT COUNT(*) FROM QUAN_LY_MON) AS baseCount,
        (SELECT COUNT(*) FROM TV6_SUBJECT_ADMIN_MIRROR) AS mirrorCount,
        (SELECT COUNT(*) FROM QUAN_LY_MON b LEFT JOIN TV6_SUBJECT_ADMIN_MIRROR m
          ON b.MaCanBo=m.MaCanBo AND b.MaMon=m.MaMon
          WHERE m.MaCanBo IS NULL) AS missingCount`);
      if (row.baseCount !== row.mirrorCount || row.missingCount !== 0) throw new Error('TV6_SUBJECT_ADMIN_MIRROR does not match QUAN_LY_MON; inspect before installing.');
    }

    for (const [table, constraint] of [
      ['QUAN_TRI_VIEN', 'fk_tv6_qtv_user'], ['GIANG_VIEN', 'fk_tv6_gv_user'], ['SINH_VIEN', 'fk_tv6_sv_user'],
    ]) {
      const [[rule]] = await connection.execute(`SELECT DELETE_RULE AS deletion FROM information_schema.REFERENTIAL_CONSTRAINTS
        WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME=? AND CONSTRAINT_NAME=?`, [table, constraint]);
      if (!rule) throw new Error(`Missing expected ${constraint}`);
      if (rule.deletion !== 'RESTRICT') {
        await connection.query(`ALTER TABLE ${table} DROP FOREIGN KEY ${constraint}`);
        await connection.query(`ALTER TABLE ${table} ADD CONSTRAINT ${constraint} FOREIGN KEY (TenTaiKhoan)
          REFERENCES NGUOI_DUNG (TenTaiKhoan) ON DELETE RESTRICT`);
      }
    }

    const sql = fs.readFileSync(path.join(__dirname, '../sql/contributions/tv6/30_tv6_demo_admin_triggers.sql'), 'utf8');
    const definitions = [...sql.matchAll(/CREATE TRIGGER\s+([a-zA-Z0-9_]+)[\s\S]*?END\$\$/g)];
    if (definitions.length !== 13) throw new Error(`Expected 13 trigger definitions, found ${definitions.length}`);
    for (const match of definitions) await connection.query(`DROP TRIGGER IF EXISTS \`${match[1]}\``);
    for (const match of definitions) await connection.query(match[0].slice(0, -2));
    console.log(`Installed ${definitions.length} TV6 demo triggers; existing data preserved.`);
  } finally { await connection.end(); }
}

main().catch((error) => { console.error(error.code || error.message); process.exitCode = 1; });

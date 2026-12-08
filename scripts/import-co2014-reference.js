'use strict';

// Read-only to the upstream checkout. Creates a separate database for validation.
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

async function main() {
  const source = process.argv[2];
  if (!source || !fs.existsSync(path.join(source, '01_schema.sql'))) {
    throw new Error('Pass the checked-out CO2014 repository directory.');
  }
  if (process.env.DB_NAME !== 'lms_tv6_demo' || process.env.DEMO_SCHEMA_ACK !== 'I_UNDERSTAND') {
    throw new Error('This importer requires the existing isolated TV6 demo configuration.');
  }
  const name = `tv6_co2014_test_${process.pid}_${Date.now()}`;
  const db = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER, password: process.env.DB_PASSWORD,
    charset: 'utf8mb4', multipleStatements: true,
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
  });
  let created = false;
  try {
    await db.query(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    created = true;
    const files = fs.readdirSync(source).filter((file) => /^\d\d_.*\.sql$/i.test(file) && Number(file.slice(0, 2)) <= 27).sort();
    if (files.length < 26) throw new Error(`Expected SQL 01–27 (1:N QTV), found ${files.length}`);
    for (const file of files) {
      const sql = fs.readFileSync(path.join(source, file), 'utf8').replaceAll('group_project', name);
      try { await db.query(sql); }
      catch (error) { throw new Error(`${file}: ${error.code || error.message}`); }
      console.log(`Imported ${file}`);
    }
    await db.query(`USE \`${name}\``);
    const [[counts]] = await db.query(`SELECT
      (SELECT COUNT(*) FROM NGUOI_DUNG) AS users,
      (SELECT COUNT(*) FROM MON_HOC) AS subjects,
      (SELECT COUNT(*) FROM QUAN_TRI_VIEN WHERE MaCanBo_QuanLy IS NOT NULL) AS adminEdges,
      (SELECT COUNT(*) FROM QUAN_LY_MON) AS subjectAdmins`);
    console.log(JSON.stringify({ database: name, ...counts }));
  } catch (error) {
    if (created) await db.query(`DROP DATABASE \`${name}\``);
    throw error;
  } finally { await db.end(); }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });

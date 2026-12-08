'use strict';

// Creates and removes one uniquely named synthetic database to verify a fresh import.
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

async function main() {
  if (process.env.DB_NAME !== 'lms_tv6_demo' || process.env.DEMO_SCHEMA_ACK !== 'I_UNDERSTAND') {
    throw new Error('TV6 demo acknowledgement is required.');
  }
  const name = `tv6_demo_test_${process.pid}_${Date.now()}`;
  if (!/^tv6_demo_test_\d+_\d+$/.test(name)) throw new Error('Invalid temporary database name.');
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER, password: process.env.DB_PASSWORD,
    charset: 'utf8mb4', multipleStatements: true,
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
  });
  let created = false;
  try {
    await connection.query(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
    created = true;
    await connection.query(`USE \`${name}\``);
    const directory = path.join(__dirname, '../sql/contributions/tv6');
    for (const file of ['01_tv6_demo_schema.sql', '02_tv6_demo_seed.sql']) {
      await connection.query(fs.readFileSync(path.join(directory, file), 'utf8'));
    }
    const source = fs.readFileSync(path.join(directory, '30_tv6_demo_admin_triggers.sql'), 'utf8');
    await connection.query('INSERT INTO TV6_QTV_HIERARCHY_MIRROR SELECT MaCanBo,MaCapTren FROM QUAN_TRI_VIEN');
    await connection.query('INSERT INTO TV6_SUBJECT_ADMIN_MIRROR SELECT MaCanBo,MaMon FROM QUAN_LY_MON');
    const definitions = [...source.matchAll(/CREATE TRIGGER\s+([a-zA-Z0-9_]+)[\s\S]*?END\$\$/g)];
    if (definitions.length !== 13) throw new Error('Fresh fixture has an unexpected trigger count.');
    for (const definition of definitions) await connection.query(definition[0].slice(0, -2));
    const [[seed]] = await connection.query(`SELECT
      (SELECT COUNT(*) FROM TV6_DEMO_METADATA WHERE DemoKey='TV6_DEMO_SCHEMA') AS marker,
      (SELECT COUNT(*) FROM NGUOI_DUNG) AS users,
      (SELECT COUNT(*) FROM SINH_VIEN WHERE TenTaiKhoan='demo.inactive') AS inactiveRole,
      (SELECT COUNT(*) FROM TV6_SUBJECT_ADMIN_MIRROR) AS mirroredManagers`);
    if (seed.marker !== 1 || seed.users !== 7 || seed.inactiveRole !== 1 || seed.mirroredManagers !== 3) {
      throw new Error(`Unexpected fresh seed: ${JSON.stringify(seed)}`);
    }
    await connection.query("UPDATE QUAN_TRI_VIEN SET MaCapTren='00001' WHERE MaCanBo='00002'");
    let rejected = false;
    try { await connection.query("UPDATE QUAN_TRI_VIEN SET MaCapTren='00002' WHERE MaCanBo='00001'"); }
    catch (error) { rejected = error.errno === 1644 && error.sqlState === '45000'; }
    if (!rejected) throw new Error('Fresh trigger did not reject a cycle.');
    const [[mirror]] = await connection.query('SELECT COUNT(*) AS n FROM TV6_QTV_HIERARCHY_MIRROR WHERE MaCapTren IS NOT NULL');
    if (mirror.n !== 1) throw new Error('Fresh mirror was not updated.');
    console.log('Fresh TV6 demo schema, seed, 13 triggers, cycle rejection and mirror: PASS');
  } finally {
    if (created) await connection.query(`DROP DATABASE \`${name}\``);
    await connection.end();
  }
}

main().catch((error) => { console.error(error.code || error.message); process.exitCode = 1; });

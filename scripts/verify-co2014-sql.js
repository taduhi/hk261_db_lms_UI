'use strict';

// Installs only the upstream files 29 and 31 into a copied CO2014 test DB.
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

function statements(source) {
  let delimiter = ';';
  let pending = '';
  const result = [];
  for (const line of source.split(/\r?\n/)) {
    const change = line.trim().match(/^DELIMITER\s+(\S+)$/i);
    if (change) { delimiter = change[1]; continue; }
    if (/^USE\s+group_project\s*;/i.test(line.trim())) continue;
    pending += `${line}\n`;
    if (pending.trimEnd().endsWith(delimiter)) {
      result.push(pending.trimEnd().slice(0, -delimiter.length).trim());
      pending = '';
    }
  }
  if (pending.trim()) throw new Error('Unterminated upstream SQL statement.');
  return result.filter((statement) => statement.replace(/^\s*--.*$/gm, '').trim());
}

async function main() {
  const [source, name] = process.argv.slice(2);
  if (!source || !/^tv6_co2014_test_\d+_\d+$/.test(name || '')) throw new Error('Pass the checkout and the isolated CO2014 test database name.');
  const db = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: name,
    charset: 'utf8mb4', allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
  });
  try {
    const [[guard]] = await db.query('SELECT COUNT(*) AS n FROM NGUOI_DUNG');
    if (guard.n < 1) throw new Error('The CO2014 test copy has no imported data.');
    const part2Files = [
      '28_part2_1_sp_bai_tap.sql',
      '29_part2_4_functions.sql',
      '30_part2_2_1_triggers_business.sql',
      '31_part2_2_2_triggers_derived.sql',
      '32_part2_3_sp_queries.sql',
    ];
    for (const file of part2Files) {
      const fullPath = path.join(source, file);
      if (!fs.existsSync(fullPath)) {
        console.log(`Skipped missing ${file}`);
        continue;
      }
      const sql = fs.readFileSync(fullPath, 'utf8');
      const parts = statements(sql);
      for (let i = 0; i < parts.length; i++) {
        try { await db.query(parts[i]); }
        catch (error) { throw new Error(`${file} statement ${i + 1}: ${error.code || error.message}`); }
      }
      console.log(`Installed ${file}: ${parts.length} statements`);
    }
    const [[counts]] = await db.query(`SELECT
      (SELECT COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=DATABASE()) AS routines,
      (SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()) AS triggers`);
    const [[result]] = await db.query("SELECT fn_TinhDiemTrungBinhLop('240305','CO2013','261','A01') AS average");
    console.log(JSON.stringify({ database: name, ...counts, sampleAverage: result.average }));
  } finally { await db.end(); }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });

'use strict';

/**
 * Script khởi tạo & đồng bộ toàn bộ CSDL chính thức (group_project) từ thư mục CO2014:
 *   1. Tạo (hoặc làm mới nếu có --fresh) database DB_NAME (mặc định group_project)
 *   2. Nạp tuần tự 01_schema.sql -> 27_Sync_derived_attributes.sql
 *   3. Nạp tuần tự Phần 2: 28_ -> 29_ -> 30_ -> 31_ -> 32_ (đúng thứ tự phụ thuộc)
 *   4. Tạo 9 view tương thích (TV6_CO2014_*) không sửa đổi bất kỳ bảng/cột gốc nào
 *   5. Tùy chọn mật khẩu:
 *        --hash-existing-passwords : giữ nguyên mật khẩu trong 02_Data_nguoi_dung.sql và băm scrypt
 *        --reset-passwords         : đặt toàn bộ mật khẩu về Demo@12345 (băm scrypt) cho dễ demo
 *
 * Cách chạy (PowerShell từ hk261_db_lms_UI):
 *   node --env-file=.env scripts/setup-official-db.js ..\CO2014 --fresh --reset-passwords
 */
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { CO2014_COMPAT_VIEWS } = require('../server/schema-contract');
const { hashPassword } = require('../server/password');

function parseSqlStatements(source, targetDb) {
  let delimiter = ';';
  let pending = '';
  const result = [];
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.replace(/^\uFEFF/, '');
    const change = line.trim().match(/^DELIMITER\s+(\S+)$/i);
    if (change) { delimiter = change[1]; continue; }
    if (/^USE\s+group_project\s*;/i.test(line.trim())) continue;
    pending += `${line.replaceAll('group_project', targetDb)}\n`;
    if (pending.trimEnd().endsWith(delimiter)) {
      result.push(pending.trimEnd().slice(0, -delimiter.length).trim());
      pending = '';
    }
  }
  if (pending.replace(/^\s*--.*$/gm, '').trim()) throw new Error('Unterminated SQL statement.');
  return result.filter((stmt) => stmt.replace(/^\s*--.*$/gm, '').trim());
}

async function main() {
  const args = process.argv.slice(2);
  const sourceDir = args.find((a) => !a.startsWith('--')) || path.resolve(__dirname, '../../CO2014');
  const fresh = args.includes('--fresh');
  const resetPasswords = args.includes('--reset-passwords');
  const hashExisting = args.includes('--hash-existing-passwords');
  const dbName = process.env.DB_NAME || 'group_project';

  if (!fs.existsSync(path.join(sourceDir, '01_schema.sql'))) {
    throw new Error(`Không tìm thấy 01_schema.sql trong thư mục: ${sourceDir}`);
  }
  if (!/^[A-Za-z0-9_]+$/.test(dbName)) {
    throw new Error(`Tên database không hợp lệ: ${dbName}`);
  }

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    charset: 'utf8mb4',
    multipleStatements: true,
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
  });

  try {
    if (fresh) {
      console.log(`Đang làm mới database \`${dbName}\`...`);
      await conn.query(`DROP DATABASE IF EXISTS \`${dbName}\``);
    }
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await conn.query(`USE \`${dbName}\``);

    const part1Files = fs.readdirSync(sourceDir)
      .filter((f) => /^\d\d_.*\.sql$/i.test(f) && Number(f.slice(0, 2)) <= 27)
      .sort();
    for (const file of part1Files) {
      const sql = fs.readFileSync(path.join(sourceDir, file), 'utf8').replaceAll('group_project', dbName);
      await conn.query(sql);
      console.log(`✓ Imported ${file}`);
    }

    const part2Files = [
      '28_part2_1_sp_bai_tap.sql',
      '29_part2_4_functions.sql',
      '30_part2_2_1_triggers_business.sql',
      '31_part2_2_2_triggers_derived.sql',
      '32_part2_3_sp_queries.sql',
    ];
    for (const file of part2Files) {
      const fullPath = path.join(sourceDir, file);
      if (!fs.existsSync(fullPath)) {
        console.log(`- Bỏ qua (không tồn tại): ${file}`);
        continue;
      }
      const parts = parseSqlStatements(fs.readFileSync(fullPath, 'utf8'), dbName);
      for (let i = 0; i < parts.length; i++) {
        try {
          await conn.query(parts[i]);
        } catch (error) {
          throw new Error(`${file} (lệnh #${i + 1}): ${error.code || ''} ${error.sqlMessage || error.message}`);
        }
      }
      console.log(`✓ Installed ${file} (${parts.length} lệnh)`);
    }

    for (const [viewName, selectSql] of Object.entries(CO2014_COMPAT_VIEWS)) {
      await conn.query(`CREATE OR REPLACE VIEW \`${viewName}\` AS ${selectSql}`);
    }
    console.log(`✓ Created ${Object.keys(CO2014_COMPAT_VIEWS).length} compatibility views`);

    if (resetPasswords) {
      const demoHash = await hashPassword('Demo@12345');
      await conn.execute('UPDATE NGUOI_DUNG SET MatKhau = ?', [demoHash]);
      console.log('✓ Đã đặt toàn bộ mật khẩu về Demo@12345 (băm scrypt).');
    } else if (hashExisting) {
      const [users] = await conn.query('SELECT TenTaiKhoan, MatKhau FROM NGUOI_DUNG');
      for (const u of users) {
        if (!String(u.MatKhau || '').startsWith('scrypt:')) {
          const hashed = await hashPassword(u.MatKhau);
          await conn.execute('UPDATE NGUOI_DUNG SET MatKhau = ? WHERE TenTaiKhoan = ?', [hashed, u.TenTaiKhoan]);
        }
      }
      console.log(`✓ Đã băm scrypt mật khẩu gốc cho ${users.length} tài khoản.`);
    }

    const [[summary]] = await conn.query(`SELECT
      (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE') AS tables,
      (SELECT COUNT(*) FROM information_schema.VIEWS WHERE TABLE_SCHEMA = DATABASE()) AS views,
      (SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE()) AS triggers,
      (SELECT COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_TYPE = 'FUNCTION') AS functions,
      (SELECT COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_TYPE = 'PROCEDURE') AS procedures`);

    console.log('=== HOÀN TẤT KHỞI TẠO CSDL CHÍNH THỨC ===');
    console.log(JSON.stringify({ database: dbName, ...summary }, null, 2));
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('LỖI:', err.message);
    process.exitCode = 1;
  });
}

module.exports = { parseSqlStatements };

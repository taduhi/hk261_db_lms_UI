'use strict';

/**
 * Chạy toàn bộ 5 suite integration test với MySQL thật trên một bản sao CO2014 cách ly,
 * tự động nạp SQL 01-27, SQL Phần 2 (28-32), view/trigger tương thích TV6 và dọn DB tạm sau khi xong.
 *
 * Cách chạy (PowerShell từ hk261_db_lms_UI):
 *   npm.cmd run test:integration
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const mysql = require('mysql2/promise');

const INTEGRATION_SUITES = [
  'tests/tv1-co2014.integration.test.js',
  'tests/tv2-co2014.integration.test.js',
  'tests/tv3-co2014.integration.test.js',
  'tests/tv5-co2014.integration.test.js',
  'tests/tv6-co2014.integration.test.js',
  'tests/bugfixes-co2014.integration.test.js',
];

function extractTestDbName(stdoutText) {
  const lines = String(stdoutText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].startsWith('{')) continue;
    try {
      const parsed = JSON.parse(lines[i]);
      if (parsed && typeof parsed.database === 'string' && /^tv6_co2014_test_\d+_\d+$/.test(parsed.database)) {
        return parsed.database;
      }
    } catch (_) {
      // ignore non-JSON lines
    }
  }
  return '';
}

function runNodeScript(args, extraEnv, captureOutput = false) {
  const res = spawnSync(process.execPath, args, {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, ...extraEnv },
    encoding: 'utf8',
    stdio: captureOutput ? 'pipe' : 'inherit',
  });
  if (captureOutput) {
    if (res.stdout) process.stdout.write(res.stdout);
    if (res.stderr) process.stderr.write(res.stderr);
  }
  return res;
}

async function dropDatabaseIfTemporary(dbName, dbConfig) {
  if (!/^tv6_co2014_test_\d+_\d+$/.test(dbName || '')) return;
  let conn;
  try {
    conn = await mysql.createConnection({
      host: dbConfig.host,
      port: Number(dbConfig.port || 3306),
      user: dbConfig.user,
      password: dbConfig.password || '',
      allowPublicKeyRetrieval: dbConfig.allowPublicKeyRetrieval,
    });
    await conn.query(`DROP DATABASE IF EXISTS \`${dbName}\``);
    console.log(`✓ Đã dọn database test tạm: ${dbName}`);
  } finally {
    if (conn) await conn.end().catch(() => {});
  }
}

async function main() {
  const args = process.argv.slice(2);
  const keepDb = args.includes('--keep-db');
  const sourceArg = args.find((a) => !a.startsWith('--'));
  const sourceDir = path.resolve(__dirname, '..', sourceArg || '../CO2014');

  if (!fs.existsSync(path.join(sourceDir, '01_schema.sql'))) {
    throw new Error(`Không tìm thấy thư mục CO2014 hợp lệ (thiếu 01_schema.sql) tại: ${sourceDir}`);
  }

  const dbConfig = {
    host: process.env.DB_HOST || '127.0.0.1',
    port: String(process.env.DB_PORT || '3306'),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    allowPublicKeyRetrieval: (process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL || '1') === '1',
  };

  const baseDbEnv = {
    DB_HOST: dbConfig.host,
    DB_PORT: dbConfig.port,
    DB_USER: dbConfig.user,
    DB_PASSWORD: dbConfig.password,
    DB_ALLOW_PUBLIC_KEY_RETRIEVAL: dbConfig.allowPublicKeyRetrieval ? '1' : '0',
    DEMO_SCHEMA_ACK: 'I_UNDERSTAND',
  };

  let testDb = '';
  try {
    console.log(`1/4 Tạo bản sao database test từ ${sourceDir}...`);
    const imported = runNodeScript(
      ['scripts/import-co2014-reference.js', sourceDir],
      { ...baseDbEnv, DB_NAME: 'lms_tv6_demo' },
      true
    );
    if (imported.status !== 0) {
      throw new Error('Import CO2014 bản sao thất bại. Kiểm tra kết nối MySQL và file .env.');
    }
    testDb = extractTestDbName(imported.stdout);
    if (!testDb) {
      throw new Error('Không đọc được tên database test từ output của import-co2014-reference.js.');
    }

    console.log(`2/4 Cài đặt SQL Phần 2 (28-32) vào ${testDb}...`);
    const verified = runNodeScript(['scripts/verify-co2014-sql.js', sourceDir, testDb], baseDbEnv);
    if (verified.status !== 0) {
      throw new Error('Cài đặt SQL Phần 2 thất bại.');
    }

    console.log(`3/4 Cài view & trigger tương thích TV6 vào ${testDb}...`);
    const installed = runNodeScript(
      ['scripts/install-co2014-tv6-test.js', testDb, '--reset-test-passwords'],
      baseDbEnv
    );
    if (installed.status !== 0) {
      throw new Error('Cài view/trigger tương thích TV6 thất bại.');
    }

    console.log(`4/4 Chạy 5 suite MySQL integration tests trên ${testDb}...`);
    const testRun = runNodeScript(
      ['--test', '--test-concurrency=1', ...INTEGRATION_SUITES],
      { ...baseDbEnv, TV6_CO2014_TEST_DB: testDb }
    );
    process.exitCode = testRun.status ?? 1;
  } finally {
    if (testDb && !keepDb) {
      await dropDatabaseIfTemporary(testDb, dbConfig);
    } else if (testDb && keepDb) {
      console.log(`ℹ Giữ lại database test theo cờ --keep-db: ${testDb}`);
    }
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('LỖI:', err.message);
    process.exitCode = 1;
  });
}

module.exports = { INTEGRATION_SUITES, extractTestDbName };

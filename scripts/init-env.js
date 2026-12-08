'use strict';

/**
 * Công cụ tạo file .env nhanh cho các thành viên nhóm CO2014.
 * Tự động sinh SESSION_SECRET ngẫu nhiên >= 32 ký tự và kiểm tra kết nối MySQL.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline/promises');
const mysql = require('mysql2/promise');

const PLACEHOLDER_SECRET = 'replace-with-a-random-secret-at-least-32-characters';

const DEFAULT_ENV = Object.freeze({
  NODE_ENV: 'development',
  PORT: '3087',
  DB_HOST: '127.0.0.1',
  DB_PORT: '3306',
  DB_USER: 'root',
  DB_PASSWORD: '',
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: '1',
  TV6_SCHEMA_KIND: 'official',
  DB_NAME: 'group_project',
  ALLOW_PLAINTEXT_SEED_PASSWORDS: '1',
  DEMO_SCHEMA_ACK: 'I_UNDERSTAND',
  SESSION_SECRET: '',
  SESSION_MAX_AGE_MS: '28800000',
});

function generateSecret() {
  return crypto.randomBytes(32).toString('hex');
}

function parseEnvText(text = '') {
  const result = {};
  for (const rawLine of String(text).split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim();
    if (key) result[key] = value;
  }
  return result;
}

function normalizeEnvValues(values = {}) {
  const merged = { ...DEFAULT_ENV, ...values };
  const rawSecret = String(merged.SESSION_SECRET || '').trim();
  merged.SESSION_SECRET =
    !rawSecret || rawSecret === PLACEHOLDER_SECRET || rawSecret.length < 32
      ? generateSecret()
      : rawSecret;
  return merged;
}

function buildEnvContent(values = {}) {
  const env = normalizeEnvValues(values);
  return [
    '# Cấu hình môi trường local BK-LMS (không commit file này lên Git)',
    `NODE_ENV=${env.NODE_ENV}`,
    `PORT=${env.PORT}`,
    '',
    '# Kết nối MySQL 8.0 trên máy local',
    `DB_HOST=${env.DB_HOST}`,
    `DB_PORT=${env.DB_PORT}`,
    `DB_USER=${env.DB_USER}`,
    `DB_PASSWORD=${env.DB_PASSWORD}`,
    `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=${env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL}`,
    '',
    '# Chế độ kết nối DB (official = chạy trực tiếp trên group_project)',
    `TV6_SCHEMA_KIND=${env.TV6_SCHEMA_KIND}`,
    `DB_NAME=${env.DB_NAME}`,
    '',
    '# Bật =1 nếu giữ mật khẩu plaintext trong 02_Data_nguoi_dung.sql',
    `ALLOW_PLAINTEXT_SEED_PASSWORDS=${env.ALLOW_PLAINTEXT_SEED_PASSWORDS}`,
    '',
    '# Cần đặt I_UNDERSTAND nếu dùng chế độ demo hoặc bản sao test co2014',
    `DEMO_SCHEMA_ACK=${env.DEMO_SCHEMA_ACK}`,
    '',
    '# Chuỗi bí mật ký cookie phiên đăng nhập (>= 32 ký tự)',
    `SESSION_SECRET=${env.SESSION_SECRET}`,
    `SESSION_MAX_AGE_MS=${env.SESSION_MAX_AGE_MS}`,
    '',
  ].join('\n');
}

function createEnvFile({ outputPath, values = {}, force = false }) {
  const resolvedPath = path.resolve(outputPath);
  if (fs.existsSync(resolvedPath) && !force) {
    return { written: false, reason: 'EXISTS', path: resolvedPath };
  }
  const normalized = normalizeEnvValues(values);
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  fs.writeFileSync(resolvedPath, buildEnvContent(normalized), 'utf8');
  return { written: true, path: resolvedPath, values: normalized };
}

function parseCliArgs(argv = []) {
  const opts = {
    defaults: false,
    force: false,
    check: true,
    outputPath: path.resolve(__dirname, '../.env'),
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--defaults') opts.defaults = true;
    else if (arg === '--force') opts.force = true;
    else if (arg === '--no-check') opts.check = false;
    else if (arg === '--output' && argv[i + 1]) {
      opts.outputPath = path.resolve(argv[++i]);
    } else if (arg.startsWith('--output=')) {
      opts.outputPath = path.resolve(arg.slice('--output='.length));
    }
  }
  return opts;
}

async function promptValues(existing = {}, outputPath) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const ask = async (label, key, isSecret = false) => {
      const defVal = existing[key] ?? DEFAULT_ENV[key] ?? '';
      const hint = isSecret ? (defVal ? 'đã có, Enter để giữ' : 'để trống nếu không có') : defVal;
      const ans = await rl.question(`${label} [${hint}]: `);
      const trimmed = ans.trim();
      return trimmed === '' ? defVal : trimmed;
    };

    console.log('=== Thiết lập file .env cho BK-LMS (CO2014) ===');
    console.log('Nhấn Enter để giữ giá trị mặc định trong dấu [...].\n');

    const values = { ...DEFAULT_ENV, ...existing };
    values.DB_HOST = await ask('MySQL Host (DB_HOST)', 'DB_HOST');
    values.DB_PORT = await ask('MySQL Port (DB_PORT - local thường 3306, Docker thường 13306)', 'DB_PORT');
    values.DB_USER = await ask('MySQL User (DB_USER)', 'DB_USER');
    values.DB_PASSWORD = await ask('MySQL Password (DB_PASSWORD)', 'DB_PASSWORD', true);
    values.DB_NAME = await ask('Tên Database chính thức (DB_NAME)', 'DB_NAME');
    values.PORT = await ask('Cổng Web Server (PORT)', 'PORT');

    let shouldOverwrite = true;
    if (fs.existsSync(outputPath)) {
      const confirm = (await rl.question(`\nFile ${path.basename(outputPath)} đã tồn tại. Ghi đè? (y/N): `)).trim().toLowerCase();
      shouldOverwrite = confirm === 'y' || confirm === 'yes';
    }
    return { values, shouldOverwrite };
  } finally {
    rl.close();
  }
}

async function checkMysqlConnection(env) {
  let conn;
  try {
    conn = await mysql.createConnection({
      host: env.DB_HOST,
      port: Number(env.DB_PORT || 3306),
      user: env.DB_USER,
      password: env.DB_PASSWORD || '',
      connectTimeout: 4000,
      allowPublicKeyRetrieval: env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
    });
    const [[row]] = await conn.query('SELECT VERSION() AS version');
    console.log(`✓ Kết nối MySQL thành công (MySQL ${row.version}).`);
    return true;
  } catch (error) {
    console.warn(`! Chưa kết nối được MySQL (${error.code || error.message}).`);
    console.warn('  Kiểm tra lại DB_PASSWORD trong .env, đảm bảo service MySQL80 đang chạy (hoặc Docker port đúng).');
    return false;
  } finally {
    if (conn) await conn.end().catch(() => {});
  }
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const existing = fs.existsSync(opts.outputPath)
    ? parseEnvText(fs.readFileSync(opts.outputPath, 'utf8'))
    : {};

  let values = { ...DEFAULT_ENV, ...existing };
  let forceWrite = opts.force;

  if (!opts.defaults) {
    const prompted = await promptValues(existing, opts.outputPath);
    values = prompted.values;
    if (!prompted.shouldOverwrite) {
      console.log('Đã hủy ghi đè. Giữ nguyên file .env hiện có.');
      return;
    }
    forceWrite = true;
  }

  const res = createEnvFile({ outputPath: opts.outputPath, values, force: forceWrite });
  if (!res.written) {
    console.error(`File ${res.path} đã tồn tại (thêm --force nếu muốn ghi đè).`);
    process.exitCode = 1;
    return;
  }

  console.log(`✓ Đã tạo ${res.path} (mode=${res.values.TV6_SCHEMA_KIND}, db=${res.values.DB_NAME}, port=${res.values.PORT}).`);
  if (opts.check) {
    await checkMysqlConnection(res.values);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('LỖI:', err.message);
    process.exitCode = 1;
  });
}

module.exports = {
  DEFAULT_ENV,
  PLACEHOLDER_SECRET,
  generateSecret,
  parseEnvText,
  normalizeEnvValues,
  buildEnvContent,
  createEnvFile,
  parseCliArgs,
};

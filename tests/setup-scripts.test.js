'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { parseEnvText, buildEnvContent, PLACEHOLDER_SECRET } = require('../scripts/init-env');
const { extractTestDbName } = require('../scripts/test-integration-co2014');
const { readConfig } = require('../server/config');

test('init-env helpers generate valid official config accepted by readConfig', () => {
  const content = buildEnvContent({
    DB_PASSWORD: 'sample-local-password',
    SESSION_SECRET: PLACEHOLDER_SECRET,
  });
  const parsed = parseEnvText(content);
  const cfg = readConfig(parsed);

  assert.equal(cfg.schemaKind, 'official');
  assert.equal(cfg.db.database, 'group_project');
  assert.equal(cfg.port, 3087);
  assert.equal(cfg.db.password, 'sample-local-password');
  assert.equal(cfg.allowPlaintextSeedPasswords, true);
  assert.ok(cfg.sessionSecret.length >= 32);
  assert.notEqual(cfg.sessionSecret, PLACEHOLDER_SECRET);
});

test('init-env CLI writes env file and refuses overwrite without --force', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bklms-env-'));
  const targetEnv = path.join(tempDir, '.env');
  const scriptPath = path.resolve(__dirname, '../scripts/init-env.js');

  try {
    const first = spawnSync(
      process.execPath,
      [scriptPath, '--defaults', '--no-check', '--output', targetEnv],
      { encoding: 'utf8' }
    );
    assert.equal(first.status, 0, first.stderr || first.stdout);
    assert.ok(fs.existsSync(targetEnv));

    const firstText = fs.readFileSync(targetEnv, 'utf8');
    const parsed = parseEnvText(firstText);
    assert.equal(parsed.TV6_SCHEMA_KIND, 'official');
    assert.equal(parsed.DB_NAME, 'group_project');

    const second = spawnSync(
      process.execPath,
      [scriptPath, '--defaults', '--no-check', '--output', targetEnv],
      { encoding: 'utf8' }
    );
    assert.notEqual(second.status, 0);
    assert.equal(fs.readFileSync(targetEnv, 'utf8'), firstText);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('extractTestDbName parses JSON summary line from reference importer', () => {
  const sampleOut = [
    'Imported 01_schema.sql',
    'Imported 27_Sync_derived_attributes.sql',
    '{"database":"tv6_co2014_test_1234_1760000000000","users":19}',
  ].join('\n');
  assert.equal(extractTestDbName(sampleOut), 'tv6_co2014_test_1234_1760000000000');
  assert.equal(extractTestDbName('{"database":"group_project"}'), '');
});

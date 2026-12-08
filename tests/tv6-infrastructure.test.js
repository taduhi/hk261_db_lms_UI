'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readConfig } = require('../server/config');
const { fromMysql } = require('../server/errors');
const { withTransaction } = require('../server/db');

test('configuration requires database identity and a strong session secret', () => {
  assert.throws(() => readConfig({}), /DB_HOST, DB_USER, DB_NAME, SESSION_SECRET/);
  const base = { DB_HOST: '127.0.0.1', DB_USER: 'lms', DB_NAME: 'demo', SESSION_SECRET: 'x'.repeat(32) };
  assert.equal(readConfig(base).db.database, 'demo');
  assert.throws(() => readConfig({ ...base, SESSION_SECRET: 'short' }), /32 characters/);
});

test('database failures map to safe HTTP errors while retaining SIGNAL text', () => {
  const signal = fromMysql({ errno: 1644, sqlState: '45000', sqlMessage: 'Không thể tạo chu trình.' });
  assert.equal(signal.status, 409);
  assert.equal(signal.code, 'BUSINESS_RULE');
  assert.equal(signal.message, 'Không thể tạo chu trình.');
  assert.equal(fromMysql({ code: 'ER_DUP_ENTRY' }).code, 'DUPLICATE');
  assert.equal(fromMysql({ errno: 1451 }).code, 'REFERENCED_RECORD');
  assert.equal(fromMysql({ errno: 1452 }).code, 'INVALID_REFERENCE');
  assert.equal(fromMysql({ code: 'ER_NO_SUCH_TABLE' }).status, 503);
  assert.equal(fromMysql({ code: 'ER_BAD_FIELD_ERROR' }).status, 503);
  assert.equal(fromMysql(new Error('secret SQL and connection details')).message, 'An unexpected server error occurred.');
});

test('transaction commits and releases its connection after success', async () => {
  const calls = [];
  const connection = {
    beginTransaction: async () => calls.push('begin'),
    commit: async () => calls.push('commit'),
    rollback: async () => calls.push('rollback'),
    release: () => calls.push('release'),
  };
  const pool = { getConnection: async () => connection };
  const value = await withTransaction(async (conn) => { assert.equal(conn, connection); return 42; }, pool);
  assert.equal(value, 42);
  assert.deepEqual(calls, ['begin', 'commit', 'release']);
});

test('transaction rolls back and releases its connection after failure', async () => {
  const calls = [];
  const connection = {
    beginTransaction: async () => calls.push('begin'),
    commit: async () => calls.push('commit'),
    rollback: async () => calls.push('rollback'),
    release: () => calls.push('release'),
  };
  const pool = { getConnection: async () => connection };
  const expected = new Error('operation failed');
  await assert.rejects(withTransaction(async () => { throw expected; }, pool), (error) => error === expected);
  assert.deepEqual(calls, ['begin', 'rollback', 'release']);
});

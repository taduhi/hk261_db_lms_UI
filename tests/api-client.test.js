'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const source = readFileSync(require.resolve('../assets/api-client.js'), 'utf8');
function client(fetch) {
  const window = {};
  runInNewContext(source, { window, fetch });
  return window.LMS_API;
}
test('API client obtains session CSRF before a write and sends JSON credentials', async () => {
  const calls = [];
  const api = client(async (path, options) => {
    calls.push({ path, options });
    return { ok: true, json: async () => ({ data: path.endsWith('/session') ? { csrfToken: 'test-token' } : { ok: true } }) };
  });
  await api.request('/users', { method: 'POST', body: { account: 'test' } });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].path, '/api/auth/session');
  assert.equal(calls[1].options.headers['X-CSRF-Token'], 'test-token');
  assert.equal(calls[1].options.credentials, 'same-origin');
  assert.equal(calls[1].options.body, '{"account":"test"}');
});
test('API client retains SIGNAL message and refuses network/static-server fallbacks', async () => {
  const api = client(async () => ({ ok: false, status: 409, json: async () => ({ error: { code: 'BUSINESS_RULE', message: 'Không thể tạo chu trình.' } }) }));
  await assert.rejects(api.request('/subjects'), error => error.status === 409 && error.code === 'BUSINESS_RULE' && error.message === 'Không thể tạo chu trình.');
  const offline = client(async () => { throw new Error('offline'); });
  await assert.rejects(offline.request('/auth/session'), /Không kết nối/);
  const staticServer = client(async () => ({ ok: true, json: async () => { throw new Error('HTML'); } }));
  await assert.rejects(staticServer.request('/auth/session'), /API hợp lệ/);
});

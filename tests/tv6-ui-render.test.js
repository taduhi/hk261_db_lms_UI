'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const source = readFileSync(require.resolve('../assets/app.js'), 'utf8');
const admin = { account: 'demo.admin01', ho: 'Demo', ten: 'Admin', name: 'Demo Admin', role: 'Quản trị viên', roleKey: 'admin', code: '00001', phones: [], status: 'Active', email: 'admin@example.test' };

// Template-level harness, not a browser test. No desktop input is generated.
async function renderPage(role, page, user, fail = false) {
  const events = {};
  const calls = [];
  const body = { dataset: { role, page, root: role ? '../' : '' }, innerHTML: '' };
  const document = {
    body, querySelector: () => null, querySelectorAll: () => [],
    addEventListener: (name, listener) => { (events[name] ||= []).push(listener); },
  };
  const window = { LMS_API: { request: async path => {
    calls.push(path);
    if (fail) throw new Error('API offline');
    if (path === '/auth/session') return { user, csrfToken: 'test-token', demo: true };
    if (path === '/users') return [admin];
    if (path === '/subjects') return [{ code: 'CO2013', name: 'Cơ sở dữ liệu thử', admins: ['00001'], classCount: 0, departmentCode: 'MT' }];
    if (path === '/departments') return [{ code: 'MT', name: 'Khoa thử' }];
    if (path === '/me') return user;
    if (path === '/my-classes') return [{ subject: 'CO2013', term: '261', name: 'A01', subjectName: 'Môn thử', status: 'Đang học' }];
    throw new Error('Unexpected API request: ' + path);
  } } };
  const location = { search: '', origin: 'http://localhost:3086', replace: () => {} };
  runInNewContext(source, { document, window, location, URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, console });
  await events.DOMContentLoaded[0]();
  return { html: body.innerHTML, calls };
}
test('TV6 admin user and subject templates render authorized API data without mock credentials', async () => {
  for (const page of ['users', 'user-create', 'user-edit', 'subjects', 'subject-create']) {
    const result = await renderPage('admin', page, admin);
    assert.match(result.html, /MYSQL THỬ NGHIỆM/);
    assert.doesNotMatch(result.html, /Chưa tải được dữ liệu|undefined|NaN/);
    assert.ok(result.calls.includes('/users'));
    assert.doesNotMatch(result.html, /data-reset-demo|data-demo-pass/);
  }
});
test('TV6 student profile and lecturer landing render server DTOs', async () => {
  const student = { ...admin, role: 'Sinh viên', roleKey: 'student', code: '230001' };
  const profile = await renderPage('student', 'profile', student);
  assert.match(profile.html, /form-profile/);
  assert.match(profile.html, /Kết quả học tập/);
  assert.ok(profile.calls.includes('/me'));
  const classes = await renderPage('lecturer', 'courses', { ...admin, roleKey: 'lecturer', role: 'Giảng viên' });
  assert.match(classes.html, /Môn thử/);
  assert.ok(classes.calls.includes('/my-classes'));
});
test('TV6 fails visibly on API errors and isolates unfinished modules', async () => {
  const offline = await renderPage('', 'login', null, true);
  assert.match(offline.html, /Chưa tải được dữ liệu/);
  assert.doesNotMatch(offline.html, /demo-pass|phuong.buimilsia/);
  const student = { ...admin, role: 'Sinh viên', roleKey: 'student', code: '230001' };
  const otherModule = await renderPage('student', 'unmapped-module', student);
  assert.match(otherModule.html, /Chức năng chưa tích hợp/);
  const login = await renderPage('', 'login', null);
  assert.match(login.html, /data-login/);
});

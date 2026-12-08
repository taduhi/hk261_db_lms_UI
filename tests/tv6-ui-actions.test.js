'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const source = readFileSync(require.resolve('../assets/app.js'), 'utf8');
const admin = { account: 'demo.admin01', email: 'admin01@example.test', ho: 'Demo', ten: 'Admin',
  name: 'Demo Admin', role: 'Quản trị viên', roleKey: 'admin', code: '00001', phones: [], status: 'Active' };

async function harness(role, page, request) {
  const listeners = {};
  const body = { dataset: { role, page, root: role ? '../' : '' }, innerHTML: '' };
  const loginError = { textContent: '', classList: { remove() {} } };
  const insertedFields = [];
  const departmentControl = { className: '' };
  const subjectForm = {
    dataset: { edit: '' },
    querySelector(selector) {
      if (selector === '.form-grid') return { insertAdjacentHTML: (_position, html) => insertedFields.push(html) };
      if (selector === '[name="departmentCode"]') return departmentControl;
      return null;
    },
  };
  const document = {
    body,
    querySelector(selector) {
      if (selector === '#login-error' && page === 'login') return loginError;
      if (selector === '#form-subject' && body.innerHTML.includes('id="form-subject"')) return subjectForm;
      return null;
    },
    querySelectorAll: () => [],
    addEventListener: (name, callback) => { (listeners[name] ||= []).push(callback); },
  };
  const location = { origin: 'http://127.0.0.1:3086', search: '', href: '', replace(value) { this.href = value; } };
  const window = { LMS_API: { request } };
  runInNewContext(source, { document, window, location, URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, console, confirm: () => true });
  await listeners.DOMContentLoaded[0]();
  return {
    body, location, loginError, insertedFields, departmentControl,
    async submit(form) {
      listeners.submit[0]({ target: form, preventDefault() {}, stopImmediatePropagation() {} });
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

function form(id, values, attributes = [], dataset = {}) {
  const controls = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { value }]));
  return {
    id, dataset, elements: { ...controls, namedItem: (name) => controls[name] || null },
    hasAttribute: (name) => attributes.includes(name), matches: (selector) => selector === 'form',
    querySelectorAll: () => [],
  };
}

test('login 401 keeps the form visible and does not redirect', async () => {
  const calls = [];
  const ui = await harness('', 'login', async (path, options) => {
    calls.push({ path, options });
    if (path === '/auth/session') return { user: null, csrfToken: 'csrf', demo: true };
    const error = new Error('Wrong password'); error.status = 401; throw error;
  });
  const login = form('', { user: 'demo.admin01', pass: 'wrong' }, ['data-login']);
  await ui.submit(login);
  assert.equal(calls.at(-1).path, '/auth/login');
  assert.equal(calls.at(-1).options.body.identifier, 'demo.admin01');
  assert.equal(ui.location.href, '');
  assert.match(ui.body.innerHTML, /data-login/);
  assert.equal(ui.loginError.textContent, 'Wrong password');
  assert.equal(login.dataset.busy, undefined);
});

test('user create submits roleKey and the role-specific code to the API', async () => {
  const calls = [];
  const ui = await harness('admin', 'user-create', async (path, options) => {
    calls.push({ path, options });
    if (path === '/auth/session') return { user: admin, csrfToken: 'csrf', demo: true };
    if (path === '/users') return [admin];
    return { ok: true, user: admin };
  });
  await ui.submit(form('form-user-create', {
    role: 'lecturer', status: 'Active', account: 'teacher.test', email: 'teacher@example.test',
    ho: 'Demo', ten: 'Teacher', password: 'Demo@12345', teacherCode: '180009', managerAdminCode: '00001',
  }));
  const write = calls.find((call) => call.path === '/users' && call.options?.method === 'POST');
  assert.equal(write.options.body.roleKey, 'lecturer');
  assert.equal(write.options.body.code, '180009');
  assert.equal(ui.location.href, 'users.html');
});

test('subject form inserts a department field and submits departments with QTV codes', async () => {
  const calls = [];
  const ui = await harness('admin', 'subject-create', async (path, options) => {
    calls.push({ path, options });
    if (path === '/auth/session') return { user: admin, csrfToken: 'csrf', demo: true };
    if (path === '/users') return [admin];
    if (path === '/subjects') return [];
    if (path === '/departments') return [{ code: 'DEMO-KHOA', name: 'Khoa Demo' }];
    return { ok: true };
  });
  assert.match(ui.insertedFields.join(''), /name="departmentCode" required/);
  assert.match(ui.insertedFields.join(''), /DEMO-KHOA/);
  assert.equal(ui.departmentControl.className, 'form-select');
  const subject = form('form-subject', { code: 'CO2014', name: 'Cơ sở dữ liệu', departmentCode: 'DEMO-KHOA', admins: '' });
  subject.elements.admins.selectedOptions = [{ value: '00001' }];
  await ui.submit(subject);
  const write = calls.find((call) => call.path === '/subjects' && call.options?.method === 'POST');
  assert.equal(write.options.body.departmentCode, 'DEMO-KHOA');
  assert.equal(write.options.body.admins[0], '00001');
  assert.equal(ui.location.href, 'subjects.html');
});

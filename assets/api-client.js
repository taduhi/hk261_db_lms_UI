/* TV6: MySQL demo API. Network failures never fall back to localStorage. */
(function () {
  'use strict';
  let csrfToken = '';
  async function request(path, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    if (method !== 'GET' && !csrfToken) await request('/auth/session');
    const headers = { Accept: 'application/json', ...options.headers };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (method !== 'GET') headers['X-CSRF-Token'] = csrfToken;
    let response;
    try {
      response = await fetch('/api' + path, {
        ...options, method, headers, credentials: 'same-origin',
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      });
    } catch (_) {
      throw new Error('Không kết nối được server. Hãy chạy backend và mở trang qua địa chỉ HTTP của ứng dụng.');
    }
    let payload;
    try { payload = await response.json(); }
    catch (_) { throw new Error('Server chưa cung cấp API hợp lệ. Hãy chạy ứng dụng bằng npm start.'); }
    if (!response.ok) {
      const error = new Error(payload.error?.message || 'Không thực hiện được thao tác.');
      error.status = response.status;
      error.code = payload.error?.code;
      error.fields = payload.error?.fields;
      if (response.status === 403 && error.code === 'CSRF_INVALID') csrfToken = '';
      throw error;
    }
    if (!Object.prototype.hasOwnProperty.call(payload, 'data')) throw new Error('Phản hồi API thiếu dữ liệu.');
    if (payload.data?.csrfToken) csrfToken = payload.data.csrfToken;
    return payload.data;
  }
  window.LMS_API = Object.freeze({ request });
})();

'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runInNewContext } = require('node:vm');

const { createApp } = require('../server/app');
const { hashPassword } = require('../server/password');
const { buildGeneratedFile } = require('../server/files');

test('buildGeneratedFile produces valid PDF, DOCX, ZIP, and SQL payloads', () => {
  const pdf = buildGeneratedFile({
    filename: 'CO2013_261_BTL2_Description.pdf',
    title: 'BTL2: Cài đặt Trigger và Stored Procedure',
    courseLabel: 'CO2013 · HK261 · A01',
    category: 'Đề bài',
    details: ['Trọng số: 30%'],
  });
  assert.equal(pdf.contentType, 'application/pdf');
  const pdfStr = pdf.buffer.toString('latin1');
  assert.match(pdfStr, /^%PDF-1\.4/);
  assert.match(pdfStr, /%%EOF\s*$/);
  assert.match(pdfStr, /CO2013_261_BTL2_Description\.pdf/);

  const docx = buildGeneratedFile({ filename: 'template.docx', title: 'Mẫu báo cáo', courseLabel: 'CO2013 · HK261 · A01' });
  assert.equal(docx.buffer[0], 0x50);
  assert.equal(docx.buffer[1], 0x4b);

  const zip = buildGeneratedFile({ filename: 'starter.zip', title: 'Starter', courseLabel: 'CO2013 · HK261 · A01' });
  assert.equal(zip.buffer[0], 0x50);
  assert.equal(zip.buffer[1], 0x4b);

  const sql = buildGeneratedFile({ filename: 'schema.sql', title: 'Schema', courseLabel: 'CO2013 · HK261 · A01' });
  assert.match(sql.buffer.toString('utf8'), /-- BK-LMS: Schema/);
});

test('GET /api/files/download and POST /api/files/upload enforce access control and serve real files', async () => {
  const hash = await hashPassword('Demo@12345');
  const tmpUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'bklms-uploads-'));

  const users = [
    { account: 'phong.gv', email: 'phong@example.test', ho: 'Vũ Văn', ten: 'Phong', passwordHash: hash, status: 'Active', adminCode: null, lecturerCode: '180115', studentCode: null, managerAdminCode: null },
    { account: 'anh.sv', email: 'anh@example.test', ho: 'Trần', ten: 'Anh', passwordHash: hash, status: 'Active', adminCode: null, lecturerCode: null, studentCode: '240019', managerAdminCode: null },
    { account: 'ngoai.sv', email: 'ngoai@example.test', ho: 'Ngoài', ten: 'Lớp', passwordHash: hash, status: 'Active', adminCode: null, lecturerCode: null, studentCode: '259999', managerAdminCode: null },
  ];
  const enrollments = new Set(['240019|CO2013|261|A01']);

  const pool = {
    async execute(sql, params = []) {
      const q = String(sql).replace(/\s+/g, ' ').trim();
      if (q.includes('SELECT u.TenTaiKhoan account FROM')) {
        const id = String(params[0] || '').toLowerCase();
        const found = users.filter((u) => u.account.toLowerCase() === id || u.email.toLowerCase() === id || u.studentCode === params[4] || u.lecturerCode === params[3]);
        return [found.map((u) => ({ account: u.account }))];
      }
      if (q.includes('SELECT u.TenTaiKhoan account, u.Email email')) {
        const acc = params[0];
        return [users.filter((u) => u.account === acc)];
      }
      if (q.includes('SELECT SoDienThoai phone FROM')) {
        return [[]];
      }
      if (q.includes('SELECT 1 FROM') && q.includes('MaGiangVien=?')) {
        const [maMon, hocKy, tenLop, maGv] = params;
        return [maMon === 'CO2013' && hocKy === '261' && tenLop === 'A01' && maGv === '180115' ? [{ 1: 1 }] : []];
      }
      if (q.includes('SELECT 1 FROM') && q.includes('MSSV=?')) {
        const [maMon, hocKy, tenLop, mssv] = params;
        return [enrollments.has(`${mssv}|${maMon}|${hocKy}|${tenLop}`) ? [{ 1: 1 }] : []];
      }
      if (q.includes('classCount')) {
        return [[{ subject: 'CO2013', term: '261', name: 'A01', status: 'Đang học', classCount: 1, teacherCode: '180115', subjectName: 'Hệ CSDL', teacherName: 'Vũ Văn Phong' }]];
      }
      return [[]];
    },
    async query(sql, params = []) {
      const q = String(sql).replace(/\s+/g, ' ').trim();
      if (q.startsWith('CALL sp_TimKiemBaiTapTheoLop')) {
        return [[[{
          MaBaiTap: 'CO2013_261_A01_BT02', TenBaiTap: 'BTL2', MoTa: 'Nộp SQL',
          ThoiGianDang: '2026-11-12 08:00:00', HanNop: '2026-12-05 23:59:00',
          TrongSo: 30, LoaiBaiTap: 'BAI_NOP_FILE',
        }], { affectedRows: 0 }]];
      }
      if (q.includes('FROM TEP_BAI_TAP')) {
        return [[{ MaBaiTap: 'CO2013_261_A01_BT02', TepDinhKem: 'CO2013_261_BTL2_Description.pdf' }]];
      }
      if (q.includes('FROM NOI_DUNG_BAI_NOP')) {
        const [maMon, hocKy, tenLop, maBt] = params;
        if (q.includes('WHERE MSSV_6 = ?')) {
          const [mssv] = params;
          return [mssv === '240019' ? [{ NoiDungBaiNop: 'anh_secret_report.pdf' }] : []];
        }
        if (maMon === 'CO2013' && hocKy === '261' && tenLop === 'A01' && maBt === 'CO2013_261_A01_BT02') {
          return [[{ mssv: '240019', content: 'anh_secret_report.pdf' }]];
        }
        return [[]];
      }
      if (q.includes('FROM NOP_BAI')) {
        const [mssv] = params;
        return [mssv === '240019' ? [{ TrangThaiNop: 'Đã nộp', ThoiGianNop: '2026-12-01 10:00:00', DiemSo: null }] : []];
      }
      if (q.includes('FROM BAI_TAP bt')) {
        return [[{
          MaBaiTap: 'CO2013_261_A01_BT02', TenBaiTap: 'BTL2', MoTa: 'Nộp SQL',
          ThoiGianDang: '2026-11-12 08:00:00', HanNop: '2026-12-05 23:59:00',
          TrongSo: 30, MaGiangVien_6: '180115', LoaiBaiTap: 'BAI_NOP_FILE', ConHanNop: 1,
        }]];
      }
      return [[]];
    },
  };

  const app = createApp({
    pool,
    config: {
      env: 'test',
      db: { database: 'group_project' },
      demoSchemaAck: '',
      schemaKind: 'official',
      sessionSecret: 'files-download-test-secret-0123456789abcdef',
      sessionMaxAgeMs: 60_000,
    },
    rootDir: path.resolve(__dirname, '..'),
  });
  // Override uploadsDir cleanly through route call? Instead check app's default uploads dir cleanup or test download directly:
  const server = app.listen(0, '127.0.0.1');
  await new Promise((res, rej) => { server.once('listening', res); server.once('error', rej); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const uploadedTestFile = path.resolve(__dirname, '..', 'uploads', 'CO2013_261_A01', 'CO2013_261_BTL2_Description.pdf');

  try {
    async function login(identifier) {
      let cookie = '';
      let csrf = '';
      async function fetchWithSession(url, method = 'GET', body) {
        const res = await fetch(base + url, {
          method,
          headers: {
            ...(cookie ? { Cookie: cookie } : {}),
            ...(method !== 'GET' ? { 'X-CSRF-Token': csrf } : {}),
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        const sc = res.headers.getSetCookie?.().find((v) => v.startsWith('lms.sid='));
        if (sc) cookie = sc.split(';', 1)[0];
        return res;
      }
      const sRes = await fetchWithSession('/api/auth/session');
      const sJson = await sRes.json();
      csrf = sJson.data?.csrfToken || '';
      const lRes = await fetchWithSession('/api/auth/login', 'POST', { identifier, password: 'Demo@12345' });
      assert.equal(lRes.status, 200);
      const lJson = await lRes.json();
      if (lJson.data?.csrfToken) csrf = lJson.data.csrfToken;
      return fetchWithSession;
    }

    // 1. Unauthenticated -> 401
    const unauth = await fetch(`${base}/api/files/download?subject=CO2013&term=261&name=A01&file=CO2013_261_BTL2_Description.pdf`);
    assert.equal(unauth.status, 401);

    // 2. Outside student -> 403
    const outsider = await login('259999');
    const forbid = await outsider('/api/files/download?subject=CO2013&term=261&name=A01&file=CO2013_261_BTL2_Description.pdf');
    assert.equal(forbid.status, 403);

    // 3. Enrolled student -> 200 real PDF
    const stu = await login('240019');
    const dlPdf = await stu('/api/files/download?subject=CO2013&term=261&name=A01&file=CO2013_261_BTL2_Description.pdf');
    assert.equal(dlPdf.status, 200);
    assert.equal(dlPdf.headers.get('content-type'), 'application/pdf');
    assert.match(dlPdf.headers.get('content-disposition') || '', /attachment;.*CO2013_261_BTL2_Description\.pdf/);
    const buf = Buffer.from(await dlPdf.arrayBuffer());
    assert.match(buf.toString('latin1'), /^%PDF-1\.4/);

    // 4. Unknown file -> 404
    const missing = await stu('/api/files/download?subject=CO2013&term=261&name=A01&file=not_in_db.pdf');
    assert.equal(missing.status, 404);

    // 5. Lecturer uploads real PDF bytes -> download serves exact uploaded bytes
    const lec = await login('180115');
    const customBytes = Buffer.from('%PDF-1.4\n% CustomUploadedPDF\n%%EOF\n', 'latin1');
    const upRes = await lec('/api/files/upload', 'POST', {
      subject: 'CO2013', term: '261', name: 'A01',
      filename: 'CO2013_261_BTL2_Description.pdf',
      contentBase64: customBytes.toString('base64'),
    });
    assert.equal(upRes.status, 201);
    const dlUploaded = await stu('/api/files/download?subject=CO2013&term=261&name=A01&file=CO2013_261_BTL2_Description.pdf');
    assert.equal(dlUploaded.status, 200);
    assert.deepEqual(Buffer.from(await dlUploaded.arrayBuffer()), customBytes);
  } finally {
    await new Promise((res) => server.close(res));
    if (fs.existsSync(uploadedTestFile)) fs.unlinkSync(uploadedTestFile);
    fs.rmSync(tmpUploads, { recursive: true, force: true });
  }
});

test('UI renders consistent breadcrumbs, personal grade button wording, and real file download links', async () => {
  const source = fs.readFileSync(require.resolve('../assets/app.js'), 'utf8');
  const student = { account: 'anh', ho: 'Trần', ten: 'Anh', name: 'Trần Anh', role: 'Sinh viên', roleKey: 'student', code: '240019', phones: [], status: 'Active', email: 'anh@example.test' };
  const cls = [{ subject: 'CO2013', term: '261', name: 'A01', status: 'Đang học', classCount: 4, subjectName: 'Hệ Cơ sở Dữ liệu', teacherName: 'Vũ Văn Phong' }];

  async function render(page, routes, search = '?c=CO2013_261_A01') {
    const events = {};
    const body = { dataset: { role: 'student', page, root: '../' }, innerHTML: '' };
    const document = { body, querySelector: () => null, querySelectorAll: () => [], addEventListener: (n, fn) => { (events[n] ||= []).push(fn); } };
    const window = { LMS_API: { request: async (p) => routes[p] ?? {} } };
    runInNewContext(source, { document, window, location: { search, origin: 'http://127.0.0.1:3087', replace: () => {} }, URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, console });
    await events.DOMContentLoaded[0]();
    return body.innerHTML;
  }

  const baseRoutes = {
    '/auth/session': { user: student, csrfToken: 't', schemaKind: 'official' },
    '/notifications': [],
    '/my-classes': cls,
    '/course/overview?subject=CO2013&term=261&name=A01': { announcements: [], materials: [], assignments: [], forums: [], totalWeight: 0, demoOnly: false },
    '/materials?subject=CO2013&term=261&name=A01': {
      materials: [{ code: 'HL01', title: 'Slide 1', contents: ['CO2013_Ch01.pdf'], teacherName: 'Vũ Văn Phong' }],
      demoOnly: false,
    },
    '/assignments?subject=CO2013&term=261&name=A01&type=ALL&sort=HAN_NOP': { items: [], totalWeight: 0, demoOnly: false },
    '/submissions/file?subject=CO2013&term=261&name=A01&item=BT02': {
      assignment: { maBaiTap: 'BT02', tenBaiTap: 'BTL2', moTa: 'Nộp', thoiGianDang: '2026-11-12', hanNop: '2026-12-05', trongSo: 30, tepDinhKem: ['CO2013_261_BTL2_Description.pdf'] },
      submission: { trangThaiNop: 'Chưa nộp', contents: [] },
      demoOnly: false,
    },
    '/quiz/attempts?subject=CO2013&term=261&name=A01&item=BT01': {
      quiz: { maBaiTap: 'BT01', tenBaiTap: 'Quiz 1', moTa: 'SQL', thoiGianDang: '2026-10-15', hanNop: '2026-11-10', trongSo: 20, thoiLuong: 20, soLanLamToiDa: 2, cachTinhDiem: 'Lần cao nhất', tepDinhKem: ['quiz_guide.pdf'] },
      attempts: [],
      attemptsLeft: 2,
      demoOnly: false,
    },
    '/forums?subject=CO2013&term=261&name=A01': { forums: [{ code: 'FR01', name: 'Diễn đàn chung' }], activeForum: { code: 'FR01', name: 'Diễn đàn chung' }, posts: [], demoOnly: false },
    '/forums/post?subject=CO2013&term=261&name=A01&forum=FR01&post=P01': {
      forum: { code: 'FR01', name: 'Diễn đàn Trao đổi Chung' },
      post: { code: 'P01', forum: 'FR01', title: 'Thảo luận tuần 1', content: 'Hello', authorName: 'Phong' },
      replies: [],
    },
  };

  const courseHtml = await render('course', baseRoutes);
  assert.match(courseHtml, /<ol class="bk-breadcrumb"><li><a href="courses\.html">Sinh viên<\/a><\/li><li class="active"[^>]*>CO2013 · HK261 · A01<\/li><\/ol>/);

  const matHtml = await render('materials', baseRoutes);
  assert.match(matHtml, /<ol class="bk-breadcrumb"><li><a href="courses\.html">Sinh viên<\/a><\/li><li><a href="course\.html\?c=CO2013_261_A01">CO2013 · HK261 · A01<\/a><\/li><li class="active"[^>]*>Học liệu<\/li><\/ol>/);
  assert.match(matHtml, /href="\/api\/files\/download\?subject=CO2013&amp;term=261&amp;name=A01&amp;file=CO2013_Ch01\.pdf"/);

  const subHtml = await render('submit', baseRoutes, '?c=CO2013_261_A01&i=BT02');
  assert.match(subHtml, /Xem điểm của tôi/);
  assert.doesNotMatch(subHtml, /Xem bảng điểm lớp/);
  assert.match(subHtml, /href="\/api\/files\/download\?subject=CO2013&amp;term=261&amp;name=A01&amp;file=CO2013_261_BTL2_Description\.pdf"/);

  const quizHtml = await render('quiz-intro', baseRoutes, '?c=CO2013_261_A01&i=BT01');
  assert.match(quizHtml, /Xem điểm của tôi/);
  assert.doesNotMatch(quizHtml, /Xem bảng điểm lớp/);
  assert.match(quizHtml, /href="\/api\/files\/download\?subject=CO2013&amp;term=261&amp;name=A01&amp;file=quiz_guide\.pdf"/);

  const postHtml = await render('forum-post', baseRoutes, '?c=CO2013_261_A01&f=FR01&p=P01');
  assert.match(postHtml, /<li><a href="forum\.html\?c=CO2013_261_A01">Diễn đàn<\/a><\/li><li class="active"[^>]*>Thảo luận tuần 1<\/li>/);
});

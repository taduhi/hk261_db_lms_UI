'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runInNewContext } = require('node:vm');

const { createUserDAL } = require('../server/dal/user.dal');
const { createAnnouncementDAL } = require('../server/dal/announcement.dal');
const { createMaterialDAL } = require('../server/dal/material.dal');
const { orderRepliesAsTree } = require('../server/dal/forum.dal');
const { createContentOrderStore } = require('../server/content-order');
const { createApp } = require('../server/app');
const { hashPassword } = require('../server/password');
const { MIME_MAP, buildGeneratedFile } = require('../server/files');

const appSource = fs.readFileSync(require.resolve('../assets/app.js'), 'utf8');
const officialConfig = { kind: 'official', database: 'group_project' };

function makeTxRunner(conn) {
  return async (fn) => fn(conn);
}

/* ==================== 1. Content Order Store (Phương án A) ==================== */
test('ContentOrderStore persists custom order across reload and cleans up on delete', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bklms-order-'));
  const filePath = path.join(dir, '.content-order.json');
  try {
    const cls = { maMon: 'CO2013', hocKy: '261', tenLop: 'A01' };
    const store1 = createContentOrderStore(filePath);
    store1.saveOrder('announcement', cls, 'TB01', ['sàbn', 'Mỗi nhóm...', 'https://lms.example.edu.vn/forms/reg']);

    // Giả lập restart server -> đọc lại từ file JSON
    const store2 = createContentOrderStore(filePath);
    const dbAlphabetical = ['https://lms.example.edu.vn/forms/reg', 'Mỗi nhóm...', 'sàbn'];
    assert.deepEqual(
      store2.applyOrder('announcement', cls, 'TB01', dbAlphabetical),
      ['sàbn', 'Mỗi nhóm...', 'https://lms.example.edu.vn/forms/reg']
    );

    // Nếu có mục mới phát sinh trong DB -> giữ cuối danh sách
    assert.deepEqual(
      store2.applyOrder('announcement', cls, 'TB01', [...dbAlphabetical, 'Z_extra.pdf']),
      ['sàbn', 'Mỗi nhóm...', 'https://lms.example.edu.vn/forms/reg', 'Z_extra.pdf']
    );

    store2.removeOrder('announcement', cls, 'TB01');
    const store3 = createContentOrderStore(filePath);
    assert.deepEqual(store3.applyOrder('announcement', cls, 'TB01', dbAlphabetical), dbAlphabetical);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('AnnouncementDAL and MaterialDAL preserve reordered contents via ContentOrderStore without DB schema changes', async () => {
  const orderStore = createContentOrderStore(null);
  const annStore = {
    rows: [{ MaThongBao: 'CO2013_261_A01_TB01', TieuDe: 'Đăng ký nhóm', MaGiangVien: '180115', HoTenGiangVien: 'Vũ Văn Phong' }],
    contents: [
      { MaThongBao: 'CO2013_261_A01_TB01', NoiDung: 'https://lms.example.edu.vn/forms/CO2013_261_group_reg' },
      { MaThongBao: 'CO2013_261_A01_TB01', NoiDung: 'Mỗi nhóm gồm 5-6 sinh viên' },
      { MaThongBao: 'CO2013_261_A01_TB01', NoiDung: 'sàbn' },
    ],
  };
  const conn = {
    query: async (sql) => {
      if (/FROM THONG_BAO/i.test(sql)) return [annStore.rows];
      return [[]];
    },
    execute: async (sql, params = []) => {
      if (/UPDATE THONG_BAO/i.test(sql)) { annStore.rows[0].TieuDe = params[0]; return [{ affectedRows: 1 }]; }
      if (/DELETE FROM NOI_DUNG_THONG_BAO/i.test(sql)) { annStore.contents = []; return [{ affectedRows: 1 }]; }
      if (/INSERT INTO NOI_DUNG_THONG_BAO/i.test(sql)) {
        annStore.contents.push({ MaThongBao: params[3], NoiDung: params[4] });
        return [{ affectedRows: 1 }];
      }
      return [[]];
    },
  };
  const pool = {
    query: async (sql) => {
      if (/FROM THONG_BAO tb/i.test(sql)) return [annStore.rows];
      if (/FROM NOI_DUNG_THONG_BAO/i.test(sql)) {
        // Mô phỏng MySQL InnoDB luôn trả về theo thứ tự chữ cái NoiDung ASC
        return [[...annStore.contents].sort((a, b) => a.NoiDung.localeCompare(b.NoiDung))];
      }
      return [[]];
    },
  };
  const annDAL = createAnnouncementDAL(pool, officialConfig, makeTxRunner(conn), orderStore);
  const cls = { maMon: 'CO2013', hocKy: '261', tenLop: 'A01' };

  const desired = ['Mỗi nhóm gồm 5-6 sinh viên', 'sàbn', 'https://lms.example.edu.vn/forms/CO2013_261_group_reg'];
  const updated = await annDAL.update({ ...cls, maThongBao: 'CO2013_261_A01_TB01' }, { title: 'Đăng ký nhóm', contents: desired });
  assert.deepEqual(updated.announcement.contents, desired);

  const matDAL = createMaterialDAL(
    { query: async () => [[]] },
    officialConfig,
    makeTxRunner({ query: async () => [[]], execute: async () => [[]] }),
    orderStore
  );
  assert.equal(typeof matDAL.listByClass, 'function');
});

/* ==================== 2. UserDAL Delete: Cascade SV/QTV & Replace GV ==================== */
test('UserDAL.deleteUser cascades Student (including self-FK BAI_VIET), transfers sole-admin subject, and enforces Lecturer replacement', async () => {
  const state = {
    users: [
      { account: 'admin1', email: 'a1@test.vn', ho: 'QTV', ten: 'Một', status: 'Active', adminCode: '00001', lecturerCode: null, studentCode: null, managerAdminCode: null },
      { account: 'admin2', email: 'a2@test.vn', ho: 'QTV', ten: 'Hai', status: 'Active', adminCode: '00002', lecturerCode: null, studentCode: null, managerAdminCode: '00001' },
      { account: 'gv1', email: 'gv1@test.vn', ho: 'GV', ten: 'Cũ', status: 'Active', adminCode: null, lecturerCode: '180115', studentCode: null, managerAdminCode: null },
      { account: 'gv2', email: 'gv2@test.vn', ho: 'GV', ten: 'Mới', status: 'Active', adminCode: null, lecturerCode: '180116', studentCode: null, managerAdminCode: null },
      { account: 'gv3', email: 'gv3@test.vn', ho: 'GV', ten: 'Khóa', status: 'Inactive', adminCode: null, lecturerCode: '180117', studentCode: null, managerAdminCode: null },
      { account: 'sv1', email: 'sv1@test.vn', ho: 'SV', ten: 'Một', status: 'Active', adminCode: null, lecturerCode: null, studentCode: '240305', managerAdminCode: null },
    ],
    subjectAdmins: [
      { MaCanBo: '00002', MaMon: 'PH1003' }, // admin2 là QTV duy nhất của PH1003
      { MaCanBo: '00001', MaMon: 'CO2013' },
      { MaCanBo: '00002', MaMon: 'CO2013' },
    ],
    classes: [{ MaMon: 'CO2013', HocKy: '261', TenLop: 'A01', MaGiangVien: '180115' }],
    enrollments: [{ MSSV: '240305', MaMon: 'CO2013', HocKy: '261', TenLop: 'A01' }],
    announcements: [{ MaThongBao: 'TB01', MaGiangVien_3: '180115' }],
    materials: [{ MaHocLieu: 'HL01', MaGiangVien_4: '180115' }],
    forums: [{ MaForum: 'FR01', MaGiangVien_5: '180115' }],
    assignments: [{ MaBaiTap: 'BT01', MaGiangVien_6: '180115' }],
    posts: [
      { MaMon_11: 'CO2013', HocKy: '261', TenLop: 'A01', MaForum: 'FR01', MaBaiViet: 'P1', MaBaiViet_Goc: null, MaGiangVien_7: '180115', MSSV_3: null },
      { MaMon_11: 'CO2013', HocKy: '261', TenLop: 'A01', MaForum: 'FR01', MaBaiViet: 'P2', MaBaiViet_Goc: 'P1', MaGiangVien_7: null, MSSV_3: '240305' },
      { MaMon_11: 'CO2013', HocKy: '261', TenLop: 'A01', MaForum: 'FR01', MaBaiViet: 'P3', MaBaiViet_Goc: 'P2', MaGiangVien_7: '180115', MSSV_3: null },
    ],
    deletedPostOrder: [],
    sqlLog: [],
  };

  const handler = async (sql, params = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();
    state.sqlLog.push({ q, params });

    if (/SELECT u\.TenTaiKhoan account,u\.Email email/i.test(q)) {
      const found = state.users.find((u) => u.account === params[0]);
      return [found ? [found] : []];
    }
    if (/SELECT SoDienThoai phone/i.test(q)) return [[]];
    if (/SELECT MaCanBo FROM TV6_CO2014_ADMINS WHERE TenTaiKhoan=\?/i.test(q)) {
      const found = state.users.find((u) => u.account === params[0] && u.adminCode);
      return [found ? [{ MaCanBo: found.adminCode }] : []];
    }
    if (/SELECT s1\.MaMon FROM TV6_CO2014_SUBJECT_ADMINS s1/i.test(q)) {
      const code = params[0];
      const sole = state.subjectAdmins
        .filter((r) => r.MaCanBo === code && !state.subjectAdmins.some((o) => o.MaMon === r.MaMon && o.MaCanBo !== code))
        .map((r) => ({ MaMon: r.MaMon }));
      return [sole];
    }
    if (/INSERT INTO TV6_CO2014_SUBJECT_ADMINS/i.test(q)) {
      state.subjectAdmins.push({ MaCanBo: params[0], MaMon: params[1] });
      return [{ affectedRows: 1 }];
    }
    if (/DELETE FROM TV6_CO2014_SUBJECT_ADMINS WHERE MaCanBo=\?/i.test(q)) {
      const code = params[0];
      for (const link of state.subjectAdmins.filter((r) => r.MaCanBo === code)) {
        const others = state.subjectAdmins.filter((r) => r.MaMon === link.MaMon && r.MaCanBo !== code);
        if (!others.length) throw new Error('TRIGGER: Môn học phải có ít nhất một QTV!');
      }
      state.subjectAdmins = state.subjectAdmins.filter((r) => r.MaCanBo !== code);
      return [{ affectedRows: 1 }];
    }
    if (/SELECT COUNT\(\*\) AS n FROM TV6_CO2014_CLASSES WHERE MaGiangVien=\?/i.test(q)) {
      return [[{ n: state.classes.filter((c) => c.MaGiangVien === params[0]).length }]];
    }
    if (/SELECT COUNT\(\*\) AS n FROM THONG_BAO WHERE MaGiangVien_3=\?/i.test(q)) {
      return [[{ n: state.announcements.filter((a) => a.MaGiangVien_3 === params[0]).length }]];
    }
    if (/SELECT COUNT\(\*\) AS n FROM HOC_LIEU WHERE MaGiangVien_4=\?/i.test(q)) {
      return [[{ n: state.materials.filter((m) => m.MaGiangVien_4 === params[0]).length }]];
    }
    if (/SELECT COUNT\(\*\) AS n FROM FORUM WHERE MaGiangVien_5=\?/i.test(q)) {
      return [[{ n: state.forums.filter((f) => f.MaGiangVien_5 === params[0]).length }]];
    }
    if (/SELECT COUNT\(\*\) AS n FROM BAI_TAP WHERE MaGiangVien_6=\?/i.test(q)) {
      return [[{ n: state.assignments.filter((b) => b.MaGiangVien_6 === params[0]).length }]];
    }
    if (/SELECT COUNT\(\*\) AS n FROM BAI_VIET WHERE MaGiangVien_7=\?/i.test(q)) {
      return [[{ n: state.posts.filter((p) => p.MaGiangVien_7 === params[0]).length }]];
    }
    if (/SELECT g\.MaGiangVien code, u\.TenTaiKhoan account/i.test(q)) {
      return [state.users
        .filter((u) => u.lecturerCode && u.lecturerCode !== params[0] && u.status === 'Active')
        .map((u) => ({ code: u.lecturerCode, account: u.account, name: `${u.ho} ${u.ten}`, email: u.email }))];
    }
    if (/SELECT g\.MaGiangVien code, u\.TrangThai status FROM TV6_CO2014_LECTURERS/i.test(q)) {
      const found = state.users.find((u) => u.lecturerCode === params[0]);
      return [found ? [{ code: found.lecturerCode, status: found.status }] : []];
    }
    if (/UPDATE TV6_CO2014_CLASSES SET MaGiangVien=\? WHERE MaGiangVien=\?/i.test(q)) {
      state.classes.forEach((c) => { if (c.MaGiangVien === params[1]) c.MaGiangVien = params[0]; });
      return [{ affectedRows: 1 }];
    }
    if (/UPDATE THONG_BAO SET MaGiangVien_3=\? WHERE MaGiangVien_3=\?/i.test(q)) {
      state.announcements.forEach((a) => { if (a.MaGiangVien_3 === params[1]) a.MaGiangVien_3 = params[0]; });
      return [{ affectedRows: 1 }];
    }
    if (/UPDATE HOC_LIEU SET MaGiangVien_4=\? WHERE MaGiangVien_4=\?/i.test(q)) {
      state.materials.forEach((m) => { if (m.MaGiangVien_4 === params[1]) m.MaGiangVien_4 = params[0]; });
      return [{ affectedRows: 1 }];
    }
    if (/UPDATE FORUM SET MaGiangVien_5=\? WHERE MaGiangVien_5=\?/i.test(q)) {
      state.forums.forEach((f) => { if (f.MaGiangVien_5 === params[1]) f.MaGiangVien_5 = params[0]; });
      return [{ affectedRows: 1 }];
    }
    if (/UPDATE BAI_TAP SET MaGiangVien_6=\? WHERE MaGiangVien_6=\?/i.test(q)) {
      state.assignments.forEach((b) => { if (b.MaGiangVien_6 === params[1]) b.MaGiangVien_6 = params[0]; });
      return [{ affectedRows: 1 }];
    }
    if (/UPDATE BAI_VIET SET MaGiangVien_7=\? WHERE MaGiangVien_7=\?/i.test(q)) {
      state.posts.forEach((p) => { if (p.MaGiangVien_7 === params[1]) p.MaGiangVien_7 = params[0]; });
      return [{ affectedRows: 1 }];
    }
    if (/SELECT DISTINCT MaMon_11, HocKy, TenLop, MaForum FROM BAI_VIET WHERE MSSV_3=\?/i.test(q)) {
      const found = state.posts.filter((p) => p.MSSV_3 === params[0]);
      return [found.length ? [{ MaMon_11: 'CO2013', HocKy: '261', TenLop: 'A01', MaForum: 'FR01' }] : []];
    }
    if (/SELECT MaBaiViet, MaBaiViet_Goc, MSSV_3 FROM BAI_VIET/i.test(q)) {
      return [state.posts];
    }
    if (/DELETE FROM BAI_VIET WHERE MaMon_11=\?/i.test(q)) {
      const code = params[4];
      // Giả lập FK tự tham chiếu: không cho xóa bài nếu còn bài con trỏ tới
      if (state.posts.some((p) => p.MaBaiViet_Goc === code)) {
        throw new Error(`FK violation: ${code} still has child replies!`);
      }
      state.deletedPostOrder.push(code);
      state.posts = state.posts.filter((p) => p.MaBaiViet !== code);
      return [{ affectedRows: 1 }];
    }
    if (/DELETE FROM THAM_GIA WHERE MSSV_2=\?/i.test(q)) {
      state.enrollments = state.enrollments.filter((e) => e.MSSV !== params[0]);
      return [{ affectedRows: 1 }];
    }
    if (/DELETE FROM NGUOI_DUNG WHERE TenTaiKhoan=\?/i.test(q)) {
      state.users = state.users.filter((u) => u.account !== params[0]);
      return [{ affectedRows: 1 }];
    }
    return [[]];
  };

  const conn = { execute: handler, query: handler };
  const userDAL = createUserDAL(conn, officialConfig, makeTxRunner(conn));

  // 1. Xóa SV đang tham gia lớp & có bài viết đã được GV phản hồi -> phải xóa P3 trước rồi mới xóa P2, sau đó rút THAM_GIA
  const svRes = await userDAL.deleteUser('sv1', 'admin1');
  assert.equal(svRes.ok, true);
  assert.deepEqual(state.deletedPostOrder, ['P3', 'P2']);
  assert.equal(state.enrollments.length, 0);
  assert.equal(state.users.some((u) => u.account === 'sv1'), false);

  // 2. Xóa QTV duy nhất của PH1003 -> tự động gán admin1 trước khi gỡ admin2
  const admRes = await userDAL.deleteUser('admin2', 'admin1');
  assert.equal(admRes.ok, true);
  assert.equal(state.subjectAdmins.some((s) => s.MaMon === 'PH1003' && s.MaCanBo === '00001'), true);
  assert.equal(state.subjectAdmins.some((s) => s.MaCanBo === '00002'), false);

  // 3. Kiểm tra getDeleteInfo cho GV1
  const gvInfo = await userDAL.getDeleteInfo('gv1');
  assert.equal(gvInfo.requiresReplacement, true);
  assert.equal(gvInfo.counts.classes, 1);
  assert.equal(gvInfo.counts.posts, 1);
  assert.deepEqual(gvInfo.replacementCandidates.map((c) => c.code), ['180116']); // chỉ GV Active, không gồm gv3 Inactive

  // 4. Xóa GV1 KHÔNG có người thay thế -> 422 REPLACEMENT_REQUIRED
  await assert.rejects(
    () => userDAL.deleteUser('gv1', 'admin1'),
    (e) => e.status === 422 && e.code === 'REPLACEMENT_REQUIRED'
  );

  // 5. Xóa GV1 với GV thay thế đang Inactive -> 422
  await assert.rejects(
    () => userDAL.deleteUser('gv1', 'admin1', { replacementLecturerCode: '180117' }),
    (e) => e.status === 422 && /Active/.test(e.message)
  );

  // 6. Xóa GV1 với GV thay thế hợp lệ 180116 -> toàn bộ 6 bảng chuyển sang 180116 rồi mới xóa GV1
  const gvRes = await userDAL.deleteUser('gv1', 'admin1', { replacementLecturerCode: '180116' });
  assert.equal(gvRes.ok, true);
  assert.equal(gvRes.replacedBy, '180116');
  assert.equal(state.classes[0].MaGiangVien, '180116');
  assert.equal(state.announcements[0].MaGiangVien_3, '180116');
  assert.equal(state.materials[0].MaGiangVien_4, '180116');
  assert.equal(state.forums[0].MaGiangVien_5, '180116');
  assert.equal(state.assignments[0].MaGiangVien_6, '180116');
  assert.equal(state.posts[0].MaGiangVien_7, '180116');
  assert.equal(state.users.some((u) => u.account === 'gv1'), false);

  // 7. Xóa GV3 (không có dữ liệu liên kết) -> xóa thẳng không cần người thay thế
  const gv3Res = await userDAL.deleteUser('gv3', 'admin1');
  assert.equal(gv3Res.ok, true);
  assert.equal(state.users.some((u) => u.account === 'gv3'), false);
});

/* ==================== 3. Forum DFS Tree Ordering ==================== */
test('orderRepliesAsTree groups interleaved branches strictly under their true parent with depths', () => {
  // Tái hiện đúng tình huống ảnh trang 2 của file Một số lỗi.pdf
  const posts = [
    { maBaiViet: 'P0', code: 'P0', parentCode: null, thoiGianDang: '2026-09-10 08:00:00', title: 'Mở đầu' },
    { maBaiViet: 'P1', code: 'P1', parentCode: 'P0', thoiGianDang: '2026-09-10 10:35:00', title: 'Re: 1' },
    { maBaiViet: 'P2', code: 'P2', parentCode: 'P1', thoiGianDang: '2026-09-10 13:12:00', title: 'Re: 1.1' },
    { maBaiViet: 'P3', code: 'P3', parentCode: 'P0', thoiGianDang: '2026-12-09 15:08:17', title: 'Re: 2 (Diệu)' },
    { maBaiViet: 'P4', code: 'P4', parentCode: 'P3', thoiGianDang: '2026-12-09 15:10:54', title: 'Re: 2.1' },
    { maBaiViet: 'P5', code: 'P5', parentCode: 'P4', thoiGianDang: '2026-12-09 15:11:28', title: 'Re: 2.1.1' },
    { maBaiViet: 'P6', code: 'P6', parentCode: 'P0', thoiGianDang: '2026-12-09 15:12:06', title: 'ABCDEdf' },
    { maBaiViet: 'P7', code: 'P7', parentCode: 'P3', thoiGianDang: '2026-12-09 15:12:21', title: 'abcdef' },
    { maBaiViet: 'P8', code: 'P8', parentCode: 'P3', thoiGianDang: '2026-12-09 15:13:26', title: 'thử' },
  ];
  const ordered = orderRepliesAsTree('P0', posts);
  assert.deepEqual(
    ordered.map((x) => [x.code, x.depth]),
    [
      ['P1', 1],
      ['P2', 2],
      ['P3', 1],
      ['P4', 2],
      ['P5', 3],
      ['P7', 2],
      ['P8', 2],
      ['P6', 1],
    ]
  );
});

/* ==================== 4. MIME Map & Lecturer Profile API + Inline Announcement File ==================== */
test('MIME_MAP covers images/code and buildGeneratedFile handles svg/png safely', () => {
  assert.equal(MIME_MAP['.png'], 'image/png');
  assert.equal(MIME_MAP['.jpg'], 'image/jpeg');
  assert.equal(MIME_MAP['.cpp'], 'text/plain; charset=utf-8');
  const svg = buildGeneratedFile({ filename: 'diagram.svg', title: 'Sơ đồ', courseLabel: 'CO2013' });
  assert.match(svg.contentType, /image\/svg\+xml/);
  assert.match(svg.buffer.toString('utf8'), /<svg/);
  const pngFallback = buildGeneratedFile({ filename: 'seed_diagram.png', title: 'Sơ đồ', courseLabel: 'CO2013' });
  assert.equal(pngFallback.contentType, 'text/plain; charset=utf-8');
});

test('PATCH /api/me allows lecturer and student, rejects admin; announcement inline file download works', async () => {
  const hash = await hashPassword('Demo@12345');
  const users = [
    { account: 'admin1', email: 'a1@test.vn', ho: 'QTV', ten: 'Một', passwordHash: hash, status: 'Active', adminCode: '00001', lecturerCode: null, studentCode: null, managerAdminCode: null },
    { account: 'phong.gv', email: 'phong@test.vn', ho: 'Vũ Văn', ten: 'Phong', passwordHash: hash, status: 'Active', adminCode: null, lecturerCode: '180115', studentCode: null, managerAdminCode: null },
  ];
  const phones = { 'phong.gv': ['+84901234567'] };

  const handler = async (sql, params = []) => {
    const q = String(sql).replace(/\s+/g, ' ').trim();
    if (/SELECT u\.TenTaiKhoan account FROM/i.test(q)) {
      const id = String(params[0] || '').toLowerCase();
      const found = users.filter((u) => u.account.toLowerCase() === id || u.lecturerCode === params[3] || u.adminCode === params[2]);
      return [found.map((u) => ({ account: u.account }))];
    }
    if (/SELECT u\.TenTaiKhoan account,\s*u\.Email email/i.test(q)) {
      return [users.filter((u) => u.account === params[0])];
    }
    if (/SELECT SoDienThoai phone FROM/i.test(q)) {
      return [(phones[params[0]] || []).map((phone) => ({ phone }))];
    }
    if (/UPDATE NGUOI_DUNG SET/i.test(q)) {
      const acc = params[params.length - 1];
      const u = users.find((x) => x.account === acc);
      if (u) { u.ho = params[0]; u.ten = params[1]; }
      return [{ affectedRows: 1 }];
    }
    if (/DELETE FROM TV6_CO2014_PHONES/i.test(q)) { phones[params[0]] = []; return [{ affectedRows: 1 }]; }
    if (/INSERT INTO TV6_CO2014_PHONES/i.test(q)) { (phones[params[0]] ||= []).push(params[1]); return [{ affectedRows: 1 }]; }
    if (/SELECT 1 FROM TV6_CO2014_CLASSES WHERE/i.test(q)) return [[{ 1: 1 }]];
    if (/FROM TV6_CO2014_CLASSES c JOIN MON_HOC m/i.test(q)) {
      return [[{ subject: 'CO2013', term: '261', name: 'A01', status: 'Đang học', classCount: 4, teacherCode: '180115', subjectName: 'Hệ CSDL', teacherName: 'Vũ Văn Phong' }]];
    }
    if (/FROM THONG_BAO tb/i.test(q)) return [[{ MaThongBao: 'TB01', TieuDe: 'TB có file', MaGiangVien: '180115', HoTenGiangVien: 'Vũ Văn Phong' }]];
    if (/FROM NOI_DUNG_THONG_BAO/i.test(q)) return [[{ MaThongBao: 'TB01', NoiDung: 'thong_bao_demo.pdf' }]];
    if (/CALL sp_TimKiemBaiTapTheoLop/i.test(q)) return [[[], { affectedRows: 0 }]];
    return [[]];
  };
  const conn = { execute: handler, query: handler, beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {} };
  const pool = { execute: handler, query: handler, getConnection: async () => conn };

  const app = createApp({
    pool,
    config: {
      env: 'test',
      db: { database: 'group_project' },
      demoSchemaAck: '',
      schemaKind: 'official',
      sessionSecret: 'bugfix-test-session-secret-0123456789abcdef',
      sessionMaxAgeMs: 60_000,
    },
    rootDir: path.resolve(__dirname, '..'),
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((res, rej) => { server.once('listening', res); server.once('error', rej); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const uploadedFile = path.resolve(__dirname, '..', 'uploads', 'CO2013_261_A01', 'thong_bao_demo.pdf');

  try {
    async function login(identifier) {
      let cookie = '';
      let csrf = '';
      async function call(url, method = 'GET', body) {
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
      const s = await (await call('/api/auth/session')).json();
      csrf = s.data.csrfToken;
      const lRes = await call('/api/auth/login', 'POST', { identifier, password: 'Demo@12345' });
      assert.equal(lRes.status, 200);
      const lJson = await lRes.json();
      if (lJson.data?.csrfToken) csrf = lJson.data.csrfToken;
      return call;
    }

    // Lecturer cập nhật profile cá nhân thành công (và không đổi được status/roleKey)
    const lec = await login('phong.gv');
    const profRes = await lec('/api/me', 'PATCH', {
      ho: 'Vũ Minh', ten: 'Phong', phones: ['0911222333'], status: 'Inactive', roleKey: 'admin',
    });
    assert.equal(profRes.status, 200);
    const profJson = await profRes.json();
    assert.equal(profJson.data.user.ho, 'Vũ Minh');
    assert.equal(profJson.data.user.roleKey, 'lecturer');
    assert.equal(profJson.data.user.status, 'Active');
    assert.deepEqual(profJson.data.user.phones, ['+84911222333']);

    // Upload file cho thông báo -> tải và xem trực tiếp (?inline=1) trả đúng bytes
    const samplePdf = Buffer.from('%PDF-1.4\n% AnnouncementPDF\n%%EOF\n', 'latin1');
    const up = await lec('/api/files/upload', 'POST', {
      subject: 'CO2013', term: '261', name: 'A01',
      filename: 'thong_bao_demo.pdf', contentBase64: samplePdf.toString('base64'),
    });
    assert.equal(up.status, 201);
    const preview = await lec('/api/files/download?subject=CO2013&term=261&name=A01&file=thong_bao_demo.pdf&inline=1');
    assert.equal(preview.status, 200);
    assert.match(preview.headers.get('content-disposition') || '', /^inline;/);
    assert.deepEqual(Buffer.from(await preview.arrayBuffer()), samplePdf);

    // Admin vẫn bị 403 trên PATCH /api/me
    const adm = await login('admin1');
    const admPatch = await adm('/api/me', 'PATCH', { ho: 'X', ten: 'Y' });
    assert.equal(admPatch.status, 403);
  } finally {
    await new Promise((res) => server.close(res));
    if (fs.existsSync(uploadedFile)) fs.unlinkSync(uploadedFile);
  }
});

/* ==================== 5. UI Verification Across All 6 Fixes + Auto-Grow ==================== */
test('UI implements all 6 fixes: lecturer profile, no account switch, submit read-only chips, announcement file links + reorderable auto-grow rows, nested forum tree, admin replace modal', async () => {
  // Kiểm tra file HTML lecturer/profile.html tồn tại
  const lectProfileHtml = fs.readFileSync(path.resolve(__dirname, '..', 'lecturer', 'profile.html'), 'utf8');
  assert.match(lectProfileHtml, /data-role="lecturer"\s+data-page="profile"/);

  async function render(role, page, user, routes, search = '?c=CO2013_261_A01') {
    const events = {};
    const replaced = [];
    const body = { dataset: { role, page, root: role ? '../' : '' }, innerHTML: '', appendChild() {} };
    const submitErr = { textContent: '', classList: { add() {}, remove() {} } };
    const document = {
      body,
      createElement: () => ({ id: '', className: '', textContent: '', classList: { add() {}, remove() {} } }),
      querySelector: (sel) => (sel === '#submit-error' ? submitErr : null),
      querySelectorAll: () => [],
      addEventListener: (n, fn) => { (events[n] ||= []).push(fn); },
    };
    const window = { LMS_API: { request: async (p, opts) => {
      if (typeof routes[p] === 'function') return routes[p](opts);
      return routes[p] ?? { user, csrfToken: 't', schemaKind: 'official' };
    } } };
    const location = { search, origin: 'http://127.0.0.1:3086', href: '', replace: (u) => replaced.push(u) };
    runInNewContext(appSource, { document, window, location, URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, console });
    await events.DOMContentLoaded[0]();
    return { html: body.innerHTML, events, replaced, submitErr };
  }

  const lecturer = { account: 'phong.gv', ho: 'Vũ Văn', ten: 'Phong', name: 'Vũ Văn Phong', role: 'Giảng viên', roleKey: 'lecturer', code: '180115', phones: ['+84901234567'], status: 'Active', email: 'phong@hcmut.edu.vn' };
  const student = { account: 'dieu.sv', ho: 'Nguyễn Huyền', ten: 'Diệu', name: 'Nguyễn Huyền Diệu', role: 'Sinh viên', roleKey: 'student', code: '240305', phones: [], status: 'Active', email: 'dieu@hcmut.edu.vn' };
  const admin = { account: 'admin1', ho: 'Bùi', ten: 'Phương', name: 'Bùi Phương', role: 'Quản trị viên', roleKey: 'admin', code: '00001', phones: [], status: 'Active', email: 'admin@hcmut.edu.vn' };
  const cls = [{ subject: 'CO2013', term: '261', name: 'A01', status: 'Đang học', classCount: 4, subjectName: 'Hệ CSDL', teacherName: 'Vũ Văn Phong' }];

  // Fix 3 & 6: Lecturer profile renders & no "Chuyển tài khoản"
  const lp = await render('lecturer', 'profile', lecturer, {
    '/notifications': [],
    '/me': lecturer,
    '/my-classes': cls,
  });
  assert.match(lp.html, /Mã giảng viên/);
  assert.match(lp.html, /Các lớp đang phụ trách/);
  assert.match(lp.html, /form-profile/);
  assert.match(lp.html, /profile\.html/);
  assert.doesNotMatch(lp.html, /Chuyển tài khoản/);

  // Fix 6: login.html when already logged in redirects to role home
  const loginWhenAuthed = await render('', 'login', lecturer, { '/notifications': [] }, '');
  assert.deepEqual(loginWhenAuthed.replaced, ['lecturer/courses.html']);

  // Fix 1: Student submit shows read-only file chip with delete button even for single file + blocks fake typed filename
  const sub = await render('student', 'submit', student, {
    '/notifications': [],
    '/my-classes': cls,
    '/submissions/file?subject=CO2013&term=261&name=A01&item=BT02': {
      classInfo: { teacherName: 'Vũ Văn Phong', classCount: 4 },
      assignment: { maBaiTap: 'BT02', tenBaiTap: 'BTL2', moTa: 'Nộp file', thoiGianDang: '2026-11-12', hanNop: '2026-12-05', trongSo: 30, tepDinhKem: [] },
      submission: { trangThaiNop: 'Đã nộp', thoiGianNop: '2026-12-01 10:00:00', diemSo: null, contents: ['ĐH-N3-T12-2022.pdf'] },
      demoOnly: false,
    },
  }, '?c=CO2013_261_A01&i=BT02');
  assert.match(sub.html, /name="subFile\[\]" value="ĐH-N3-T12-2022\.pdf"/);
  assert.match(sub.html, /data-remove-row/);
  assert.match(sub.html, /Xem ↗/);
  assert.doesNotMatch(sub.html, /Chuyển tài khoản/);

  // Simulate student typing bare filename 'fake.pdf' into subLink[] -> must show error in #submit-error
  const fakeLinkForm = {
    id: 'form-file-submit',
    dataset: { class: 'CO2013_261_A01', subject: 'CO2013', term: '261', name: 'A01', item: 'BT02' },
    elements: { namedItem: () => null },
    hasAttribute: () => false,
    matches: (s) => s === 'form',
    querySelector: () => null,
    querySelectorAll: (s) => (s.includes('subLink') ? [{ value: 'fake.pdf' }] : []),
  };
  sub.events.submit[0]({ target: fakeLinkForm, preventDefault() {}, stopImmediatePropagation() {} });
  await new Promise((r) => setImmediate(r));
  assert.match(sub.submitErr.textContent, /Không thể nộp tệp bằng cách gõ tên tệp/);

  // Fix 4 + User Item 3: Announcements show download & preview links; material-form has move ↑/↓, delete on row 0, auto-grow textarea
  const lectMat = await render('lecturer', 'materials', lecturer, {
    '/notifications': [],
    '/my-classes': cls,
    '/materials?subject=CO2013&term=261&name=A01': { classInfo: cls[0], materials: [], demoOnly: false },
    '/announcements?subject=CO2013&term=261&name=A01': {
      classInfo: cls[0],
      announcements: [{ code: 'TB01', title: 'TB có file', teacherName: 'Vũ Văn Phong', contents: ['Xem file đính kèm', 'so_do_phong_thi.png', 'de_cuong.pdf'] }],
      demoOnly: false,
    },
  });
  assert.match(lectMat.html, /file=so_do_phong_thi\.png&amp;inline=1/);
  assert.match(lectMat.html, /file=de_cuong\.pdf&amp;inline=1/);
  assert.match(lectMat.html, /Xem ↗/);

  const lectForm = await render('lecturer', 'material-form', lecturer, {
    '/notifications': [],
    '/my-classes': cls,
    '/materials?subject=CO2013&term=261&name=A01': { classInfo: cls[0], materials: [], demoOnly: false },
    '/announcements?subject=CO2013&term=261&name=A01': {
      classInfo: cls[0],
      announcements: [{ code: 'TB01', title: 'TB sửa', contents: ['https://lms.example.edu.vn/forms/reg', 'Nội dung rất dài...', 'de_cuong.pdf'] }],
      demoOnly: false,
    },
  }, '?c=CO2013_261_A01&mode=edit&type=announcement&id=TB01');
  assert.match(lectForm.html, /data-autogrow/);
  assert.match(lectForm.html, /data-move-up/);
  assert.match(lectForm.html, /data-move-down/);
  assert.match(lectForm.html, /data-file-stage="#mat-content-list"/);
  assert.equal((lectForm.html.match(/data-remove-row/g) || []).length, 3); // cả 3 ô kể cả ô đầu tiên đều xóa được!

  // Fix 5: Forum post nests replies under true parent even when timestamps interleave
  const fp = await render('lecturer', 'forum-post', lecturer, {
    '/notifications': [],
    '/my-classes': cls,
    '/forums/post?subject=CO2013&term=261&name=A01&forum=FR01&post=P0': {
      classInfo: cls[0],
      forum: { code: 'FR01', name: 'Diễn đàn chung' },
      post: { code: 'P0', forum: 'FR01', title: 'Mở đầu', content: 'Bài gốc', time: '2026-09-10 08:00:00', authorAccount: 'phong.gv', authorRole: 'Giảng viên', authorCode: '180115', authorName: 'Vũ Văn Phong', parentCode: null },
      replies: [
        { code: 'P3', forum: 'FR01', title: 'Re: 2', content: 'Bài của Diệu', time: '2026-12-09 15:08:17', authorAccount: 'dieu.sv', authorRole: 'Sinh viên', authorCode: '240305', authorName: 'Nguyễn Huyền Diệu', parentCode: 'P0' },
        { code: 'P6', forum: 'FR01', title: 'ABCDEdf', content: 'Nhánh mới', time: '2026-12-09 15:12:06', authorAccount: 'phong.gv', authorRole: 'Giảng viên', authorCode: '180115', authorName: 'Vũ Văn Phong', parentCode: 'P0' },
        { code: 'P7', forum: 'FR01', title: 'abcdef', content: 'Rep bài Diệu', time: '2026-12-09 15:12:21', authorAccount: 'phong.gv', authorRole: 'Giảng viên', authorCode: '180115', authorName: 'Vũ Văn Phong', parentCode: 'P3' },
      ],
    },
  }, '?c=CO2013_261_A01&f=FR01&p=P0');
  const idxP3 = fp.html.indexOf('id="post-P3"');
  const idxP7 = fp.html.indexOf('id="post-P7"');
  const idxP6 = fp.html.indexOf('id="post-P6"');
  assert.ok(idxP3 > 0 && idxP7 > idxP3 && idxP7 < idxP6, 'Reply P7 to P3 must appear nested under P3 BEFORE sibling branch P6');
  assert.match(fp.html, /forum-thread-children/);
  assert.match(fp.html, /data-reply-to="P3"/);
  assert.match(fp.html, /data-jump-post="P3"/);

  // Fix 2: Admin users page has lecturer replacement modal and no Chuyển tài khoản
  const admUsers = await render('admin', 'users', admin, {
    '/notifications': [],
    '/users': [admin, lecturer, student],
  }, '');
  assert.match(admUsers.html, /modal-replace-lecturer/);
  assert.match(admUsers.html, /form-replace-lecturer/);
  assert.doesNotMatch(admUsers.html, /Chuyển tài khoản/);
});

test('Interactive DOM handlers: move ↑/↓, delete row 0, auto-grow textarea, forum reply-to, and admin replace-lecturer flow', async () => {
  const listeners = {};
  const apiCalls = [];

  // Mini DOM node helper cho kiểm thử click/input/submit thật trên app.js
  function makeNode(tag, { id = '', classes = [], dataset = {}, attrs = {}, value = '' } = {}) {
    const classSet = new Set(classes);
    const node = {
      tagName: tag.toUpperCase(),
      id,
      dataset: { ...dataset },
      value,
      disabled: false,
      style: {},
      scrollHeight: 96,
      textContent: '',
      innerHTML: '',
      children: [],
      parentElement: null,
      classList: {
        add: (...cs) => cs.forEach((c) => classSet.add(c)),
        remove: (...cs) => cs.forEach((c) => classSet.delete(c)),
        contains: (c) => classSet.has(c),
        toggle: (c, force) => (force === undefined ? (classSet.has(c) ? classSet.delete(c) : classSet.add(c)) : (force ? classSet.add(c) : classSet.delete(c))),
      },
      matches: (sel) => {
        if (sel === 'form') return node.tagName === 'FORM';
        if (sel === 'textarea[data-autogrow]') return node.tagName === 'TEXTAREA' && attrs['data-autogrow'] !== undefined;
        if (sel === '[data-move-up]') return attrs['data-move-up'] !== undefined;
        if (sel === '[data-move-down]') return attrs['data-move-down'] !== undefined;
        if (sel === '[data-remove-row]') return attrs['data-remove-row'] !== undefined;
        if (sel === '[data-delete-user]') return node.dataset.deleteUser !== undefined;
        if (sel === '[data-reply-to]') return node.dataset.replyTo !== undefined;
        if (sel === '.content-item-row') return classSet.has('content-item-row');
        if (sel === '.phone-row') return classSet.has('phone-row');
        return false;
      },
      hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
      closest(sel) {
        let cur = this;
        while (cur) {
          const parts = sel.split(',').map((s) => s.trim());
          if (parts.some((p) => cur.matches(p))) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      appendChild(child) {
        child.parentElement = this;
        this.children.push(child);
        return child;
      },
      insertBefore(newChild, refChild) {
        const oldIdx = this.children.indexOf(newChild);
        if (oldIdx >= 0) this.children.splice(oldIdx, 1);
        const refIdx = this.children.indexOf(refChild);
        if (refIdx < 0) this.children.push(newChild);
        else this.children.splice(refIdx, 0, newChild);
        newChild.parentElement = this;
      },
      remove() {
        if (!this.parentElement) return;
        const idx = this.parentElement.children.indexOf(this);
        if (idx >= 0) this.parentElement.children.splice(idx, 1);
        this.parentElement = null;
      },
      get previousElementSibling() {
        if (!this.parentElement) return null;
        const idx = this.parentElement.children.indexOf(this);
        return idx > 0 ? this.parentElement.children[idx - 1] : null;
      },
      get nextElementSibling() {
        if (!this.parentElement) return null;
        const idx = this.parentElement.children.indexOf(this);
        return idx >= 0 && idx < this.parentElement.children.length - 1 ? this.parentElement.children[idx + 1] : null;
      },
      querySelector(sel) {
        for (const ch of this.children) {
          if (ch.matches(sel) || (sel.startsWith('#') && ch.id === sel.slice(1)) || (sel === 'input[name="account"]' && ch.tagName === 'INPUT' && attrs.name === 'account')) {
            return ch;
          }
          const deep = ch.querySelector(sel);
          if (deep) return deep;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        for (const ch of this.children) {
          if (ch.matches(sel)) out.push(ch);
          out.push(...ch.querySelectorAll(sel));
        }
        return out;
      },
    };
    return node;
  }

  // 1) Dựng list 3 ô nội dung để test move ↑/↓, xóa ô đầu tiên, và auto-grow textarea
  const list = makeNode('div', { id: 'mat-content-list' });
  const makeRow = (label) => {
    const row = makeNode('div', { classes: ['phone-row', 'content-item-row'], dataset: { label } });
    const up = makeNode('button', { attrs: { 'data-move-up': '' } });
    const down = makeNode('button', { attrs: { 'data-move-down': '' } });
    const ta = makeNode('textarea', { attrs: { 'data-autogrow': '' }, value: label });
    const del = makeNode('button', { attrs: { 'data-remove-row': '' } });
    row.appendChild(up); row.appendChild(down); row.appendChild(ta); row.appendChild(del);
    return { row, up, down, ta, del };
  };
  const r0 = makeRow('https://link');
  const r1 = makeRow('Đoạn văn dài');
  const r2 = makeRow('sàbn');
  list.appendChild(r0.row); list.appendChild(r1.row); list.appendChild(r2.row);

  // 2) Modal thay thế GV
  const modal = makeNode('div', { id: 'modal-replace-lecturer', classes: ['bk-modal-backdrop', 'hidden'] });
  const sumEl = makeNode('p', { id: 'replace-lecturer-summary' });
  const errEl = makeNode('div', { id: 'replace-lecturer-error', classes: ['hidden'] });
  const accInp = makeNode('input', { id: 'replace-acc', attrs: { name: 'account' } });
  const selEl = makeNode('select', { id: 'replace-lecturer-select' });
  const replaceForm = makeNode('form', { id: 'form-replace-lecturer' });
  replaceForm.elements = {
    account: accInp,
    replacementLecturerCode: selEl,
    namedItem: (k) => (k === 'account' ? accInp : k === 'replacementLecturerCode' ? selEl : null),
  };
  modal.querySelector = (sel) => ({
    '#replace-lecturer-summary': sumEl,
    '#replace-lecturer-error': errEl,
    'input[name="account"]': accInp,
    '#replace-lecturer-select': selEl,
  }[sel] || null);

  // 3) Forum reply target
  const replyBanner = makeNode('div', { id: 'reply-target-banner', classes: ['hidden'] });
  const replyBannerText = makeNode('span', { id: 'reply-target-text' });
  const parentSel = makeNode('select', { value: 'P0' });
  const titleInp = makeNode('input', { value: 'Re: Gốc' });
  const contentTa = makeNode('textarea', {});
  contentTa.focus = () => { contentTa.focused = true; };
  const replyForm = makeNode('form', { id: 'form-reply', dataset: { parent: 'P0', rootTitle: 'Gốc' } });
  replyForm.elements = {
    namedItem: (k) => ({ parentCode: parentSel, title: titleInp, content: contentTa }[k] || null),
  };

  const admin = { account: 'admin1', ho: 'QTV', ten: 'Một', name: 'QTV Một', role: 'Quản trị viên', roleKey: 'admin', code: '00001', phones: [], status: 'Active', email: 'a@test.vn' };
  const body = { dataset: { role: 'admin', page: 'users', root: '../' }, innerHTML: '', appendChild() {} };
  const document = {
    body,
    createElement: () => makeNode('div'),
    querySelector: (sel) => ({
      '#mat-content-list': list,
      '#modal-replace-lecturer': modal,
      '#form-reply': replyForm,
      '#reply-target-banner': replyBanner,
      '#reply-target-text': replyBannerText,
    }[sel] || null),
    querySelectorAll: () => [],
    addEventListener: (n, fn) => { (listeners[n] ||= []).push(fn); },
  };
  const window = {
    LMS_API: {
      request: async (p, opts) => {
        apiCalls.push({ p, opts });
        if (p === '/auth/session') return { user: admin, csrfToken: 't', schemaKind: 'official' };
        if (p === '/notifications') return [];
        if (p === '/users') return [admin];
        if (p === '/users/gv1/delete-info') {
          return {
            user: { account: 'gv1', name: 'GV Cũ', roleKey: 'lecturer', code: '180115' },
            requiresReplacement: true,
            counts: { classes: 2, announcements: 1, materials: 1, forums: 1, assignments: 1, posts: 1, total: 7 },
            replacementCandidates: [{ code: '180116', account: 'gv2', name: 'GV Mới' }],
          };
        }
        if (p === '/users/gv1' && opts?.method === 'DELETE') return { ok: true, replacedBy: opts.body.replacementLecturerCode };
        return {};
      },
    },
  };
  runInNewContext(appSource, {
    document, window,
    location: { search: '', origin: 'http://127.0.0.1:3086', href: '', replace() {} },
    URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, console, confirm: () => true,
  });
  await listeners.DOMContentLoaded[0]();

  // Di chuyển ô đầu xuống cuối bằng click data-move-down 2 lần
  const clickAll = (target) => listeners.click.forEach((fn) => fn({ target, preventDefault() {}, stopImmediatePropagation() {} }));
  clickAll(r0.down);
  assert.deepEqual(list.children.map((n) => n.dataset.label), ['Đoạn văn dài', 'https://link', 'sàbn']);
  clickAll(r0.down);
  assert.deepEqual(list.children.map((n) => n.dataset.label), ['Đoạn văn dài', 'sàbn', 'https://link']);
  assert.equal(r1.up.disabled, true);
  assert.equal(r0.down.disabled, true);

  // Di chuyển ngược lên bằng data-move-up
  clickAll(r0.up);
  assert.deepEqual(list.children.map((n) => n.dataset.label), ['Đoạn văn dài', 'https://link', 'sàbn']);

  // Xóa ô đầu tiên (r1) -> thành công!
  clickAll(r1.del);
  assert.deepEqual(list.children.map((n) => n.dataset.label), ['https://link', 'sàbn']);

  // Auto-grow textarea trên sự kiện input
  listeners.input[0]({ target: r0.ta });
  assert.equal(r0.ta.style.height, '98px');

  // Click nút Phản hồi trên 1 bài viết forum -> cập nhật form-reply + hiện banner + focus
  const replyBtnNode = makeNode('button', {
    attrs: { 'data-reply-to': 'P3' },
    dataset: { replyTo: 'P3', replyAuthor: 'Nguyễn Huyền Diệu', replyTitle: 'Re: 2', replySnippet: 'Nội dung SV Diệu' },
  });
  clickAll(replyBtnNode);
  assert.equal(parentSel.value, 'P3');
  assert.equal(replyBanner.classList.contains('hidden'), false);
  assert.match(replyBannerText.innerHTML, /Nguyễn Huyền Diệu/);
  assert.equal(contentTa.focused, true);

  // Click Xóa trên GV đang có lớp -> mở modal thay thế GV, submit modal -> gửi DELETE kèm replacementLecturerCode
  const delGvBtn = makeNode('button', { dataset: { deleteUser: 'gv1' } });
  clickAll(delGvBtn);
  await new Promise((r) => setImmediate(r));
  assert.equal(modal.classList.contains('hidden'), false);
  assert.equal(accInp.value, 'gv1');
  assert.match(selEl.innerHTML, /180116/);
  selEl.value = '180116';

  listeners.submit[0]({ target: replaceForm, preventDefault() {}, stopImmediatePropagation() {} });
  await new Promise((r) => setImmediate(r));
  const delCall = apiCalls.find((c) => c.p === '/users/gv1' && c.opts?.method === 'DELETE');
  assert.ok(delCall, 'Expected DELETE /users/gv1 call');
  assert.deepEqual({ ...delCall.opts.body }, { replacementLecturerCode: '180116' });
});

test('2-tier admin hierarchy: UserDAL & HTTP API enforce single top admin managing peer admins', async () => {
  const hash = await hashPassword('Demo@12345');
  const state = {
    users: [
      { account: 'admin1', email: 'a1@test.vn', ho: 'QTV', ten: 'Gốc', passwordHash: hash, status: 'Active', adminCode: '00001', lecturerCode: null, studentCode: null, managerAdminCode: null },
      { account: 'admin2', email: 'a2@test.vn', ho: 'QTV', ten: 'Hai', passwordHash: hash, status: 'Active', adminCode: '00002', lecturerCode: null, studentCode: null, managerAdminCode: '00001' },
      { account: 'admin3', email: 'a3@test.vn', ho: 'QTV', ten: 'Ba', passwordHash: hash, status: 'Active', adminCode: '00003', lecturerCode: null, studentCode: null, managerAdminCode: '00001' },
      { account: 'sv1', email: 'sv1@test.vn', ho: 'SV', ten: 'Một', passwordHash: hash, status: 'Active', adminCode: null, lecturerCode: null, studentCode: '240305', managerAdminCode: null },
    ],
  };

  const mockPool = {
    async execute(sql, params = []) {
      const q = sql.replace(/\s+/g, ' ').trim();
      if (/SELECT u\.TenTaiKhoan account FROM NGUOI_DUNG u LEFT JOIN TV6_CO2014_ADMINS/i.test(q)) {
        const needle = String(params[0] || '').toLowerCase();
        const found = state.users.find((u) => u.account.toLowerCase() === needle || u.email.toLowerCase() === needle || u.adminCode === params[2]);
        return [found ? [{ account: found.account }] : []];
      }
      if (/SELECT u\.TenTaiKhoan account,.*u\.MatKhau passwordHash/i.test(q)) {
        const found = state.users.find((u) => u.account === params[0]);
        return [found ? [found] : []];
      }
      if (/SELECT u\.TenTaiKhoan account,u\.Email email/i.test(q)) {
        const found = state.users.find((u) => u.account === params[0]);
        return [found ? [found] : []];
      }
      if (/SELECT SoDienThoai phone/i.test(q)) return [[]];
      if (/SELECT MaCanBo code, TenTaiKhoan account FROM TV6_CO2014_ADMINS WHERE MaCapTren IS NULL/i.test(q)) {
        const top = state.users.find((u) => u.adminCode && !u.managerAdminCode);
        return [top ? [{ code: top.adminCode, account: top.account }] : []];
      }
      if (/SELECT MaCanBo FROM TV6_CO2014_ADMINS WHERE TenTaiKhoan=\?/i.test(q)) {
        const found = state.users.find((u) => u.account === params[0] && u.adminCode);
        return [found ? [{ MaCanBo: found.adminCode }] : []];
      }
      if (/INSERT INTO NGUOI_DUNG/i.test(q)) {
        state.users.push({
          account: params[0], email: params[1], ho: params[2], ten: params[3], passwordHash: params[4], status: params[5],
          adminCode: null, lecturerCode: null, studentCode: null, managerAdminCode: null,
        });
        return [{ affectedRows: 1 }];
      }
      if (/INSERT INTO TV6_CO2014_ADMINS/i.test(q)) {
        const u = state.users.find((x) => x.account === params[1]);
        if (u) { u.adminCode = params[0]; u.managerAdminCode = params[2] || null; }
        return [{ affectedRows: 1 }];
      }
      if (/INSERT INTO TV6_CO2014_STUDENTS/i.test(q)) {
        const u = state.users.find((x) => x.account === params[1]);
        if (u) u.studentCode = params[0];
        return [{ affectedRows: 1 }];
      }
      if (/UPDATE NGUOI_DUNG SET/i.test(q)) {
        const acc = params[params.length - 1];
        const u = state.users.find((x) => x.account === acc);
        if (u) { u.ho = params[0]; u.ten = params[1]; u.status = params[2]; }
        return [{ affectedRows: 1 }];
      }
      if (/DELETE FROM NGUOI_DUNG WHERE TenTaiKhoan=\?/i.test(q)) {
        state.users = state.users.filter((u) => u.account !== params[0]);
        return [{ affectedRows: 1 }];
      }
      if (/SELECT s1\.MaMon FROM TV6_CO2014_SUBJECT_ADMINS/i.test(q)) return [[]];
      if (/SELECT COUNT\(\*\) AS n/i.test(q)) return [[{ n: 0 }]];
      return [{ affectedRows: 1 }];
    },
    async getConnection() {
      return {
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
        execute: (sql, params) => mockPool.execute(sql, params),
      };
    },
  };

  const app = createApp({
    pool: mockPool,
    config: { env: 'test', db: { database: 'group_project' }, schemaKind: 'official', sessionSecret: 's'.repeat(40), sessionMaxAgeMs: 60_000 },
    rootDir: path.resolve(__dirname, '..'),
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function clientAs(account) {
    let cookie = '';
    let csrf = '';
    async function call(url, method = 'GET', body) {
      const res = await fetch(`${base}${url}`, {
        method,
        headers: {
          ...(cookie ? { Cookie: cookie } : {}),
          ...(method !== 'GET' ? { 'X-CSRF-Token': csrf } : {}),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const c = res.headers.getSetCookie?.().find((v) => v.startsWith('lms.sid='));
      if (c) cookie = c.split(';', 1)[0];
      const json = await res.json();
      if (json?.data?.csrfToken) csrf = json.data.csrfToken;
      return { status: res.status, body: json };
    }
    await call('/api/auth/session');
    const lg = await call('/api/auth/login', 'POST', { identifier: account, password: 'Demo@12345' });
    assert.equal(lg.status, 200);
    return call;
  }

  try {
    const peerCall = await clientAs('admin2');
    const topCall = await clientAs('admin1');

    // QTV đồng cấp (admin2) KHÔNG được tạo QTV mới, KHÔNG được sửa/khóa/xóa QTV gốc (admin1) hay QTV đồng cấp (admin3)
    assert.equal((await peerCall('/api/users', 'POST', {
      roleKey: 'admin', account: 'admin9', email: 'a9@test.vn', ho: 'A', ten: '9', password: 'Demo@12345', code: '00009', status: 'Active', phones: ['0901234567'], managerAdminCode: '00001',
    })).status, 403);
    assert.equal((await peerCall('/api/users/admin1', 'PATCH', { ho: 'Hack', ten: 'Root' })).status, 403);
    assert.equal((await peerCall('/api/users/admin1/status', 'PATCH', { status: 'Inactive' })).status, 403);
    assert.equal((await peerCall('/api/users/admin1/delete-info')).status, 403);
    assert.equal((await peerCall('/api/users/admin1', 'DELETE')).status, 403);
    assert.equal((await peerCall('/api/users/admin3', 'PATCH', { ho: 'Hack', ten: 'Peer' })).status, 403);
    assert.equal((await peerCall('/api/users/admin3/status', 'PATCH', { status: 'Inactive' })).status, 403);
    assert.equal((await peerCall('/api/users/admin3', 'DELETE')).status, 403);

    // QTV đồng cấp KHÔNG được tự đổi MaCapTren của chính mình (leo thang lên gốc hoặc đổi sang nhánh khác)
    assert.equal((await peerCall('/api/users/admin2', 'PATCH', { ho: 'QTV', ten: 'Hai', managerAdminCode: '' })).status, 403);
    assert.equal((await peerCall('/api/users/admin2', 'PATCH', { ho: 'QTV', ten: 'Hai', managerAdminCode: '00003' })).status, 403);

    // QTV đồng cấp ĐƯỢC tự sửa thông tin cơ bản của mình và quản lý Sinh viên bình thường
    assert.equal((await peerCall('/api/users/admin2', 'PATCH', { ho: 'QTV Đã Đổi', ten: 'Hai' })).status, 200);
    assert.equal((await peerCall('/api/users/sv1', 'PATCH', { ho: 'SV Mới', ten: 'Một' })).status, 200);
    assert.equal((await peerCall('/api/users', 'POST', {
      roleKey: 'student', account: 'sv99', email: 'sv99@test.vn', ho: 'SV', ten: '99', password: 'Demo@12345', code: '249999', status: 'Active', phones: ['0901234567'],
    })).status, 201);

    // QTV cấp cao nhất (admin1) KHÔNG được tạo QTV gốc thứ 2 hoặc QTV tầng thứ 3
    assert.equal((await topCall('/api/users', 'POST', {
      roleKey: 'admin', account: 'root2', email: 'r2@test.vn', ho: 'R', ten: '2', password: 'Demo@12345', code: '00008', status: 'Active', phones: ['0901234567'], managerAdminCode: '',
    })).status, 409);
    assert.equal((await topCall('/api/users', 'POST', {
      roleKey: 'admin', account: 'tier3', email: 't3@test.vn', ho: 'T', ten: '3', password: 'Demo@12345', code: '00008', status: 'Active', phones: ['0901234567'], managerAdminCode: '00002',
    })).status, 409);
    // QTV cấp cao nhất KHÔNG được đẩy admin2 lên gốc hoặc gán xuống dưới admin3
    assert.equal((await topCall('/api/users/admin2', 'PATCH', { managerAdminCode: '' })).status, 409);
    assert.equal((await topCall('/api/users/admin2', 'PATCH', { managerAdminCode: '00003' })).status, 409);

    // QTV cấp cao nhất ĐƯỢC tạo QTV đồng cấp dưới 00001, sửa, khóa và xóa QTV đồng cấp
    assert.equal((await topCall('/api/users', 'POST', {
      roleKey: 'admin', account: 'admin7', email: 'a7@test.vn', ho: 'QTV', ten: 'Bảy', password: 'Demo@12345', code: '00007', status: 'Active', phones: ['0901234567'], managerAdminCode: '00001',
    })).status, 201);
    assert.equal((await topCall('/api/users/admin7/status', 'PATCH', { status: 'Inactive' })).status, 200);
    assert.equal((await topCall('/api/users/admin7', 'DELETE')).status, 200);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('2-tier admin hierarchy UI: top admin sees full controls while peer admin sees read-only on other admins', async () => {
  async function renderUi(role, page, user, routes, search = '') {
    const events = {};
    const body = { dataset: { role, page, root: role ? '../' : '' }, innerHTML: '', appendChild() {} };
    const document = {
      body,
      createElement: () => ({ id: '', className: '', textContent: '', classList: { add() {}, remove() {} } }),
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: (n, fn) => { (events[n] ||= []).push(fn); },
    };
    const window = { LMS_API: { request: async (p) => {
      if (p === '/auth/session') return { user, csrfToken: 't', schemaKind: 'official' };
      if (p === '/notifications') return [];
      return routes[p] ?? [];
    } } };
    const location = { search, origin: 'http://127.0.0.1:3086', href: '', replace() {} };
    runInNewContext(appSource, { document, window, location, URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, console });
    await events.DOMContentLoaded[0]();
    return body.innerHTML;
  }

  const topAdmin = { account: 'admin1', ho: 'Bùi', ten: 'Phương', name: 'Bùi Phương', role: 'Quản trị viên', roleKey: 'admin', code: '00001', phones: [], status: 'Active', email: 'a1@test.vn', managerAdminCode: null };
  const peerAdmin = { account: 'admin2', ho: 'Nguyễn', ten: 'Quốc', name: 'Nguyễn Quốc', role: 'Quản trị viên', roleKey: 'admin', code: '00002', phones: [], status: 'Active', email: 'a2@test.vn', managerAdminCode: '00001' };
  const peerAdmin2 = { account: 'admin3', ho: 'Phạm', ten: 'Minh', name: 'Phạm Minh', role: 'Quản trị viên', roleKey: 'admin', code: '00003', phones: [], status: 'Active', email: 'a3@test.vn', managerAdminCode: '00001' };
  const stu = { account: 'sv1', ho: 'Lê', ten: 'An', name: 'Lê An', role: 'Sinh viên', roleKey: 'student', code: '240305', phones: [], status: 'Active', email: 'sv1@test.vn', managerAdminCode: null };
  const allUsers = [topAdmin, peerAdmin, peerAdmin2, stu];

  const topUsersHtml = await renderUi('admin', 'users', topAdmin, { '/users': allUsers });
  assert.match(topUsersHtml, /Cấp cao nhất/);
  assert.match(topUsersHtml, /Đồng cấp/);
  assert.match(topUsersHtml, /data-delete-user="admin2"/);
  assert.match(topUsersHtml, /data-toggle-user="admin2"/);
  assert.match(topUsersHtml, /user-edit\.html\?u=admin2/);

  const topCreateHtml = await renderUi('admin', 'user-create', topAdmin, { '/users': allUsers });
  assert.match(topCreateHtml, /<option value="admin">Quản trị viên<\/option>/);
  assert.match(topCreateHtml, /name="managerAdminCode" value="00001"/);
  assert.doesNotMatch(topCreateHtml, /<select[^>]*name="managerAdminCode"/);

  const topEditPeerHtml = await renderUi('admin', 'user-edit', topAdmin, { '/users': allUsers }, '?u=admin2');
  assert.match(topEditPeerHtml, /id="form-user-edit"/);
  assert.match(topEditPeerHtml, /Quản trị viên đồng cấp/);
  assert.doesNotMatch(topEditPeerHtml, /<select[^>]*name="managerAdminCode"/);

  // QTV đồng cấp (admin2): không thấy nút sửa/khóa/xóa trên admin1 và admin3, vẫn sửa/xóa được sv1
  const peerUsersHtml = await renderUi('admin', 'users', peerAdmin, { '/users': allUsers });
  assert.doesNotMatch(peerUsersHtml, /data-delete-user="admin1"/);
  assert.doesNotMatch(peerUsersHtml, /data-toggle-user="admin1"/);
  assert.doesNotMatch(peerUsersHtml, /user-edit\.html\?u=admin1/);
  assert.doesNotMatch(peerUsersHtml, /data-delete-user="admin3"/);
  assert.doesNotMatch(peerUsersHtml, /data-toggle-user="admin3"/);
  assert.doesNotMatch(peerUsersHtml, /user-edit\.html\?u=admin3/);
  assert.match(peerUsersHtml, /QTV cấp cao nhất/);
  assert.match(peerUsersHtml, /Đồng cấp \(chỉ xem\)/);
  assert.match(peerUsersHtml, /user-edit\.html\?u=admin2/);
  assert.match(peerUsersHtml, /data-delete-user="sv1"/);

  // QTV đồng cấp: trang tạo người dùng không có option Quản trị viên
  const peerCreateHtml = await renderUi('admin', 'user-create', peerAdmin, { '/users': allUsers });
  assert.doesNotMatch(peerCreateHtml, /<option value="admin">/);

  // QTV đồng cấp truy cập thẳng URL sửa admin1 hoặc admin3 -> bị chặn hiển thị form
  const peerEditTopHtml = await renderUi('admin', 'user-edit', peerAdmin, { '/users': allUsers }, '?u=admin1');
  assert.doesNotMatch(peerEditTopHtml, /id="form-user-edit"/);
  assert.match(peerEditTopHtml, /Bạn không có quyền chỉnh sửa tài khoản quản trị viên này/);

  const peerEditOtherHtml = await renderUi('admin', 'user-edit', peerAdmin, { '/users': allUsers }, '?u=admin3');
  assert.doesNotMatch(peerEditOtherHtml, /id="form-user-edit"/);

  // QTV đồng cấp tự sửa chính mình -> mở được form nhưng không thể đổi phân tầng
  const peerEditSelfHtml = await renderUi('admin', 'user-edit', peerAdmin, { '/users': allUsers }, '?u=admin2');
  assert.match(peerEditSelfHtml, /id="form-user-edit"/);
  assert.doesNotMatch(peerEditSelfHtml, /<select[^>]*name="managerAdminCode"/);
});


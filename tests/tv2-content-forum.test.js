'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const { createMaterialDAL } = require('../server/dal/material.dal');
const { createAnnouncementDAL } = require('../server/dal/announcement.dal');
const { createForumDAL, collectPostDeleteOrder } = require('../server/dal/forum.dal');
const { createSubjectDAL } = require('../server/dal/subject.dal');
const { isConfiguredSchema, isCo2014Kind, CO2014_COMPAT_VIEWS } = require('../server/schema-contract');
const { createApp } = require('../server/app');
const { hashPassword } = require('../server/password');

const appSource = readFileSync(require.resolve('../assets/app.js'), 'utf8');

const officialConfig = { kind: 'official', database: 'group_project' };
const co2014Config = { kind: 'co2014', database: 'tv6_co2014_test_1_1', demoAck: 'I_UNDERSTAND' };

function makeTxRunner(conn) {
  return async (fn) => fn(conn);
}

/* ==================== 1. TV6 Official Schema Contract & DAL ==================== */
test('TV6 schema-contract accepts official group_project mode and exposes 9 compat views', () => {
  assert.equal(isConfiguredSchema({ kind: 'official', database: 'group_project' }), true);
  assert.equal(isCo2014Kind({ kind: 'official', database: 'group_project' }), true);
  assert.equal(isConfiguredSchema({ kind: 'official', database: 'bad-name!' }), false);
  assert.equal(isConfiguredSchema({ kind: 'demo', database: 'group_project', demoAck: 'I_UNDERSTAND' }), false);
  assert.equal(Object.keys(CO2014_COMPAT_VIEWS).length, 9);
});

test('TV6 SubjectDAL.deleteSubject sets and resets @bypass_last_admin_check in official mode', async () => {
  const executed = [];
  const fakeConn = {
    execute: async (sql, params = []) => {
      executed.push({ sql: sql.trim(), params });
      if (/SELECT MaMon FROM MON_HOC/i.test(sql)) return [[{ MaMon: 'CO2014' }]];
      if (/SELECT COUNT\(\*\) AS c FROM/i.test(sql)) return [[{ c: 0 }]];
      if (/DELETE FROM MON_HOC/i.test(sql)) return [{ affectedRows: 1 }];
      return [[]];
    },
    query: async (sql, params = []) => {
      executed.push({ sql: sql.trim(), params });
      return [[]];
    },
  };
  const fakePool = { query: async () => [[]], execute: async () => [[]] };
  const subjectDAL = createSubjectDAL(fakePool, officialConfig, makeTxRunner(fakeConn));
  const res = await subjectDAL.deleteSubject('CO2014');
  assert.deepEqual(res, { ok: true });

  const sqlList = executed.map((e) => e.sql);
  assert.equal(sqlList.includes('SET @bypass_last_admin_check = 1'), true);
  assert.equal(sqlList.includes('SET @bypass_last_admin_check = 0'), true);
  assert.equal(sqlList.some((s) => /DELETE FROM TV6_CO2014_SUBJECT_ADMINS/i.test(s)), true);
  assert.equal(sqlList.some((s) => /DELETE FROM MON_HOC/i.test(s)), true);
  const set1Idx = sqlList.indexOf('SET @bypass_last_admin_check = 1');
  const delMonIdx = sqlList.findIndex((s) => /DELETE FROM MON_HOC/i.test(s));
  const set0Idx = sqlList.lastIndexOf('SET @bypass_last_admin_check = 0');
  assert.ok(set1Idx < delMonIdx && delMonIdx < set0Idx);
  assert.equal(sqlList.some((s) => /TV6_TEST_MUTEX/i.test(s)), false);
});

test('TV6 SubjectDAL.deleteSubject still resets @bypass_last_admin_check on error', async () => {
  const executed = [];
  const fakeConn = {
    execute: async (sql) => {
      executed.push(sql.trim());
      if (/SELECT MaMon FROM MON_HOC/i.test(sql)) return [[{ MaMon: 'CO2014' }]];
      if (/SELECT COUNT\(\*\) AS c FROM/i.test(sql)) return [[{ c: 0 }]];
      if (/DELETE FROM MON_HOC/i.test(sql)) throw new Error('Simulated DB error');
      return [[]];
    },
    query: async (sql) => { executed.push(sql.trim()); return [[]]; },
  };
  const subjectDAL = createSubjectDAL({ query: async () => [[]], execute: async () => [[]] }, officialConfig, makeTxRunner(fakeConn));
  await assert.rejects(() => subjectDAL.deleteSubject('CO2014'), /Simulated DB error/);
  assert.equal(executed.includes('SET @bypass_last_admin_check = 0'), true);
});

/* ==================== 2. TV2 MaterialDAL & AnnouncementDAL ==================== */
test('TV2 MaterialDAL creates, updates, and deletes HOC_LIEU + NOI_DUNG_HOC_LIEU cleanly', async () => {
  const store = {
    materials: [{ MaHocLieu: 'CO2014_261_A01_HL01', TieuDe: 'Slide 1', MaGiangVien: '180115', HoTenGiangVien: 'Vũ Văn Phong' }],
    contents: [{ MaHocLieu: 'CO2014_261_A01_HL01', NoiDung: 'ch1.pdf' }],
  };
  const fakeConn = {
    execute: async (sql, params = []) => {
      if (/SELECT MaGiangVien FROM/i.test(sql)) return [[{ MaGiangVien: '180115' }]];
      if (/INSERT INTO HOC_LIEU/i.test(sql)) {
        store.materials.push({ MaHocLieu: params[3], TieuDe: params[4], MaGiangVien: params[5], HoTenGiangVien: 'Vũ Văn Phong' });
        return [{ affectedRows: 1 }];
      }
      if (/INSERT INTO NOI_DUNG_HOC_LIEU/i.test(sql)) {
        store.contents.push({ MaHocLieu: params[3], NoiDung: params[4] });
        return [{ affectedRows: 1 }];
      }
      if (/UPDATE HOC_LIEU SET TieuDe/i.test(sql)) {
        const m = store.materials.find((x) => x.MaHocLieu === params[4]);
        if (m) m.TieuDe = params[0];
        return [{ affectedRows: 1 }];
      }
      if (/DELETE FROM NOI_DUNG_HOC_LIEU/i.test(sql)) {
        store.contents = store.contents.filter((x) => x.MaHocLieu !== params[3]);
        return [{ affectedRows: 1 }];
      }
      if (/DELETE FROM HOC_LIEU/i.test(sql)) {
        store.materials = store.materials.filter((x) => x.MaHocLieu !== params[3]);
        return [{ affectedRows: 1 }];
      }
      return [[]];
    },
    query: async (sql, params = []) => {
      if (/AND MaHocLieu=\?/i.test(sql)) {
        return [store.materials.filter((x) => x.MaHocLieu === params[3]).map((x) => ({ MaHocLieu: x.MaHocLieu }))];
      }
      if (/SELECT MaHocLieu FROM HOC_LIEU/i.test(sql)) {
        return [store.materials.map((x) => ({ MaHocLieu: x.MaHocLieu }))];
      }
      return [[]];
    },
  };
  const fakePool = {
    query: async (sql) => {
      if (/FROM HOC_LIEU hl/i.test(sql)) return [store.materials];
      if (/FROM NOI_DUNG_HOC_LIEU/i.test(sql)) return [store.contents];
      return [[]];
    },
  };

  const materialDAL = createMaterialDAL(fakePool, officialConfig, makeTxRunner(fakeConn));
  const cls = { maMon: 'CO2014', hocKy: '261', tenLop: 'A01' };

  const created = await materialDAL.create(cls, { title: 'Slide 2', contents: ['ch2.pdf', 'ch2.pdf', '  lab2.pdf  '] }, '180115');
  assert.equal(created.ok, true);
  assert.equal(created.material.maHocLieu, 'CO2014_261_A01_HL02');
  assert.deepEqual(created.material.contents, ['ch2.pdf', 'lab2.pdf']);

  const updated = await materialDAL.update({ ...cls, maHocLieu: 'CO2014_261_A01_HL02' }, { title: 'Slide 2 Updated', contents: ['ch2_v2.pdf'] });
  assert.equal(updated.material.title, 'Slide 2 Updated');
  assert.deepEqual(updated.material.contents, ['ch2_v2.pdf']);

  const removed = await materialDAL.delete({ ...cls, maHocLieu: 'CO2014_261_A01_HL02' });
  assert.equal(removed.ok, true);
  assert.equal(store.materials.length, 1);

  await assert.rejects(() => materialDAL.create(cls, { title: 'Empty', contents: [] }, '180115'), /ít nhất một mục nội dung/);
});

test('TV2 AnnouncementDAL creates, updates, and deletes THONG_BAO + NOI_DUNG_THONG_BAO cleanly', async () => {
  const store = {
    announcements: [{ MaThongBao: 'CO2014_261_A01_TB01', TieuDe: 'TB cũ', MaGiangVien: '180115', HoTenGiangVien: 'Vũ Văn Phong' }],
    contents: [{ MaThongBao: 'CO2014_261_A01_TB01', NoiDung: 'Nội dung 1' }],
  };
  const fakeConn = {
    execute: async (sql, params = []) => {
      if (/SELECT MaGiangVien FROM/i.test(sql)) return [[{ MaGiangVien: '180115' }]];
      if (/INSERT INTO THONG_BAO/i.test(sql)) {
        store.announcements.push({ MaThongBao: params[3], TieuDe: params[4], MaGiangVien: params[5], HoTenGiangVien: 'Vũ Văn Phong' });
        return [{ affectedRows: 1 }];
      }
      if (/INSERT INTO NOI_DUNG_THONG_BAO/i.test(sql)) {
        store.contents.push({ MaThongBao: params[3], NoiDung: params[4] });
        return [{ affectedRows: 1 }];
      }
      if (/DELETE FROM NOI_DUNG_THONG_BAO/i.test(sql)) {
        store.contents = store.contents.filter((x) => x.MaThongBao !== params[3]);
        return [{ affectedRows: 1 }];
      }
      if (/DELETE FROM THONG_BAO/i.test(sql)) {
        store.announcements = store.announcements.filter((x) => x.MaThongBao !== params[3]);
        return [{ affectedRows: 1 }];
      }
      return [[]];
    },
    query: async (sql, params = []) => {
      if (/AND MaThongBao=\?/i.test(sql)) return [store.announcements.filter((x) => x.MaThongBao === params[3])];
      if (/FROM THONG_BAO/i.test(sql)) return [store.announcements];
      return [[]];
    },
  };
  const fakePool = {
    query: async (sql) => {
      if (/FROM THONG_BAO tb/i.test(sql)) return [store.announcements];
      if (/FROM NOI_DUNG_THONG_BAO/i.test(sql)) return [store.contents];
      return [[]];
    },
  };

  const announcementDAL = createAnnouncementDAL(fakePool, officialConfig, makeTxRunner(fakeConn));
  const cls = { maMon: 'CO2014', hocKy: '261', tenLop: 'A01' };

  const created = await announcementDAL.create(cls, { title: 'Lịch thi cuối kỳ', contents: ['Phòng B4-205', 'Mang theo thẻ SV'] }, '180115');
  assert.equal(created.announcement.maThongBao, 'CO2014_261_A01_TB02');
  assert.equal(created.announcement.contents.length, 2);

  const deleted = await announcementDAL.delete({ ...cls, maThongBao: 'CO2014_261_A01_TB02' });
  assert.equal(deleted.ok, true);
  assert.equal(store.announcements.length, 1);
});

/* ==================== 3. TV2 ForumDAL (5 *_Goc columns & Deepest-First Recursive Delete) ==================== */
test('TV2 collectPostDeleteOrder deletes deepest descendants strictly before parents', () => {
  const rows = [
    { MaBaiViet: 'P1', MaBaiViet_Goc: null },
    { MaBaiViet: 'P2', MaBaiViet_Goc: 'P1' },
    { MaBaiViet: 'P3', MaBaiViet_Goc: 'P1' },
    { MaBaiViet: 'P4', MaBaiViet_Goc: 'P2' },
    { MaBaiViet: 'P5', MaBaiViet_Goc: 'P4' },
    { MaBaiViet: 'P6', MaBaiViet_Goc: 'P3' },
  ];
  const order = collectPostDeleteOrder('P1', rows);
  assert.equal(order.length, 6);
  const pos = (id) => order.indexOf(id);
  assert.ok(pos('P5') < pos('P4'));
  assert.ok(pos('P4') < pos('P2'));
  assert.ok(pos('P2') < pos('P1'));
  assert.ok(pos('P6') < pos('P3'));
  assert.ok(pos('P3') < pos('P1'));
  assert.equal(order[order.length - 1], 'P1');
});

test('TV2 ForumDAL.createPost writes all 5 *_Goc columns on reply and deletePost runs deepest-first', async () => {
  const insertedCalls = [];
  const deletedOrder = [];
  const posts = [
    { MaForum: 'FR01', MaBaiViet: 'FR01_01', TieuDeBaiViet: 'Gốc', NoiDung: 'ND gốc', ThoiGianDang: '2026-10-01 08:00:00', MaGiangVien_7: '180115', MSSV_3: null, MaBaiViet_Goc: null, TaiKhoanGV: 'gv1', HoTenGV: 'GV 1', TaiKhoanSV: null, HoTenSV: null },
    { MaForum: 'FR01', MaBaiViet: 'FR01_02', TieuDeBaiViet: 'Con 1', NoiDung: 'ND con', ThoiGianDang: '2026-10-01 09:00:00', MaGiangVien_7: null, MSSV_3: '240305', MaBaiViet_Goc: 'FR01_01', TaiKhoanGV: null, HoTenGV: null, TaiKhoanSV: 'sv1', HoTenSV: 'SV 1' },
    { MaForum: 'FR01', MaBaiViet: 'FR01_03', TieuDeBaiViet: 'Cháu 1', NoiDung: 'ND cháu', ThoiGianDang: '2026-10-01 10:00:00', MaGiangVien_7: '180115', MSSV_3: null, MaBaiViet_Goc: 'FR01_02', TaiKhoanGV: 'gv1', HoTenGV: 'GV 1', TaiKhoanSV: null, HoTenSV: null },
  ];

  const fakeConn = {
    query: async (sql, params = []) => {
      if (/FROM FORUM WHERE/i.test(sql)) return [[{ MaForum: 'FR01' }]];
      if (/SELECT MaBaiViet, MaBaiViet_Goc, MaGiangVien_7, MSSV_3\s+FROM BAI_VIET/i.test(sql)) {
        return [posts.map((x) => ({ MaBaiViet: x.MaBaiViet, MaBaiViet_Goc: x.MaBaiViet_Goc, MaGiangVien_7: x.MaGiangVien_7, MSSV_3: x.MSSV_3 }))];
      }
      if (/AND MaBaiViet=\? LIMIT 1/i.test(sql)) {
        const found = posts.find((x) => x.MaBaiViet === params[4]);
        return [found ? [{ MaBaiViet: found.MaBaiViet }] : []];
      }
      if (/SELECT MaBaiViet FROM BAI_VIET/i.test(sql)) {
        return [posts.map((x) => ({ MaBaiViet: x.MaBaiViet }))];
      }
      return [[]];
    },
    execute: async (sql, params = []) => {
      if (/INSERT INTO BAI_VIET/i.test(sql)) {
        insertedCalls.push(params);
        posts.push({
          MaForum: params[3], MaBaiViet: params[4], TieuDeBaiViet: params[5], NoiDung: params[6],
          ThoiGianDang: '2026-10-01 11:00:00', MaGiangVien_7: params[7], MSSV_3: params[8], MaBaiViet_Goc: params[13],
          TaiKhoanGV: params[7] ? 'gv1' : null, HoTenGV: params[7] ? 'GV 1' : null,
          TaiKhoanSV: params[8] ? 'sv1' : null, HoTenSV: params[8] ? 'SV 1' : null,
        });
        return [{ affectedRows: 1 }];
      }
      if (/DELETE FROM BAI_VIET/i.test(sql)) {
        deletedOrder.push(params[4]);
        return [{ affectedRows: 1 }];
      }
      return [[]];
    },
  };
  const fakePool = {
    query: async (sql) => {
      if (/FROM BAI_VIET bv/i.test(sql)) return [posts];
      return [[]];
    },
  };

  const forumDAL = createForumDAL(fakePool, co2014Config, makeTxRunner(fakeConn));
  const forumKey = { maMon: 'CO2014', hocKy: '261', tenLop: 'A01', maForum: 'FR01' };

  const replyRes = await forumDAL.createPost(
    forumKey,
    { title: 'Phản hồi cấp 3', content: 'Chi tiết', parentCode: 'FR01_03' },
    { roleKey: 'student', code: '240305' }
  );
  assert.equal(replyRes.ok, true);
  assert.equal(replyRes.post.maBaiViet, 'FR01_04');
  assert.deepEqual(insertedCalls[0].slice(9, 14), ['CO2014', '261', 'A01', 'FR01', 'FR01_03']);

  await assert.rejects(
    () => forumDAL.deletePost({ ...forumKey, maBaiViet: 'FR01_01' }, { roleKey: 'student', code: '240305' }),
    /chỉ có thể xóa bài viết của chính mình/
  );

  const delRes = await forumDAL.deletePost({ ...forumKey, maBaiViet: 'FR01_01' }, { roleKey: 'lecturer', code: '180115' });
  assert.equal(delRes.ok, true);
  assert.deepEqual(deletedOrder, ['FR01_04', 'FR01_03', 'FR01_02', 'FR01_01']);
  assert.deepEqual(delRes.deletedCodes, ['FR01_04', 'FR01_03', 'FR01_02', 'FR01_01']);
});

/* ==================== 4. HTTP API Tests (TV2 + TV6 Official Auth) ==================== */
function createOfficialApiMockPool(hashedStudentPw) {
  const users = [
    { account: 'gv.demo', email: 'gv@hcmut.edu.vn', ho: 'Vũ Văn', ten: 'Phong', passwordHash: '180115', status: 'Active', adminCode: null, lecturerCode: '180115', studentCode: null, managerAdminCode: null },
    { account: 'sv.demo', email: 'sv@hcmut.edu.vn', ho: 'Nguyễn', ten: 'An', passwordHash: hashedStudentPw, status: 'Active', adminCode: null, lecturerCode: null, studentCode: '240305', managerAdminCode: null },
  ];
  const materials = [{ MaHocLieu: 'CO2014_261_A01_HL01', TieuDe: 'Slide 1', MaGiangVien: '180115', HoTenGiangVien: 'Vũ Văn Phong' }];
  const matContents = [{ MaHocLieu: 'CO2014_261_A01_HL01', NoiDung: 'ch1.pdf' }];
  const announcements = [{ MaThongBao: 'CO2014_261_A01_TB01', TieuDe: 'TB 1', MaGiangVien: '180115', HoTenGiangVien: 'Vũ Văn Phong' }];
  const annContents = [{ MaThongBao: 'CO2014_261_A01_TB01', NoiDung: 'Nội dung TB 1' }];
  const forums = [{ MaForum: 'CO2014_261_A01_FR01', TenForum: 'Thảo luận chung', MaGiangVien: '180115', HoTenGiangVien: 'Vũ Văn Phong', SoBaiViet: 1 }];
  const posts = [{
    MaForum: 'CO2014_261_A01_FR01', MaBaiViet: 'CO2014_261_A01_FR01_01', TieuDeBaiViet: 'Hỏi bài', NoiDung: 'Thầy ơi...',
    ThoiGianDang: '2026-10-01 09:00:00', MaGiangVien_7: null, MSSV_3: '240305', MaBaiViet_Goc: null,
    TaiKhoanGV: null, HoTenGV: null, TaiKhoanSV: 'sv.demo', HoTenSV: 'Nguyễn An',
  }];

  const handler = async (sql, params = []) => {
    const s = sql.trim();
    if (/FROM NGUOI_DUNG u/i.test(s) && /LEFT JOIN TV6_CO2014_ADMINS/i.test(s)) {
      const id = String(params[0] || '').toLowerCase();
      const found = users.find((u) => u.account.toLowerCase() === id || u.email.toLowerCase() === id || u.lecturerCode === params[0] || u.studentCode === params[0]);
      return [found ? [found] : []];
    }
    if (/FROM TV6_CO2014_PHONES/i.test(s)) return [[]];
    if (/SELECT 1 FROM TV6_CO2014_CLASSES WHERE/i.test(s)) return [[{ 1: 1 }]];
    if (/SELECT 1 FROM TV6_CO2014_ENROLLMENTS WHERE/i.test(s)) return [[{ 1: 1 }]];
    if (/FROM TV6_CO2014_CLASSES c/i.test(s) && /JOIN MON_HOC m/i.test(s)) {
      return [[{ MaMon: 'CO2014', TenMon: 'Hệ CSDL', HocKy: '261', TenLop: 'A01', MaGiangVien: '180115', TrangThai: 'Đang học', SiSo: 30, HoTenGiangVien: 'Vũ Văn Phong' }]];
    }
    if (/SELECT MSSV FROM TV6_CO2014_ENROLLMENTS/i.test(s)) return [[{ MSSV: '240305' }]];
    if (/CALL sp_TimKiemBaiTapTheoLop/i.test(s)) {
      return [[[{ MaBaiTap: 'BT01', TenBaiTap: 'Quiz 1', MoTa: 'Đề', ThoiGianDang: '2026-10-01 08:00:00', HanNop: '2026-12-01 23:59:00', TrongSo: 20, LoaiBaiTap: 'QUIZ', ThoiLuong: 20, SoLanLamToiDa: 2, CachTinhDiem: 'Cao nhất', MaGiangVien: '180115' }]]];
    }
    if (/FROM TEP_BAI_TAP/i.test(s) || /FROM NOP_BAI/i.test(s) || /FROM LAM_QUIZ/i.test(s)) return [[]];
    if (/FROM HOC_LIEU hl/i.test(s)) return [materials];
    if (/FROM NOI_DUNG_HOC_LIEU/i.test(s)) return [matContents];
    if (/SELECT MaGiangVien FROM TV6_CO2014_CLASSES/i.test(s)) return [[{ MaGiangVien: '180115' }]];
    if (/SELECT MaHocLieu FROM HOC_LIEU/i.test(s)) return [materials.map((m) => ({ MaHocLieu: m.MaHocLieu }))];
    if (/INSERT INTO HOC_LIEU/i.test(s)) {
      materials.push({ MaHocLieu: params[3], TieuDe: params[4], MaGiangVien: params[5], HoTenGiangVien: 'Vũ Văn Phong' });
      return [{ affectedRows: 1 }];
    }
    if (/INSERT INTO NOI_DUNG_HOC_LIEU/i.test(s)) {
      matContents.push({ MaHocLieu: params[3], NoiDung: params[4] });
      return [{ affectedRows: 1 }];
    }
    if (/FROM THONG_BAO tb/i.test(s)) return [announcements];
    if (/FROM NOI_DUNG_THONG_BAO/i.test(s)) return [annContents];
    if (/FROM FORUM f/i.test(s)) return [forums];
    if (/SELECT MaForum FROM FORUM/i.test(s)) return [forums.map((f) => ({ MaForum: f.MaForum }))];
    if (/INSERT INTO FORUM/i.test(s)) {
      forums.push({ MaForum: params[3], TenForum: params[4], MaGiangVien: params[5], HoTenGiangVien: 'Vũ Văn Phong', SoBaiViet: 0 });
      return [{ affectedRows: 1 }];
    }
    if (/FROM BAI_VIET bv/i.test(s)) return [posts];
    if (/SELECT MaBaiViet FROM BAI_VIET/i.test(s)) return [posts.map((p) => ({ MaBaiViet: p.MaBaiViet }))];
    if (/INSERT INTO BAI_VIET/i.test(s)) {
      posts.push({
        MaForum: params[3], MaBaiViet: params[4], TieuDeBaiViet: params[5], NoiDung: params[6],
        ThoiGianDang: '2026-10-02 10:00:00', MaGiangVien_7: params[7], MSSV_3: params[8], MaBaiViet_Goc: params[13],
        TaiKhoanGV: params[7] ? 'gv.demo' : null, HoTenGV: params[7] ? 'Vũ Văn Phong' : null,
        TaiKhoanSV: params[8] ? 'sv.demo' : null, HoTenSV: params[8] ? 'Nguyễn An' : null,
      });
      return [{ affectedRows: 1 }];
    }
    return [[]];
  };

  const conn = {
    query: handler,
    execute: handler,
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
  };
  return { query: handler, execute: handler, getConnection: async () => conn };
}

async function withOfficialServer({ allowPlaintextSeedPasswords = true }, fn) {
  const hashedPw = await hashPassword('Secret@123');
  const pool = createOfficialApiMockPool(hashedPw);
  const app = createApp({
    pool,
    config: {
      env: 'test',
      sessionSecret: 'test-secret-with-at-least-32-characters-1234',
      sessionMaxAgeMs: 3600000,
      schemaKind: 'official',
      demoSchemaAck: '',
      allowPlaintextSeedPasswords,
      db: { database: 'group_project' },
    },
  });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const req = async (method, path, { cookie = '', csrf = '', body } = {}) => {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get('set-cookie') || '';
    const json = await res.json();
    return { status: res.status, json, cookie: setCookie ? setCookie.split(';')[0] : cookie };
  };
  try { await fn(req); } finally { server.close(); }
}

test('TV6 official mode plaintext seed login flag + TV2 RBAC & API endpoints', async () => {
  await withOfficialServer({ allowPlaintextSeedPasswords: true }, async (req) => {
    const s1 = await req('GET', '/api/auth/session');
    const lectLogin = await req('POST', '/api/auth/login', {
      cookie: s1.cookie, csrf: s1.json.data.csrfToken,
      body: { identifier: 'gv.demo', password: '180115' },
    });
    assert.equal(lectLogin.status, 200);
    assert.equal(lectLogin.json.data.schemaKind, 'official');
    const lectCsrf = lectLogin.json.data.csrfToken;

    const ov = await req('GET', '/api/course/overview?subject=CO2014&term=261&name=A01', { cookie: lectLogin.cookie });
    assert.equal(ov.status, 200);
    assert.equal(ov.json.data.materials.length, 1);
    assert.equal(ov.json.data.announcements.length, 1);
    assert.equal(ov.json.data.assignments.length, 1);
    assert.equal(ov.json.data.forums.length, 1);

    const matRes = await req('POST', '/api/materials', {
      cookie: lectLogin.cookie, csrf: lectCsrf,
      body: { subject: 'CO2014', term: '261', name: 'A01', title: 'Slide 2', contents: ['ch2.pdf'] },
    });
    assert.equal(matRes.status, 201);
    assert.equal(matRes.json.data.material.code, 'CO2014_261_A01_HL02');

    const noCsrf = await req('POST', '/api/forums', {
      cookie: lectLogin.cookie,
      body: { subject: 'CO2014', term: '261', name: 'A01', tenForum: 'Forum 2' },
    });
    assert.equal(noCsrf.status, 403);

    const s2 = await req('GET', '/api/auth/session');
    const svLogin = await req('POST', '/api/auth/login', {
      cookie: s2.cookie, csrf: s2.json.data.csrfToken,
      body: { identifier: 'sv.demo', password: 'Secret@123' },
    });
    assert.equal(svLogin.status, 200);
    const svCsrf = svLogin.json.data.csrfToken;

    const forbidMat = await req('POST', '/api/materials', {
      cookie: svLogin.cookie, csrf: svCsrf,
      body: { subject: 'CO2014', term: '261', name: 'A01', title: 'Hack', contents: ['x'] },
    });
    assert.equal(forbidMat.status, 403);

    const forbidForum = await req('POST', '/api/forums', {
      cookie: svLogin.cookie, csrf: svCsrf,
      body: { subject: 'CO2014', term: '261', name: 'A01', tenForum: 'Hack' },
    });
    assert.equal(forbidForum.status, 403);

    const postRes = await req('POST', '/api/forums/posts', {
      cookie: svLogin.cookie, csrf: svCsrf,
      body: { subject: 'CO2014', term: '261', name: 'A01', forum: 'CO2014_261_A01_FR01', parentCode: 'CO2014_261_A01_FR01_01', title: 'Re', content: 'Cảm ơn' },
    });
    assert.equal(postRes.status, 201);
    assert.equal(postRes.json.data.post.code, 'CO2014_261_A01_FR01_02');
  });

  await withOfficialServer({ allowPlaintextSeedPasswords: false }, async (req) => {
    const s = await req('GET', '/api/auth/session');
    const blocked = await req('POST', '/api/auth/login', {
      cookie: s.cookie, csrf: s.json.data.csrfToken,
      body: { identifier: 'gv.demo', password: '180115' },
    });
    assert.equal(blocked.status, 401);
  });
});

/* ==================== 5. TV2 & TV6 Official Mode UI Render Tests ==================== */
async function renderLivePage(role, page, user, { search = '', schemaKind = 'official' } = {}) {
  const events = {};
  const calls = [];
  const body = { dataset: { role, page, root: role ? '../' : '' }, innerHTML: '' };
  const subjectGrid = { insertAdjacentHTML: () => { subjectGrid.called = true; } };
  const fakeSubjectForm = { dataset: { edit: '' }, querySelector: () => null };
  const document = {
    body,
    querySelector: (sel) => {
      if (sel === '#form-subject' && page === 'subject-create') return fakeSubjectForm;
      if (sel === '.form-grid') return subjectGrid;
      return null;
    },
    querySelectorAll: () => [],
    addEventListener: (name, listener) => { (events[name] ||= []).push(listener); },
    createElement: () => ({ id: '', className: '', textContent: '', classList: { add: () => {}, remove: () => {} } }),
  };
  body.appendChild = () => {};

  const clsInfo = { subject: 'CO2014', term: '261', name: 'A01', subjectName: 'Hệ cơ sở dữ liệu', teacherName: 'Vũ Văn Phong', classCount: 30, status: 'Đang học' };
  const sampleMaterials = [{ code: 'CO2014_261_A01_HL01', title: 'Slide Chương 1', contents: ['ch1.pdf'], teacherCode: '180115', teacherName: 'Vũ Văn Phong' }];
  const sampleAnns = [{ code: 'CO2014_261_A01_TB01', title: 'Lịch thi giữa kỳ', contents: ['Phòng B4-205'], teacherCode: '180115', teacherName: 'Vũ Văn Phong' }];
  const sampleAssigns = [{ maBaiTap: 'BT01', tenBaiTap: 'Quiz 1', loaiBaiTap: 'QUIZ', loaiLabel: 'Quiz', trongSo: 20, thoiGianDang: '2026-10-01 08:00', hanNop: '2026-12-01 23:59', thoiLuong: 20, soLanLamToiDa: 2, cachTinhDiem: 'Cao nhất', tepDinhKem: [] }];
  const sampleForums = [{ code: 'CO2014_261_A01_FR01', maForum: 'CO2014_261_A01_FR01', name: 'Diễn đàn chung', teacherCode: '180115', teacherName: 'Vũ Văn Phong', postCount: 2 }];
  const samplePosts = [
    { code: 'FR01_01', forum: 'CO2014_261_A01_FR01', title: 'Hỏi về Trigger', content: 'Thầy cho em hỏi...', time: '2026-10-02 09:00', authorAccount: user.account, authorRole: user.role, authorCode: user.code, authorName: user.name, parentCode: null },
    { code: 'FR01_02', forum: 'CO2014_261_A01_FR01', title: 'Re: Hỏi về Trigger', content: 'Em xem bài 30 nhé', time: '2026-10-02 10:00', authorAccount: 'phong.vuvan12', authorRole: 'Giảng viên', authorCode: '180115', authorName: 'Vũ Văn Phong', parentCode: 'FR01_01' },
  ];

  const window = {
    LMS_API: {
      request: async (path) => {
        calls.push(path);
        if (path === '/auth/session') return { user, csrfToken: 't', schemaKind, demo: schemaKind !== 'official' };
        if (path === '/notifications') return [];
        if (path === '/users') return [user];
        if (path === '/subjects') return [{ code: 'CO2014', name: 'Hệ CSDL', admins: ['00001'], classCount: 1 }];
        if (path === '/departments') return [];
        if (path === '/my-classes') return [clsInfo];
        if (path.startsWith('/course/overview')) return { classInfo: clsInfo, announcements: sampleAnns, materials: sampleMaterials, assignments: sampleAssigns, totalWeight: 20, forums: sampleForums, demoOnly: false };
        if (path.startsWith('/assignments')) return { classInfo: clsInfo, items: sampleAssigns, totalWeight: 20, demoOnly: false };
        if (path.startsWith('/materials')) return { classInfo: clsInfo, materials: sampleMaterials, demoOnly: false };
        if (path.startsWith('/announcements')) return { classInfo: clsInfo, announcements: sampleAnns, demoOnly: false };
        if (path.startsWith('/forums/post')) return { classInfo: clsInfo, forum: sampleForums[0], post: samplePosts[0], replies: [samplePosts[1]] };
        if (path.startsWith('/forums')) return { classInfo: clsInfo, forums: sampleForums, activeForum: sampleForums[0], posts: samplePosts, demoOnly: false };
        throw new Error('Unexpected API request: ' + path);
      },
    },
  };
  const location = { search, origin: 'http://localhost:3086', href: '', replace: () => {} };
  runInNewContext(appSource, { document, window, location, URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, console });
  await events.DOMContentLoaded[0]();
  return { html: body.innerHTML, calls, subjectGridCalled: Boolean(subjectGrid.called) };
}

test('TV2 student & lecturer screens render live API data cleanly and official mode hides demo banner', async () => {
  const student = { account: 'sv.an', ho: 'Nguyễn', ten: 'An', name: 'Nguyễn An', role: 'Sinh viên', roleKey: 'student', code: '240305', phones: [], status: 'Active', email: 'sv@hcmut.edu.vn' };
  const lecturer = { account: 'gv.phong', ho: 'Vũ', ten: 'Phong', name: 'Vũ Phong', role: 'Giảng viên', roleKey: 'lecturer', code: '180115', phones: [], status: 'Active', email: 'gv@hcmut.edu.vn' };
  const admin = { account: 'admin.phuong', ho: 'Bùi', ten: 'Phương', name: 'Bùi Phương', role: 'Quản trị viên', roleKey: 'admin', code: '00001', phones: [], status: 'Active', email: 'admin@hcmut.edu.vn' };

  for (const [role, page, user, search, expected] of [
    ['student', 'course', student, '?c=CO2014_261_A01', /Slide Chương 1[\s\S]*Lịch thi giữa kỳ[\s\S]*Diễn đàn chung/],
    ['student', 'quizzes', student, '?c=CO2014_261_A01', /form-student-quizzes-filter[\s\S]*sp_TimKiemBaiTapTheoLop/],
    ['student', 'materials', student, '?c=CO2014_261_A01', /CO2014_261_A01_HL01[\s\S]*ch1\.pdf/],
    ['student', 'announcements', student, '?c=CO2014_261_A01', /Lịch thi giữa kỳ[\s\S]*Phòng B4-205/],
    ['student', 'forum', student, '?c=CO2014_261_A01', /trg_bai_viet_tac_gia_hop_le[\s\S]*Hỏi về Trigger/],
    ['student', 'forum-post', student, '?c=CO2014_261_A01&f=CO2014_261_A01_FR01&p=FR01_01', /Re: Hỏi về Trigger[\s\S]*form-reply/],
    ['student', 'forum-post-edit', student, '?c=CO2014_261_A01&f=CO2014_261_A01_FR01&p=FR01_01', /form-edit-post[\s\S]*Hỏi về Trigger/],
    ['lecturer', 'course', lecturer, '?c=CO2014_261_A01', /Học liệu \/ thông báo[\s\S]*Slide Chương 1/],
    ['lecturer', 'materials', lecturer, '?c=CO2014_261_A01', /data-delete-material[\s\S]*data-delete-announcement/],
    ['lecturer', 'material-form', lecturer, '?c=CO2014_261_A01&mode=edit&type=material&id=CO2014_261_A01_HL01', /form-material[\s\S]*Slide Chương 1/],
    ['lecturer', 'forum', lecturer, '?c=CO2014_261_A01', /form-new-forum[\s\S]*data-delete-post/],
    ['lecturer', 'forum-post', lecturer, '?c=CO2014_261_A01&f=CO2014_261_A01_FR01&p=FR01_01', /Xóa chủ đề \(đệ quy\)/],
    ['lecturer', 'forum-post-edit', lecturer, '?c=CO2014_261_A01&f=CO2014_261_A01_FR01&p=FR01_01', /form-edit-post/],
  ]) {
    const res = await renderLivePage(role, page, user, { search, schemaKind: 'official' });
    assert.match(res.html, expected, `${role}/${page} missing expected content`);
    assert.doesNotMatch(res.html, /Chưa tải được dữ liệu|Chức năng chưa tích hợp|MYSQL THỬ NGHIỆM|undefined|NaN/, `${role}/${page} had unexpected text`);
  }

  const subjFormRes = await renderLivePage('admin', 'subject-create', admin, { schemaKind: 'official' });
  assert.equal(subjFormRes.subjectGridCalled, false);
});

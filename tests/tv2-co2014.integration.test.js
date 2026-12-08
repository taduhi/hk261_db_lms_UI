'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');

const { createMaterialDAL } = require('../server/dal/material.dal');
const { createAnnouncementDAL } = require('../server/dal/announcement.dal');
const { createForumDAL } = require('../server/dal/forum.dal');
const { createAssignmentDAL } = require('../server/dal/assignment.dal');
const { CO2014_TABLES } = require('../server/schema-contract');

const testDb = process.env.TV6_CO2014_TEST_DB;
const skipReason = testDb ? false : 'Set TV6_CO2014_TEST_DB to run real MySQL integration tests for TV2 & TV6.';

function makePool() {
  return mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: testDb,
    dateStrings: true,
    decimalNumbers: true,
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1',
    connectionLimit: 5,
  });
}

test('TV2 & TV6 MySQL integration: SP search, Material/Announcement CRUD, Forum 5*_Goc + recursive delete + Triggers', { skip: skipReason }, async () => {
  const pool = makePool();
  const config = { kind: 'co2014', database: testDb, demoAck: 'I_UNDERSTAND' };
  const materialDAL = createMaterialDAL(pool, config);
  const announcementDAL = createAnnouncementDAL(pool, config);
  const forumDAL = createForumDAL(pool, config);
  const assignmentDAL = createAssignmentDAL(pool, config);

  try {
    // Pick an active class with lecturer & student
    const [[cls]] = await pool.query(
      `SELECT l.MaMon, l.HocKy, l.TenLop, l.MaGiangVien,
              (SELECT t.MSSV FROM ${CO2014_TABLES.enrollments} t
               WHERE t.MaMon=l.MaMon AND t.HocKy=l.HocKy AND t.TenLop=l.TenLop LIMIT 1) AS MSSV
       FROM ${CO2014_TABLES.classes} l
       WHERE l.TrangThai='Đang học'
         AND EXISTS (SELECT 1 FROM ${CO2014_TABLES.enrollments} t WHERE t.MaMon=l.MaMon AND t.HocKy=l.HocKy AND t.TenLop=l.TenLop)
       LIMIT 1`
    );
    assert.ok(cls, 'Expected at least one active class with an enrolled student');
    const classKey = { maMon: cls.MaMon, hocKy: cls.HocKy, tenLop: cls.TenLop };

    // 1) SP sp_TimKiemBaiTapTheoLop via AssignmentDAL
    const searchAll = await assignmentDAL.listByClass(classKey, { type: 'ALL', sort: 'TRONG_SO' });
    assert.equal(searchAll.demoOnly, false);
    assert.ok(Array.isArray(searchAll.items));

    // 2) MaterialDAL full CRUD
    const matCreated = await materialDAL.create(classKey, { title: 'TV2 Test Slide', contents: ['test_slide_1.pdf', 'test_slide_2.pdf'] }, cls.MaGiangVien);
    const matCode = matCreated.material.maHocLieu;
    assert.equal(matCreated.material.contents.length, 2);
    const matUpd = await materialDAL.update({ ...classKey, maHocLieu: matCode }, { title: 'TV2 Slide Updated', contents: ['test_slide_v2.pdf'] });
    assert.equal(matUpd.material.title, 'TV2 Slide Updated');
    await materialDAL.delete({ ...classKey, maHocLieu: matCode });
    assert.equal(await materialDAL.getDetail({ ...classKey, maHocLieu: matCode }), null);

    // 3) AnnouncementDAL full CRUD
    const annCreated = await announcementDAL.create(classKey, { title: 'TV2 Test TB', contents: ['Thông báo kiểm thử'] }, cls.MaGiangVien);
    const annCode = annCreated.announcement.maThongBao;
    await announcementDAL.update({ ...classKey, maThongBao: annCode }, { title: 'TV2 TB Updated', contents: ['Đã cập nhật'] });
    await announcementDAL.delete({ ...classKey, maThongBao: annCode });
    assert.equal(await announcementDAL.getDetail({ ...classKey, maThongBao: annCode }), null);

    // 4) ForumDAL: create forum -> root post -> nested replies (3 levels) -> recursive deletePost
    const frCreated = await forumDAL.createForum(classKey, { tenForum: 'TV2 Test Forum' }, cls.MaGiangVien);
    const maForum = frCreated.forum.maForum;
    const forumKey = { ...classKey, maForum };

    const p1 = await forumDAL.createPost(forumKey, { title: 'Chủ đề gốc TV2', content: 'Nội dung gốc' }, { roleKey: 'lecturer', code: cls.MaGiangVien });
    const p2 = await forumDAL.createPost(forumKey, { title: 'Phản hồi cấp 1', content: 'SV trả lời', parentCode: p1.post.maBaiViet }, { roleKey: 'student', code: cls.MSSV });
    const p3 = await forumDAL.createPost(forumKey, { title: 'Phản hồi cấp 2', content: 'GV trả lời lại', parentCode: p2.post.maBaiViet }, { roleKey: 'lecturer', code: cls.MaGiangVien });

    const detail = await forumDAL.getPostDetail({ ...forumKey, maBaiViet: p1.post.maBaiViet });
    assert.equal(detail.replies.length, 2);

    // Trigger trg_bai_viet_tac_gia_hop_le MUST block an outsider student
    const [[outsider]] = await pool.query(
      `SELECT s.MSSV FROM ${CO2014_TABLES.students} s
       WHERE NOT EXISTS (
         SELECT 1 FROM ${CO2014_TABLES.enrollments} t
         WHERE t.MSSV=s.MSSV AND t.MaMon=? AND t.HocKy=? AND t.TenLop=?
       ) LIMIT 1`,
      [cls.MaMon, cls.HocKy, cls.TenLop]
    );
    if (outsider) {
      await assert.rejects(
        () => forumDAL.createPost(forumKey, { title: 'Spam', content: 'Outsider' }, { roleKey: 'student', code: outsider.MSSV }),
        /không thuộc lớp của diễn đàn|không tham gia lớp học phần|Trigger|45000/i
      );
    }

    // Recursive delete from root p1 -> deletes p3, p2, p1 cleanly without FK error
    const delRes = await forumDAL.deletePost({ ...forumKey, maBaiViet: p1.post.maBaiViet }, { roleKey: 'lecturer', code: cls.MaGiangVien });
    assert.deepEqual(delRes.deletedCodes, [p3.post.maBaiViet, p2.post.maBaiViet, p1.post.maBaiViet]);

    // Cleanup test forum
    await pool.execute('DELETE FROM FORUM WHERE MaMon_8=? AND HocKy=? AND TenLop=? AND MaForum=?', [cls.MaMon, cls.HocKy, cls.TenLop, maForum]);
  } finally {
    await pool.end();
  }
});

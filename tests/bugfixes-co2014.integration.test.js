'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const mysql = require('mysql2/promise');

const { createUserDAL } = require('../server/dal/user.dal');
const { createAnnouncementDAL } = require('../server/dal/announcement.dal');
const { createForumDAL } = require('../server/dal/forum.dal');
const { createContentOrderStore } = require('../server/content-order');
const { withTransaction } = require('../server/db');

const testDb = process.env.TV6_CO2014_TEST_DB;
const skipReason = testDb ? false : 'Set TV6_CO2014_TEST_DB to run real MySQL integration tests for bugfixes.';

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

test('Real MySQL CO2014 integration: student cascade delete + SiSo trigger, admin sole-subject handoff, lecturer replacement across all 6 tables, lecturer own profile, content order persistence, forum tree', { skip: skipReason }, async () => {
  const pool = makePool();
  const config = { kind: 'co2014', database: testDb, demoAck: 'I_UNDERSTAND' };
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bklms-order-int-'));
  const orderStore = createContentOrderStore(path.join(tmpDir, '.content-order.json'));

  const userDAL = createUserDAL(pool, config, withTransaction);
  const annDAL = createAnnouncementDAL(pool, config, withTransaction, orderStore);
  const forumDAL = createForumDAL(pool, config, withTransaction);

  try {
    // 1. Tạo SV tạm, ghi danh vào 2 lớp CO2013_261_A01 và CO2013_261_A02, tạo bài nộp + bài viết + phản hồi của GV vào bài viết SV -> xóa SV phải thành công và tự động giảm SiSo cả 2 lớp
    const [[beforeA01]] = await pool.query("SELECT SiSo FROM LOP_HOC WHERE MaMon_3='CO2013' AND HocKy='261' AND TenLop='A01'");
    const [[beforeA02]] = await pool.query("SELECT SiSo FROM LOP_HOC WHERE MaMon_3='CO2013' AND HocKy='261' AND TenLop='A02'");

    const stuAcc = `sv.cascade.${process.pid}`;
    const stuCode = '980001';
    await userDAL.createUser({
      roleKey: 'student', account: stuAcc, email: `${stuAcc}@hcmut.edu.vn`,
      ho: 'SV', ten: 'Cascade', password: 'Demo@12345', code: stuCode, status: 'Active', phones: ['0901111222'], managerAdminCode: '00001',
    });
    await pool.execute("INSERT INTO THAM_GIA (MSSV_2, MaMon_2, HocKy, TenLop) VALUES (?, 'CO2013', '261', 'A01')", [stuCode]);
    await pool.execute("INSERT INTO THAM_GIA (MSSV_2, MaMon_2, HocKy, TenLop) VALUES (?, 'CO2013', '261', 'A02')", [stuCode]);
    await pool.execute("INSERT INTO NOP_BAI (MSSV_5, MaMon_15, HocKy, TenLop, MaBaiTap, TrangThaiNop, ThoiGianNop) VALUES (?, 'CO2013', '261', 'A01', 'CO2013_261_A01_BT02', 'Đã nộp', NOW())", [stuCode]);
    await pool.execute("INSERT INTO NOI_DUNG_BAI_NOP (MSSV_6, MaMon_16, HocKy, TenLop, MaBaiTap, NoiDungBaiNop) VALUES (?, 'CO2013', '261', 'A01', 'CO2013_261_A01_BT02', 'cascade_test.pdf')", [stuCode]);

    const [[fr]] = await pool.query("SELECT MaForum, MaGiangVien_5 FROM FORUM WHERE MaMon_8='CO2013' AND HocKy='261' AND TenLop='A01' LIMIT 1");
    const [[rootPost]] = await pool.query(
      "SELECT MaBaiViet FROM BAI_VIET WHERE MaMon_11='CO2013' AND HocKy='261' AND TenLop='A01' AND MaForum=? AND MaBaiViet_Goc IS NULL LIMIT 1",
      [fr.MaForum]
    );
    const stuPost = await forumDAL.createPost(
      { maMon: 'CO2013', hocKy: '261', tenLop: 'A01', maForum: fr.MaForum },
      { title: 'SV hỏi bài', content: 'Test cascade', parentCode: rootPost.MaBaiViet },
      { roleKey: 'student', code: stuCode }
    );
    // GV phản hồi bài của SV -> tạo FK tự tham chiếu trỏ về bài SV
    const lectReplyToStu = await forumDAL.createPost(
      { maMon: 'CO2013', hocKy: '261', tenLop: 'A01', maForum: fr.MaForum },
      { title: 'GV trả lời SV', content: 'OK em', parentCode: stuPost.post.maBaiViet },
      { roleKey: 'lecturer', code: fr.MaGiangVien_5 }
    );
    assert.ok(lectReplyToStu.post.maBaiViet);

    const [[midA01]] = await pool.query("SELECT SiSo FROM LOP_HOC WHERE MaMon_3='CO2013' AND HocKy='261' AND TenLop='A01'");
    assert.equal(Number(midA01.SiSo), Number(beforeA01.SiSo) + 1);

    const delStu = await userDAL.deleteUser(stuAcc, 'phuong.buimilsia');
    assert.equal(delStu.ok, true);
    const [[afterA01]] = await pool.query("SELECT SiSo FROM LOP_HOC WHERE MaMon_3='CO2013' AND HocKy='261' AND TenLop='A01'");
    const [[afterA02]] = await pool.query("SELECT SiSo FROM LOP_HOC WHERE MaMon_3='CO2013' AND HocKy='261' AND TenLop='A02'");
    assert.equal(Number(afterA01.SiSo), Number(beforeA01.SiSo));
    assert.equal(Number(afterA02.SiSo), Number(beforeA02.SiSo));
    assert.equal(await userDAL.getByAccount(stuAcc), null);

    // 2. Xóa QTV duy nhất của 1 môn (tạo QTV tạm quản lý duy nhất môn tạm) -> tự bàn giao môn cho actorAccount, không bị trigger chặn
    const admAcc = `adm.sole.${process.pid}`;
    const admCode = '98002';
    const subCode = `SOLE${String(process.pid).slice(-4)}`;
    await userDAL.createUser({
      roleKey: 'admin', account: admAcc, email: `${admAcc}@hcmut.edu.vn`,
      ho: 'QTV', ten: 'Sole', password: 'Demo@12345', code: admCode, status: 'Active', phones: ['0902222333'], managerAdminCode: '00001',
    });
    await pool.execute('INSERT INTO MON_HOC (MaMon, TenMon) VALUES (?, ?)', [subCode, 'Môn test bàn giao QTV']);
    await pool.execute('INSERT INTO QUAN_LY_MON (MaCanBo_1, MaMon_1) VALUES (?, ?)', [admCode, subCode]);
    const delAdm = await userDAL.deleteUser(admAcc, 'phuong.buimilsia');
    assert.equal(delAdm.ok, true);
    const [[handedOff]] = await pool.query('SELECT MaCanBo_1 FROM QUAN_LY_MON WHERE MaMon_1=?', [subCode]);
    assert.equal(handedOff.MaCanBo_1, '00001');

    // 3. Thay thế Giảng viên đang có lớp + thông báo + học liệu + forum + bài tập + bài viết
    const oldGvAcc = `gv.old.${process.pid}`;
    const newGvAcc = `gv.new.${process.pid}`;
    const oldGvCode = '980011';
    const newGvCode = '980012';
    await userDAL.createUser({
      roleKey: 'lecturer', account: oldGvAcc, email: `${oldGvAcc}@hcmut.edu.vn`,
      ho: 'GV', ten: 'Cũ', password: 'Demo@12345', code: oldGvCode, status: 'Active', phones: ['0903333444'],
    });
    await userDAL.createUser({
      roleKey: 'lecturer', account: newGvAcc, email: `${newGvAcc}@hcmut.edu.vn`,
      ho: 'GV', ten: 'Thay Thế', password: 'Demo@12345', code: newGvCode, status: 'Active', phones: ['0904444555'],
    });

    // Kiểm tra lecturer tự cập nhật profile (Issue 3)
    const ownProf = await userDAL.updateOwnProfile(oldGvAcc, { ho: 'GV Đã Sửa', ten: 'Hồ Sơ', phones: ['0909998887'] });
    assert.equal(ownProf.user.ho, 'GV Đã Sửa');
    assert.deepEqual(ownProf.user.phones, ['+84909998887']);

    // Tạo lớp cho oldGvCode + thông báo + học liệu + forum + bài viết + bài tập
    await pool.execute("INSERT INTO LOP_HOC (MaMon_3, HocKy, TenLop, MaGiangVien_2, TrangThai, SiSo) VALUES (?, '261', 'Z01', ?, 'Đang học', 0)", [subCode, oldGvCode]);
    const annCreated = await annDAL.create(
      { maMon: subCode, hocKy: '261', tenLop: 'Z01' },
      { title: 'TB thứ tự', contents: ['Mục thứ nhất (Z)', 'Mục thứ hai (A)', 'https://lms.example.edu.vn/link'] },
      oldGvCode
    );
    // Kiểm tra thứ tự nội dung Phương án A vẫn giữ đúng dù DB xếp chữ cái (Issue 4B)
    assert.deepEqual(annCreated.announcement.contents, ['Mục thứ nhất (Z)', 'Mục thứ hai (A)', 'https://lms.example.edu.vn/link']);
    const annReordered = await annDAL.update(
      { maMon: subCode, hocKy: '261', tenLop: 'Z01', maThongBao: annCreated.announcement.maThongBao },
      { title: 'TB thứ tự', contents: ['https://lms.example.edu.vn/link', 'Mục thứ hai (A)', 'Mục thứ nhất (Z)'] }
    );
    assert.deepEqual(annReordered.announcement.contents, ['https://lms.example.edu.vn/link', 'Mục thứ hai (A)', 'Mục thứ nhất (Z)']);

    await pool.execute("INSERT INTO HOC_LIEU (MaMon_5, HocKy, TenLop, MaHocLieu, TieuDe, MaGiangVien_4) VALUES (?, '261', 'Z01', 'HL_Z1', 'Slide Z', ?)", [subCode, oldGvCode]);
    const zForum = await forumDAL.createForum({ maMon: subCode, hocKy: '261', tenLop: 'Z01' }, { tenForum: 'Forum Z' }, oldGvCode);
    const zp0 = await forumDAL.createPost({ maMon: subCode, hocKy: '261', tenLop: 'Z01', maForum: zForum.forum.maForum }, { title: 'Gốc Z', content: 'A' }, { roleKey: 'lecturer', code: oldGvCode });
    const zp1 = await forumDAL.createPost({ maMon: subCode, hocKy: '261', tenLop: 'Z01', maForum: zForum.forum.maForum }, { title: 'Nhánh 1', content: 'B', parentCode: zp0.post.maBaiViet }, { roleKey: 'lecturer', code: oldGvCode });
    const zp2 = await forumDAL.createPost({ maMon: subCode, hocKy: '261', tenLop: 'Z01', maForum: zForum.forum.maForum }, { title: 'Nhánh 2', content: 'C', parentCode: zp0.post.maBaiViet }, { roleKey: 'lecturer', code: oldGvCode });
    const zp1Child = await forumDAL.createPost({ maMon: subCode, hocKy: '261', tenLop: 'Z01', maForum: zForum.forum.maForum }, { title: 'Con của Nhánh 1', content: 'D', parentCode: zp1.post.maBaiViet }, { roleKey: 'lecturer', code: oldGvCode });

    // Kiểm tra Forum DFS tree order trên MySQL thật (Issue 5): zp1Child đăng sau zp2 nhưng phải đứng trước zp2!
    const zDetail = await forumDAL.getPostDetail({ maMon: subCode, hocKy: '261', tenLop: 'Z01', maForum: zForum.forum.maForum, maBaiViet: zp0.post.maBaiViet });
    assert.deepEqual(
      zDetail.replies.map((r) => [r.code, r.depth]),
      [[zp1.post.maBaiViet, 1], [zp1Child.post.maBaiViet, 2], [zp2.post.maBaiViet, 1]]
    );

    await pool.execute(
      "INSERT INTO BAI_TAP (MaMon_9, HocKy, TenLop, MaBaiTap, TenBaiTap, MoTa, ThoiGianDang, HanNop, TrongSo, MaGiangVien_6) VALUES (?, '261', 'Z01', 'BT_Z1', 'BT Z', 'Mo ta', '2026-10-01 08:00:00', '2026-12-30 23:59:00', 50, ?)",
      [subCode, oldGvCode]
    );

    // Xóa GV cũ không có người thay thế -> 422 REPLACEMENT_REQUIRED
    await assert.rejects(
      () => userDAL.deleteUser(oldGvAcc, 'phuong.buimilsia'),
      (e) => e.status === 422 && e.code === 'REPLACEMENT_REQUIRED'
    );

    // Xóa GV cũ VỚI GV thay thế newGvCode -> chuyển toàn bộ 6 bảng sang newGvCode và xóa sạch oldGvAcc
    const delGv = await userDAL.deleteUser(oldGvAcc, 'phuong.buimilsia', { replacementLecturerCode: newGvCode });
    assert.equal(delGv.ok, true);
    assert.equal(delGv.replacedBy, newGvCode);
    assert.equal(await userDAL.getByAccount(oldGvAcc), null);

    const [[clsRow]] = await pool.query("SELECT MaGiangVien_2 FROM LOP_HOC WHERE MaMon_3=? AND HocKy='261' AND TenLop='Z01'", [subCode]);
    const [[tbRow]] = await pool.query("SELECT MaGiangVien_3 FROM THONG_BAO WHERE MaMon_4=? AND HocKy='261' AND TenLop='Z01' LIMIT 1", [subCode]);
    const [[hlRow]] = await pool.query("SELECT MaGiangVien_4 FROM HOC_LIEU WHERE MaMon_5=? AND HocKy='261' AND TenLop='Z01' LIMIT 1", [subCode]);
    const [[frRow]] = await pool.query("SELECT MaGiangVien_5 FROM FORUM WHERE MaMon_8=? AND HocKy='261' AND TenLop='Z01' LIMIT 1", [subCode]);
    const [[btRow]] = await pool.query("SELECT MaGiangVien_6 FROM BAI_TAP WHERE MaMon_9=? AND HocKy='261' AND TenLop='Z01' LIMIT 1", [subCode]);
    const [[bvCnt]] = await pool.query("SELECT COUNT(*) AS n FROM BAI_VIET WHERE MaMon_11=? AND HocKy='261' AND TenLop='Z01' AND MaGiangVien_7=?", [subCode, newGvCode]);
    assert.equal(clsRow.MaGiangVien_2, newGvCode);
    assert.equal(tbRow.MaGiangVien_3, newGvCode);
    assert.equal(hlRow.MaGiangVien_4, newGvCode);
    assert.equal(frRow.MaGiangVien_5, newGvCode);
    assert.equal(btRow.MaGiangVien_6, newGvCode);
    assert.equal(Number(bvCnt.n), 4);

    // 4. Kiểm chứng ràng buộc 2 phân tầng QTV trực tiếp trên MySQL thật (data + 3 trigger + UserDAL)
    const [qtvRows] = await pool.query('SELECT MaCanBo, MaCanBo_QuanLy FROM QUAN_TRI_VIEN ORDER BY MaCanBo');
    const rootAdmins = qtvRows.filter((r) => r.MaCanBo_QuanLy === null);
    assert.equal(rootAdmins.length, 1);
    assert.equal(rootAdmins[0].MaCanBo, '00001');
    for (const r of qtvRows) {
      if (r.MaCanBo !== '00001') {
        assert.equal(r.MaCanBo_QuanLy, '00001', `Expected peer admin ${r.MaCanBo} to report directly to 00001`);
      }
    }

    // Trigger trg_quan_ly_qtv_two_tier_bu: chặn tạo tầng 3 và chặn tạo gốc thứ 2
    await assert.rejects(
      pool.execute("UPDATE QUAN_TRI_VIEN SET MaCanBo_QuanLy='00002' WHERE MaCanBo='00005'"),
      (e) => e?.errno === 1644 && e?.sqlState === '45000'
    );
    await assert.rejects(
      pool.execute("UPDATE QUAN_TRI_VIEN SET MaCanBo_QuanLy=NULL WHERE MaCanBo='00005'"),
      (e) => e?.errno === 1644 && e?.sqlState === '45000'
    );
    // Trigger trg_quan_ly_qtv_protect_root_bd: chặn xóa QTV cấp cao nhất 00001
    await assert.rejects(
      pool.execute("DELETE FROM QUAN_TRI_VIEN WHERE MaCanBo='00001'"),
      (e) => e?.errno === 1644 && e?.sqlState === '45000'
    );
    // Trigger trg_quan_ly_qtv_two_tier_bi: chặn INSERT gốc thứ 2 hoặc INSERT tầng thứ 3
    const tmpAcc1 = `qtv.trig1.${process.pid}`;
    await pool.execute(
      "INSERT INTO NGUOI_DUNG (TenTaiKhoan, Email, Ho, Ten, MatKhau, TrangThai) VALUES (?, ?, 'T', '1', 'Demo@12345', 'Active')",
      [tmpAcc1, `${tmpAcc1}@hcmut.edu.vn`]
    );
    try {
      await assert.rejects(
        pool.execute("INSERT INTO QUAN_TRI_VIEN (MaCanBo, TenTaiKhoan_1, MaCanBo_QuanLy) VALUES ('98088', ?, NULL)", [tmpAcc1]),
        (e) => e?.errno === 1644 && e?.sqlState === '45000'
      );
      await assert.rejects(
        pool.execute("INSERT INTO QUAN_TRI_VIEN (MaCanBo, TenTaiKhoan_1, MaCanBo_QuanLy) VALUES ('98088', ?, '00002')", [tmpAcc1]),
        (e) => e?.errno === 1644 && e?.sqlState === '45000'
      );
    } finally {
      await pool.execute('DELETE FROM NGUOI_DUNG WHERE TenTaiKhoan=?', [tmpAcc1]);
    }

    // Backend UserDAL: QTV đồng cấp (00002) bị chặn quản lý 00001 và 00003, nhưng quản lý được SV
    await assert.rejects(
      () => userDAL.updateUser('phuong.buimilsia', { ho: 'Hack', ten: 'Root' }, 'quoc.nguyencaoanhquocad'),
      (e) => e.status === 403
    );
    await assert.rejects(
      () => userDAL.updateUser('minh.phamhoangminh673', { ho: 'Hack', ten: 'Peer' }, 'quoc.nguyencaoanhquocad'),
      (e) => e.status === 403
    );
    await assert.rejects(
      () => userDAL.deleteUser('minh.phamhoangminh673', 'quoc.nguyencaoanhquocad'),
      (e) => e.status === 403
    );
    await assert.rejects(
      () => userDAL.createUser({
        roleKey: 'admin', account: `peer.denied.${process.pid}`, email: `pd.${process.pid}@hcmut.edu.vn`,
        ho: 'P', ten: 'D', password: 'Demo@12345', code: '98077', status: 'Active', phones: ['0901234567'], managerAdminCode: '00001',
      }, 'quoc.nguyencaoanhquocad'),
      (e) => e.status === 403
    );
    // QTV cấp cao nhất (00001) tạo QTV đồng cấp -> thành công và xóa sạch được
    const peerCreatedAcc = `peer.ok.${process.pid}`;
    await userDAL.createUser({
      roleKey: 'admin', account: peerCreatedAcc, email: `${peerCreatedAcc}@hcmut.edu.vn`,
      ho: 'QTV', ten: 'Mới', password: 'Demo@12345', code: '98079', status: 'Active', phones: ['0901234567'], managerAdminCode: '00001',
    }, 'phuong.buimilsia');
    const peerCreated = await userDAL.getByAccount(peerCreatedAcc);
    assert.equal(peerCreated.managerAdminCode, '00001');
    await userDAL.deleteUser(peerCreatedAcc, 'phuong.buimilsia');
    assert.equal(await userDAL.getByAccount(peerCreatedAcc), null);
  } finally {
    await pool.end();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

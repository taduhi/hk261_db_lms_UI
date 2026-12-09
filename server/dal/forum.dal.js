'use strict';

const { isCo2014Kind, isConfiguredSchema } = require('../schema-contract');
const { AppError, schemaNotConfigured } = require('../errors');
const { withTransaction } = require('../db');

function nextSequenceCode(prefix, existingCodes) {
  let maxNum = 0;
  for (const code of existingCodes) {
    const m = String(code || '').match(/(\d+)$/);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `${prefix}${String(maxNum + 1).padStart(2, '0')}`.slice(0, 50);
}

/**
 * Sắp xếp thứ tự xóa đệ quy từ bài phản hồi con sâu nhất ngược lên bài gốc
 * để đảm bảo không vi phạm khóa ngoại tự tham chiếu trên BAI_VIET.
 */
function collectPostDeleteOrder(rootCode, allRows) {
  const childrenMap = new Map();
  for (const r of allRows) {
    const parent = r.MaBaiViet_Goc || null;
    if (parent) {
      if (!childrenMap.has(parent)) childrenMap.set(parent, []);
      childrenMap.get(parent).push(r.MaBaiViet);
    }
  }
  const order = [];
  const visited = new Set();
  function dfsPostOrder(node) {
    if (visited.has(node)) return;
    visited.add(node);
    const kids = childrenMap.get(node) || [];
    for (const child of kids) {
      dfsPostOrder(child);
    }
    order.push(node);
  }
  dfsPostOrder(rootCode);
  return order;
}

/**
 * Sắp xếp toàn bộ bài phản hồi (nhiều cấp) theo cây cha-con (DFS pre-order),
 * các bài cùng cấp giữ thứ tự thời gian tăng dần để không bị nhánh khác chen ngang.
 */
function orderRepliesAsTree(rootCode, allPosts) {
  const childrenMap = new Map();
  for (const p of allPosts) {
    const parent = p.parentCode || p.parent || null;
    if (!parent) continue;
    if (!childrenMap.has(parent)) childrenMap.set(parent, []);
    childrenMap.get(parent).push(p);
  }
  const comparePosts = (a, b) =>
    String(a.thoiGianDang || a.time || '').localeCompare(String(b.thoiGianDang || b.time || ''))
    || String(a.maBaiViet || a.code || '').localeCompare(String(b.maBaiViet || b.code || ''));
  for (const kids of childrenMap.values()) {
    kids.sort(comparePosts);
  }
  const ordered = [];
  const visited = new Set([rootCode]);
  function dfs(parentId, depth) {
    const kids = childrenMap.get(parentId) || [];
    for (const child of kids) {
      const id = child.maBaiViet || child.code;
      if (visited.has(id)) continue;
      visited.add(id);
      ordered.push({ ...child, depth });
      dfs(id, depth + 1);
    }
  }
  dfs(rootCode, 1);
  return ordered;
}

/**
 * ForumDAL (TV2 - Nhân):
 * - Quản lý FORUM và BAI_VIET
 * - Khi phản hồi: ghi đủ 5 cột khóa cha *_Goc (MaMon_Goc, HocKy_Goc, TenLop_Goc, MaForum_Goc, MaBaiViet_Goc)
 * - Khi xóa (deletePost): xóa đệ quy từ phản hồi con sâu nhất ngược lên bài gốc
 * - Khi đăng bài: Trigger trg_bai_viet_tac_gia_hop_le kiểm tra quyền tác giả trong lớp
 */
function createForumDAL(pool, config = {}, transaction = withTransaction) {
  const officialCopy = isCo2014Kind(config);

  const assertConfigured = () => {
    if (!isConfiguredSchema(config)) throw schemaNotConfigured();
  };

  const assertCo2014 = () => {
    assertConfigured();
    if (!officialCopy) {
      throw new AppError(503, 'CO2014_SCHEMA_REQUIRED', 'Chức năng Diễn đàn (TV2) cần chạy với schema CO2014 / group_project.');
    }
  };

  function mapPost(r) {
    const isLect = r.MaGiangVien_7 != null;
    const authorName = isLect ? r.HoTenGV : r.HoTenSV;
    return {
      code: r.MaBaiViet,
      maBaiViet: r.MaBaiViet,
      forum: r.MaForum,
      maForum: r.MaForum,
      title: r.TieuDeBaiViet,
      tieuDe: r.TieuDeBaiViet,
      content: r.NoiDung,
      noiDung: r.NoiDung,
      time: r.ThoiGianDang,
      thoiGianDang: r.ThoiGianDang,
      authorRole: isLect ? 'Giảng viên' : 'Sinh viên',
      authorCode: isLect ? r.MaGiangVien_7 : r.MSSV_3,
      authorAccount: isLect ? r.TaiKhoanGV : r.TaiKhoanSV,
      authorName: authorName || (isLect ? r.MaGiangVien_7 : r.MSSV_3),
      parent: r.MaBaiViet_Goc || null,
      parentCode: r.MaBaiViet_Goc || null,
    };
  }

  async function listForumsByClass({ maMon, hocKy, tenLop }) {
    assertConfigured();
    if (!officialCopy) return [];
    const [rows] = await pool.query(
      `SELECT f.MaForum, f.TenForum, f.MaGiangVien_5 AS MaGiangVien,
              CONCAT_WS(' ', u.Ho, u.Ten) AS HoTenGiangVien,
              (SELECT COUNT(*) FROM BAI_VIET bv
               WHERE bv.MaMon_11 = f.MaMon_8 AND bv.HocKy = f.HocKy
                 AND bv.TenLop = f.TenLop AND bv.MaForum = f.MaForum) AS SoBaiViet
       FROM FORUM f
       LEFT JOIN GIANG_VIEN g ON g.MaGiangVien = f.MaGiangVien_5
       LEFT JOIN NGUOI_DUNG u ON u.TenTaiKhoan = g.TenTaiKhoan_2
       WHERE f.MaMon_8 = ? AND f.HocKy = ? AND f.TenLop = ?
       ORDER BY f.MaForum ASC`,
      [maMon, hocKy, tenLop]
    );
    return rows.map((r) => ({
      code: r.MaForum,
      maForum: r.MaForum,
      name: r.TenForum,
      tenForum: r.TenForum,
      teacherCode: r.MaGiangVien,
      teacherName: r.HoTenGiangVien || '',
      postCount: Number(r.SoBaiViet || 0),
    }));
  }

  async function createForum({ maMon, hocKy, tenLop }, input = {}, maGiangVien) {
    assertCo2014();
    const tenForum = typeof (input.tenForum ?? input.name) === 'string' ? String(input.tenForum ?? input.name).trim() : '';
    if (!tenForum || tenForum.length > 255) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Tên diễn đàn không được để trống (tối đa 255 ký tự).');
    }
    let maForum = '';

    await transaction(async (conn) => {
      const [existing] = await conn.query(
        'SELECT MaForum FROM FORUM WHERE MaMon_8=? AND HocKy=? AND TenLop=? FOR UPDATE',
        [maMon, hocKy, tenLop]
      );
      maForum = nextSequenceCode(`${maMon}_${hocKy}_${tenLop}_FR`, existing.map((x) => x.MaForum));

      await conn.execute(
        `INSERT INTO FORUM (MaMon_8, HocKy, TenLop, MaForum, TenForum, MaGiangVien_5)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [maMon, hocKy, tenLop, maForum, tenForum, maGiangVien]
      );
    }, pool);

    const forums = await listForumsByClass({ maMon, hocKy, tenLop });
    return { ok: true, forum: forums.find((x) => x.maForum === maForum) || null };
  }

  async function listPostsByForum({ maMon, hocKy, tenLop, maForum }) {
    assertConfigured();
    if (!officialCopy) return [];
    const [rows] = await pool.query(
      `SELECT bv.MaForum, bv.MaBaiViet, bv.TieuDeBaiViet, bv.NoiDung, bv.ThoiGianDang,
              bv.MaGiangVien_7, bv.MSSV_3, bv.MaBaiViet_Goc,
              g.TenTaiKhoan_2 AS TaiKhoanGV, CONCAT_WS(' ', ug.Ho, ug.Ten) AS HoTenGV,
              s.TenTaiKhoan_3 AS TaiKhoanSV, CONCAT_WS(' ', us.Ho, us.Ten) AS HoTenSV
       FROM BAI_VIET bv
       LEFT JOIN GIANG_VIEN g ON g.MaGiangVien = bv.MaGiangVien_7
       LEFT JOIN NGUOI_DUNG ug ON ug.TenTaiKhoan = g.TenTaiKhoan_2
       LEFT JOIN SINH_VIEN s ON s.MSSV = bv.MSSV_3
       LEFT JOIN NGUOI_DUNG us ON us.TenTaiKhoan = s.TenTaiKhoan_3
       WHERE bv.MaMon_11 = ? AND bv.HocKy = ? AND bv.TenLop = ? AND bv.MaForum = ?
       ORDER BY bv.ThoiGianDang ASC, bv.MaBaiViet ASC`,
      [maMon, hocKy, tenLop, maForum]
    );
    return rows.map(mapPost);
  }

  async function getPostDetail({ maMon, hocKy, tenLop, maForum, maBaiViet }) {
    assertConfigured();
    if (!officialCopy) return null;
    const allPosts = await listPostsByForum({ maMon, hocKy, tenLop, maForum });
    const post = allPosts.find((p) => p.maBaiViet === maBaiViet);
    if (!post) return null;

    // Thu thập và sắp xếp toàn bộ phản hồi con (kể cả nhiều cấp) theo cây cha-con (DFS pre-order)
    const replies = orderRepliesAsTree(post.maBaiViet, allPosts);
    return { post, replies };
  }

  async function createPost({ maMon, hocKy, tenLop, maForum }, input = {}, actor) {
    assertCo2014();
    const tieuDe = typeof (input.tieuDe ?? input.title) === 'string' ? String(input.tieuDe ?? input.title).trim() : '';
    const noiDung = typeof (input.noiDung ?? input.content) === 'string' ? String(input.noiDung ?? input.content).trim() : '';
    const parentCode = String(input.parentCode ?? input.parent ?? '').trim() || null;

    if (!tieuDe || tieuDe.length > 255) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Tiêu đề bài viết không được để trống (tối đa 255 ký tự).');
    }
    if (!noiDung) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Nội dung bài viết không được để trống.');
    }

    const maGv = actor.roleKey === 'lecturer' ? actor.code : null;
    const mssv = actor.roleKey === 'student' ? actor.code : null;
    if (!maGv && !mssv) {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ giảng viên hoặc sinh viên trong lớp mới được đăng bài viết.');
    }

    let maBaiViet = '';
    await transaction(async (conn) => {
      const [forumRows] = await conn.query(
        'SELECT MaForum FROM FORUM WHERE MaMon_8=? AND HocKy=? AND TenLop=? AND MaForum=? LIMIT 1',
        [maMon, hocKy, tenLop, maForum]
      );
      if (!forumRows.length) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy diễn đàn.');

      if (parentCode) {
        const [pRows] = await conn.query(
          'SELECT MaBaiViet FROM BAI_VIET WHERE MaMon_11=? AND HocKy=? AND TenLop=? AND MaForum=? AND MaBaiViet=? LIMIT 1',
          [maMon, hocKy, tenLop, maForum, parentCode]
        );
        if (!pRows.length) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy bài viết gốc để phản hồi.');
      }

      const [existing] = await conn.query(
        'SELECT MaBaiViet FROM BAI_VIET WHERE MaMon_11=? AND HocKy=? AND TenLop=? AND MaForum=? FOR UPDATE',
        [maMon, hocKy, tenLop, maForum]
      );
      maBaiViet = nextSequenceCode(`${maForum}_`, existing.map((x) => x.MaBaiViet));

      // Ghi đủ 5 cột khóa cha *_Goc khi là bài phản hồi (theo đúng ràng buộc chk_bai_viet_phan_hoi & FK)
      await conn.execute(
        `INSERT INTO BAI_VIET (
            MaMon_11, HocKy, TenLop, MaForum, MaBaiViet,
            TieuDeBaiViet, NoiDung, ThoiGianDang,
            MaGiangVien_7, MSSV_3,
            MaMon_Goc, HocKy_Goc, TenLop_Goc, MaForum_Goc, MaBaiViet_Goc
         ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, ?)`,
        [
          maMon, hocKy, tenLop, maForum, maBaiViet,
          tieuDe, noiDung,
          maGv, mssv,
          parentCode ? maMon : null,
          parentCode ? hocKy : null,
          parentCode ? tenLop : null,
          parentCode ? maForum : null,
          parentCode,
        ]
      );
    }, pool);

    const detail = await getPostDetail({ maMon, hocKy, tenLop, maForum, maBaiViet });
    return { ok: true, post: detail?.post || null };
  }

  async function updatePost({ maMon, hocKy, tenLop, maForum, maBaiViet }, input = {}, actor) {
    assertCo2014();
    const tieuDe = typeof (input.tieuDe ?? input.title) === 'string' ? String(input.tieuDe ?? input.title).trim() : '';
    const noiDung = typeof (input.noiDung ?? input.content) === 'string' ? String(input.noiDung ?? input.content).trim() : '';
    if (!tieuDe || tieuDe.length > 255) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Tiêu đề bài viết không được để trống (tối đa 255 ký tự).');
    }
    if (!noiDung) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Nội dung bài viết không được để trống.');
    }

    await transaction(async (conn) => {
      const [rows] = await conn.query(
        `SELECT MaGiangVien_7, MSSV_3
         FROM BAI_VIET
         WHERE MaMon_11=? AND HocKy=? AND TenLop=? AND MaForum=? AND MaBaiViet=?
         FOR UPDATE`,
        [maMon, hocKy, tenLop, maForum, maBaiViet]
      );
      if (!rows.length) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy bài viết.');

      const isOwner = (actor.roleKey === 'lecturer' && rows[0].MaGiangVien_7 === actor.code)
        || (actor.roleKey === 'student' && rows[0].MSSV_3 === actor.code);
      if (!isOwner) {
        throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ có thể chỉnh sửa bài viết của chính mình.');
      }

      await conn.execute(
        `UPDATE BAI_VIET
         SET TieuDeBaiViet=?, NoiDung=?
         WHERE MaMon_11=? AND HocKy=? AND TenLop=? AND MaForum=? AND MaBaiViet=?`,
        [tieuDe, noiDung, maMon, hocKy, tenLop, maForum, maBaiViet]
      );
    }, pool);

    const detail = await getPostDetail({ maMon, hocKy, tenLop, maForum, maBaiViet });
    return { ok: true, post: detail?.post || null };
  }

  async function deletePost({ maMon, hocKy, tenLop, maForum, maBaiViet }, actor) {
    assertCo2014();
    let deletedCodes = [];

    await transaction(async (conn) => {
      const [allRows] = await conn.query(
        `SELECT MaBaiViet, MaBaiViet_Goc, MaGiangVien_7, MSSV_3
         FROM BAI_VIET
         WHERE MaMon_11=? AND HocKy=? AND TenLop=? AND MaForum=?
         FOR UPDATE`,
        [maMon, hocKy, tenLop, maForum]
      );
      const target = allRows.find((r) => r.MaBaiViet === maBaiViet);
      if (!target) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy bài viết.');

      const isOwner = (actor.roleKey === 'lecturer' && target.MaGiangVien_7 === actor.code)
        || (actor.roleKey === 'student' && target.MSSV_3 === actor.code);
      if (actor.roleKey !== 'lecturer' && !isOwner) {
        throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ có thể xóa bài viết của chính mình.');
      }

      // Xóa đệ quy từ phản hồi con sâu nhất ngược lên bài gốc
      deletedCodes = collectPostDeleteOrder(maBaiViet, allRows);
      for (const codeVal of deletedCodes) {
        await conn.execute(
          `DELETE FROM BAI_VIET
           WHERE MaMon_11=? AND HocKy=? AND TenLop=? AND MaForum=? AND MaBaiViet=?`,
          [maMon, hocKy, tenLop, maForum, codeVal]
        );
      }
    }, pool);

    return { ok: true, deletedCodes };
  }

  return {
    listForumsByClass,
    createForum,
    listPostsByForum,
    getPostDetail,
    createPost,
    updatePost,
    deletePost,
  };
}

module.exports = { createForumDAL, collectPostDeleteOrder, orderRepliesAsTree };

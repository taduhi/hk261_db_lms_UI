'use strict';

const fs = require('node:fs');
const path = require('node:path');

/**
 * Lưu thứ tự hiển thị các mục nội dung (NOI_DUNG_THONG_BAO / NOI_DUNG_HOC_LIEU)
 * ở tầng ứng dụng (Phương án A) để không cần sửa schema MySQL 01_schema.sql.
 */
function createContentOrderStore(filePath = null) {
  let cache = {};

  function loadFromDisk() {
    if (!filePath) return;
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          cache = parsed;
        }
      }
    } catch (_) {
      cache = {};
    }
  }

  function persistToDisk() {
    if (!filePath) return;
    try {
      const dir = path.dirname(filePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${filePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), 'utf8');
      fs.renameSync(tmp, filePath);
    } catch (_) {
      try {
        fs.writeFileSync(filePath, JSON.stringify(cache, null, 2), 'utf8');
      } catch (__) {
        // Bỏ qua nếu môi trường chỉ đọc
      }
    }
  }

  loadFromDisk();

  function keyOf(kind, classKey, code) {
    return `${kind}|${classKey.maMon}|${classKey.hocKy}|${classKey.tenLop}|${code}`;
  }

  function saveOrder(kind, classKey, code, items) {
    if (!kind || !classKey || !code || !Array.isArray(items)) return;
    loadFromDisk();
    cache[keyOf(kind, classKey, code)] = items.map((x) => String(x));
    persistToDisk();
  }

  function applyOrder(kind, classKey, code, items) {
    if (!Array.isArray(items) || items.length <= 1) return Array.isArray(items) ? items : [];
    loadFromDisk();
    const saved = cache[keyOf(kind, classKey, code)];
    if (!Array.isArray(saved) || !saved.length) return items;

    const indexMap = new Map();
    saved.forEach((val, idx) => {
      if (!indexMap.has(val)) indexMap.set(val, idx);
    });
    return items
      .map((val, origIdx) => ({
        val,
        rank: indexMap.has(val) ? indexMap.get(val) : saved.length + origIdx,
      }))
      .sort((a, b) => a.rank - b.rank)
      .map((entry) => entry.val);
  }

  function removeOrder(kind, classKey, code) {
    if (!kind || !classKey || !code) return;
    loadFromDisk();
    const k = keyOf(kind, classKey, code);
    if (Object.prototype.hasOwnProperty.call(cache, k)) {
      delete cache[k];
      persistToDisk();
    }
  }

  function removeClassOrders(classKey) {
    if (!classKey) return;
    loadFromDisk();
    const token = `|${classKey.maMon}|${classKey.hocKy}|${classKey.tenLop}|`;
    let changed = false;
    for (const k of Object.keys(cache)) {
      if (k.includes(token)) {
        delete cache[k];
        changed = true;
      }
    }
    if (changed) persistToDisk();
  }

  return { saveOrder, applyOrder, removeOrder, removeClassOrders };
}

module.exports = { createContentOrderStore };

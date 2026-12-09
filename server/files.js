'use strict';

const fs = require('node:fs');
const path = require('node:path');

const MIME_MAP = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.zip': 'application/zip',
  '.rar': 'application/vnd.rar',
  '.7z': 'application/x-7z-compressed',
  '.sql': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.ts': 'text/plain; charset=utf-8',
  '.py': 'text/plain; charset=utf-8',
  '.java': 'text/plain; charset=utf-8',
  '.cpp': 'text/plain; charset=utf-8',
  '.c': 'text/plain; charset=utf-8',
  '.h': 'text/plain; charset=utf-8',
  '.hpp': 'text/plain; charset=utf-8',
  '.drawio': 'application/xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml; charset=utf-8',
};

const VN_ASCII_MAP = [
  [/[àáạảãâầấậẩẫăằắặẳẵ]/g, 'a'],
  [/[ÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴ]/g, 'A'],
  [/[èéẹẻẽêềếệểễ]/g, 'e'],
  [/[ÈÉẸẺẼÊỀẾỆỂỄ]/g, 'E'],
  [/[ìíịỉĩ]/g, 'i'],
  [/[ÌÍỊỈĨ]/g, 'I'],
  [/[òóọỏõôồốộổỗơờớợởỡ]/g, 'o'],
  [/[ÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠ]/g, 'O'],
  [/[ùúụủũưừứựửữ]/g, 'u'],
  [/[ÙÚỤỦŨƯỪỨỰỬỮ]/g, 'U'],
  [/[ỳýỵỷỹ]/g, 'y'],
  [/[ỲÝỴỶỸ]/g, 'Y'],
  [/đ/g, 'd'],
  [/Đ/g, 'D'],
  [/[–—]/g, '-'],
  [/[·•]/g, '-'],
];

function toPdfAscii(str) {
  let out = String(str ?? '');
  for (const [re, rep] of VN_ASCII_MAP) out = out.replace(re, rep);
  return out.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
}

function escapePdfText(str) {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLines(text, maxChars = 78) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let line = '';
  for (const w of words) {
    if (!line) {
      line = w;
    } else if (line.length + 1 + w.length <= maxChars) {
      line += ' ' + w;
    } else {
      lines.push(line);
      line = w.length > maxChars ? w.slice(0, maxChars) : w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Tạo PDF 1.4 hợp lệ (Helvetica Type1) chứa thông tin tài liệu / đề bài từ database.
 */
function buildPdfBuffer({ filename, title, courseLabel, category, details = [] }) {
  const safeName = toPdfAscii(filename || 'document.pdf');
  const safeTitle = toPdfAscii(title || safeName);
  const safeCourse = toPdfAscii(courseLabel || 'BK-LMS');
  const safeCat = toPdfAscii(category || 'Tai lieu hoc tap');

  const bodyLines = [];
  bodyLines.push({ size: 15, bold: true, text: 'BK-LMS - HE THONG QUAN LY HOC TAP' });
  bodyLines.push({ size: 11, bold: false, text: `${safeCat} | Lop: ${safeCourse}` });
  bodyLines.push({ size: 10, bold: false, text: `Tep dinh kem: ${safeName}` });
  bodyLines.push({ size: 10, bold: false, text: '--------------------------------------------------------------------------' });
  for (const l of wrapLines(safeTitle, 64)) {
    bodyLines.push({ size: 13, bold: true, text: l });
  }
  bodyLines.push({ size: 10, bold: false, text: '' });
  for (const d of details) {
    const clean = toPdfAscii(d);
    if (!clean) continue;
    for (const l of wrapLines(clean, 80)) {
      bodyLines.push({ size: 10, bold: false, text: l });
    }
  }
  bodyLines.push({ size: 9, bold: false, text: '' });
  bodyLines.push({ size: 9, bold: false, text: 'Tai lieu duoc tao tu dong tu du lieu lop hoc tren BK-LMS.' });

  const ops = ['BT'];
  let y = 785;
  for (const item of bodyLines.slice(0, 42)) {
    if (y < 60) break;
    const font = item.bold ? '/F2' : '/F1';
    ops.push(`${font} ${item.size} Tf`);
    ops.push(`1 0 0 1 50 ${y} Tm (${escapePdfText(item.text)}) Tj`);
    y -= Math.max(15, item.size + 6);
  }
  ops.push('ET');
  const streamContent = ops.join('\n') + '\n';
  const streamLen = Buffer.byteLength(streamContent, 'latin1');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamLen} >>\nstream\n${streamContent}endstream\nendobj\n`,
  ];

  let out = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += obj;
  }
  const xrefPos = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n`;
  out += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Tạo file ZIP tối giản (STORE method) hợp lệ không cần thư viện ngoài.
 */
function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data), 'utf8');
    const crc = crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0x5421, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5421, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildDocxBuffer({ filename, title, courseLabel, category, details = [] }) {
  const lines = [title || filename, `${category || 'Tài liệu'} · Lớp: ${courseLabel || 'BK-LMS'}`, ...details.filter(Boolean)];
  const paragraphs = lines.map((line) => `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`).join('');
  return buildZipBuffer([
    {
      name: '[Content_Types].xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    },
    {
      name: '_rels/.rels',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    },
    {
      name: 'word/document.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}</w:body></w:document>`,
    },
  ]);
}

function sanitizeBasename(filename) {
  const cleaned = path.basename(String(filename || '').trim()).replace(/[\x00-\x1f\x7f\\/:*?"<>|]/g, '_');
  if (!cleaned || cleaned === '.' || cleaned === '..') return '';
  return cleaned.slice(0, 180);
}

function buildGeneratedFile({ filename, title, courseLabel, category, details = [] }) {
  const safeName = sanitizeBasename(filename) || 'document.pdf';
  const ext = path.extname(safeName).toLowerCase();
  const contentType = MIME_MAP[ext] || 'application/octet-stream';

  if (ext === '.pdf') {
    return { filename: safeName, contentType, buffer: buildPdfBuffer({ filename: safeName, title, courseLabel, category, details }) };
  }
  if (ext === '.docx') {
    return { filename: safeName, contentType, buffer: buildDocxBuffer({ filename: safeName, title, courseLabel, category, details }) };
  }
  if (ext === '.zip') {
    const readme = [
      `BK-LMS — ${category || 'Tài liệu lớp học'}`,
      `Lớp: ${courseLabel || 'BK-LMS'}`,
      `Tên tệp: ${safeName}`,
      title ? `Tiêu đề: ${title}` : '',
      ...details.filter(Boolean),
    ].filter(Boolean).join('\n');
    return { filename: safeName, contentType, buffer: buildZipBuffer([{ name: 'README.txt', data: readme }]) };
  }
  if (ext === '.sql') {
    const sqlText = [
      `-- BK-LMS: ${title || safeName}`,
      `-- Lop: ${courseLabel || 'BK-LMS'}`,
      ...details.filter(Boolean).map((d) => `-- ${d}`),
      '',
    ].join('\n');
    return { filename: safeName, contentType, buffer: Buffer.from(sqlText, 'utf8') };
  }
  if (ext === '.svg') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="220" viewBox="0 0 640 220"><rect width="100%" height="100%" fill="#f5f7fa" stroke="#dee3ea"/><text x="28" y="54" font-family="sans-serif" font-size="18" font-weight="700" fill="#034ea2">BK-LMS — ${escapeXml(category || 'Tài liệu')}</text><text x="28" y="92" font-family="sans-serif" font-size="14" fill="#1f2933">${escapeXml(title || safeName)}</text><text x="28" y="124" font-family="sans-serif" font-size="13" fill="#5d6b7a">Lớp: ${escapeXml(courseLabel || 'BK-LMS')} · Tệp: ${escapeXml(safeName)}</text></svg>`;
    return { filename: safeName, contentType: 'image/svg+xml; charset=utf-8', buffer: Buffer.from(svg, 'utf8') };
  }
  const textBody = [
    `BK-LMS — ${category || 'Tài liệu'}`,
    `Lớp: ${courseLabel || 'BK-LMS'}`,
    `Tệp: ${safeName}`,
    title ? `Tiêu đề: ${title}` : '',
    ...details.filter(Boolean),
  ].filter(Boolean).join('\n');
  const fallbackContentType = contentType.startsWith('image/') || contentType === 'application/octet-stream'
    ? 'text/plain; charset=utf-8'
    : contentType;
  return { filename: safeName, contentType: fallbackContentType, buffer: Buffer.from(textBody, 'utf8') };
}

function resolveUploadedFilePath(uploadsDir, classKey, filename) {
  if (!uploadsDir) return null;
  const safeName = sanitizeBasename(filename);
  if (!safeName) return null;
  const folderName = sanitizeBasename(`${classKey.maMon}_${classKey.hocKy}_${classKey.tenLop}`);
  const rootResolved = path.resolve(uploadsDir);
  const candidates = [
    path.resolve(rootResolved, folderName, safeName),
    path.resolve(rootResolved, safeName),
  ];
  for (const candidate of candidates) {
    if (!candidate.startsWith(`${rootResolved}${path.sep}`)) continue;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return null;
}

module.exports = {
  MIME_MAP,
  sanitizeBasename,
  buildGeneratedFile,
  resolveUploadedFilePath,
};

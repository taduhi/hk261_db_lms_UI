/* LMS_UI - Phiên bản BK-LMS (Moodle 4 Boost), đồng bộ 25 bảng CSDL & 11 module DAL (CO2014). */
(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const STORE_KEY = 'lms_hcmut_state_v2';
  const SESSION_KEY = 'lms_hcmut_session_v2';
  const FLASH_KEY = 'lms_hcmut_flash_v1';
  const VIEW_KEY = 'lms_hcmut_course_view_v1';
  const SORT_KEY = 'lms_hcmut_course_sort_v1';
  const MEM = {};

  function lsGet(k) {
    try { return window.localStorage.getItem(k); } catch (_) { return MEM[k] ?? null; }
  }
  function lsSet(k, v) {
    try { window.localStorage.setItem(k, v); } catch (_) { MEM[k] = v; }
  }
  function lsDel(k) {
    try { window.localStorage.removeItem(k); } catch (_) { delete MEM[k]; }
  }
  function ssGet(k) {
    try { return window.sessionStorage.getItem(k); } catch (_) { return MEM['s_' + k] ?? null; }
  }
  function ssSet(k, v) {
    try { window.sessionStorage.setItem(k, v); } catch (_) { MEM['s_' + k] = v; }
  }
  function ssDel(k) {
    try { window.sessionStorage.removeItem(k); } catch (_) { delete MEM['s_' + k]; }
  }

  function setFlash(msg) { ssSet(FLASH_KEY, msg); }
  function popFlash() {
    const m = ssGet(FLASH_KEY);
    if (m) ssDel(FLASH_KEY);
    return m;
  }

  function nowStr(withSec = false) {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const base = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
    return withSec ? `${base}:${p(d.getSeconds())}` : base;
  }

  function round2(val) {
    return Math.round((Number(val) + 1e-12) * 100) / 100;
  }

  function makeClassCode(subject, term, name) {
    return `${subject}_${term}_${name}`;
  }

  function normalizePhone(raw) {
    let s = String(raw || '').trim().replace(/[\s.-]/g, '');
    if (/^0[0-9]{9}$/.test(s)) s = '+84' + s.slice(1);
    return s;
  }

  function isValidPhone(phone) {
    return /^\+84[0-9]{9}$/.test(phone);
  }

  function shortTitle(s) {
    const clean = String(s || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
    return clean || String(s || '');
  }

  function fmtTime(t) {
    if (!t) return '—';
    return String(t).replace(/:00$/, '').slice(0, 16);
  }

  const isOverdue = (dl) => Boolean(dl) && nowStr(true) > String(dl);
  const isNotOpenYet = (posted) => Boolean(posted) && nowStr(true) < String(posted);

  /* ---------- Biểu tượng & Hình ảnh đại diện (chá dò) ---------- */
  const brandImg = (cls = 'bk-logo-img', alt = 'BK-LMS') =>
    `<img class="${cls}" src="${CTX.root}assets/cha-do.jpg" alt="${esc(alt)}">`;

  const ICONS = {
    bell: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    menu: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>',
    assign: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M12 18v-6"/><path d="m9 15 3-3 3 3"/></svg>',
    quiz: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
    material: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    announce: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>',
    forum: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  };
  const actIcon = (type) => `<span class="bk-act-icon ic-${type}" aria-hidden="true">${ICONS[type] || ''}</span>`;

  /* ---------- 1. Dữ liệu mẫu gốc (khớp 1-1 với CO2014/02_..27_.sql — 25 bảng) ---------- */
  function createSeed() {
    const seed = {
      users: [
        // 6 Quản trị viên (02_, 03_, 13_)
        { account: 'phuong.buimilsia', email: 'phuong.buimilsia@gmail.com', ho: 'Bùi Thị Bích', ten: 'Phương', name: 'Bùi Thị Bích Phương', role: 'Quản trị viên', code: '00001', phones: ['+84392519663', '+84983093683'], status: 'Active', password: '19BichPhuong_Cynthia' },
        { account: 'quoc.nguyencaoanhquocad', email: 'quoc.nguyencaoanhquocad@gmail.com', ho: 'Nguyễn Cao Anh', ten: 'Quốc', name: 'Nguyễn Cao Anh Quốc', role: 'Quản trị viên', code: '00002', phones: ['+84910922576', '+84945345533', '+84390959387'], status: 'Active', password: 'England+44AnhQuoc' },
        { account: 'minh.phamhoangminh673', email: 'minh.phamhoangminh673@gmail.com', ho: 'Phạm Hoàng', ten: 'Minh', name: 'Phạm Hoàng Minh', role: 'Quản trị viên', code: '00003', phones: ['+84775826315', '+84795118115'], status: 'Active', password: 'AD_Minh!2023' },
        { account: 'linh.tranthuy268ad', email: 'linh.tranthuy268ad@gmail.com', ho: 'Trần Thuỳ', ten: 'Linh', name: 'Trần Thuỳ Linh', role: 'Quản trị viên', code: '00004', phones: ['+84707180152'], status: 'Active', password: 'LinhTran#268sis' },
        { account: 'son.lyberg', email: 'son.lyberg@gmail.com', ho: 'Lý', ten: 'Sơn', name: 'Lý Sơn', role: 'Quản trị viên', code: '00005', phones: ['+84320654223', '+84357033845'], status: 'Active', password: 'LySon#1509' },
        { account: 'admin.demo', email: 'admin.demo@example.com', ho: 'Quản trị', ten: 'Demo', name: 'Quản trị Demo', role: 'Quản trị viên', code: '00006', phones: [], status: 'Inactive', password: 'disabled-demo-only' },

        // 5 Giảng viên (02_, 03_, 04_)
        { account: 'lap.maidoclaproi', email: 'lap.maidoclaproi@gmail.com', ho: 'Mai Độc', ten: 'Lập', name: 'Mai Độc Lập', role: 'Giảng viên', code: '180042', phones: ['+84991961254'], status: 'Active', password: 'DocLap-tudo-hanhphuc111' },
        { account: 'phong.vuvan12', email: 'phong.vuvan12@gmail.com', ho: 'Vũ Văn', ten: 'Phong', name: 'Vũ Văn Phong', role: 'Giảng viên', code: '180115', phones: ['+84327928184', '+84396254349'], status: 'Active', password: 'Aquila1719+nightquill' },
        { account: 'hung.lengvietcs', email: 'hung.lengvietcs@gmail.com', ho: 'Lê Nguyễn Viết', ten: 'Hưng', name: 'Lê Nguyễn Viết Hưng', role: 'Giảng viên', code: '200018', phones: ['+84935302852'], status: 'Active', password: 'HungLe_CS91!' },
        { account: 'trang.caothithuy', email: 'trang.caothithuy@gmail.com', ho: 'Cao Thị Thuỳ', ten: 'Trang', name: 'Cao Thị Thuỳ Trang', role: 'Giảng viên', code: '200134', phones: ['+84896954340'], status: 'Active', password: 'CaoTrang_PH+1508' },
        { account: 'duc.tranminhduc87', email: 'duc.tranminhduc87@gmail.com', ho: 'Trần Minh', ten: 'Đức', name: 'Trần Minh Đức', role: 'Giảng viên', code: '220017', phones: ['+84946115957'], status: 'Active', password: 'UD-DuckMink1987' },

        // 8 Sinh viên (02_, 03_, 05_)
        { account: 'hung.dovinhprosper', email: 'hung.dovinhprosper@gmail.com', ho: 'Đỗ Vĩnh', ten: 'Hưng', name: 'Đỗ Vĩnh Hưng', role: 'Sinh viên', code: '230085', phones: ['+84334406154'], status: 'Inactive', password: 'HungVinh*25hcm' },
        { account: 'nguyen.nguyentrungvjp37', email: 'nguyen.nguyentrungvjp37@gmail.com', ho: 'Nguyễn Trung', ten: 'Nguyên', name: 'Nguyễn Trung Nguyên', role: 'Sinh viên', code: '230420', phones: ['+84933081969', '+84999583184', '+84378686831'], status: 'Active', password: 'zhongli05_main' },
        { account: 'son.buiwulong', email: 'son.buiwulong@gmail.com', ho: 'Bùi', ten: 'Sơn', name: 'Bùi Sơn', role: 'Sinh viên', code: '230618', phones: ['+84361050232'], status: 'Active', password: 'HacLong_Son67' },
        { account: 'anh.trannguyentramanh', email: 'anh.trannguyentramanh@gmail.com', ho: 'Trần Nguyễn Trâm', ten: 'Anh', name: 'Trần Nguyễn Trâm Anh', role: 'Sinh viên', code: '240019', phones: ['+84346125898'], status: 'Active', password: '8TramAnhthephiet8' },
        { account: 'dieu.nguyenhuyendieu1009', email: 'dieu.nguyenhuyendieu1009@gmail.com', ho: 'Nguyễn Huyền', ten: 'Diệu', name: 'Nguyễn Huyền Diệu', role: 'Sinh viên', code: '240305', phones: ['+84761041286'], status: 'Active', password: 'm`lady24_bkhcm' },
        { account: 'nguyet.leminhcute', email: 'nguyet.leminhcute@gmail.com', ho: 'Lê Minh', ten: 'Nguyệt', name: 'Lê Minh Nguyệt', role: 'Sinh viên', code: '250511', phones: ['+84930268400'], status: 'Active', password: 'Selena_81minhnguyet' },
        { account: 'thong.huynhduythong2k7', email: 'thong.huynhduythong2k7@gmail.com', ho: 'Huỳnh Duy', ten: 'Thông', name: 'Huỳnh Duy Thông', role: 'Sinh viên', code: '250742', phones: ['+84383852251'], status: 'Inactive', password: 'no01+Satoshi' },
        { account: 'vi.nguyenbk88', email: 'vi.nguyenbk88@gmail.com', ho: 'Nguyễn Khánh', ten: 'Vi', name: 'Nguyễn Khánh Vi', role: 'Sinh viên', code: '250915', phones: ['+84362820153'], status: 'Active', password: 'KhanhVI*k25BK' },
      ],
      quanLyQtv: [
        ['00001', '00002'],
        ['00001', '00003'],
        ['00002', '00004'],
        ['00003', '00005'],
        ['00003', '00006'],
      ],
      quanLyGv: [
        ['00001', '180115'],
        ['00001', '180042'],
        ['00002', '180042'],
        ['00002', '200018'],
        ['00003', '200134'],
        ['00004', '220017'],
        ['00005', '200018'],
      ],
      quanLySv: [
        ['00001', '230420'],
        ['00002', '230618'],
        ['00002', '250915'],
        ['00003', '240019'],
        ['00003', '240305'],
        ['00004', '250511'],
        ['00004', '250742'],
        ['00005', '230085'],
        ['00005', '240019'],
        ['00005', '250742'],
      ],
      subjects: [
        { code: 'CO1005', name: 'Nhập môn Điện toán (Introduction to Computing)', admins: ['00002', '00003'] },
        { code: 'CO2003', name: 'Cấu trúc Dữ liệu và Giải thuật (Data Structures and Algorithms)', admins: ['00002'] },
        { code: 'CO2013', name: 'Hệ Cơ sở Dữ liệu (Database Systems)', admins: ['00001', '00002'] },
        { code: 'CO3005', name: 'Nguyên lý Ngôn ngữ Lập trình (Principles of Programming Languages)', admins: ['00001'] },
        { code: 'GT1003', name: 'Giải tích 1 (Calculus 1)', admins: ['00003', '00004'] },
        { code: 'PH1003', name: 'Vật lý 1 (General Physics 1)', admins: ['00004'] },
      ],
      classes: [
        { code: 'CO2013_251_A01', subject: 'CO2013', term: '251', name: 'A01', teacherCode: '180115', status: 'Đã kết thúc', siSo: 3, studentCodes: ['230085', '230420', '240019'] },
        { code: 'GT1003_251_A01', subject: 'GT1003', term: '251', name: 'A01', teacherCode: '200134', status: 'Đã kết thúc', siSo: 3, studentCodes: ['240305', '250742', '250915'] },
        { code: 'CO2003_252_A01', subject: 'CO2003', term: '252', name: 'A01', teacherCode: '200018', status: 'Đã kết thúc', siSo: 3, studentCodes: ['230085', '230618', '240305'] },
        { code: 'CO3005_253_A01', subject: 'CO3005', term: '253', name: 'A01', teacherCode: '200018', status: 'Đã kết thúc', siSo: 3, studentCodes: ['230420', '230618', '240305'] },
        { code: 'CO1005_261_A01', subject: 'CO1005', term: '261', name: 'A01', teacherCode: '180042', status: 'Đang học', siSo: 3, studentCodes: ['240019', '250511', '250915'] },
        { code: 'CO2013_261_A01', subject: 'CO2013', term: '261', name: 'A01', teacherCode: '180115', status: 'Đang học', siSo: 4, studentCodes: ['230420', '240019', '240305', '250915'] },
        { code: 'CO2013_261_A02', subject: 'CO2013', term: '261', name: 'A02', teacherCode: '180042', status: 'Đang học', siSo: 2, studentCodes: ['230618', '250511'] },
        { code: 'PH1003_261_A01', subject: 'PH1003', term: '261', name: 'A01', teacherCode: '220017', status: 'Đang học', siSo: 2, studentCodes: ['250511', '250915'] },
      ],
      enrollments: [
        { mssv: '230085', classCode: 'CO2013_251_A01', subject: 'CO2013', term: '251', name: 'A01', diemTrungBinh: 8.15 },
        { mssv: '230420', classCode: 'CO2013_251_A01', subject: 'CO2013', term: '251', name: 'A01', diemTrungBinh: 9.25 },
        { mssv: '240019', classCode: 'CO2013_251_A01', subject: 'CO2013', term: '251', name: 'A01', diemTrungBinh: 7.65 },
        { mssv: '240305', classCode: 'GT1003_251_A01', subject: 'GT1003', term: '251', name: 'A01', diemTrungBinh: 8.20 },
        { mssv: '250742', classCode: 'GT1003_251_A01', subject: 'GT1003', term: '251', name: 'A01', diemTrungBinh: 2.40 },
        { mssv: '250915', classCode: 'GT1003_251_A01', subject: 'GT1003', term: '251', name: 'A01', diemTrungBinh: 8.93 },
        { mssv: '230085', classCode: 'CO2003_252_A01', subject: 'CO2003', term: '252', name: 'A01', diemTrungBinh: 7.50 },
        { mssv: '230618', classCode: 'CO2003_252_A01', subject: 'CO2003', term: '252', name: 'A01', diemTrungBinh: 9.13 },
        { mssv: '240305', classCode: 'CO2003_252_A01', subject: 'CO2003', term: '252', name: 'A01', diemTrungBinh: 8.50 },
        { mssv: '230420', classCode: 'CO3005_253_A01', subject: 'CO3005', term: '253', name: 'A01', diemTrungBinh: 8.50 },
        { mssv: '230618', classCode: 'CO3005_253_A01', subject: 'CO3005', term: '253', name: 'A01', diemTrungBinh: 7.75 },
        { mssv: '240305', classCode: 'CO3005_253_A01', subject: 'CO3005', term: '253', name: 'A01', diemTrungBinh: 8.50 },
        { mssv: '240019', classCode: 'CO1005_261_A01', subject: 'CO1005', term: '261', name: 'A01', diemTrungBinh: 9.00 },
        { mssv: '250511', classCode: 'CO1005_261_A01', subject: 'CO1005', term: '261', name: 'A01', diemTrungBinh: 8.50 },
        { mssv: '250915', classCode: 'CO1005_261_A01', subject: 'CO1005', term: '261', name: 'A01', diemTrungBinh: 7.50 },
        { mssv: '230420', classCode: 'CO2013_261_A01', subject: 'CO2013', term: '261', name: 'A01', diemTrungBinh: 9.50 },
        { mssv: '240019', classCode: 'CO2013_261_A01', subject: 'CO2013', term: '261', name: 'A01', diemTrungBinh: 8.50 },
        { mssv: '240305', classCode: 'CO2013_261_A01', subject: 'CO2013', term: '261', name: 'A01', diemTrungBinh: 8.25 },
        { mssv: '250915', classCode: 'CO2013_261_A01', subject: 'CO2013', term: '261', name: 'A01', diemTrungBinh: null },
        { mssv: '230618', classCode: 'CO2013_261_A02', subject: 'CO2013', term: '261', name: 'A02', diemTrungBinh: 8.50 },
        { mssv: '250511', classCode: 'CO2013_261_A02', subject: 'CO2013', term: '261', name: 'A02', diemTrungBinh: 7.50 },
        { mssv: '250511', classCode: 'PH1003_261_A01', subject: 'PH1003', term: '261', name: 'A01', diemTrungBinh: null },
        { mssv: '250915', classCode: 'PH1003_261_A01', subject: 'PH1003', term: '261', name: 'A01', diemTrungBinh: null },
      ],
      announcements: [
        { code: 'CO2013_251_A01_TB01', classCode: 'CO2013_251_A01', title: 'Thông báo tổng kết điểm quá trình (Midterm & Process Grade Summary)', teacherCode: '180115', contents: ['Sinh viên kiểm tra bảng điểm quá trình trước ngày 15/12/2025. Mọi thắc mắc phản hồi trực tiếp trên Forum lớp.', 'CO2013_251_A01_bang_diem_qua_trinh.xlsx'] },
        { code: 'GT1003_251_A01_TB01', classCode: 'GT1003_251_A01', title: 'Lịch thi cuối kỳ Giải tích 1 (Calculus 1 Final Exam Schedule)', teacherCode: '200134', contents: ['Kỳ thi cuối kỳ tổ chức lúc 07:30 ngày 20/12/2025 tại B4-503. Sinh viên mang theo thẻ sinh viên.', 'so_do_phong_thi_B4_503.png'] },
        { code: 'CO2003_252_A01_TB01', classCode: 'CO2003_252_A01', title: 'Công bố điểm Bài tập lớn CTDL&GT (DSA Project Grades Released)', teacherCode: '200018', contents: ['Điểm chấm BTL đã cập nhật trên hệ thống. Xem chi tiết điểm và nhận xét của từng nhóm trong file đính kèm.', 'https://lms.example.edu.vn/files/CO2003_252_project_scores.pdf'] },
        { code: 'CO1005_261_A01_TB01', classCode: 'CO1005_261_A01', title: 'Chào mừng đến với lớp Nhập môn Điện toán (Welcome to CO1005)', teacherCode: '180042', contents: ['Các em đọc kỹ đề cương môn học và cài đặt môi trường lập trình trước buổi học tuần 2.'] },
        { code: 'CO2013_261_A01_TB01', classCode: 'CO2013_261_A01', title: 'Hướng dẫn đăng ký nhóm Bài tập lớn (Team Registration Guide)', teacherCode: '180115', contents: ['Mỗi nhóm gồm 5–6 sinh viên, trưởng nhóm điền danh sách thành viên và đề tài trước 23:59 ngày 30/09/2026.', 'https://lms.example.edu.vn/forms/CO2013_261_group_reg'] },
        { code: 'CO2013_261_A01_TB02', classCode: 'CO2013_261_A01', title: 'Thông báo Bài kiểm tra A01 (Exam Notification)', teacherCode: '180115', contents: ['Lớp A01 chuẩn bị máy và sạc đầy đủ, có cài SEB để chuẩn bị làm bài kiểm tra lấy điểm vào sáng Thứ Năm.'] },
        { code: 'CO2013_261_A02_TB01', classCode: 'CO2013_261_A02', title: 'Thông báo Bài kiểm tra A02 (Exam Notification)', teacherCode: '180042', contents: ['Lớp A02 chuẩn bị giấy bút đầy đủ, có thể mang tài liệu giấy theo để chuẩn bị làm bài kiểm tra lấy điểm vào buổi tiếp theo.'] },
        { code: 'PH1003_261_A01_TB01', classCode: 'PH1003_261_A01', title: 'Nhắc nhở chuẩn bị bài tập Vật lý (Physics Exercise Reminder)', teacherCode: '220017', contents: ['Sinh viên hoàn thành và chuẩn bị các phần bài tập đã được giao vào tuần trước trong SBT. Buổi tiếp thực hiện sửa bài tập.'] },
      ],
      materials: [
        { code: 'CO2013_251_A01_HL01', classCode: 'CO2013_251_A01', name: 'Slide Chương 1–3: Mô hình EER và Chuẩn hóa (EER & Normalization)', teacherCode: '180115', contents: ['CO2013_Ch01_03_EER_Normalization.pdf', 'Bộ slide tổng hợp quy tắc chuyển từ EERD sang Relational Schema và chuẩn 3NF/BCNF.'] },
        { code: 'GT1003_251_A01_HL01', classCode: 'GT1003_251_A01', name: 'Tài liệu ôn tập Tích phân và Chuỗi số (Calculus Review Notes)', teacherCode: '200134', contents: ['GT1003_251_OnTap_CuoiKy.pdf'] },
        { code: 'CO2003_252_A01_HL01', classCode: 'CO2003_252_A01', name: 'Bài giảng Cây cân bằng AVL và B-Tree (Balanced Trees Lecture)', teacherCode: '200018', contents: ['CO2003_BalancedTrees_Slides.pdf', 'avl_rotation_diagram.png', 'https://lms.example.edu.vn/videos/CO2003_avl_rotation'] },
        { code: 'CO1005_261_A01_HL01', classCode: 'CO1005_261_A01', name: 'Đề cương chi tiết và Hướng dẫn C++ cơ bản (Syllabus & C++ Basics)', teacherCode: '180042', contents: ['CO1005_Syllabus_261.pdf'] },
        { code: 'CO2013_261_A01_HL01', classCode: 'CO2013_261_A01', name: 'Giáo trình Chương 1: Tổng quan Hệ CSDL (Database Concepts)', teacherCode: '180115', contents: ['CO2013_Ch01_Database_Systems_Elmasri.pdf'] },
        { code: 'CO2013_261_A01_HL02', classCode: 'CO2013_261_A01', name: 'Tài liệu thực hành MySQL & SQL nâng cao (MySQL Lab Manual)', teacherCode: '180115', contents: ['CO2013_MySQL8_Lab_Guide.pdf', 'Hướng dẫn cài đặt MySQL Workbench và viết Stored Procedure, Trigger, Function mẫu.'] },
        { code: 'CO3005_253_A01_HL01', classCode: 'CO3005_253_A01', name: 'Bài giảng Phân tích Cú pháp AST & Scope (Parsing & Scoping)', teacherCode: '200018', contents: ['CO3005_AST_Scoping_Lecture.pdf'] },
        { code: 'PH1003_261_A01_HL01', classCode: 'PH1003_261_A01', name: 'Bộ bài tập Cơ học và Nhiệt động lực học (Mechanics & Thermo Set)', teacherCode: '220017', contents: ['PH1003_261_ProblemSet_01.pdf'] },
      ],
      items: [
        {
          code: 'CO2013_251_A01_BT01', classCode: 'CO2013_251_A01', kind: 'Quiz',
          name: 'Quiz 1: Mô hình EER và Ánh xạ (EER & Mapping Quiz)',
          desc: 'Kiểm tra trắc nghiệm kiến thức chương 1–3 về EERD và chuyển đổi sang lược đồ quan hệ.',
          posted: '2025-10-10 08:00:00', deadline: '2025-10-20 23:59:00', weight: 30, teacherCode: '180115',
          duration: 30, maxAttempts: 2, scoring: 'Lần cao nhất',
          attachments: ['CO2013_251_EER_OnTap.pdf'],
        },
        {
          code: 'CO2013_251_A01_BT02', classCode: 'CO2013_251_A01', kind: 'Bài nộp',
          name: 'Bài tập lớn: Thiết kế CSDL (Database Design Project)',
          desc: 'Nộp báo cáo PDF thiết kế EERD, Relational Schema và script SQL tạo bảng hoàn chỉnh.',
          posted: '2025-11-01 08:00:00', deadline: '2025-12-05 23:59:00', weight: 70, teacherCode: '180115',
          attachments: ['CO2013_251_De_BTL.pdf', 'CO2013_251_Template_BaoCao.docx'],
        },
        {
          code: 'GT1003_251_A01_BT01', classCode: 'GT1003_251_A01', kind: 'Quiz',
          name: 'Quiz Giải tích 1: Giới hạn và Đạo hàm (Limits & Derivatives Quiz)',
          desc: 'Bài kiểm tra trực tuyến không giới hạn thời gian trong tuần ôn tập, gồm 20 câu trắc nghiệm.',
          posted: '2025-10-15 07:00:00', deadline: '2025-10-25 23:59:00', weight: 40, teacherCode: '200134',
          duration: 0, maxAttempts: 3, scoring: 'Trung bình',
          attachments: [],
        },
        {
          code: 'GT1003_251_A01_BT02', classCode: 'GT1003_251_A01', kind: 'Bài nộp',
          name: 'Bài tập Tự luận: Tích phân và Chuỗi số (Integrals & Series)',
          desc: 'Sinh viên trình bày bài giải ra giấy, scan thành file PDF và nộp trước hạn.',
          posted: '2025-11-10 08:00:00', deadline: '2025-12-10 23:59:00', weight: 60, teacherCode: '200134',
          attachments: ['GT1003_251_De_TichPhan_Chuoi.pdf'],
        },
        {
          code: 'CO2003_252_A01_BT01', classCode: 'CO2003_252_A01', kind: 'Quiz',
          name: 'Quiz Cấu trúc Cây và Bảng băm (Trees & Hashing Quiz)',
          desc: 'Đánh giá kiến thức về cây nhị phân tìm kiếm, AVL, B-Tree và bảng băm.',
          posted: '2026-03-10 09:00:00', deadline: '2026-03-20 23:59:00', weight: 50, teacherCode: '200018',
          duration: 45, maxAttempts: 2, scoring: 'Lần cao nhất',
          attachments: [],
        },
        {
          code: 'CO2003_252_A01_BT02', classCode: 'CO2003_252_A01', kind: 'Bài nộp',
          name: 'Lab 2: Cài đặt AVL & QuickSort (AVL & QuickSort Lab)',
          desc: 'Nộp mã nguồn C++ và báo cáo so sánh hiệu năng thực thi theo file mẫu.',
          posted: '2026-03-22 08:00:00', deadline: '2026-04-12 23:59:00', weight: 50, teacherCode: '200018',
          attachments: ['CO2003_252_Lab2_Spec.pdf', 'CO2003_252_TestCases.zip'],
        },
        {
          code: 'CO3005_253_A01_BT01', classCode: 'CO3005_253_A01', kind: 'Quiz',
          name: 'Kiểm tra tổng hợp AST & Scoping (AST & Scoping Assessment)',
          desc: 'Bài quiz đánh giá toàn bộ nội dung phân tích cú pháp, kiểu dữ liệu và tầm vực biến kỳ hè.',
          posted: '2026-07-18 08:00:00', deadline: '2026-07-30 23:59:00', weight: 100, teacherCode: '200018',
          duration: 60, maxAttempts: 2, scoring: 'Trung bình',
          attachments: [],
        },
        {
          code: 'CO1005_261_A01_BT01', classCode: 'CO1005_261_A01', kind: 'Bài nộp',
          name: 'Lab 1: Nhập xuất và Cấu trúc rẽ nhánh C++ (C++ Basics Lab)',
          desc: 'Hoàn thành 5 bài tập thực hành C++ cơ bản và nộp file nén .zip gồm mã nguồn và ảnh kết quả.',
          posted: '2026-10-01 08:00:00', deadline: '2026-10-20 23:59:00', weight: 30, teacherCode: '180042',
          attachments: ['CO1005_261_Lab1_HuongDan.pdf'],
        },
        {
          code: 'CO2013_261_A01_BT01', classCode: 'CO2013_261_A01', kind: 'Quiz',
          name: 'Kiểm tra nhanh SQL Cơ bản (Basic SQL Quick Quiz)',
          desc: 'Trắc nghiệm câu lệnh SELECT, JOIN, GROUP BY và HAVING trong MySQL.',
          posted: '2026-10-15 08:00:00', deadline: '2026-11-10 23:59:00', weight: 20, teacherCode: '180115',
          duration: 20, maxAttempts: 2, scoring: 'Lần cao nhất',
          attachments: [],
        },
        {
          code: 'CO2013_261_A01_BT02', classCode: 'CO2013_261_A01', kind: 'Bài nộp',
          name: 'BTL2: Cài đặt Trigger và Stored Procedure (MySQL Lab BTL2)',
          desc: 'Nộp file script SQL cài đặt bảng, dữ liệu mẫu, trigger và stored procedure theo yêu cầu BTL2.',
          posted: '2026-11-12 08:00:00', deadline: '2026-12-05 23:59:00', weight: 30, teacherCode: '180115',
          attachments: ['CO2013_261_BTL2_Description.pdf'],
        },
        {
          code: 'CO2013_261_A02_BT01', classCode: 'CO2013_261_A02', kind: 'Quiz',
          name: 'Quiz Thực hành Đại số Quan hệ (Relational Algebra Quiz)',
          desc: 'Làm bài trắc nghiệm các phép chọn, chiếu, kết nối và phép chia trong đại số quan hệ.',
          posted: '2026-10-20 08:00:00', deadline: '2026-11-15 23:59:00', weight: 25, teacherCode: '180042',
          duration: 15, maxAttempts: 3, scoring: 'Trung bình',
          attachments: [],
        },
        {
          code: 'PH1003_261_A01_BT01', classCode: 'PH1003_261_A01', kind: 'Bài nộp',
          name: 'Báo cáo Thí nghiệm Cơ học (Mechanics Lab Report)',
          desc: 'Nộp file báo cáo xử lý số liệu thí nghiệm bài 1 và ảnh chụp bảng số liệu đo thực tế.',
          posted: '2026-11-15 08:00:00', deadline: '2026-12-10 23:59:00', weight: 40, teacherCode: '220017',
          attachments: ['PH1003_261_Mau_BaoCao_TN1.docx', 'PH1003_261_SoDo_ThiNghiem.png'],
        },
      ],
      quizAttempts: [
        { mssv: '230085', classCode: 'CO2013_251_A01', itemCode: 'CO2013_251_A01_BT01', attemptNo: 1, startedAt: '2025-10-14 09:00:00', content: '1A-2B-3C-4D-5A-6B-7C-8A', score: 7.50 },
        { mssv: '230085', classCode: 'CO2013_251_A01', itemCode: 'CO2013_251_A01_BT01', attemptNo: 2, startedAt: '2025-10-14 10:00:00', content: '1A-2B-3C-4D-5B-6B-7D-8A', score: 8.50 },
        { mssv: '230420', classCode: 'CO2013_251_A01', itemCode: 'CO2013_251_A01_BT01', attemptNo: 1, startedAt: '2025-10-15 14:15:00', content: '1A-2B-3C-4D-5B-6C-7D-8A', score: 9.25 },
        { mssv: '240019', classCode: 'CO2013_251_A01', itemCode: 'CO2013_251_A01_BT01', attemptNo: 1, startedAt: '2025-10-16 20:00:00', content: '1A-2A-3C-4B-5B-6C-7C-8D', score: 6.75 },
        { mssv: '240019', classCode: 'CO2013_251_A01', itemCode: 'CO2013_251_A01_BT01', attemptNo: 2, startedAt: '2025-10-17 08:30:00', content: '1A-2B-3C-4D-5A-6C-7D-8B', score: 8.00 },
        { mssv: '240305', classCode: 'GT1003_251_A01', itemCode: 'GT1003_251_A01_BT01', attemptNo: 1, startedAt: '2025-10-18 10:00:00', content: '1C-2D-3A-4B-5C-6A-7D-8B', score: 7.00 },
        { mssv: '240305', classCode: 'GT1003_251_A01', itemCode: 'GT1003_251_A01_BT01', attemptNo: 2, startedAt: '2025-10-19 15:20:00', content: '1C-2D-3A-4B-5C-6D-7D-8B', score: 8.50 },
        { mssv: '250742', classCode: 'GT1003_251_A01', itemCode: 'GT1003_251_A01_BT01', attemptNo: 1, startedAt: '2025-10-20 19:10:00', content: '1B-2D-3A-4C-5C-6A-7B-8D', score: 6.00 },
        { mssv: '250915', classCode: 'GT1003_251_A01', itemCode: 'GT1003_251_A01_BT01', attemptNo: 1, startedAt: '2025-10-21 09:00:00', content: '1C-2D-3A-4B-5D-6D-7D-8A', score: 8.00 },
        { mssv: '250915', classCode: 'GT1003_251_A01', itemCode: 'GT1003_251_A01_BT01', attemptNo: 2, startedAt: '2025-10-21 11:30:00', content: '1C-2D-3A-4B-5C-6D-7D-8A', score: 9.00 },
        { mssv: '250915', classCode: 'GT1003_251_A01', itemCode: 'GT1003_251_A01_BT01', attemptNo: 3, startedAt: '2025-10-22 14:00:00', content: '1C-2D-3A-4B-5C-6D-7D-8B', score: 9.50 },
        { mssv: '230085', classCode: 'CO2003_252_A01', itemCode: 'CO2003_252_A01_BT01', attemptNo: 1, startedAt: '2026-03-12 09:30:00', content: '1D-2A-3B-4C-5A-6B-7C-8D', score: 7.25 },
        { mssv: '230618', classCode: 'CO2003_252_A01', itemCode: 'CO2003_252_A01_BT01', attemptNo: 1, startedAt: '2026-03-14 16:00:00', content: '1D-2A-3B-4C-5B-6B-7C-8A', score: 8.75 },
        { mssv: '240305', classCode: 'CO2003_252_A01', itemCode: 'CO2003_252_A01_BT01', attemptNo: 1, startedAt: '2026-03-15 21:00:00', content: '1D-2C-3B-4C-5A-6B-7D-8A', score: 7.50 },
        { mssv: '240305', classCode: 'CO2003_252_A01', itemCode: 'CO2003_252_A01_BT01', attemptNo: 2, startedAt: '2026-03-16 09:00:00', content: '1D-2A-3B-4C-5B-6B-7D-8A', score: 9.00 },
        { mssv: '230420', classCode: 'CO3005_253_A01', itemCode: 'CO3005_253_A01_BT01', attemptNo: 1, startedAt: '2026-07-22 10:00:00', content: '1B-2C-3D-4A-5B-6C-7A-8D', score: 8.00 },
        { mssv: '230420', classCode: 'CO3005_253_A01', itemCode: 'CO3005_253_A01_BT01', attemptNo: 2, startedAt: '2026-07-23 10:00:00', content: '1B-2C-3D-4A-5C-6C-7A-8D', score: 9.00 },
        { mssv: '230618', classCode: 'CO3005_253_A01', itemCode: 'CO3005_253_A01_BT01', attemptNo: 1, startedAt: '2026-07-24 14:30:00', content: '1B-2A-3D-4A-5B-6C-7B-8D', score: 7.75 },
        { mssv: '240305', classCode: 'CO3005_253_A01', itemCode: 'CO3005_253_A01_BT01', attemptNo: 1, startedAt: '2026-07-25 19:00:00', content: '1B-2C-3D-4A-5B-6C-7A-8C', score: 8.50 },
        { mssv: '230420', classCode: 'CO2013_261_A01', itemCode: 'CO2013_261_A01_BT01', attemptNo: 1, startedAt: '2026-10-20 08:30:00', content: '1A-2C-3B-4D-5A-6B-7D-8C', score: 9.50 },
        { mssv: '240019', classCode: 'CO2013_261_A01', itemCode: 'CO2013_261_A01_BT01', attemptNo: 1, startedAt: '2026-10-22 15:00:00', content: '1A-2B-3B-4D-5C-6B-7A-8C', score: 7.00 },
        { mssv: '240019', classCode: 'CO2013_261_A01', itemCode: 'CO2013_261_A01_BT01', attemptNo: 2, startedAt: '2026-10-22 16:00:00', content: '1A-2C-3B-4D-5A-6B-7C-8C', score: 8.50 },
        { mssv: '240305', classCode: 'CO2013_261_A01', itemCode: 'CO2013_261_A01_BT01', attemptNo: 1, startedAt: '2026-11-10 23:45:00', content: '1A-2C-3B-4A-5A-6B-7D-8C', score: 8.25 },
        { mssv: '230618', classCode: 'CO2013_261_A02', itemCode: 'CO2013_261_A02_BT01', attemptNo: 1, startedAt: '2026-11-01 09:00:00', content: '1C-2A-3D-4B-5C-6A-7B-8D', score: 8.00 },
        { mssv: '230618', classCode: 'CO2013_261_A02', itemCode: 'CO2013_261_A02_BT01', attemptNo: 2, startedAt: '2026-11-01 09:30:00', content: '1C-2A-3D-4B-5C-6D-7B-8D', score: 9.00 },
        { mssv: '250511', classCode: 'CO2013_261_A02', itemCode: 'CO2013_261_A02_BT01', attemptNo: 1, startedAt: '2026-11-05 20:15:00', content: '1C-2B-3D-4B-5A-6D-7B-8C', score: 7.50 },
      ],
      fileSubmissions: [
        { mssv: '230085', classCode: 'CO2013_251_A01', itemCode: 'CO2013_251_A01_BT02', status: 'Đã nộp', submittedAt: '2025-12-03 18:20:00', score: 8.00, contents: ['230085_BTL_Report.pdf', '230085_LMS_Schema.sql'] },
        { mssv: '230420', classCode: 'CO2013_251_A01', itemCode: 'CO2013_251_A01_BT02', status: 'Đã nộp', submittedAt: '2025-12-04 21:10:00', score: 9.25, contents: ['230420_Database_Design.pdf'] },
        { mssv: '240019', classCode: 'CO2013_251_A01', itemCode: 'CO2013_251_A01_BT02', status: 'Nộp trễ', submittedAt: '2025-12-06 00:45:00', score: 7.50, contents: ['240019_BTL_Late.pdf'] },
        { mssv: '240305', classCode: 'GT1003_251_A01', itemCode: 'GT1003_251_A01_BT02', status: 'Đã nộp', submittedAt: '2025-12-08 19:30:00', score: 8.50, contents: ['240305_GiaiTich1_BT.pdf'] },
        { mssv: '250742', classCode: 'GT1003_251_A01', itemCode: 'GT1003_251_A01_BT02', status: 'Chưa nộp', submittedAt: null, score: 0.00, contents: [] },
        { mssv: '250915', classCode: 'GT1003_251_A01', itemCode: 'GT1003_251_A01_BT02', status: 'Đã nộp', submittedAt: '2025-12-09 22:15:00', score: 9.00, contents: ['250915_Integrals_Solutions.pdf'] },
        { mssv: '230085', classCode: 'CO2003_252_A01', itemCode: 'CO2003_252_A01_BT02', status: 'Đã nộp', submittedAt: '2026-04-10 14:00:00', score: 7.75, contents: ['230085_Lab2_AVL.zip'] },
        { mssv: '230618', classCode: 'CO2003_252_A01', itemCode: 'CO2003_252_A01_BT02', status: 'Đã nộp', submittedAt: '2026-04-11 23:10:00', score: 9.50, contents: ['230618_Lab2_Source.cpp', '230618_Lab2_Benchmark.pdf'] },
        { mssv: '240305', classCode: 'CO2003_252_A01', itemCode: 'CO2003_252_A01_BT02', status: 'Nộp trễ', submittedAt: '2026-04-13 08:15:00', score: 8.00, contents: ['240305_Lab2_AVL_QuickSort.zip'] },
        { mssv: '240019', classCode: 'CO1005_261_A01', itemCode: 'CO1005_261_A01_BT01', status: 'Đã nộp', submittedAt: '2026-10-19 16:40:00', score: 9.00, contents: ['240019_CPP_Lab1.zip'] },
        { mssv: '250511', classCode: 'CO1005_261_A01', itemCode: 'CO1005_261_A01_BT01', status: 'Đã nộp', submittedAt: '2026-10-20 21:05:00', score: 8.50, contents: ['250511_CPP_Lab1.zip'] },
        { mssv: '250915', classCode: 'CO1005_261_A01', itemCode: 'CO1005_261_A01_BT01', status: 'Nộp trễ', submittedAt: '2026-10-21 09:10:00', score: 7.50, contents: ['250915_CPP_Lab1.cpp', '250915_ket_qua_chay.png'] },
        { mssv: '230420', classCode: 'CO2013_261_A01', itemCode: 'CO2013_261_A01_BT02', status: 'Đã nộp', submittedAt: '2026-11-26 20:30:00', score: null, contents: ['230420_BTL2_Script.sql', '230420_BTL2_Report.pdf'] },
        { mssv: '240019', classCode: 'CO2013_261_A01', itemCode: 'CO2013_261_A01_BT02', status: 'Chưa nộp', submittedAt: null, score: null, contents: [] },
        { mssv: '240305', classCode: 'CO2013_261_A01', itemCode: 'CO2013_261_A01_BT02', status: 'Chưa nộp', submittedAt: null, score: null, contents: [] },
        { mssv: '250915', classCode: 'CO2013_261_A01', itemCode: 'CO2013_261_A01_BT02', status: 'Đã nộp', submittedAt: '2026-11-27 11:45:00', score: null, contents: ['250915_MySQL_BTL2.sql'] },
        { mssv: '250511', classCode: 'PH1003_261_A01', itemCode: 'PH1003_261_A01_BT01', status: 'Đã nộp', submittedAt: '2026-11-25 19:00:00', score: null, contents: ['250511_BaoCao_CoHoc.pdf', '250511_bang_so_lieu.png'] },
        { mssv: '250915', classCode: 'PH1003_261_A01', itemCode: 'PH1003_261_A01_BT01', status: 'Chưa nộp', submittedAt: null, score: null, contents: [] },
      ],
      forums: [
        { code: 'CO2013_251_A01_FR01', classCode: 'CO2013_251_A01', name: 'Diễn đàn Hỏi đáp Hệ CSDL (Database Q&A Forum)', teacherCode: '180115' },
        { code: 'CO2003_252_A01_FR01', classCode: 'CO2003_252_A01', name: 'Thảo luận Thuật toán & Lab (Algorithm & Lab Discussion)', teacherCode: '200018' },
        { code: 'CO3005_253_A01_FR01', classCode: 'CO3005_253_A01', name: 'Diễn đàn Thảo luận PPL (PPL Discussion)', teacherCode: '200018' },
        { code: 'CO2013_261_A01_FR01', classCode: 'CO2013_261_A01', name: 'Diễn đàn Trao đổi Chung (General Discussion Forum)', teacherCode: '180115' },
        { code: 'CO2013_261_A01_FR02', classCode: 'CO2013_261_A01', name: 'Hỏi đáp Bài tập lớn BTL1 & BTL2 (Assignment Q&A)', teacherCode: '180115' },
        { code: 'CO2013_261_A02_FR01', classCode: 'CO2013_261_A02', name: 'Diễn đàn Trao đổi Lớp A02 (Class A02 Forum)', teacherCode: '180042' },
      ],
      posts: [
        { code: 'CO2013_251_A01_FR01_01', forum: 'CO2013_251_A01_FR01', classCode: 'CO2013_251_A01', title: 'Hỏi về chuyển đổi thực thể yếu sang bảng', content: 'Thưa thầy, thuộc tính khóa bộ phận của thực thể yếu khi map có luôn ghép với khóa cha không ạ?', time: '2025-10-12 09:15:00', teacherCode: null, mssv: '230085', authorAccount: 'hung.dovinhprosper', author: 'Đỗ Vĩnh Hưng', parent: null },
        { code: 'CO2013_251_A01_FR01_02', forum: 'CO2013_251_A01_FR01', classCode: 'CO2013_251_A01', title: 'Re: Hỏi về chuyển đổi thực thể yếu sang bảng', content: 'Đúng rồi em, khóa chính của bảng thực thể yếu gồm khóa chính của thực thể chủ và khóa bộ phận của nó.', time: '2025-10-12 14:20:00', teacherCode: '180115', mssv: null, authorAccount: 'phong.vuvan12', author: 'Vũ Văn Phong', parent: 'CO2013_251_A01_FR01_01' },
        { code: 'CO2003_252_A01_FR01_01', forum: 'CO2003_252_A01_FR01', classCode: 'CO2003_252_A01', title: 'Lỗi tràn stack khi đệ quy QuickSort', content: 'Khi chạy test mảng đã sắp xếp 100.000 phần tử mình bị stack overflow, mọi người xử lý pivot thế nào?', time: '2026-03-05 20:45:10', teacherCode: null, mssv: '230618', authorAccount: 'son.buiwulong', author: 'Bùi Sơn', parent: null },
        { code: 'CO2003_252_A01_FR01_02', forum: 'CO2003_252_A01_FR01', classCode: 'CO2003_252_A01', title: 'Re: Lỗi tràn stack khi đệ quy QuickSort', content: 'Bạn chọn pivot theo median-of-three hoặc random pivot là hết trường hợp xấu nhất O(n^2) ngay.', time: '2026-03-05 21:10:00', teacherCode: null, mssv: '240305', authorAccount: 'dieu.nguyenhuyendieu1009', author: 'Nguyễn Huyền Diệu', parent: 'CO2003_252_A01_FR01_01' },
        { code: 'CO3005_253_A01_FR01_01', forum: 'CO3005_253_A01_FR01', classCode: 'CO3005_253_A01', title: 'Phân biệt Static Scoping và Dynamic Scoping', content: 'Em vẫn chưa rõ cách tính môi trường tham chiếu trong Dynamic Scoping ở bài tập tuần 5, nhờ thầy giải đáp thêm.', time: '2026-07-15 11:05:00', teacherCode: null, mssv: '230420', authorAccount: 'nguyen.nguyentrungvjp37', author: 'Nguyễn Trung Nguyên', parent: null },
        { code: 'CO3005_253_A01_FR01_02', forum: 'CO3005_253_A01_FR01', classCode: 'CO3005_253_A01', title: 'Re: Phân biệt Static Scoping và Dynamic Scoping', content: 'Thầy đã bổ sung 2 ví dụ call-stack minh họa ở cuối slide bài giảng chương Scope rồi nhé.', time: '2026-07-15 16:40:00', teacherCode: '200018', mssv: null, authorAccount: 'hung.lengvietcs', author: 'Lê Nguyễn Viết Hưng', parent: 'CO3005_253_A01_FR01_01' },
        { code: 'CO2013_261_A01_FR01_01', forum: 'CO2013_261_A01_FR01', classCode: 'CO2013_261_A01', title: 'Mở đầu thảo luận môn Hệ CSDL HK261', content: 'Các em đặt câu hỏi về bài giảng và nội dung thực hành SQL tại thread này để thầy và các bạn hỗ trợ.', time: '2026-09-10 08:00:00', teacherCode: '180115', mssv: null, authorAccount: 'phong.vuvan12', author: 'Vũ Văn Phong', parent: null },
        { code: 'CO2013_261_A01_FR01_02', forum: 'CO2013_261_A01_FR01', classCode: 'CO2013_261_A01', title: 'Re: Mở đầu thảo luận môn Hệ CSDL HK261', content: 'Dạ thầy cho em hỏi nhóm mình được dùng MySQL 8.0 hay bắt buộc dùng SQL Server ạ?', time: '2026-09-10 10:35:00', teacherCode: null, mssv: '240019', authorAccount: 'anh.trannguyentramanh', author: 'Trần Nguyễn Trâm Anh', parent: 'CO2013_261_A01_FR01_01' },
        { code: 'CO2013_261_A01_FR01_03', forum: 'CO2013_261_A01_FR01', classCode: 'CO2013_261_A01', title: 'Re: Mở đầu thảo luận môn Hệ CSDL HK261', content: 'Các nhóm có thể dùng MySQL 8.x hoặc MS SQL Server đều được nhé.', time: '2026-09-10 13:12:00', teacherCode: '180115', mssv: null, authorAccount: 'phong.vuvan12', author: 'Vũ Văn Phong', parent: 'CO2013_261_A01_FR01_02' },
        { code: 'CO2013_261_A01_FR02_01', forum: 'CO2013_261_A01_FR02', classCode: 'CO2013_261_A01', title: 'Thắc mắc số bảng tối thiểu trong BTL1', content: 'Nhóm có 6 thành viên thì sau khi map EERD cần tối thiểu bao nhiêu bảng vậy mọi người?', time: '2026-10-02 15:40:00', teacherCode: null, mssv: '230420', authorAccount: 'nguyen.nguyentrungvjp37', author: 'Nguyễn Trung Nguyên', parent: null },
        { code: 'CO2013_261_A01_FR02_02', forum: 'CO2013_261_A01_FR02', classCode: 'CO2013_261_A01', title: 'Re: Thắc mắc số bảng tối thiểu trong BTL1', content: 'Theo đề là số sinh viên x 3, tức nhóm 6 người cần tối thiểu 18 bảng hợp lệ nha bạn.', time: '2026-10-02 16:05:30', teacherCode: null, mssv: '240305', authorAccount: 'dieu.nguyenhuyendieu1009', author: 'Nguyễn Huyền Diệu', parent: 'CO2013_261_A01_FR02_01' },
        { code: 'CO2013_261_A01_FR02_03', forum: 'CO2013_261_A01_FR02', classCode: 'CO2013_261_A01', title: 'Lưu ý định dạng nộp dữ liệu mẫu BTL2', content: 'Khi chuẩn bị dữ liệu mẫu cho MySQL, mỗi bảng phải có ít nhất 5 dòng có ý nghĩa và khớp các ràng buộc.', time: '2026-11-18 09:00:00', teacherCode: '180115', mssv: null, authorAccount: 'phong.vuvan12', author: 'Vũ Văn Phong', parent: null },
        { code: 'CO2013_261_A02_FR01_01', forum: 'CO2013_261_A02_FR01', classCode: 'CO2013_261_A02', title: 'Xin tài liệu cài đặt MySQL trên Windows', content: 'Có bạn nào gặp lỗi port 3306 khi cài MySQL Workbench trên Windows 11 không? (Xem ảnh: loi_port_3306.png)', time: '2026-10-15 19:22:00', teacherCode: null, mssv: '250511', authorAccount: 'nguyet.leminhcute', author: 'Lê Minh Nguyệt', parent: null },
        { code: 'CO2013_261_A02_FR01_02', forum: 'CO2013_261_A02_FR01', classCode: 'CO2013_261_A02', title: 'Re: Xin tài liệu cài đặt MySQL trên Windows', content: 'Bạn kiểm tra xem XAMPP hay dịch vụ MySQL cũ có đang chiếm port 3306 không nhé, tắt service cũ là chạy được.', time: '2026-10-15 19:50:15', teacherCode: null, mssv: '230618', authorAccount: 'son.buiwulong', author: 'Bùi Sơn', parent: 'CO2013_261_A02_FR01_01' },
      ],
    };
    return seed;
  }

  /* ---------- 2. Store, Đồng bộ thuộc tính dẫn xuất & Phiên đăng nhập ---------- */
  function computeQuizScoreOn(db, itemCode, mssv) {
    const q = db.items.find((x) => x.code === itemCode);
    if (!q || q.kind !== 'Quiz') return null;
    const scores = db.quizAttempts
      .filter((a) => a.itemCode === itemCode && a.mssv === mssv && a.score != null)
      .map((a) => Number(a.score));
    if (!scores.length) return null;
    return q.scoring === 'Trung bình'
      ? scores.reduce((acc, s) => acc + s, 0) / scores.length
      : Math.max(...scores);
  }

  function computeStudentClassAvgOn(db, classCode, mssv) {
    const enrolled = db.enrollments.some((e) => e.classCode === classCode && e.mssv === mssv);
    if (!enrolled) return null;
    const items = db.items.filter((i) => i.classCode === classCode);
    let weightedSum = 0;
    let weightSum = 0;
    items.forEach((it) => {
      let diem = null;
      if (it.kind === 'Quiz') {
        diem = computeQuizScoreOn(db, it.code, mssv);
      } else {
        const sub = db.fileSubmissions.find((s) => s.itemCode === it.code && s.mssv === mssv);
        diem = sub && sub.score != null ? Number(sub.score) : null;
      }
      if (diem != null && Number(it.weight) > 0) {
        weightedSum += diem * Number(it.weight);
        weightSum += Number(it.weight);
      }
    });
    if (weightSum <= 0) return null;
    return round2(weightedSum / weightSum);
  }

  function syncDerivedAllOn(db) {
    db.classes.forEach((c) => {
      c.studentCodes = db.enrollments.filter((e) => e.classCode === c.code).map((e) => e.mssv);
      c.siSo = c.studentCodes.length;
    });
    db.enrollments.forEach((e) => {
      e.diemTrungBinh = computeStudentClassAvgOn(db, e.classCode, e.mssv);
    });
    db.posts.forEach((p) => {
      const u = db.users.find((x) => x.account === p.authorAccount);
      if (u) p.author = u.name;
    });
  }

  function loadDB() {
    const raw = lsGet(STORE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.classes) && Array.isArray(parsed.enrollments)) {
          syncDerivedAllOn(parsed);
          return parsed;
        }
      } catch (_) {}
    }
    const seed = createSeed();
    syncDerivedAllOn(seed);
    lsSet(STORE_KEY, JSON.stringify(seed));
    return seed;
  }

  let DB = loadDB();
  function saveDB() {
    syncDerivedAllOn(DB);
    lsSet(STORE_KEY, JSON.stringify(DB));
  }
  function resetDB() {
    DB = createSeed();
    saveDB();
  }

  function roleToKey(roleLabel) {
    if (roleLabel === 'Quản trị viên') return 'admin';
    if (roleLabel === 'Giảng viên') return 'lecturer';
    return 'student';
  }

  function getSession() {
    return LMS_DAL.AuthDAL.getActiveSessionUser();
  }
  function setSession(s) {
    lsSet(SESSION_KEY, JSON.stringify({ role: s.role, account: s.account, code: s.code }));
  }
  function clearSession() { lsDel(SESSION_KEY); }
  function authenticate(identifier, password) {
    return LMS_DAL.AuthDAL.login(identifier, password);
  }

  /* ---------- 3. Helpers & Truy vấn quan hệ ---------- */
  const CTX = { role: '', root: '', session: null, classCode: '' };
  const state = { headUsed: false, back: '', key: '', nav: '', showAllDemo: false, breadcrumbOverride: '' };

  const qp = (k, d = '') => new URLSearchParams(location.search).get(k) || d;
  const subjectOf = (c) => DB.subjects.find((s) => s.code === c) || { code: c, name: c, admins: [] };
  const adminOf = (c) => DB.users.find((u) => u.role === 'Quản trị viên' && u.code === c);
  const teacherOf = (c) => DB.users.find((u) => u.role === 'Giảng viên' && u.code === c) || { code: c, name: 'Chưa phân công', account: '', email: '' };
  const studentOf = (mssv) => DB.users.find((u) => u.role === 'Sinh viên' && u.code === mssv);
  const classOf = (c) => DB.classes.find((x) => x.code === c);
  const fmt = (v) => (v == null || v === '' ? '—' : round2(v).toFixed(2));
  const avgOf = (arr) => {
    const v = arr.filter((x) => x != null && !Number.isNaN(Number(x))).map(Number);
    return v.length ? round2(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2) : '—';
  };
  const code = (c) => `<span class="code">${esc(c)}</span>`;

  function myClasses() {
    const s = CTX.session;
    if (!s) return [];
    if (s.role === 'student') return LMS_DAL.CourseClassDAL.listClassesByStudent(s.code, {});
    if (s.role === 'lecturer') return LMS_DAL.CourseClassDAL.listClassesByLecturer(s.code, {});
    return DB.classes;
  }

  function resolveCurrentClass() {
    const requested = qp('c', '');
    const mine = myClasses();
    if (requested) {
      const found = mine.find((c) => c.code === requested);
      if (found) return { cls: found, denied: false };
      return { cls: null, denied: true, requested };
    }
    return { cls: mine[0] || null, denied: false };
  }

  function cur() { return classOf(CTX.classCode) || myClasses()[0] || null; }
  function withClass(href, clsCode = CTX.classCode) {
    if (!clsCode) return href;
    return `${href}${href.includes('?') ? '&' : '?'}c=${encodeURIComponent(clsCode)}`;
  }

  const classItems = (cc) => DB.items.filter((i) => i.classCode === cc);
  const classMaterials = (cc) => DB.materials.filter((m) => m.classCode === cc);
  const classAnnouncements = (cc) => DB.announcements.filter((a) => a.classCode === cc);
  const classForums = (cc) => DB.forums.filter((f) => f.classCode === cc);
  const classPosts = (cc) => DB.posts.filter((p) => p.classCode === cc);
  const classStudents = (cls) => (cls ? cls.studentCodes : []).map((mssv) => studentOf(mssv)).filter(Boolean);
  const classTotalWeight = (cc, excludeCode = '') =>
    classItems(cc)
      .filter((i) => i.code !== excludeCode)
      .reduce((sum, i) => sum + Number(i.weight || 0), 0);

  function getRecord(item, mssv) {
    if (item.kind === 'Quiz') {
      const attempts = DB.quizAttempts
        .filter((a) => a.itemCode === item.code && a.mssv === mssv)
        .sort((a, b) => a.attemptNo - b.attemptNo);
      const last = attempts[attempts.length - 1];
      const finalScore = LMS_DAL.GradebookDAL.computeQuizFinalScore(item.code, mssv);
      return {
        itemCode: item.code,
        mssv,
        status: attempts.length ? 'Đã làm' : 'Chưa làm',
        time: last ? last.startedAt : null,
        content: last ? last.content : null,
        contents: attempts.map((a) => `Lần ${a.attemptNo}: ${a.content}`),
        attempts: attempts.length,
        attemptScores: attempts.map((a) => a.score),
        attemptList: attempts,
        score: finalScore,
      };
    }

    const sub = DB.fileSubmissions.find((x) => x.itemCode === item.code && x.mssv === mssv);
    if (sub) {
      return {
        itemCode: item.code,
        mssv,
        status: sub.status,
        time: sub.submittedAt,
        content: (sub.contents || []).join(' — ') || (sub.score != null && sub.status === 'Chưa nộp' ? '(Chấm trực tiếp)' : null),
        contents: sub.contents || [],
        attempts: sub.status === 'Chưa nộp' ? 0 : 1,
        attemptScores: [],
        attemptList: [],
        score: sub.score,
      };
    }

    return {
      itemCode: item.code,
      mssv,
      status: 'Chưa nộp',
      time: null,
      content: null,
      contents: [],
      attempts: 0,
      attemptScores: [],
      attemptList: [],
      score: null,
    };
  }

  function computeQuizScore(scoring, scores) {
    const valid = (scores || []).filter((x) => x != null && !Number.isNaN(Number(x))).map(Number);
    if (!valid.length) return null;
    if (scoring === 'Trung bình') return round2(valid.reduce((a, b) => a + b, 0) / valid.length);
    return round2(Math.max(...valid));
  }

  function studentClassAvg(classCode, mssv) {
    const enr = DB.enrollments.find((e) => e.classCode === classCode && e.mssv === mssv);
    if (enr && enr.diemTrungBinh != null) return round2(enr.diemTrungBinh).toFixed(2);
    const calc = computeStudentClassAvgOn(DB, classCode, mssv);
    return calc != null ? calc.toFixed(2) : '—';
  }

  function nextSeq(prefix, existingCodes, pad = 2) {
    let max = 0;
    const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d+)$`);
    existingCodes.forEach((c) => {
      const m = re.exec(c);
      if (m) max = Math.max(max, Number(m[1]));
    });
    return `${prefix}${String(max + 1).padStart(pad, '0')}`;
  }

  function sortClasses(arr, mode) {
    const copy = arr.slice();
    if (mode === 'name') {
      return copy.sort((a, b) => subjectOf(a.subject).name.localeCompare(subjectOf(b.subject).name, 'vi'));
    }
    if (mode === 'code') {
      return copy.sort((a, b) => a.code.localeCompare(b.code));
    }
    return copy.sort((a, b) => b.term.localeCompare(a.term) || a.code.localeCompare(b.code));
  }

  function getPostDescendants(rootCode) {
    const out = [];
    const visit = (parentCode) => {
      DB.posts
        .filter((p) => p.parent === parentCode)
        .forEach((child) => {
          visit(child.code);
          out.push(child.code);
        });
    };
    visit(rootCode);
    out.push(rootCode);
    return out;
  }

  function collectPostThreadReplies(postsInClass, rootCode, depth = 1) {
    const out = [];
    postsInClass
      .filter((p) => p.parent === rootCode)
      .sort((a, b) => String(a.time).localeCompare(String(b.time)))
      .forEach((r) => {
        const parentObj = postsInClass.find((x) => x.code === r.parent);
        out.push({ post: r, depth, parentObj });
        out.push(...collectPostThreadReplies(postsInClass, r.code, depth + 1));
      });
    return out;
  }

  /* ---------- 3B. Tầng DAL chuẩn 11 Module (khớp Data_Access_Layer_Updated.docx) ---------- */
  const LMS_DAL = {
    AuthDAL: {
      findAccountForLogin(identifier) {
        const id = String(identifier || '').trim().toLowerCase();
        if (!id) return null;
        // 1. Theo TenTaiKhoan hoặc Email
        let u = DB.users.find((x) => x.account.toLowerCase() === id || x.email.toLowerCase() === id);
        if (u) return u;
        // 2. Theo mã phân lớp: MaCanBo (5 số) -> MaGiangVien (6 số) -> MSSV (6 số)
        u = DB.users.find((x) => x.role === 'Quản trị viên' && x.code.toLowerCase() === id);
        if (u) return u;
        u = DB.users.find((x) => x.role === 'Giảng viên' && x.code.toLowerCase() === id);
        if (u) return u;
        return DB.users.find((x) => x.role === 'Sinh viên' && x.code.toLowerCase() === id) || null;
      },
      login(identifier, password) {
        const id = String(identifier || '').trim();
        const pass = String(password || '');
        if (!id) return { ok: false, error: 'Vui lòng nhập tên tài khoản, email hoặc mã số.' };
        if (!pass) return { ok: false, error: 'Vui lòng nhập mật khẩu.' };
        const u = this.findAccountForLogin(id);
        if (!u) return { ok: false, error: `Không tìm thấy tài khoản "${id}".` };
        if (u.status !== 'Active') {
          return {
            ok: false,
            error: `Tài khoản "${u.account}" (${u.name}) hiện đang bị khóa (Inactive). Vui lòng liên hệ quản trị viên để mở khóa.`,
          };
        }
        if (u.password !== pass) return { ok: false, error: 'Mật khẩu không chính xác.' };
        const role = roleToKey(u.role);
        const sess = { role, account: u.account, code: u.code, name: u.name, user: u };
        setSession(sess);
        return { ok: true, session: sess };
      },
      getActiveSessionUser() {
        const raw = lsGet(SESSION_KEY);
        if (!raw) return null;
        try {
          const s = JSON.parse(raw);
          if (!s || !s.role || !s.account) return null;
          const u = DB.users.find((x) => x.account === s.account);
          if (!u || u.status !== 'Active') return null;
          if (roleToKey(u.role) !== s.role) return null;
          return { role: s.role, account: u.account, code: u.code, name: u.name, user: u };
        } catch (_) {
          return null;
        }
      },
      checkClassAccess({ role, userCode, classCode }) {
        const c = classOf(classCode);
        if (!c) return false;
        if (role === 'student') return c.studentCodes.includes(userCode);
        if (role === 'lecturer') return c.teacherCode === userCode;
        return role === 'admin';
      },
    },

    UserDAL: {
      listUsers({ keyword = '', role = '', status = '' } = {}) {
        const kw = keyword.trim().toLowerCase();
        return DB.users.filter((u) => {
          if (role && u.role !== role) return false;
          if (status && u.status !== status) return false;
          if (kw && !`${u.account} ${u.name} ${u.email} ${u.code}`.toLowerCase().includes(kw)) return false;
          return true;
        });
      },
      listByRole(role) {
        return DB.users.filter((u) => u.role === role);
      },
      getByAccount(tenTaiKhoan) {
        return DB.users.find((x) => x.account === tenTaiKhoan) || null;
      },
      wouldCreateQtvCycle(managerCode, managedCode) {
        if (!managerCode || !managedCode) return false;
        if (managerCode === managedCode) return true;
        // Kiểm tra xem từ managedCode có đường đi tới managerCode trong QUAN_LY_QTV hay không
        const visited = new Set([managedCode]);
        const queue = [managedCode];
        while (queue.length) {
          const curNode = queue.shift();
          for (const [m, sub] of DB.quanLyQtv) {
            if (m === curNode) {
              if (sub === managerCode) return true;
              if (!visited.has(sub)) {
                visited.add(sub);
                queue.push(sub);
              }
            }
          }
        }
        return false;
      },
      createUser({ account, email, ho, ten, password, status, role, code: uCode, phones = [], managerAdminCode = '' }) {
        if (!account || !email || !ho || !ten || !password || !uCode) {
          return { ok: false, error: 'Vui lòng điền đầy đủ thông tin bắt buộc.' };
        }
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
          return { ok: false, error: 'Email không đúng định dạng (ví dụ: ten@domain.com).' };
        }
        if (DB.users.some((u) => u.account.toLowerCase() === account.toLowerCase())) {
          return { ok: false, error: `Tên tài khoản "${account}" đã tồn tại.` };
        }
        if (DB.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
          return { ok: false, error: `Email "${email}" đã tồn tại.` };
        }
        if (DB.users.some((u) => u.role === role && u.code === uCode)) {
          return { ok: false, error: `Mã số "${uCode}" đã tồn tại ở vai trò ${role}.` };
        }
        const normPhones = phones.map(normalizePhone).filter(Boolean);
        for (const p of normPhones) {
          if (!isValidPhone(p)) {
            return { ok: false, error: `Số điện thoại "${p}" không hợp lệ (định dạng +84xxxxxxxxx).` };
          }
        }
        const uniquePhones = Array.from(new Set(normPhones));
        const newUser = {
          account,
          email,
          ho: ho.trim(),
          ten: ten.trim(),
          name: `${ho.trim()} ${ten.trim()}`.trim(),
          role,
          code: uCode,
          phones: uniquePhones,
          status,
          password,
        };
        DB.users.push(newUser);
        if (managerAdminCode) {
          if (role === 'Quản trị viên') DB.quanLyQtv.push([managerAdminCode, uCode]);
          else if (role === 'Giảng viên') DB.quanLyGv.push([managerAdminCode, uCode]);
          else DB.quanLySv.push([managerAdminCode, uCode]);
        }
        saveDB();
        return { ok: true, user: newUser };
      },
      updateUser(account, { ho, ten, status, password, phones, managerAdminCode }, currentActorAccount = '') {
        const u = DB.users.find((x) => x.account === account);
        if (!u) return { ok: false, error: 'Không tìm thấy người dùng.' };
        if (currentActorAccount && account === currentActorAccount && status === 'Inactive') {
          return { ok: false, error: 'Không thể tự khóa tài khoản Quản trị viên đang đăng nhập.' };
        }
        const normPhones = (phones || []).map(normalizePhone).filter(Boolean);
        for (const p of normPhones) {
          if (!isValidPhone(p)) {
            return { ok: false, error: `Số điện thoại "${p}" không hợp lệ (định dạng +84xxxxxxxxx).` };
          }
        }
        if (u.role === 'Quản trị viên' && managerAdminCode !== undefined) {
          if (managerAdminCode) {
            if (managerAdminCode === u.code) {
              return { ok: false, error: 'Quản trị viên không thể tự quản lý chính mình.' };
            }
            if (this.wouldCreateQtvCycle(managerAdminCode, u.code)) {
              return { ok: false, error: `Không thể chọn ${managerAdminCode} làm cấp trên vì sẽ tạo vòng lặp phân cấp quản trị.` };
            }
          }
          DB.quanLyQtv = DB.quanLyQtv.filter(([, sub]) => sub !== u.code);
          if (managerAdminCode) DB.quanLyQtv.push([managerAdminCode, u.code]);
        }
        u.ho = ho.trim();
        u.ten = ten.trim();
        u.name = `${u.ho} ${u.ten}`.trim();
        u.status = status;
        u.phones = Array.from(new Set(normPhones));
        if (password) u.password = password;
        saveDB();
        return { ok: true, user: u };
      },
      toggleStatus(account, currentActorAccount = '') {
        const u = DB.users.find((x) => x.account === account);
        if (!u) return { ok: false, error: 'Không tìm thấy người dùng.' };
        if (currentActorAccount && account === currentActorAccount && u.status === 'Active') {
          return { ok: false, error: 'Không thể tự khóa tài khoản đang đăng nhập.' };
        }
        u.status = u.status === 'Active' ? 'Inactive' : 'Active';
        saveDB();
        return { ok: true, status: u.status };
      },
      updateStudentProfile(account, { ho, ten, password, phones }) {
        const u = DB.users.find((x) => x.account === account && x.role === 'Sinh viên');
        if (!u) return { ok: false, error: 'Không tìm thấy sinh viên.' };
        const normPhones = (phones || []).map(normalizePhone).filter(Boolean);
        for (const p of normPhones) {
          if (!isValidPhone(p)) {
            return { ok: false, error: `Số điện thoại "${p}" không hợp lệ (định dạng +84xxxxxxxxx).` };
          }
        }
        u.ho = ho.trim();
        u.ten = ten.trim();
        u.name = `${u.ho} ${u.ten}`.trim();
        u.phones = Array.from(new Set(normPhones));
        if (password) u.password = password;
        saveDB();
        return { ok: true, user: u };
      },
      deleteUser(account, currentActorAccount = '') {
        const u = DB.users.find((x) => x.account === account);
        if (!u) return { ok: false, error: 'Không tìm thấy người dùng.' };
        if (currentActorAccount && account === currentActorAccount) {
          return { ok: false, error: 'Không thể tự xóa tài khoản đang đăng nhập.' };
        }
        if (u.role === 'Giảng viên') {
          if (DB.classes.some((c) => c.teacherCode === u.code)) {
            return { ok: false, error: `Không thể xóa giảng viên ${u.name} vì đang phụ trách lớp học.` };
          }
          if (
            DB.announcements.some((a) => a.teacherCode === u.code) ||
            DB.materials.some((m) => m.teacherCode === u.code) ||
            DB.items.some((i) => i.teacherCode === u.code) ||
            DB.forums.some((f) => f.teacherCode === u.code) ||
            DB.posts.some((p) => p.teacherCode === u.code)
          ) {
            return { ok: false, error: `Không thể xóa giảng viên ${u.name} vì còn dữ liệu bài tập, học liệu, thông báo hoặc diễn đàn đã tạo.` };
          }
          DB.quanLyGv = DB.quanLyGv.filter(([, g]) => g !== u.code);
        } else if (u.role === 'Sinh viên') {
          DB.fileSubmissions = DB.fileSubmissions.filter((s) => s.mssv !== u.code);
          DB.quizAttempts = DB.quizAttempts.filter((a) => a.mssv !== u.code);
          const svPostCodes = DB.posts.filter((p) => p.mssv === u.code).map((p) => p.code);
          const toDeletePosts = new Set();
          svPostCodes.forEach((pc) => getPostDescendants(pc).forEach((d) => toDeletePosts.add(d)));
          DB.posts = DB.posts.filter((p) => !toDeletePosts.has(p.code));
          DB.enrollments = DB.enrollments.filter((e) => e.mssv !== u.code);
          DB.quanLySv = DB.quanLySv.filter(([, s]) => s !== u.code);
        } else if (u.role === 'Quản trị viên') {
          const allAdmins = DB.users.filter((x) => x.role === 'Quản trị viên');
          if (allAdmins.length <= 1) {
            return { ok: false, error: 'Không thể xóa Quản trị viên cuối cùng của hệ thống.' };
          }
          const soleSub = DB.subjects.find((s) => s.admins.includes(u.code) && s.admins.length <= 1);
          if (soleSub) {
            return { ok: false, error: `Không thể xóa QTV ${u.code} vì đang là người phụ trách duy nhất của môn ${soleSub.code}.` };
          }
          DB.subjects.forEach((s) => { s.admins = s.admins.filter((a) => a !== u.code); });
          DB.quanLyQtv = DB.quanLyQtv.filter(([a, b]) => a !== u.code && b !== u.code);
          DB.quanLyGv = DB.quanLyGv.filter(([a]) => a !== u.code);
          DB.quanLySv = DB.quanLySv.filter(([a]) => a !== u.code);
        }
        DB.users = DB.users.filter((x) => x.account !== account);
        saveDB();
        return { ok: true };
      },
    },

    SubjectDAL: {
      listSubjects() {
        return DB.subjects.map((s) => ({
          ...s,
          classCount: DB.classes.filter((c) => c.subject === s.code).length,
        }));
      },
      getByCode(maMon) {
        return DB.subjects.find((s) => s.code === maMon) || null;
      },
      createSubject({ code: maMon, name: tenMon }, adminCodes) {
        if (!maMon || !tenMon) return { ok: false, error: 'Mã môn học và tên môn học không được để trống.' };
        if (!adminCodes || !adminCodes.length) {
          return { ok: false, error: 'Mỗi môn học bắt buộc phải có ít nhất một quản trị viên quản lý.' };
        }
        if (DB.subjects.some((s) => s.code === maMon)) {
          return { ok: false, error: `Mã môn ${maMon} đã tồn tại.` };
        }
        const sub = { code: maMon, name: tenMon, admins: Array.from(new Set(adminCodes)) };
        DB.subjects.push(sub);
        saveDB();
        return { ok: true, subject: sub };
      },
      updateSubject(maMon, { name: tenMon }, adminCodes) {
        const sub = DB.subjects.find((s) => s.code === maMon);
        if (!sub) return { ok: false, error: 'Không tìm thấy môn học.' };
        if (!adminCodes || !adminCodes.length) {
          return { ok: false, error: 'Môn học phải có ít nhất 1 quản trị viên quản lý.' };
        }
        sub.name = tenMon.trim();
        sub.admins = Array.from(new Set(adminCodes));
        saveDB();
        return { ok: true, subject: sub };
      },
      deleteSubject(maMon) {
        if (DB.classes.some((c) => c.subject === maMon)) {
          return { ok: false, error: `Không thể xóa môn ${maMon} vì đang có lớp học trực thuộc.` };
        }
        DB.subjects = DB.subjects.filter((s) => s.code !== maMon);
        saveDB();
        return { ok: true };
      },
    },

    CourseClassDAL: {
      // Gắn với SP 2.3 (sp_ThongKeLopHocTheoSiSo): lọc WHERE + HAVING COUNT(THAM_GIA.MSSV_2) >= minSiSo
      listAllClasses({ keyword = '', hocKy = '', trangThai = '', minSiSo = 0 } = {}) {
        const kw = keyword.trim().toLowerCase();
        const minN = Math.max(0, Number(minSiSo) || 0);
        return DB.classes
          .map((c) => ({
            ...c,
            siSo: c.studentCodes.length,
            tenMon: subjectOf(c.subject).name,
            tenGiangVien: teacherOf(c.teacherCode).name,
          }))
          .filter((c) => {
            if (hocKy && c.term !== hocKy) return false;
            if (trangThai && c.status !== trangThai) return false;
            if (c.siSo < minN) return false;
            if (kw && !`${c.code} ${c.name} ${c.subject} ${c.tenMon} ${c.tenGiangVien} ${c.teacherCode}`.toLowerCase().includes(kw)) return false;
            return true;
          })
          .sort((a, b) => b.term.localeCompare(a.term) || b.siSo - a.siSo || a.code.localeCompare(b.code));
      },
      listDistinctTerms(classes = DB.classes) {
        return Array.from(new Set(classes.map((c) => c.term))).sort().reverse();
      },
      listClassesByStudent(mssv, { keyword = '', hocKy = '', sortBy = 'term' } = {}) {
        const kw = keyword.trim().toLowerCase();
        const list = DB.classes.filter((c) => {
          if (!c.studentCodes.includes(mssv)) return false;
          if (hocKy && c.term !== hocKy) return false;
          const s = subjectOf(c.subject);
          const t = teacherOf(c.teacherCode);
          if (kw && !`${c.code} ${s.code} ${s.name} ${t.name}`.toLowerCase().includes(kw)) return false;
          return true;
        });
        return sortClasses(list, sortBy);
      },
      listClassesByLecturer(maGiangVien, { keyword = '', hocKy = '', sortBy = 'term' } = {}) {
        const kw = keyword.trim().toLowerCase();
        const list = DB.classes.filter((c) => {
          if (c.teacherCode !== maGiangVien) return false;
          if (hocKy && c.term !== hocKy) return false;
          const s = subjectOf(c.subject);
          if (kw && !`${c.code} ${s.code} ${s.name}`.toLowerCase().includes(kw)) return false;
          return true;
        });
        return sortClasses(list, sortBy);
      },
      getClassDetail(classCode) {
        return classOf(classCode) || null;
      },
      existsClass(subject, term, name) {
        return DB.classes.some((c) => c.subject === subject && c.term === term && c.name === name);
      },
      createClass({ subject, term, name, teacherCode, status = 'Đang học' }, studentCodes = []) {
        if (!subject || !term || !name || !teacherCode) {
          return { ok: false, error: 'Thiếu thông tin tạo lớp học.' };
        }
        if (status !== 'Đang học' && status !== 'Đã kết thúc') {
          return { ok: false, error: 'Trạng thái lớp học phải là "Đang học" hoặc "Đã kết thúc".' };
        }
        if (this.existsClass(subject, term, name)) {
          return { ok: false, error: `Lớp (${subject}, ${term}, ${name}) đã tồn tại!` };
        }
        const clsCode = makeClassCode(subject, term, name);
        const uniqueStudents = Array.from(new Set(studentCodes));
        const cls = {
          code: clsCode,
          subject,
          term,
          name,
          teacherCode,
          status,
          siSo: uniqueStudents.length,
          studentCodes: uniqueStudents,
        };
        DB.classes.push(cls);
        uniqueStudents.forEach((mssv) => {
          DB.enrollments.push({ mssv, classCode: clsCode, subject, term, name, diemTrungBinh: null });
        });
        DB.forums.push({
          code: `${clsCode}_FR01`,
          classCode: clsCode,
          name: 'Diễn đàn Thảo luận Chung',
          teacherCode,
        });
        saveDB();
        return { ok: true, cls };
      },
      updateClass(classCode, { status, teacherCode }, studentCodes = []) {
        const cls = classOf(classCode);
        if (!cls) return { ok: false, error: 'Không tìm thấy lớp học.' };
        cls.status = status === 'Đã kết thúc' ? 'Đã kết thúc' : 'Đang học';
        cls.teacherCode = teacherCode;
        const uniqueStudents = Array.from(new Set(studentCodes));
        // Xóa enrollment và bài làm/bài nộp của SV bị rút khỏi lớp
        DB.enrollments = DB.enrollments.filter((e) => e.classCode !== classCode || uniqueStudents.includes(e.mssv));
        DB.fileSubmissions = DB.fileSubmissions.filter((s) => s.classCode !== classCode || uniqueStudents.includes(s.mssv));
        DB.quizAttempts = DB.quizAttempts.filter((a) => a.classCode !== classCode || uniqueStudents.includes(a.mssv));
        uniqueStudents.forEach((mssv) => {
          if (!DB.enrollments.some((e) => e.classCode === classCode && e.mssv === mssv)) {
            DB.enrollments.push({ mssv, classCode, subject: cls.subject, term: cls.term, name: cls.name, diemTrungBinh: null });
          }
        });
        cls.studentCodes = uniqueStudents;
        saveDB();
        return { ok: true, cls };
      },
      deleteClass(classCode) {
        const itemCodes = DB.items.filter((i) => i.classCode === classCode).map((i) => i.code);
        DB.fileSubmissions = DB.fileSubmissions.filter((s) => s.classCode !== classCode && !itemCodes.includes(s.itemCode));
        DB.quizAttempts = DB.quizAttempts.filter((a) => a.classCode !== classCode && !itemCodes.includes(a.itemCode));
        DB.items = DB.items.filter((i) => i.classCode !== classCode);
        DB.posts = DB.posts.filter((p) => p.classCode !== classCode);
        DB.forums = DB.forums.filter((f) => f.classCode !== classCode);
        DB.announcements = DB.announcements.filter((a) => a.classCode !== classCode);
        DB.materials = DB.materials.filter((m) => m.classCode !== classCode);
        DB.enrollments = DB.enrollments.filter((e) => e.classCode !== classCode);
        DB.classes = DB.classes.filter((c) => c.code !== classCode);
        saveDB();
        return { ok: true };
      },
      listClassMembers(classCode) {
        const cls = classOf(classCode);
        if (!cls) return [];
        return classStudents(cls).map((st) => ({
          ...st,
          diemTrungBinh: studentClassAvg(classCode, st.code),
        }));
      },
    },

    MaterialDAL: {
      listByClass(classCode) {
        return classMaterials(classCode);
      },
      getByCode(classCode, maHocLieu) {
        return DB.materials.find((m) => m.classCode === classCode && m.code === maHocLieu) || null;
      },
      create(classCode, { name, teacherCode }, contents) {
        const cls = classOf(classCode);
        if (!cls || cls.status !== 'Đang học') return { ok: false, error: 'Lớp học đã kết thúc, không thể thay đổi nội dung.' };
        const cleanContents = Array.from(new Set((contents || []).map((x) => x.trim()).filter(Boolean)));
        if (!cleanContents.length) return { ok: false, error: 'Vui lòng nhập ít nhất một nội dung học liệu.' };
        const newCode = nextSeq(`${classCode}_HL`, classMaterials(classCode).map((m) => m.code), 2);
        const obj = { code: newCode, classCode, name: name.trim(), teacherCode, contents: cleanContents };
        DB.materials.push(obj);
        saveDB();
        return { ok: true, material: obj };
      },
      update(classCode, maHocLieu, { name }, contents) {
        const cls = classOf(classCode);
        if (!cls || cls.status !== 'Đang học') return { ok: false, error: 'Lớp học đã kết thúc, không thể thay đổi nội dung.' };
        const obj = this.getByCode(classCode, maHocLieu);
        if (!obj) return { ok: false, error: 'Không tìm thấy học liệu.' };
        const cleanContents = Array.from(new Set((contents || []).map((x) => x.trim()).filter(Boolean)));
        if (!cleanContents.length) return { ok: false, error: 'Vui lòng nhập ít nhất một nội dung học liệu.' };
        obj.name = name.trim();
        obj.contents = cleanContents;
        saveDB();
        return { ok: true, material: obj };
      },
      delete(classCode, maHocLieu) {
        const cls = classOf(classCode);
        if (!cls || cls.status !== 'Đang học') return { ok: false, error: 'Lớp học đã kết thúc, không thể thay đổi nội dung.' };
        DB.materials = DB.materials.filter((m) => !(m.classCode === classCode && m.code === maHocLieu));
        saveDB();
        return { ok: true };
      },
    },

    AnnouncementDAL: {
      listByClass(classCode) {
        return classAnnouncements(classCode);
      },
      getByCode(classCode, maThongBao) {
        return DB.announcements.find((a) => a.classCode === classCode && a.code === maThongBao) || null;
      },
      create(classCode, { title, teacherCode }, contents) {
        const cls = classOf(classCode);
        if (!cls || cls.status !== 'Đang học') return { ok: false, error: 'Lớp học đã kết thúc, không thể thay đổi nội dung.' };
        const cleanContents = Array.from(new Set((contents || []).map((x) => x.trim()).filter(Boolean)));
        if (!cleanContents.length) return { ok: false, error: 'Vui lòng nhập ít nhất một nội dung thông báo.' };
        const newCode = nextSeq(`${classCode}_TB`, classAnnouncements(classCode).map((a) => a.code), 2);
        const obj = { code: newCode, classCode, title: title.trim(), teacherCode, contents: cleanContents };
        DB.announcements.push(obj);
        saveDB();
        return { ok: true, announcement: obj };
      },
      update(classCode, maThongBao, { title }, contents) {
        const cls = classOf(classCode);
        if (!cls || cls.status !== 'Đang học') return { ok: false, error: 'Lớp học đã kết thúc, không thể thay đổi nội dung.' };
        const obj = this.getByCode(classCode, maThongBao);
        if (!obj) return { ok: false, error: 'Không tìm thấy thông báo.' };
        const cleanContents = Array.from(new Set((contents || []).map((x) => x.trim()).filter(Boolean)));
        if (!cleanContents.length) return { ok: false, error: 'Vui lòng nhập ít nhất một nội dung thông báo.' };
        obj.title = title.trim();
        obj.contents = cleanContents;
        saveDB();
        return { ok: true, announcement: obj };
      },
      delete(classCode, maThongBao) {
        const cls = classOf(classCode);
        if (!cls || cls.status !== 'Đang học') return { ok: false, error: 'Lớp học đã kết thúc, không thể thay đổi nội dung.' };
        DB.announcements = DB.announcements.filter((a) => !(a.classCode === classCode && a.code === maThongBao));
        saveDB();
        return { ok: true };
      },
    },

    AssignmentDAL: {
      // Gắn với SP 2.3 (sp_TimKiemBaiTapTheoLop) + Mục 3.2
      listByClass(classCode, { kind = 'ALL', keyword = '', sortBy = 'deadline_asc' } = {}) {
        const kw = keyword.trim().toLowerCase();
        const filtered = DB.items.filter((i) => {
          if (i.classCode !== classCode) return false;
          if (kind && kind !== 'ALL' && i.kind !== kind) return false;
          if (kw && !`${i.code} ${i.name} ${i.desc || ''}`.toLowerCase().includes(kw)) return false;
          return true;
        });
        return filtered.sort((a, b) => {
          if (sortBy === 'deadline_desc') return String(b.deadline).localeCompare(String(a.deadline));
          if (sortBy === 'posted_desc') return String(b.posted).localeCompare(String(a.posted));
          if (sortBy === 'weight_desc') return Number(b.weight) - Number(a.weight) || String(a.deadline).localeCompare(String(b.deadline));
          if (sortBy === 'name_asc') return String(a.name).localeCompare(String(b.name), 'vi');
          return String(a.deadline).localeCompare(String(b.deadline));
        });
      },
      getDetail(classCode, maBaiTap) {
        return DB.items.find((i) => i.classCode === classCode && i.code === maBaiTap) || null;
      },
      // Gắn với Mục 2.1 (sp_ThemBaiTap) & Trigger trg_bai_tap_tong_trong_so
      create(classCode, baseData, kind, quizConfig = {}, attachments = []) {
        const cls = classOf(classCode);
        if (!cls) return { ok: false, error: 'Lớp học phần không tồn tại.' };
        if (cls.status !== 'Đang học') {
          return { ok: false, error: `Lớp ${cls.subject} (${cls.name}) đã kết thúc, không thể thêm bài tập mới.` };
        }
        if (!baseData.name || !baseData.name.trim()) {
          return { ok: false, error: 'Tên bài tập không được để trống.' };
        }
        if (!baseData.posted || !baseData.deadline || baseData.deadline <= baseData.posted) {
          return { ok: false, error: 'Hạn nộp phải diễn ra sau thời gian đăng.' };
        }
        const weight = Number(baseData.weight);
        if (Number.isNaN(weight) || weight <= 0 || weight > 100) {
          return { ok: false, error: 'Trọng số bài tập phải lớn hơn 0% và tối đa 100%.' };
        }
        const currentTotal = classTotalWeight(classCode);
        if (currentTotal + weight > 100 + 1e-6) {
          return {
            ok: false,
            error: `Tổng trọng số của lớp sẽ thành ${(currentTotal + weight).toFixed(2)}% (vượt quá 100%). Còn lại tối đa ${(100 - currentTotal).toFixed(2)}%.`,
          };
        }
        let quizFields = {};
        if (kind === 'Quiz') {
          const duration = Number(quizConfig.duration || 0);
          const maxAttempts = Number(quizConfig.maxAttempts || 1);
          const scoring = quizConfig.scoring;
          if (!Number.isInteger(duration) || duration < 0) {
            return { ok: false, error: 'Thời lượng Quiz phải là số nguyên >= 0 (0 là không giới hạn).' };
          }
          if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
            return { ok: false, error: 'Số lần làm tối đa của Quiz phải >= 1.' };
          }
          if (scoring !== 'Lần cao nhất' && scoring !== 'Trung bình') {
            return { ok: false, error: 'Cách tính điểm Quiz không hợp lệ.' };
          }
          quizFields = { duration, maxAttempts, scoring };
        }
        const newCode = nextSeq(`${classCode}_BT`, classItems(classCode).map((x) => x.code), 2);
        const cleanAtt = Array.from(new Set((attachments || []).map((x) => x.trim()).filter(Boolean)));
        const created = {
          code: newCode,
          classCode,
          kind,
          name: baseData.name.trim(),
          desc: (baseData.desc || '').trim(),
          posted: baseData.posted,
          deadline: baseData.deadline,
          weight,
          teacherCode: baseData.teacherCode || cls.teacherCode,
          attachments: cleanAtt,
          ...quizFields,
        };
        DB.items.push(created);
        saveDB();
        return { ok: true, item: created };
      },
      // Gắn với Mục 2.1 (sp_CapNhatBaiTap) + Trigger 2.2.2 DiemTrungBinh
      update(classCode, maBaiTap, baseData, quizConfig = {}, attachments = []) {
        const cls = classOf(classCode);
        const it = this.getDetail(classCode, maBaiTap);
        if (!cls || !it) return { ok: false, error: 'Không tìm thấy bài tập cần cập nhật.' };
        if (cls.status !== 'Đang học') {
          return { ok: false, error: `Lớp ${cls.subject} (${cls.name}) đã kết thúc, không được chỉnh sửa bài tập.` };
        }
        if (!baseData.name || !baseData.name.trim()) {
          return { ok: false, error: 'Tên bài tập không được để trống.' };
        }
        if (!baseData.posted || !baseData.deadline || baseData.deadline <= baseData.posted) {
          return { ok: false, error: 'Hạn nộp phải diễn ra sau thời gian đăng.' };
        }
        const weight = Number(baseData.weight);
        if (Number.isNaN(weight) || weight <= 0 || weight > 100) {
          return { ok: false, error: 'Trọng số phải lớn hơn 0% và tối đa 100%.' };
        }
        const otherTotal = classTotalWeight(classCode, maBaiTap);
        if (otherTotal + weight > 100 + 1e-6) {
          return {
            ok: false,
            error: `Tổng trọng số của lớp sẽ thành ${(otherTotal + weight).toFixed(2)}% (vượt quá 100%).`,
          };
        }
        if (it.kind === 'Quiz') {
          const duration = Number(quizConfig.duration || 0);
          const maxAttempts = Number(quizConfig.maxAttempts || 1);
          const scoring = quizConfig.scoring;
          if (!Number.isInteger(duration) || duration < 0) {
            return { ok: false, error: 'Thời lượng Quiz phải >= 0.' };
          }
          if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
            return { ok: false, error: 'Số lần làm tối đa phải >= 1.' };
          }
          if (scoring !== 'Lần cao nhất' && scoring !== 'Trung bình') {
            return { ok: false, error: 'Cách tính điểm Quiz không hợp lệ.' };
          }
          it.duration = duration;
          it.maxAttempts = maxAttempts;
          it.scoring = scoring;
        }
        it.name = baseData.name.trim();
        it.desc = (baseData.desc || '').trim();
        it.posted = baseData.posted;
        it.deadline = baseData.deadline;
        it.weight = weight;
        it.attachments = Array.from(new Set((attachments || []).map((x) => x.trim()).filter(Boolean)));
        saveDB();
        return { ok: true, item: it };
      },
      delete(classCode, maBaiTap) {
        const cls = classOf(classCode);
        const it = this.getDetail(classCode, maBaiTap);
        if (!cls || !it) return { ok: false, error: 'Bài tập không tồn tại.' };
        if (cls.status === 'Đã kết thúc') {
          return { ok: false, error: `Không được xóa bài tập của lớp đã kết thúc (${cls.subject} · ${cls.name}).` };
        }
        const hasGradedQuiz = DB.quizAttempts.some((a) => a.itemCode === maBaiTap && a.score != null);
        const hasGradedFile = DB.fileSubmissions.some((s) => s.itemCode === maBaiTap && s.score != null);
        if (hasGradedQuiz || hasGradedFile) {
          return {
            ok: false,
            error: `Không thể xóa "${shortTitle(it.name)}" vì đã có sinh viên được chấm điểm.`,
          };
        }
        DB.quizAttempts = DB.quizAttempts.filter((a) => a.itemCode !== maBaiTap);
        DB.fileSubmissions = DB.fileSubmissions.filter((s) => s.itemCode !== maBaiTap);
        DB.items = DB.items.filter((i) => !(i.classCode === classCode && i.code === maBaiTap));
        saveDB();
        return { ok: true };
      },
    },

    SubmissionAndQuizDAL: {
      getFileSubmission(classCode, maBaiTap, mssv) {
        return DB.fileSubmissions.find((s) => s.classCode === classCode && s.itemCode === maBaiTap && s.mssv === mssv) || null;
      },
      upsertFileSubmission(classCode, maBaiTap, mssv, { thoiGianNop }, contents) {
        const cls = classOf(classCode);
        const item = LMS_DAL.AssignmentDAL.getDetail(classCode, maBaiTap);
        if (!cls || !item || item.kind !== 'Bài nộp') {
          return { ok: false, error: 'Không tìm thấy bài tập nộp file.' };
        }
        if (cls.status !== 'Đang học') {
          return { ok: false, error: `Lớp ${cls.subject} (${cls.name}) đã kết thúc, không thể nộp hoặc sửa bài nộp.` };
        }
        if (isNotOpenYet(item.posted)) {
          return { ok: false, error: 'Bài tập chưa đến thời gian mở nộp.' };
        }
        if (!cls.studentCodes.includes(mssv)) {
          return { ok: false, error: 'Sinh viên không thuộc lớp học phần này.' };
        }
        const existingSub = this.getFileSubmission(classCode, maBaiTap, mssv);
        if (existingSub && existingSub.score != null) {
          return { ok: false, error: 'Bài nộp đã được chấm điểm, không thể chỉnh sửa.' };
        }
        const cleanContents = Array.from(new Set((contents || []).map((x) => x.trim()).filter(Boolean)));
        if (!cleanContents.length) {
          return { ok: false, error: 'Vui lòng nhập nội dung bài nộp hoặc đính kèm ít nhất một tệp.' };
        }
        const status = thoiGianNop <= item.deadline ? 'Đã nộp' : 'Nộp trễ';
        let sub = existingSub;
        if (!sub) {
          sub = { mssv, classCode, itemCode: maBaiTap, status, submittedAt: thoiGianNop, score: null, contents: cleanContents };
          DB.fileSubmissions.push(sub);
        } else {
          sub.status = status;
          sub.submittedAt = thoiGianNop;
          sub.contents = cleanContents;
        }
        saveDB();
        return { ok: true, submission: sub };
      },
      deleteFileSubmission(classCode, maBaiTap, mssv) {
        const cls = classOf(classCode);
        if (!cls || cls.status !== 'Đang học') {
          return { ok: false, error: 'Không thể xóa bài nộp khi lớp đã kết thúc.' };
        }
        const sub = this.getFileSubmission(classCode, maBaiTap, mssv);
        if (!sub) return { ok: false, error: 'Chưa có bài nộp để xóa.' };
        if (sub.score != null) {
          return { ok: false, error: 'Bài nộp đã được giảng viên chấm điểm, không thể loại bỏ.' };
        }
        DB.fileSubmissions = DB.fileSubmissions.filter((s) => !(s.classCode === classCode && s.itemCode === maBaiTap && s.mssv === mssv));
        saveDB();
        return { ok: true };
      },
      listQuizAttempts(classCode, maBaiTap, mssv) {
        return DB.quizAttempts
          .filter((a) => a.classCode === classCode && a.itemCode === maBaiTap && a.mssv === mssv)
          .sort((a, b) => a.attemptNo - b.attemptNo);
      },
      createQuizAttempt(classCode, maBaiTap, mssv, { thoiGianBatDau, noiDungBaiLam, diemSo }) {
        const cls = classOf(classCode);
        const q = LMS_DAL.AssignmentDAL.getDetail(classCode, maBaiTap);
        if (!cls || !q || q.kind !== 'Quiz') return { ok: false, error: 'Không tìm thấy bài Quiz.' };
        if (cls.status !== 'Đang học') {
          return { ok: false, error: `Lớp ${cls.subject} (${cls.name}) đã kết thúc, không thể làm Quiz.` };
        }
        if (isNotOpenYet(q.posted)) {
          return { ok: false, error: 'Bài Quiz chưa đến thời gian mở.' };
        }
        if (isOverdue(q.deadline)) {
          return { ok: false, error: 'Bài Quiz đã quá hạn làm bài.' };
        }
        if (!cls.studentCodes.includes(mssv)) {
          return { ok: false, error: 'Sinh viên không thuộc danh sách lớp.' };
        }
        const existing = this.listQuizAttempts(classCode, maBaiTap, mssv);
        if (existing.length >= q.maxAttempts) {
          return { ok: false, error: `Bạn đã hết ${q.maxAttempts} lượt làm bài cho Quiz này.` };
        }
        const nextNo = existing.length + 1;
        const attempt = {
          mssv,
          classCode,
          itemCode: maBaiTap,
          attemptNo: nextNo,
          startedAt: thoiGianBatDau || nowStr(true),
          content: noiDungBaiLam,
          score: diemSo != null ? round2(diemSo) : null,
        };
        DB.quizAttempts.push(attempt);
        saveDB();
        return { ok: true, attempt };
      },
      saveGradesBatch(classCode, maBaiTap, gradesByMssv) {
        const cls = classOf(classCode);
        const item = LMS_DAL.AssignmentDAL.getDetail(classCode, maBaiTap);
        if (!cls || !item) return { ok: false, error: 'Không tìm thấy lớp hoặc bài tập.' };
        if (cls.status !== 'Đang học') {
          return { ok: false, error: 'Lớp học đã kết thúc, bảng điểm đã khóa.' };
        }
        for (const [mssv, raw] of Object.entries(gradesByMssv)) {
          if (raw && typeof raw === 'object' && raw.attempts) {
            for (const valRaw of Object.values(raw.attempts)) {
              if (valRaw === '' || valRaw == null) continue;
              const num = Number(valRaw);
              if (Number.isNaN(num) || num < 0 || num > 10) {
                return { ok: false, error: `Điểm của sinh viên ${mssv} phải nằm trong khoảng 0.00 đến 10.00.` };
              }
            }
          } else {
            if (raw === '' || raw == null) continue;
            const num = Number(raw);
            if (Number.isNaN(num) || num < 0 || num > 10) {
              return { ok: false, error: `Điểm của sinh viên ${mssv} phải nằm trong khoảng 0.00 đến 10.00.` };
            }
          }
        }
        Object.entries(gradesByMssv).forEach(([mssv, raw]) => {
          if (item.kind === 'Bài nộp') {
            const val = raw === '' || raw == null ? null : round2(raw);
            const sub = this.getFileSubmission(classCode, maBaiTap, mssv);
            if (sub) {
              sub.score = val;
            } else if (val != null) {
              // Tuân thủ chk_nop_bai_thoi_gian: Chưa nộp -> ThoiGianNop = NULL
              DB.fileSubmissions.push({
                mssv,
                classCode,
                itemCode: maBaiTap,
                status: 'Chưa nộp',
                submittedAt: null,
                score: val,
                contents: [],
              });
            }
          } else {
            const attempts = this.listQuizAttempts(classCode, maBaiTap, mssv);
            if (raw && typeof raw === 'object' && raw.attempts) {
              Object.entries(raw.attempts).forEach(([no, valRaw]) => {
                const att = attempts.find((a) => String(a.attemptNo) === String(no));
                if (att) att.score = valRaw === '' || valRaw == null ? null : round2(valRaw);
              });
            } else {
              const val = raw === '' || raw == null ? null : round2(raw);
              if (attempts.length) {
                attempts.forEach((a) => { a.score = val; });
              } else if (val != null) {
                DB.quizAttempts.push({
                  mssv,
                  classCode,
                  itemCode: maBaiTap,
                  attemptNo: 1,
                  startedAt: nowStr(true),
                  content: 'Chấm trực tiếp',
                  score: val,
                });
              }
            }
          }
        });
        saveDB();
        return { ok: true };
      },
    },

    // Gắn với 2 Stored Functions Mục 2.4 & Trigger 2.2.2 DiemTrungBinh (TV4)
    GradebookDAL: {
      computeQuizFinalScore(maBaiTap, mssv) {
        const val = computeQuizScoreOn(DB, maBaiTap, mssv);
        return val != null ? round2(val) : null;
      },
      computeStudentClassAvg(classCode, mssv) {
        return computeStudentClassAvgOn(DB, classCode, mssv);
      },
      getStudentGradeReport(classCode, mssv) {
        const cls = classOf(classCode);
        const st = studentOf(mssv);
        if (!cls || !st) return null;
        const items = LMS_DAL.AssignmentDAL.listByClass(classCode, { sortBy: 'posted_asc' }).sort((a, b) =>
          String(a.posted).localeCompare(String(b.posted)) || a.code.localeCompare(b.code)
        );
        const rows = items.map((it) => {
          const rec = getRecord(it, mssv);
          return { item: it, rec };
        });
        const avg = this.computeStudentClassAvg(classCode, mssv);
        return { cls, student: st, rows, diemTrungBinh: avg };
      },
      getClassGradebook(classCode) {
        const cls = classOf(classCode);
        if (!cls) return null;
        const items = classItems(classCode).slice().sort((a, b) => String(a.posted).localeCompare(String(b.posted)));
        const students = classStudents(cls);
        return { cls, items, students };
      },
      computeStudentOverallGPA(mssv) {
        const list = DB.enrollments.filter((e) => e.mssv === mssv);
        const graded = list.filter((e) => e.diemTrungBinh != null).map((e) => Number(e.diemTrungBinh));
        return {
          tongSoLopThamGia: list.length,
          soLopDaCoDiem: graded.length,
          gpa: graded.length ? round2(graded.reduce((a, b) => a + b, 0) / graded.length).toFixed(2) : '—',
        };
      },
    },

    ForumDAL: {
      listForumsByClass(classCode) {
        return classForums(classCode);
      },
      createForum(classCode, { name, teacherCode }) {
        const cls = classOf(classCode);
        if (!cls) return { ok: false, error: 'Không tìm thấy lớp học.' };
        if (cls.status !== 'Đang học') return { ok: false, error: 'Lớp học đã kết thúc, diễn đàn ở chế độ chỉ xem.' };
        if (!name || !name.trim()) return { ok: false, error: 'Vui lòng nhập tên diễn đàn.' };
        const newCode = nextSeq(`${classCode}_FR`, classForums(classCode).map((f) => f.code), 2);
        const obj = { code: newCode, classCode, name: name.trim(), teacherCode };
        DB.forums.push(obj);
        saveDB();
        return { ok: true, forum: obj };
      },
      createPost(classCode, forumCode, { title, content, session, parent = null }) {
        const cls = classOf(classCode);
        if (!cls || cls.status !== 'Đang học') return { ok: false, error: 'Lớp học đã kết thúc, diễn đàn ở chế độ chỉ xem.' };
        const postCode = nextSeq(`${forumCode}_`, DB.posts.filter((p) => p.forum === forumCode).map((p) => p.code), 2);
        const isLect = session.role === 'lecturer';
        const post = {
          code: postCode,
          forum: forumCode,
          classCode,
          title: title.trim(),
          content: content.trim(),
          time: nowStr(true),
          teacherCode: isLect ? session.code : null,
          mssv: isLect ? null : session.code,
          authorAccount: session.account,
          author: session.name,
          parent: parent || null,
        };
        DB.posts.push(post);
        saveDB();
        return { ok: true, post };
      },
      updatePost(postCode, authorAccount, { title, content }) {
        const p = DB.posts.find((x) => x.code === postCode);
        if (!p || p.authorAccount !== authorAccount) {
          return { ok: false, error: 'Bạn chỉ được sửa bài viết do chính mình đăng.' };
        }
        const cls = classOf(p.classCode);
        if (!cls || cls.status !== 'Đang học') return { ok: false, error: 'Lớp học đã kết thúc, diễn đàn ở chế độ chỉ xem.' };
        p.title = title.trim();
        p.content = content.trim();
        saveDB();
        return { ok: true, post: p };
      },
      deletePost(postCode) {
        const target = DB.posts.find((p) => p.code === postCode);
        if (target) {
          const cls = classOf(target.classCode);
          if (!cls || cls.status !== 'Đang học') return { ok: false, error: 'Lớp học đã kết thúc, diễn đàn ở chế độ chỉ xem.' };
        }
        const delSet = new Set(getPostDescendants(postCode));
        DB.posts = DB.posts.filter((p) => !delSet.has(p.code));
        saveDB();
        return { ok: true, deletedCount: delSet.size };
      },
    },

    DashboardNotificationDAL: {
      getAdminStats() {
        return {
          subjects: DB.subjects.length,
          classes: DB.classes.length,
          admins: DB.users.filter((u) => u.role === 'Quản trị viên').length,
          lecturers: DB.users.filter((u) => u.role === 'Giảng viên').length,
          students: DB.users.filter((u) => u.role === 'Sinh viên').length,
          inactive: DB.users.filter((u) => u.status === 'Inactive').length,
        };
      },
      getStudentTimeline(mssv) {
        const out = [];
        DB.classes
          .filter((c) => c.studentCodes.includes(mssv) && c.status === 'Đang học')
          .forEach((c) => {
            classItems(c.code).forEach((it) => {
              const rec = getRecord(it, mssv);
              if (it.kind === 'Quiz') {
                if (rec.status === 'Chưa làm' && !isOverdue(it.deadline)) out.push({ cls: c, item: it, rec });
              } else if (rec.status === 'Chưa nộp') {
                out.push({ cls: c, item: it, rec });
              }
            });
          });
        return out.sort((a, b) => String(a.item.deadline).localeCompare(String(b.item.deadline)));
      },
      getLecturerPendingGrading(teacherCode) {
        const out = [];
        DB.classes
          .filter((c) => c.teacherCode === teacherCode && c.status === 'Đang học')
          .forEach((c) => {
            classItems(c.code).forEach((it) => {
              const cnt = classStudents(c).filter((st) => {
                const rec = getRecord(it, st.code);
                return rec.status !== 'Chưa nộp' && rec.status !== 'Chưa làm' && rec.score == null;
              }).length;
              if (cnt > 0) out.push({ cls: c, item: it, count: cnt });
            });
          });
        return out;
      },
    },
  };
  window.LMS_DAL = LMS_DAL;

  /* ---------- 4. Helper dựng giao diện chuẩn BK-LMS ---------- */
  const btnCls = (cls) => {
    const t = String(cls).split(/\s+/).filter(Boolean);
    const sz = t.includes('sm') ? ' btn-sm' : '';
    if (t.includes('teal')) return 'btn btn-teal' + sz;
    if (t.includes('primary')) return 'btn btn-primary' + sz;
    if (t.includes('sm')) return 'btn btn-link btn-sm px-1' + (t.includes('danger') ? ' text-danger' : '');
    if (t.includes('danger')) return 'btn btn-outline-danger';
    return 'btn btn-secondary';
  };
  const badge = (t, k = 'bg-secondary') => `<span class="badge ${k}">${esc(t)}</span>`;
  const sbadge = (s) => {
    const ok = ['Active', 'Đang học', 'Đang mở', 'Đã nộp', 'Đã làm', 'Đã chấm điểm', 'Đúng hạn'];
    const warn = ['Inactive', 'Chưa nộp', 'Chưa làm', 'Chưa chấm điểm'];
    const bad = ['Nộp trễ', 'Quá hạn', 'Đã đóng'];
    return badge(s, ok.includes(s) ? 'bg-success' : warn.includes(s) ? 'bg-warning text-dark' : bad.includes(s) ? 'bg-danger' : 'bg-secondary');
  };

  const ROLES = {
    admin: {
      label: 'Quản trị viên',
      home: 'admin/dashboard.html',
      nav: [
        ['Bảng điều khiển', 'dashboard.html', 'dashboard'],
        ['Môn học', 'subjects.html', 'subjects'],
        ['Lớp học', 'courses.html', 'courses'],
        ['Tạo lớp học', 'course-create.html', 'course-create'],
        ['Người dùng', 'users.html', 'users'],
        ['Tạo người dùng', 'user-create.html', 'user-create'],
      ],
    },
    student: {
      label: 'Sinh viên',
      home: 'student/courses.html',
      nav: [
        ['Các khóa học của tôi', 'courses.html', 'courses'],
        ['Hồ sơ cá nhân', 'profile.html', 'profile'],
      ],
    },
    lecturer: {
      label: 'Giảng viên',
      home: 'lecturer/courses.html',
      nav: [['Các lớp đang dạy', 'courses.html', 'courses']],
    },
  };

  const COURSE_TABS = {
    student: [
      ['Khóa học', 'course.html', 'course'],
      ['Học liệu', 'materials.html', 'materials'],
      ['Thông báo', 'announcements.html', 'announcements'],
      ['Bài tập & Quiz', 'quizzes.html', 'quizzes'],
      ['Điểm số', 'grades.html', 'grades'],
      ['Diễn đàn', 'forum.html', 'forum'],
    ],
    lecturer: [
      ['Khóa học', 'course.html', 'course'],
      ['Thành viên', 'members.html', 'members'],
      ['Học liệu & thông báo', 'materials.html', 'materials'],
      ['Bài tập & Quiz', 'assignments.html', 'assignments'],
      ['Chấm điểm', 'submissions.html', 'submissions'],
      ['Bảng điểm', 'gradebook.html', 'gradebook'],
      ['Diễn đàn', 'forum.html', 'forum'],
    ],
  };

  const SITEMAP = [
    ['Quản trị viên', 'admin', [
      ['dashboard', 'Bảng điều khiển'], ['subjects', 'Môn học'], ['subject-create', 'Tạo / sửa môn học'],
      ['courses', 'Danh sách lớp học'], ['course-create', 'Tạo lớp học'], ['course-edit', 'Sửa lớp học'],
      ['users', 'Quản lý người dùng'], ['user-create', 'Tạo người dùng'], ['user-edit', 'Sửa người dùng'],
    ]],
    ['Sinh viên', 'student', [
      ['courses', 'Các khóa học của tôi'], ['course', 'Trang lớp học'], ['materials', 'Học liệu'],
      ['announcements', 'Thông báo'], ['quizzes', 'Bài tập & Quiz'], ['quiz-intro', 'Chi tiết quiz'], ['quiz', 'Làm bài quiz'],
      ['submit', 'Nộp bài tập'], ['submit-success', 'Nộp bài thành công'], ['grades', 'Điểm số'],
      ['forum', 'Diễn đàn'], ['forum-post', 'Chi tiết bài viết'], ['forum-post-edit', 'Sửa bài đăng'], ['profile', 'Hồ sơ cá nhân'],
    ]],
    ['Giảng viên', 'lecturer', [
      ['courses', 'Các lớp đang dạy'], ['course', 'Trang lớp học'], ['members', 'Thành viên lớp'],
      ['materials', 'Học liệu & thông báo'], ['material-form', 'Tạo / sửa học liệu & thông báo'],
      ['assignments', 'Bài tập & Quiz'], ['assignment-form', 'Tạo / sửa bài tập & quiz'],
      ['submissions', 'Chấm điểm bài nộp'], ['gradebook', 'Bảng điểm lớp'], ['grade-detail', 'Chi tiết điểm sinh viên'],
      ['forum', 'Diễn đàn'], ['forum-post', 'Chi tiết bài viết'], ['forum-post-edit', 'Sửa bài đăng'],
    ]],
  ];

  // Breadcrumb mũi tên xanh kiểu BK-LMS
  const breadcrumb = (title, extraCrumbs = []) => {
    const role = CTX.role;
    if (!role || !ROLES[role]) return '';
    const home = role === 'admin' ? 'dashboard.html' : 'courses.html';
    const items = [[ROLES[role].label, home]];
    const inCourse = COURSE_TABS[role] && state.nav === 'courses' && state.key !== 'courses';
    const c = cur();
    if (inCourse && c) {
      const s = subjectOf(c.subject);
      const courseLabel = `${shortTitle(s.name)} (${c.name})`;
      if (state.key !== 'course') {
        items.push([courseLabel, withClass('course.html', c.code)]);
      } else {
        title = courseLabel;
      }
    }
    extraCrumbs.forEach((ec) => items.push(ec));
    const plainTitle = state.breadcrumbOverride || String(title).replace(/<[^>]*>/g, '').trim();
    const lis = items.map(([t, h]) => `<li><a href="${h}">${esc(t)}</a></li>`).join('');
    return `<nav aria-label="Đường dẫn"><ol class="bk-breadcrumb">${lis}<li class="active" aria-current="page">${esc(plainTitle)}</li></ol></nav>`;
  };

  const head = (title, sub = '', actions = '', extraCrumbs = []) => {
    if (state.headUsed) {
      return `<div class="d-flex flex-wrap align-items-center mb-2 gap-2"><h2 class="h3 me-auto mb-0">${title}</h2>${actions ? `<div class="d-flex gap-2 flex-wrap">${actions}</div>` : ''}</div>${sub ? `<div class="text-muted mb-3">${sub}</div>` : ''}`;
    }
    state.headUsed = true;
    const back = state.back;
    state.back = '';
    return `<header id="page-header" class="header-maxwidth d-print-none"><div class="w-100">
      <div class="d-flex flex-wrap"><div id="page-navbar">${breadcrumb(title, extraCrumbs)}</div></div>
      <div class="d-flex flex-wrap align-items-center gap-2"><div class="me-auto d-flex flex-column">
        <div class="page-context-header d-flex flex-wrap align-items-center mb-1"><div class="page-header-headings"><h1 class="h2 mb-0">${title}</h1></div></div>
        ${sub ? `<div class="text-muted">${sub}</div>` : ''}${back}
      </div><div class="header-actions-container ms-auto d-flex gap-2 flex-wrap">${actions}</div></div></div></header><!--hdr-end-->`;
  };

  const card = (html, extra = '') => `<div class="card mb-3 ${extra}"><div class="card-body">${html}</div></div>`;
  const isScoreCol = (heads, rows, i) => {
    const headObj = heads[i];
    const headTxt = typeof headObj === 'object' ? headObj.label : headObj;
    const txt = (c) => String(c).replace(/<[^>]*>/g, '').trim();
    if (typeof headObj === 'object' && headObj.numeric) return true;
    if (/^(Điểm|Sĩ số|Số sinh viên|Số lần|Phản hồi|Số lớp|Trọng số|Phần trăm)/.test(txt(headTxt))) return true;
    const cells = rows.map((r) => txt(Array.isArray(r) ? r[i] : r.cells[i]));
    return cells.length > 0 && cells.every((c) => /^\d+\.\d{2}$|^—$/.test(c)) && cells.some((c) => c !== '—');
  };
  const table = (heads, rows, opts = {}) => {
    const num = heads.map((_, i) => isScoreCol(heads, rows, i));
    const idAttr = opts.id ? ` id="${opts.id}"` : '';
    const emptyText = opts.empty || 'Chưa có dữ liệu.';
    const body = rows.length
      ? rows
          .map((r) => {
            const cells = Array.isArray(r) ? r : r.cells;
            const attrs = Array.isArray(r) ? '' : r.attrs || '';
            return `<tr${attrs}>${cells
              .map((c, i) => `<td class="cell${num[i] ? ' text-end' : ''}${String(c).replace(/<[^>]*>/g, '').length <= 14 ? ' nowrap' : ''}">${c}</td>`)
              .join('')}</tr>`;
          })
          .join('')
      : `<tr><td colspan="${heads.length}" class="text-muted py-3">${esc(emptyText)}</td></tr>`;
    return `<div class="table-responsive"><table class="generaltable table table-hover"${idAttr}><thead><tr>${heads
      .map((h, i) => {
        const isObj = h && typeof h === 'object';
        const lbl = isObj ? h.label : h;
        const wrapCls = isObj && h.wrap ? ' col-wrap' : '';
        const titleAttr = isObj && h.title ? ` title="${esc(h.title)}"` : '';
        return `<th class="header${num[i] ? ' text-end' : ''}${wrapCls}"${titleAttr} scope="col">${lbl}</th>`;
      })
      .join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  };

  const meta = (pairs) => `<dl class="meta">${pairs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const btn = (label, cls = '', href = '') =>
    href ? `<a class="${btnCls(cls)}" href="${href}">${label}</a>` : `<button class="${btnCls(cls)}" type="button">${label}</button>`;
  const statTile = (label, value) => `<div class="stat-tile"><span>${label}</span><strong>${value}</strong></div>`;
  const list = (items, empty = 'Chưa có mục nào.') =>
    items.length
      ? `<ul class="list-group list-group-flush">${items.map((i) => `<li class="list-group-item px-0">${i}</li>`).join('')}</ul>`
      : `<p class="text-muted mb-0">${esc(empty)}</p>`;
  const field = (label, control, hint = '') =>
    `<div class="mb-3 row fitem"><div class="col-md-3 col-form-label d-flex pb-0 pe-md-0"><label class="d-inline word-break">${label}</label></div><div class="col-md-9 felement">${control}${hint ? `<div class="form-text">${hint}</div>` : ''}</div></div>`;
  const backLink = (href, label) => `<div class="mt-2"><a href="${href}">← Quay lại: ${label}</a></div>`;
  const crumb = (href, label) => {
    if (!state.headUsed) { state.back = backLink(href, label); return ''; }
    return backLink(href, label);
  };

  const courseHead = (activeTabKey = '') => {
    const c = cur();
    const s = subjectOf(c.subject);
    const t = teacherOf(c.teacherCode);
    let override = '';
    if (activeTabKey && activeTabKey !== 'course' && COURSE_TABS[CTX.role]) {
      const tab = COURSE_TABS[CTX.role].find(([, , k]) => k === activeTabKey);
      if (tab) override = tab[0];
    }
    state.breadcrumbOverride = override;
    const out = head(
      esc(shortTitle(s.name)),
      meta([
        ['Lớp', `${code(c.subject)} · HK ${esc(c.term)} · ${esc(c.name)}`],
        ['Giảng viên', esc(t.name)],
        ['Sĩ số', c.siSo],
        ['Trạng thái', sbadge(c.status)],
      ])
    );
    state.breadcrumbOverride = '';
    return out;
  };

  const tabs = (active) => {
    const c = cur();
    return `<div class="secondary-navigation d-print-none"><div class="secondarynav-tabbar navigation"><nav class="moremenu navigation"><ul class="nav more-nav nav-tabs">${COURSE_TABS[CTX.role]
      .map(([l, f, k]) => `<li class="nav-item"><a class="nav-link${k === active ? ' active' : ''}" href="${withClass(f, c ? c.code : '')}">${l}</a></li>`)
      .join('')}</ul></nav></div></div><!--nav-end-->`;
  };

  // Ngăn Mục lục khóa học (Course Index Drawer) kiểu BK-LMS
  function renderCourseDrawer() {
    const c = cur();
    if (!c || (CTX.role !== 'student' && CTX.role !== 'lecturer')) return '';
    const isLect = CTX.role === 'lecturer';
    const s = subjectOf(c.subject);
    const anns = classAnnouncements(c.code);
    const mats = classMaterials(c.code);
    const items = classItems(c.code);
    const forums = classForums(c.code);
    return `<button class="bk-drawer-btn" type="button" data-drawer-open title="Mở chỉ mục khóa học" aria-label="Mở chỉ mục khóa học">${ICONS.menu}</button>
      <div class="bk-drawer-backdrop hidden" id="bk-drawer-backdrop" data-drawer-close></div>
      <aside class="bk-drawer hidden" id="bk-drawer" aria-label="Chỉ mục khóa học">
        <div class="bk-drawer-head">
          <span>${esc(shortTitle(s.name))} (${esc(c.name)})</span>
          <button class="btn btn-link btn-sm p-0" type="button" data-drawer-close>Đóng ✕</button>
        </div>
        <div class="bk-drawer-body">
          <div class="bk-drawer-group">
            <div class="bk-drawer-group-title">Thông báo (${anns.length})</div>
            ${anns.length
              ? anns.map((a) => `<a class="bk-drawer-link" href="${withClass(isLect ? 'materials.html' : 'announcements.html', c.code)}">• ${esc(shortTitle(a.title))}</a>`).join('')
              : '<div class="muted px-2">Chưa có thông báo</div>'}
          </div>
          <div class="bk-drawer-group">
            <div class="bk-drawer-group-title">Học liệu (${mats.length})</div>
            ${mats.length
              ? mats.map((m) => `<a class="bk-drawer-link" href="${withClass('materials.html', c.code)}">• ${esc(shortTitle(m.name))}</a>`).join('')
              : '<div class="muted px-2">Chưa có học liệu</div>'}
          </div>
          <div class="bk-drawer-group">
            <div class="bk-drawer-group-title">Bài tập & Quiz (${items.length})</div>
            ${items.length
              ? items.map((it) => {
                  const target = isLect
                    ? withClass('submissions.html?i=' + encodeURIComponent(it.code), c.code)
                    : withClass((it.kind === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(it.code), c.code);
                  return `<a class="bk-drawer-link" href="${target}">• ${esc(shortTitle(it.name))}</a>`;
                }).join('')
              : '<div class="muted px-2">Chưa có bài tập</div>'}
          </div>
          <div class="bk-drawer-group">
            <div class="bk-drawer-group-title">Diễn đàn (${forums.length})</div>
            ${forums.map((f) => `<a class="bk-drawer-link" href="${withClass('forum.html?f=' + encodeURIComponent(f.code), c.code)}">• ${esc(shortTitle(f.name))}</a>`).join('')}
          </div>
        </div>
      </aside>`;
  }

  // Thông báo nhanh trên chuông navbar theo từng vai trò
  function buildNotifications() {
    const s = CTX.session;
    if (!s) return [];
    const out = [];
    if (s.role === 'student') {
      LMS_DAL.DashboardNotificationDAL.getStudentTimeline(s.code).forEach(({ cls, item, rec }) => {
        const overdue = isOverdue(item.deadline);
        out.push({
          title: `${shortTitle(item.name)}`,
          sub: `${cls.subject} · ${cls.name} · Hạn: ${fmtTime(item.deadline)} (${overdue ? 'Quá hạn' : rec.status})`,
          href: `${CTX.root}student/${withClass((item.kind === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(item.code), cls.code)}`,
        });
      });
      myClasses()
        .filter((c) => c.status === 'Đang học')
        .forEach((c) => {
          classAnnouncements(c.code).slice(0, 1).forEach((a) => {
            out.push({
              title: `${shortTitle(a.title)} (${c.subject} · ${c.name})`,
              sub: (a.contents[0] || '').slice(0, 68),
              href: `${CTX.root}student/${withClass('announcements.html', c.code)}`,
            });
          });
        });
    } else if (s.role === 'lecturer') {
      LMS_DAL.DashboardNotificationDAL.getLecturerPendingGrading(s.code).forEach(({ cls, item, count }) => {
        out.push({
          title: `${count} bài chờ chấm — ${shortTitle(item.name)}`,
          sub: `Lớp ${cls.subject} · ${cls.name}`,
          href: `${CTX.root}lecturer/${withClass('submissions.html?i=' + encodeURIComponent(item.code), cls.code)}`,
        });
      });
    } else if (s.role === 'admin') {
      DB.classes
        .filter((c) => c.status === 'Đang học')
        .slice(0, 6)
        .forEach((c) => {
          out.push({
            title: `${c.subject} · HK ${c.term} · ${c.name}`,
            sub: `GV: ${teacherOf(c.teacherCode).name} · Sĩ số: ${c.siSo} SV`,
            href: `${CTX.root}admin/courses.html`,
          });
        });
    }
    return out;
  }

  /* ---------- 5. Đăng nhập & Diễn đàn dùng chung ---------- */
  function renderLoginView() {
    const existing = getSession();
    const nextUrl = qp('next', '');
    const err = qp('err', '');
    const existingBanner = existing
      ? `<div class="alert alert-info d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <span>Bạn đang đăng nhập với tài khoản <strong>${esc(existing.name)}</strong> (${esc(ROLES[existing.role].label)}).</span>
          <span class="d-flex gap-2">
            <a class="btn btn-primary btn-sm" href="${CTX.root}${ROLES[existing.role].home}">Vào trang chủ</a>
            <button class="btn btn-secondary btn-sm" type="button" data-logout>Đăng xuất</button>
          </span>
        </div>`
      : '';

    const featuredAccounts = new Set([
      'phuong.buimilsia',
      'quoc.nguyencaoanhquocad',
      'phong.vuvan12',
      'lap.maidoclaproi',
      'nguyen.nguyentrungvjp37',
      'dieu.nguyenhuyendieu1009',
      'thong.huynhduythong2k7',
    ]);
    const sourceUsers = state.showAllDemo
      ? DB.users
      : DB.users.filter((u) => featuredAccounts.has(u.account));

    const demoRows = sourceUsers.map((u) => {
      let note = '';
      if (u.status !== 'Active') {
        note = 'Tài khoản bị khóa — test chặn đăng nhập';
      } else if (u.role === 'Quản trị viên') {
        const subCount = DB.subjects.filter((s) => s.admins.includes(u.code)).length;
        note = `Quản lý ${subCount} môn học`;
      } else if (u.role === 'Giảng viên') {
        const clsList = DB.classes.filter((c) => c.teacherCode === u.code).map((c) => `${c.subject}-${c.name}`);
        note = clsList.length ? `Phụ trách: ${clsList.join(', ')}` : 'Chưa có lớp';
      } else {
        const clsList = DB.classes.filter((c) => c.studentCodes.includes(u.code));
        note = `Đang học ${clsList.length} lớp`;
      }
      return { role: u.role, user: u.account, code: u.code, pass: u.password, name: `${u.name} (${u.code})`, status: u.status, note };
    });

    return `<div class="login-shell">
      ${existingBanner}
      <div class="login-box">
        <div class="login-logo-wrap">${brandImg('login-logo-img', 'BK-LMS')}</div>
        <h1 class="mb-3">Đăng nhập hệ thống BK-LMS</h1>
        <div id="login-error" class="alert alert-danger${err ? '' : ' hidden'}" role="alert">${esc(err)}</div>
        <form data-login data-next="${esc(nextUrl)}">
          <div class="mb-3">
            <label class="form-label fw-medium" for="login-user">Tên tài khoản / Email / Mã số</label>
            <input id="login-user" name="user" autocomplete="username" placeholder="VD: phuong.buimilsia, phong.vuvan12 hoặc 230420" required>
          </div>
          <div class="mb-3">
            <label class="form-label fw-medium" for="login-pass">Mật khẩu</label>
            <input id="login-pass" type="password" name="pass" autocomplete="current-password" placeholder="Nhập mật khẩu" required>
          </div>
          <button class="btn primary" type="submit" style="width:100%">Đăng nhập</button>
        </form>
      </div>

      <section class="demo-panel">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
          <h2 class="mb-0" style="border:0;padding:0">Tài khoản đăng nhập mẫu</h2>
          <div class="d-flex gap-2 align-items-center">
            <button class="btn btn-link btn-sm" type="button" data-toggle-demo-all>${state.showAllDemo ? 'Thu gọn (7)' : `Xem tất cả (${DB.users.length})`}</button>
            <button class="btn btn-secondary btn-sm" type="button" data-reset-demo>Khôi phục dữ liệu mẫu</button>
          </div>
        </div>
        ${table(
          ['Vai trò', 'Tài khoản', 'Mật khẩu', 'Họ tên', 'Trạng thái', 'Phạm vi', 'Thao tác'],
          demoRows.map((d) => [
            esc(d.role), code(d.user), code(d.pass), esc(d.name), sbadge(d.status),
            `<span class="muted">${esc(d.note)}</span>`,
            `<button class="btn btn-link btn-sm px-1" type="button" data-demo-fill="${esc(d.user)}" data-demo-pass="${esc(d.pass)}">Điền nhanh</button> ` +
              `<button class="btn btn-link btn-sm px-1" type="button" data-demo-login="${esc(d.user)}" data-demo-pass="${esc(d.pass)}">Vào ngay</button>`,
          ])
        )}
      </section>
    </div>`;
  }

  function forumPage() {
    const c = cur();
    const lect = CTX.role === 'lecturer';
    const isClosed = c.status !== 'Đang học';
    const forums = classForums(c.code);
    const activeForumCode = qp('f', forums[0] ? forums[0].code : '');
    const activeForum = forums.find((f) => f.code === activeForumCode) || forums[0] || null;
    const roots = classPosts(c.code).filter((p) => !p.parent && (!activeForum || p.forum === activeForum.code));

    return (
      courseHead('forum') +
      tabs('forum') +
      head(
        `${actIcon('forum')} ${activeForum ? esc(shortTitle(activeForum.name)) : 'Diễn đàn thảo luận'}`,
        meta([
          ['Số diễn đàn', forums.length],
          ['Chủ đề', roots.length],
        ])
      ) +
      (isClosed ? '<div class="alert alert-secondary">Lớp học đã kết thúc — diễn đàn ở chế độ chỉ xem.</div>' : '') +
      `<div class="filter-bar">
        <input data-filter-q="#tbl-forum-posts" placeholder="Tìm kiếm chủ đề...">
        ${forums.length > 1
          ? `<select data-nav-select="${withClass('forum.html', c.code)}" data-nav-param="f">${forums
              .map((f) => `<option value="${esc(f.code)}"${activeForum && f.code === activeForum.code ? ' selected' : ''}>${esc(shortTitle(f.name))}</option>`)
              .join('')}</select>`
          : ''}
        ${!isClosed && activeForum ? '<button class="btn btn-teal" type="button" data-show="#new-thread">+ Chủ đề mới</button>' : ''}
        ${!isClosed && lect ? '<button class="btn btn-primary" type="button" data-show="#new-forum-card">+ Tạo diễn đàn</button>' : ''}
      </div>` +
      (!isClosed && lect
        ? `<section class="card hidden" id="new-forum-card"><div class="card-body"><h2>Tạo diễn đàn mới</h2><form id="form-new-forum" data-class="${esc(c.code)}">
            ${field('Tên diễn đàn', '<input name="name" required placeholder="VD: Hỏi đáp Bài tập lớn">')}
            <div class="form-actions"><button class="btn" type="button" data-hide="#new-forum-card">Hủy</button><button class="btn primary" type="submit">Tạo diễn đàn</button></div>
          </form></div></section>`
        : '') +
      (!isClosed && activeForum
        ? `<section class="card hidden" id="new-thread"><div class="card-body"><h2>Đăng chủ đề mới</h2><form id="form-new-thread" data-class="${esc(c.code)}" data-forum="${esc(activeForum.code)}">
            ${field('Tiêu đề', '<input name="title" required placeholder="Nhập tiêu đề thảo luận">')}
            ${field('Nội dung', '<textarea name="content" rows="4" required placeholder="Nội dung bài viết..."></textarea>')}
            ${field('Đính kèm', '<input type="file" name="file">')}
            <div class="form-actions"><button class="btn" type="button" data-hide="#new-thread">Hủy</button><button class="btn primary" type="submit">Đăng chủ đề</button></div>
          </form></div></section>`
        : '') +
      (roots.length
        ? card(
            table(
              ['Chủ đề thảo luận', 'Tác giả', 'Phản hồi', 'Thời gian đăng', ...(!isClosed && lect ? ['Thao tác'] : [])],
              roots.map((p) => {
                const replyCount = Math.max(0, getPostDescendants(p.code).length - 1);
                const cells = [
                  `<a class="fw-medium" href="${withClass('forum-post.html?p=' + encodeURIComponent(p.code), c.code)}">${esc(p.title)}</a>`,
                  `${esc(p.author)} <span class="muted">(${p.teacherCode ? 'GV' : 'SV'})</span>`,
                  replyCount,
                  fmtTime(p.time),
                ];
                if (!isClosed && lect) cells.push(`<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-post="${esc(p.code)}">Xóa</button>`);
                return { attrs: ` data-search="${esc(`${p.code} ${p.title} ${p.author}`.toLowerCase())}"`, cells };
              }),
              { id: 'tbl-forum-posts' }
            )
          )
        : '<div class="bk-info-banner">Chưa có chủ đề thảo luận nào trong diễn đàn này.</div>')
    );
  }

  function forumPostPage() {
    const c = cur();
    const isClosed = c.status !== 'Đang học';
    const postsInClass = classPosts(c.code);
    const roots = postsInClass.filter((p) => !p.parent);
    const pCode = qp('p', roots[0] ? roots[0].code : '');
    const target = postsInClass.find((p) => p.code === pCode) || roots[0];
    if (!target) {
      return courseHead('forum') + tabs('forum') + crumb(withClass('forum.html', c.code), 'Diễn đàn') + card('<p class="empty-state">Không tìm thấy bài viết này trong lớp học.</p>');
    }
    let root = target;
    while (root.parent) {
      const p = postsInClass.find((x) => x.code === root.parent);
      if (!p) break;
      root = p;
    }
    const replies = collectPostThreadReplies(postsInClass, root.code);
    const ownAcc = CTX.session.account;
    const isLect = CTX.role === 'lecturer';
    const forumObj = classForums(c.code).find((f) => f.code === root.forum);
    const editLink = (p) =>
      !isClosed && p.authorAccount === ownAcc ? ` · <a href="${withClass('forum-post-edit.html?p=' + encodeURIComponent(p.code), c.code)}">Chỉnh sửa</a>` : '';
    const replyBtn = (p) =>
      !isClosed ? ` · <button class="btn btn-link btn-sm px-0" type="button" data-reply-to="${esc(p.code)}" data-reply-title="${esc(p.title)}">Trả lời</button>` : '';
    const delLink = (p) =>
      !isClosed && isLect ? ` · <button class="btn btn-link btn-sm px-0 text-danger" type="button" data-delete-post="${esc(p.code)}">Xóa</button>` : '';

    return (
      head(
        `${actIcon('forum')} ${esc(root.title)}`,
        meta([
          ['Diễn đàn', forumObj ? esc(shortTitle(forumObj.name)) : code(root.forum)],
          ['Tác giả', `${esc(root.author)} (${root.teacherCode ? 'Giảng viên' : 'Sinh viên'})`],
          ['Đăng lúc', fmtTime(root.time)],
        ]),
        (!isClosed && root.authorAccount === ownAcc ? btn('Chỉnh sửa bài viết', '', withClass('forum-post-edit.html?p=' + encodeURIComponent(root.code), c.code)) : '') +
          (!isClosed && isLect ? `<button class="btn btn-outline-danger" type="button" data-delete-post="${esc(root.code)}" data-after="${esc(withClass('forum.html?f=' + encodeURIComponent(root.forum), c.code))}">Xóa chủ đề</button>` : ''),
        [['Diễn đàn', withClass('forum.html?f=' + encodeURIComponent(root.forum), c.code)]]
      ) +
      (isClosed ? '<div class="alert alert-secondary">Lớp học đã kết thúc — diễn đàn ở chế độ chỉ xem.</div>' : '') +
      card(
        `<div class="d-flex align-items-center gap-2 mb-2 pb-2 border-bottom">
          ${brandImg('profile-avatar-img xs', root.author)}
          <div><strong>${esc(root.author)}</strong> <span class="muted">(${root.teacherCode ? 'Giảng viên' : 'Sinh viên'})</span><div class="muted" style="font-size:.78rem">${fmtTime(root.time)}</div></div>
        </div>
        <p class="mb-0" style="white-space:pre-wrap">${esc(root.content)}</p>`
      ) +
      card(
        `<h2>Phản hồi (${replies.length})</h2>` +
          (replies.length
            ? replies
                .map(({ post: r, depth, parentObj }) => {
                  const indent = Math.min(3, depth - 1) * 24;
                  const parentHint = depth > 1 && parentObj ? ` · Phản hồi ${esc(parentObj.author)}` : '';
                  return `<div class="post" style="padding-left:${indent}px"><div class="d-flex align-items-start gap-2">${brandImg('profile-avatar-img xs', r.author)}<div class="flex-grow-1"><strong>${esc(r.title)}</strong><div class="muted">${esc(r.author)} · ${fmtTime(r.time)}${parentHint}${replyBtn(r)}${editLink(r)}${delLink(r)}</div><p class="mb-0 mt-1" style="white-space:pre-wrap">${esc(r.content)}</p></div></div></div>`;
                })
                .join('')
            : '<p class="text-muted mb-0">Chưa có phản hồi nào.</p>')
      ) +
      (!isClosed
        ? card(
            `<h2 id="reply-heading">Trả lời thảo luận</h2><form id="form-reply" data-class="${esc(c.code)}" data-forum="${esc(root.forum)}" data-parent="${esc(root.code)}" data-root-parent="${esc(root.code)}">
              ${field('Đang phản hồi', `<input id="reply-parent-preview" value="${esc(root.title)}" disabled>`)}
              ${field('Tiêu đề', `<input name="title" required value="Re: ${esc(root.title)}">`)}
              ${field('Nội dung', '<textarea name="content" rows="3" required placeholder="Nhập nội dung phản hồi..."></textarea>')}
              <div class="form-actions"><button class="btn primary" type="submit">Gửi phản hồi</button></div>
            </form>`
          )
        : '')
    );
  }

  function forumPostEditPage() {
    const c = cur();
    const isClosed = c.status !== 'Đang học';
    const p = classPosts(c.code).find((x) => x.code === qp('p', ''));
    if (!p) return courseHead('forum') + tabs('forum') + card('<p class="empty-state">Không tìm thấy bài viết cần sửa.</p>');
    let root = p;
    while (root.parent) {
      const up = classPosts(c.code).find((x) => x.code === root.parent);
      if (!up) break;
      root = up;
    }
    const backHref = withClass('forum-post.html?p=' + encodeURIComponent(root.code), c.code);
    if (isClosed) {
      return head('Chỉnh sửa bài viết', '', '', [['Diễn đàn', withClass('forum.html', c.code)], ['Bài viết', backHref]]) +
        card('<div class="alert alert-secondary mb-0">Lớp học đã kết thúc — không thể chỉnh sửa bài viết.</div>');
    }
    if (p.authorAccount !== CTX.session.account) {
      return head('Chỉnh sửa bài viết', '', '', [['Diễn đàn', withClass('forum.html', c.code)]]) +
        card('<div class="alert alert-warning mb-0">Bạn chỉ được phép chỉnh sửa bài viết do chính mình đăng.</div>');
    }
    return (
      head('Chỉnh sửa bài viết', meta([['Đăng lúc', fmtTime(p.time)]]), '', [['Diễn đàn', withClass('forum.html', c.code)], ['Bài viết', backHref]]) +
      card(
        `<form id="form-edit-post" data-code="${esc(p.code)}" data-back="${esc(backHref)}">
          ${field('Tiêu đề', `<input name="title" required value="${esc(p.title)}">`)}
          ${field('Nội dung', `<textarea name="content" rows="4" required>${esc(p.content)}</textarea>`)}
          ${field('Đính kèm', '<input type="file" name="file">')}
          <div class="form-actions"><a class="btn" href="${backHref}">Hủy</a><button class="btn primary" type="submit">Lưu thay đổi</button></div>
        </form>`
      )
    );
  }

  /* ---------- 6. Các trang theo vai trò ---------- */
  const PAGES = {
    index: { public: true, render: renderLoginView },
    login: { public: true, render: renderLoginView },
    sitemap: {
      public: true,
      render: () => {
        const s = getSession();
        return (
          head(
            'Sơ đồ trang',
            s
              ? `Đang đăng nhập: <strong>${esc(s.name)}</strong> (${esc(ROLES[s.role].label)})`
              : 'Chưa đăng nhập',
            btn('Trang đăng nhập', 'primary', 'login.html')
          ) +
          `<div class="grid-3">${SITEMAP.map(([label, role, items]) =>
            card(`<h2>${label} (${items.length})</h2>` + list(items.map(([f, t]) => `<a href="${role}/${f}.html">${t}</a>`)))
          ).join('')}</div>`
        );
      },
    },

    /* ==================== QUẢN TRỊ VIÊN ==================== */
    'admin/dashboard': {
      nav: 'dashboard',
      render: () => {
        const st = LMS_DAL.DashboardNotificationDAL.getAdminStats();
        const classes = LMS_DAL.CourseClassDAL.listAllClasses();
        return (
          head('Bảng điều khiển quản trị', `<span class="d-inline-flex align-items-center gap-2 mt-1">${brandImg('profile-avatar-img xs', CTX.session.name)}<span>Xin chào, <strong>${esc(CTX.session.name)}</strong> (${code(CTX.session.code)})</span></span>`, btn('Tạo lớp học', 'primary', 'course-create.html') + btn('Tạo người dùng', 'teal', 'user-create.html')) +
          `<div class="stats-grid">
            ${statTile('Môn học', st.subjects)}
            ${statTile('Lớp học phần', st.classes)}
            ${statTile('Quản trị viên', st.admins)}
            ${statTile('Giảng viên', st.lecturers)}
            ${statTile('Sinh viên', st.students)}
            ${statTile('Tài khoản bị khóa', st.inactive)}
          </div>` +
          `<div class="grid-2">` +
            card(
              '<h2>Danh mục quản lý</h2>' +
                list([
                  '<a class="fw-medium" href="courses.html">Quản lý Lớp học</a> — lọc theo học kỳ, trạng thái, sĩ số; tạo mới và phân công',
                  '<a class="fw-medium" href="users.html">Quản lý Người dùng</a> — quản lý tài khoản QTV, Giảng viên, Sinh viên',
                  '<a class="fw-medium" href="subjects.html">Quản lý Môn học</a> — tạo, cập nhật môn học và quản trị viên phụ trách',
                ])
            ) +
            card(
              '<h2>Tổng quan lớp học phần</h2>' +
                table(
                  ['Môn học', 'Học kỳ', 'Lớp', 'Trạng thái', 'Sĩ số'],
                  classes.slice(0, 8).map((c) => [`${code(c.subject)} ${esc(shortTitle(c.tenMon))}`, esc(c.term), code(c.name), sbadge(c.status), c.siSo]),
                  { empty: 'Chưa có lớp học nào.' }
                )
            ) +
          `</div>`
        );
      },
    },

    'admin/subjects': {
      nav: 'subjects',
      render: () => {
        const subjects = LMS_DAL.SubjectDAL.listSubjects();
        return (
          head(
            'Môn học',
            '',
            btn('+ Tạo môn học', 'primary', 'subject-create.html')
          ) +
          card(
            `<h2>Danh sách môn học (${subjects.length})</h2>` +
              table(
                ['Mã môn', 'Tên môn', 'Số lớp', 'Quản trị viên quản lý', 'Thao tác'],
                subjects.map((s) => [
                  code(s.code),
                  esc(s.name),
                  s.classCount,
                  s.admins
                    .map((aCode) => {
                      const adm = adminOf(aCode);
                      return adm ? `${code(aCode)} (${esc(adm.ten)})` : code(aCode);
                    })
                    .join(', '),
                  btn('Sửa', 'sm', 'subject-create.html?mode=edit&s=' + encodeURIComponent(s.code)) +
                    ' ' +
                    `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-subject="${esc(s.code)}">Xóa</button>`,
                ]),
                { empty: 'Chưa có môn học nào.' }
              )
          )
        );
      },
    },

    'admin/subject-create': {
      nav: 'subjects',
      render: () => {
        const edit = qp('mode') === 'edit';
        const sub = edit ? LMS_DAL.SubjectDAL.getByCode(qp('s')) : null;
        const admins = LMS_DAL.UserDAL.listByRole('Quản trị viên');
        return (
          head(edit && sub ? `Chỉnh sửa môn học ${sub.code}` : 'Tạo môn học', '', '', [['Môn học', 'subjects.html']]) +
          card(
            `<form id="form-subject" data-edit="${edit && sub ? esc(sub.code) : ''}"><div class="form-grid">
              ${field('Mã môn học', `<input name="code" value="${sub ? esc(sub.code) : ''}" placeholder="VD: CO2013" pattern="[A-Z]{2,4}[0-9]{4}" required${sub ? ' readonly' : ''}>`)}
              ${field('Tên môn học', `<input name="name" value="${sub ? esc(sub.name) : ''}" required placeholder="Tên môn học">`)}
              ${field('Quản trị viên quản lý', `<select name="admins" multiple size="4" required>${admins.map((a) => `<option value="${esc(a.code)}"${(sub ? sub.admins.includes(a.code) : a.code === CTX.session.code) ? ' selected' : ''}>${esc(a.code)} - ${esc(a.name)}</option>`).join('')}</select>`)}
            </div><div class="form-actions"><a class="btn" href="subjects.html">Hủy</a><button class="btn primary" type="submit">${sub ? 'Lưu thay đổi' : 'Tạo môn học'}</button></div></form>`
          )
        );
      },
    },

    'admin/courses': {
      nav: 'courses',
      render: () => {
        const terms = LMS_DAL.CourseClassDAL.listDistinctTerms();
        const classes = LMS_DAL.CourseClassDAL.listAllClasses();
        return (
          head('Lớp học', '', btn('Tạo lớp học', 'primary', 'course-create.html')) +
          card(
            `<div class="filter-bar">
              <input data-filter-q="#tbl-admin-courses" placeholder="Tìm môn học, lớp, giảng viên...">
              <select data-filter-attr="term" data-filter-target="#tbl-admin-courses"><option value="">Tất cả học kỳ</option>${terms.map((t) => `<option value="${esc(t)}">HK ${esc(t)}</option>`).join('')}</select>
              <select data-filter-attr="status" data-filter-target="#tbl-admin-courses"><option value="">Mọi trạng thái</option><option value="Đang học">Đang học</option><option value="Đã kết thúc">Đã kết thúc</option></select>
              <input type="number" min="0" step="1" data-filter-min-attr="siso" data-filter-target="#tbl-admin-courses" placeholder="Sĩ số tối thiểu" style="max-width:155px">
            </div>` +
              table(
                ['Môn học', 'Học kỳ', 'Lớp', 'Giảng viên phụ trách', 'Trạng thái', 'Sĩ số', 'Thao tác'],
                classes.map((c) => {
                  const s = subjectOf(c.subject);
                  const t = teacherOf(c.teacherCode);
                  return {
                    attrs: ` data-term="${esc(c.term)}" data-status="${esc(c.status)}" data-siso="${c.siSo}" data-search="${esc(`${c.code} ${c.name} ${s.code} ${s.name} ${t.name} ${t.code}`.toLowerCase())}"`,
                    cells: [
                      `${code(c.subject)} ${esc(shortTitle(s.name))}`, esc(c.term), code(c.name),
                      `${esc(t.name)} (${esc(c.teacherCode)})`, sbadge(c.status), c.siSo,
                      btn('Sửa', 'sm', 'course-edit.html?c=' + encodeURIComponent(c.code)) +
                        ' ' +
                        `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-course="${esc(c.code)}">Xóa</button>`,
                    ],
                  };
                }),
                { id: 'tbl-admin-courses', empty: 'Chưa có lớp học nào.' }
              )
          )
        );
      },
    },

    'admin/course-create': {
      nav: 'course-create',
      render: () => {
        const lecturers = LMS_DAL.UserDAL.listByRole('Giảng viên');
        const students = LMS_DAL.UserDAL.listByRole('Sinh viên');
        return (
          head('Tạo lớp học', '', '', [['Lớp học', 'courses.html']]) +
          card(
            `<form id="form-course-create">
              <div id="step-1">
                <h2>Bước 1 / 2: Thông tin lớp học</h2>
                <div class="form-grid">
                  <div class="full">${field('Môn học', `<select name="subject">${DB.subjects.map((s) => `<option value="${esc(s.code)}">${esc(s.code)} - ${esc(shortTitle(s.name))}</option>`).join('')}</select>`)}</div>
                  ${field('Học kỳ', '<input name="term" value="261" placeholder="VD: 261" pattern="[0-9]{3}" required>')}
                  ${field('Tên lớp', '<input name="name" placeholder="VD: A03" pattern="[A-Z]+[0-9]+" required>')}
                  ${field('Trạng thái', '<select name="status"><option value="Đang học" selected>Đang học</option><option value="Đã kết thúc">Đã kết thúc</option></select>')}
                </div>
                <div class="form-actions"><a class="btn" href="courses.html">Hủy</a><button class="btn primary" type="button" data-course-next>Tiếp theo →</button></div>
              </div>
              <div id="step-2" class="hidden">
                <h2>Bước 2 / 2: Giảng viên và sinh viên</h2>
                <div class="form-grid">
                  ${field('Giảng viên phụ trách', `<select name="teacherCode" required>${lecturers.map((u) => `<option value="${esc(u.code)}">${esc(u.code)} - ${esc(u.name)}</option>`).join('')}</select>`)}
                  ${field('Sinh viên trong lớp', `<select name="studentCodes" multiple size="6">${students.map((u) => `<option value="${esc(u.code)}">${esc(u.code)} - ${esc(u.name)} (${u.status})</option>`).join('')}</select>`)}
                </div>
                <div class="form-actions">
                  <button class="btn" type="button" data-show="#step-1" data-hide="#step-2">← Quay lại</button>
                  <button class="btn primary" type="submit">Tạo lớp học</button>
                </div>
              </div>
            </form>`
          )
        );
      },
    },

    'admin/course-edit': {
      nav: 'courses',
      render: () => {
        const c = classOf(qp('c', DB.classes[0] ? DB.classes[0].code : ''));
        if (!c) return head('Chỉnh sửa lớp học', '', '', [['Lớp học', 'courses.html']]) + card('<p class="empty-state">Không tìm thấy lớp học.</p>');
        const s = subjectOf(c.subject);
        const lecturers = LMS_DAL.UserDAL.listByRole('Giảng viên');
        const students = LMS_DAL.UserDAL.listByRole('Sinh viên');
        return (
          head(`Chỉnh sửa lớp ${c.subject} · ${c.name}`, meta([['Học kỳ', esc(c.term)], ['Sĩ số', c.siSo]]), '', [['Lớp học', 'courses.html']]) +
          card(
            `<form id="form-course-edit" data-code="${esc(c.code)}">
              ${field('Môn học', `<input value="${esc(c.subject)} - ${esc(shortTitle(s.name))}" disabled>`)}
              ${field('Học kỳ', `<input value="${esc(c.term)}" disabled>`)}
              ${field('Tên lớp', `<input value="${esc(c.name)}" disabled>`)}
              ${field('Trạng thái', `<select name="status"><option value="Đang học"${c.status === 'Đang học' ? ' selected' : ''}>Đang học</option><option value="Đã kết thúc"${c.status === 'Đã kết thúc' ? ' selected' : ''}>Đã kết thúc</option></select>`)}
              ${field('Giảng viên phụ trách', `<select name="teacherCode">${lecturers.map((u) => `<option value="${esc(u.code)}"${u.code === c.teacherCode ? ' selected' : ''}>${esc(u.code)} - ${esc(u.name)}</option>`).join('')}</select>`)}
              ${field('Sinh viên trong lớp', `<select name="studentCodes" multiple size="6">${students.map((u) => `<option value="${esc(u.code)}"${c.studentCodes.includes(u.code) ? ' selected' : ''}>${esc(u.code)} - ${esc(u.name)} (${u.status})</option>`).join('')}</select>`)}
              <div class="form-actions"><a class="btn" href="courses.html">Hủy</a><button class="btn primary" type="submit">Lưu thay đổi</button></div>
            </form>`
          )
        );
      },
    },

    'admin/users': {
      nav: 'users',
      render: () =>
        head('Người dùng', '', btn('Tạo người dùng', 'primary', 'user-create.html')) +
        card(
          `<div class="filter-bar">
            <input data-filter-q="#tbl-admin-users" placeholder="Tìm tài khoản, họ tên, email, mã số...">
            <select data-filter-attr="role" data-filter-target="#tbl-admin-users"><option value="">Tất cả vai trò</option><option value="Quản trị viên">Quản trị viên</option><option value="Giảng viên">Giảng viên</option><option value="Sinh viên">Sinh viên</option></select>
            <select data-filter-attr="status" data-filter-target="#tbl-admin-users"><option value="">Mọi trạng thái</option><option value="Active">Active</option><option value="Inactive">Inactive</option></select>
          </div>` +
            table(
              ['Tên tài khoản', 'Họ và tên', 'Email', 'Vai trò', 'Mã số', 'Số điện thoại', 'Trạng thái', 'Thao tác'],
              DB.users.map((u) => {
                const isSelf = u.account === CTX.session.account;
                return {
                  attrs: ` data-role="${esc(u.role)}" data-status="${esc(u.status)}" data-search="${esc(`${u.account} ${u.name} ${u.code} ${u.email}`.toLowerCase())}"`,
                  cells: [
                    code(u.account), esc(u.name), esc(u.email), esc(u.role), code(u.code),
                    u.phones.length ? u.phones.map(esc).join('<br>') : '<span class="muted">—</span>',
                    sbadge(u.status),
                    btn('Sửa', 'sm', 'user-edit.html?u=' + encodeURIComponent(u.account)) +
                      ' ' +
                      `<button class="btn btn-link btn-sm px-1" type="button" data-toggle-user="${esc(u.account)}"${isSelf ? ' disabled title="Không thể tự khóa chính mình"' : ''}>${u.status === 'Active' ? 'Khóa' : 'Mở khóa'}</button> ` +
                      `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-user="${esc(u.account)}"${isSelf ? ' disabled title="Không thể tự xóa chính mình"' : ''}>Xóa</button>`,
                  ],
                };
              }),
              { id: 'tbl-admin-users', empty: 'Không có người dùng nào.' }
            )
        ),
    },

    'admin/user-create': {
      nav: 'user-create',
      render: () => {
        const admins = LMS_DAL.UserDAL.listByRole('Quản trị viên');
        return (
          head('Tạo người dùng', '', '', [['Người dùng', 'users.html']]) +
          card(
            `<form id="form-user-create">
              <div class="form-grid">
                ${field('Vai trò', '<select name="role" data-switch><option value="student">Sinh viên</option><option value="lecturer">Giảng viên</option><option value="admin">Quản trị viên</option></select>')}
                ${field('Trạng thái', '<select name="status"><option value="Active">Active</option><option value="Inactive">Inactive</option></select>')}
                ${field('Họ và tên đệm', '<input name="ho" required placeholder="VD: Nguyễn Minh">')}
                ${field('Tên', '<input name="ten" required placeholder="VD: Khôi">')}
                ${field('Email', '<input type="email" name="email" required placeholder="khoi.nguyen@gmail.com">')}
                ${field('Tên tài khoản', '<input name="account" required placeholder="VD: khoi.nguyen">')}
                ${field('Mật khẩu', '<input type="password" name="password" required pattern="[!-~]{6,}" placeholder="Tối thiểu 6 ký tự ASCII">')}
                <div data-for="student">${field('MSSV', '<input name="mssv" pattern="[0-9]{6}" placeholder="6 chữ số (VD: 250999)" required>')}</div>
                <div data-for="lecturer" class="hidden">${field('Mã giảng viên', '<input name="teacherCode" pattern="[0-9]{6}" placeholder="6 chữ số (VD: 230001)" required>')}</div>
                <div data-for="admin" class="hidden">
                  ${field('Mã cán bộ', '<input name="adminCode" pattern="[0-9]{5}" placeholder="5 chữ số (VD: 00007)" required>')}
                  ${field('QTV cấp trên (tùy chọn)', `<select name="managerAdminCode"><option value="">-- Không chọn --</option>${admins.map((a) => `<option value="${esc(a.code)}">${esc(a.code)} - ${esc(a.name)}</option>`).join('')}</select>`)}
                </div>
                <div class="full">${field(
                  'Số điện thoại',
                  '<div id="phone-list"><div class="phone-row"><input name="phone[]" pattern="(\\+84|0)[0-9]{9}" placeholder="VD: +84901234567" required></div></div><button class="btn btn-secondary btn-sm mt-1" type="button" data-add-phone="#phone-list">+ Thêm số điện thoại</button>'
                )}</div>
              </div>
              <div class="form-actions"><a class="btn" href="users.html">Hủy</a><button class="btn primary" type="submit">Tạo tài khoản</button></div>
            </form>`
          )
        );
      },
    },

    'admin/user-edit': {
      nav: 'users',
      render: () => {
        const u = DB.users.find((x) => x.account === qp('u', DB.users[0] ? DB.users[0].account : ''));
        if (!u) return head('Chỉnh sửa người dùng', '', '', [['Người dùng', 'users.html']]) + card('<p class="empty-state">Không tìm thấy người dùng.</p>');
        const phonesHtml = (u.phones.length ? u.phones : [''])
          .map(
            (p, idx) =>
              `<div class="phone-row"><input name="phone[]" value="${esc(p)}" pattern="(\\+84|0)[0-9]{9}" placeholder="VD: +84901234567">${idx > 0 ? '<button class="btn btn-link btn-sm text-danger" type="button" data-remove-phone>Xóa</button>' : ''}</div>`
          )
          .join('');
        const admins = LMS_DAL.UserDAL.listByRole('Quản trị viên').filter((a) => a.code !== u.code);
        const curManagerRel = DB.quanLyQtv.find(([, sub]) => sub === u.code);
        const curManager = curManagerRel ? curManagerRel[0] : '';
        const codeLabel = u.role === 'Sinh viên' ? 'MSSV' : u.role === 'Giảng viên' ? 'Mã giảng viên' : 'Mã cán bộ';
        const isSelf = u.account === CTX.session.account;
        return (
          head(`Chỉnh sửa ${u.name}`, meta([['Tài khoản', code(u.account)], ['Vai trò', esc(u.role)]]), '', [['Người dùng', 'users.html']]) +
          card(
            `<form id="form-user-edit" data-account="${esc(u.account)}">
              ${field(codeLabel, `<input value="${esc(u.code)}" disabled>`)}
              ${field('Họ và tên đệm', `<input name="ho" required value="${esc(u.ho)}">`)}
              ${field('Tên', `<input name="ten" required value="${esc(u.ten)}">`)}
              ${field('Email', `<input value="${esc(u.email)}" disabled>`)}
              ${field('Trạng thái', `<select name="status"${isSelf ? ' disabled' : ''}><option value="Active"${u.status === 'Active' ? ' selected' : ''}>Active</option><option value="Inactive"${u.status === 'Inactive' ? ' selected' : ''}>Inactive</option></select>`, isSelf ? 'Không thể tự khóa tài khoản đang đăng nhập' : '')}
              ${u.role === 'Quản trị viên'
                ? field('QTV cấp trên', `<select name="managerAdminCode"><option value="">-- Không có --</option>${admins.map((a) => `<option value="${esc(a.code)}"${curManager === a.code ? ' selected' : ''}>${esc(a.code)} - ${esc(a.name)}</option>`).join('')}</select>`)
                : ''}
              ${field('Số điện thoại', `<div id="phone-list">${phonesHtml}</div><button class="btn btn-secondary btn-sm mt-1" type="button" data-add-phone="#phone-list">+ Thêm số điện thoại</button>`)}
              ${field('Mật khẩu mới', '<input type="password" name="password" pattern="[!-~]{6,}" placeholder="Để trống nếu không đổi">')}
              <div class="form-actions"><a class="btn" href="users.html">Hủy</a><button class="btn primary" type="submit">Lưu thay đổi</button></div>
            </form>`
          )
        );
      },
    },

    /* ==================== SINH VIÊN ==================== */
    'student/courses': {
      nav: 'courses',
      render: () => {
        const sortMode = ssGet(SORT_KEY) || 'term';
        const listCls = sortClasses(myClasses(), sortMode);
        const terms = LMS_DAL.CourseClassDAL.listDistinctTerms(listCls);
        const mssv = CTX.session.code;
        const viewMode = ssGet(VIEW_KEY) || 'card';
        const timeline = LMS_DAL.DashboardNotificationDAL.getStudentTimeline(mssv);

        const cardsHtml = listCls.length
          ? `<div class="course-grid" id="grid-student-courses">${listCls
              .map((c, idx) => {
                const s = subjectOf(c.subject);
                const t = teacherOf(c.teacherCode);
                const avg = studentClassAvg(c.code, mssv);
                return `<article class="course-card" data-term="${esc(c.term)}" data-search="${esc(`${c.code} ${s.code} ${s.name} ${t.name}`.toLowerCase())}">
                  <a class="course-banner pat-${idx % 4}" href="${withClass('course.html', c.code)}" style="text-decoration:none">
                    <span class="course-banner-tag">HK ${esc(c.term)} · ${esc(c.name)} · ${esc(c.status)}</span>
                  </a>
                  <div class="course-card-body">
                    <div class="course-card-code">${esc(s.code)} · ${esc(t.name)}</div>
                    <a class="course-card-title" href="${withClass('course.html', c.code)}" title="${esc(s.name)}">${esc(shortTitle(s.name))}</a>
                    <div class="course-card-foot">
                      <span>Điểm TB: <strong>${avg}</strong></span>
                      <a href="${withClass('course.html', c.code)}">Vào lớp →</a>
                    </div>
                  </div>
                </article>`;
              })
              .join('')}</div>`
          : '<div class="bk-info-banner">Bạn chưa được phân vào lớp học nào.</div>';

        const listHtml = table(
          ['Môn học', 'Học kỳ', 'Lớp', 'Giảng viên', 'Trạng thái', 'Điểm TB', ''],
          listCls.map((c) => {
            const s = subjectOf(c.subject);
            const t = teacherOf(c.teacherCode);
            return {
              attrs: ` data-term="${esc(c.term)}" data-search="${esc(`${c.code} ${s.code} ${s.name} ${t.name}`.toLowerCase())}"`,
              cells: [
                `${code(s.code)} ${esc(shortTitle(s.name))}`, esc(c.term), code(c.name), esc(t.name), sbadge(c.status),
                studentClassAvg(c.code, mssv), btn('Vào lớp', 'sm', withClass('course.html', c.code)),
              ],
            };
          }),
          { id: 'tbl-student-courses', empty: 'Bạn chưa được phân vào lớp học nào.' }
        );

        const filterTarget = viewMode === 'card' ? '#grid-student-courses' : '#tbl-student-courses';

        return (
          head('Các khóa học của tôi', `${esc(CTX.session.name)} · MSSV ${code(mssv)}`) +
          `<div class="dash-grid">
            ${card(
              `<h2>Tổng quan khóa học</h2>
              <div class="filter-bar">
                <select data-filter-attr="term" data-filter-target="${filterTarget}"><option value="">Tất cả học kỳ</option>${terms.map((t) => `<option value="${esc(t)}">HK ${esc(t)}</option>`).join('')}</select>
                <input data-filter-q="${filterTarget}" placeholder="Tìm kiếm khóa học...">
                <select data-sort-mode><option value="term"${sortMode === 'term' ? ' selected' : ''}>Học kỳ mới nhất</option><option value="name"${sortMode === 'name' ? ' selected' : ''}>Tên môn học</option><option value="code"${sortMode === 'code' ? ' selected' : ''}>Mã lớp</option></select>
                <select data-view-mode><option value="card"${viewMode === 'card' ? ' selected' : ''}>Dạng thẻ</option><option value="list"${viewMode === 'list' ? ' selected' : ''}>Dạng bảng</option></select>
              </div>
              ${viewMode === 'card' ? cardsHtml : listHtml}`
            )}
            ${card(
              `<h2>Mốc thời gian (${timeline.length})</h2>` +
                (timeline.length
                  ? timeline
                      .map(({ cls, item }) => {
                        const href = withClass((item.kind === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(item.code), cls.code);
                        const overdue = isOverdue(item.deadline);
                        return `<div class="bk-activity-row">
                          ${actIcon(item.kind === 'Quiz' ? 'quiz' : 'assign')}
                          <div class="bk-act-main">
                            <a class="bk-act-name" href="${href}">${esc(shortTitle(item.name))}</a>
                            <div class="bk-act-sub">${esc(cls.subject)} · ${esc(cls.name)} · Hạn: ${fmtTime(item.deadline)}${overdue ? ' · <span class="text-danger fw-medium">Quá hạn</span>' : ''}</div>
                          </div>
                        </div>`;
                      })
                      .join('')
                  : '<p class="text-muted mb-0">Không có bài tập cần hoàn thành.</p>')
            )}
          </div>`
        );
      },
    },

    'student/course': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const mssv = CTX.session.code;
        const anns = classAnnouncements(c.code);
        const mats = classMaterials(c.code);
        const items = classItems(c.code);
        const forums = classForums(c.code);

        return (
          courseHead() +
          tabs('course') +
          `<div class="d-flex justify-content-end mb-2"><button class="btn btn-link btn-sm" type="button" data-toggle-all-sections>Thu gọn toàn bộ</button></div>` +
          `<section class="bk-section">
            <div class="bk-section-head" data-toggle-section><span class="bk-chevron">▾</span><h3 class="bk-section-title">Chung & Thông báo (${anns.length})</h3></div>
            <div class="bk-section-body">
              ${anns.length
                ? anns
                    .map(
                      (a) => `<div class="bk-activity-row">
                        ${actIcon('announce')}
                        <div class="bk-act-main">
                          <a class="bk-act-name" href="${withClass('announcements.html', c.code)}">${esc(shortTitle(a.title))}</a>
                          <div class="bk-act-sub">${a.contents.map(esc).join(' · ')}</div>
                        </div>
                      </div>`
                    )
                    .join('')
                : '<p class="text-muted my-2">Chưa có thông báo nào.</p>'}
            </div>
          </section>` +
          `<section class="bk-section">
            <div class="bk-section-head" data-toggle-section><span class="bk-chevron">▾</span><h3 class="bk-section-title">Học liệu bài giảng (${mats.length})</h3></div>
            <div class="bk-section-body">
              ${mats.length
                ? mats
                    .map(
                      (m) => `<div class="bk-activity-row">
                        ${actIcon('material')}
                        <div class="bk-act-main">
                          <a class="bk-act-name" href="${withClass('materials.html', c.code)}">${esc(shortTitle(m.name))}</a>
                          <div class="bk-act-sub">${m.contents.map(esc).join(' · ')}</div>
                        </div>
                        <button class="btn btn-link btn-sm" type="button" data-alert="${esc('Đang tải xuống ' + (m.contents[0] || m.name) + ' (mô phỏng)')}">Tải về</button>
                      </div>`
                    )
                    .join('')
                : '<p class="text-muted my-2">Chưa có học liệu nào.</p>'}
            </div>
          </section>` +
          `<section class="bk-section">
            <div class="bk-section-head" data-toggle-section><span class="bk-chevron">▾</span><h3 class="bk-section-title">Bài tập & Quiz (${items.length})</h3></div>
            <div class="bk-section-body">
              ${items.length
                ? items
                    .map((it) => {
                      const rec = getRecord(it, mssv);
                      const href = withClass((it.kind === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(it.code), c.code);
                      const overdueTag = c.status === 'Đang học' && (rec.status === 'Chưa nộp' || rec.status === 'Chưa làm') && isOverdue(it.deadline) ? ' ' + sbadge('Quá hạn') : '';
                      return `<div class="bk-activity-row">
                        ${actIcon(it.kind === 'Quiz' ? 'quiz' : 'assign')}
                        <div class="bk-act-main">
                          <a class="bk-act-name" href="${href}">${esc(shortTitle(it.name))}</a>
                          <div class="bk-act-sub">Trọng số: <strong>${it.weight}%</strong> · Hạn nộp: ${fmtTime(it.deadline)} · Điểm: ${fmt(rec.score)}</div>
                        </div>
                        <span>${sbadge(rec.status)}${overdueTag}</span>
                      </div>`;
                    })
                    .join('')
                : '<p class="text-muted my-2">Chưa có bài tập hoặc quiz nào.</p>'}
            </div>
          </section>` +
          `<section class="bk-section">
            <div class="bk-section-head" data-toggle-section><span class="bk-chevron">▾</span><h3 class="bk-section-title">Diễn đàn thảo luận (${forums.length})</h3></div>
            <div class="bk-section-body">
              ${forums.length
                ? forums
                    .map((f) => {
                      const cnt = classPosts(c.code).filter((p) => !p.parent && p.forum === f.code).length;
                      return `<div class="bk-activity-row">
                        ${actIcon('forum')}
                        <div class="bk-act-main">
                          <a class="bk-act-name" href="${withClass('forum.html?f=' + encodeURIComponent(f.code), c.code)}">${esc(shortTitle(f.name))}</a>
                          <div class="bk-act-sub">${cnt} chủ đề thảo luận</div>
                        </div>
                      </div>`;
                    })
                    .join('')
                : '<p class="text-muted my-2">Lớp chưa có diễn đàn nào.</p>'}
            </div>
          </section>`
        );
      },
    },

    'student/materials': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const mats = classMaterials(c.code);
        return (
          courseHead('materials') +
          tabs('materials') +
          card(
            `<h2>Học liệu (${mats.length})</h2>` +
              table(
                ['Tiêu đề', 'Nội dung', 'Thao tác'],
                mats.map((m) => [
                  `<span class="fw-medium">${esc(shortTitle(m.name))}</span>`,
                  m.contents.map(esc).join('<br>'),
                  `<button class="btn btn-link btn-sm px-1" type="button" data-alert="${esc('Đang tải xuống ' + (m.contents[0] || shortTitle(m.name)) + ' (mô phỏng)')}">Tải về</button>`,
                ]),
                { empty: 'Lớp chưa có học liệu nào.' }
              )
          )
        );
      },
    },

    'student/announcements': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const anns = classAnnouncements(c.code);
        return (
          courseHead('announcements') +
          tabs('announcements') +
          card(
            `<h2>Thông báo lớp học (${anns.length})</h2>` +
              (anns.length
                ? anns
                    .map(
                      (a) =>
                        `<div class="post"><strong>${esc(shortTitle(a.title))}</strong><div class="mt-1">${a.contents
                          .map((line) => `<p class="mb-1" style="white-space:pre-wrap">${esc(line)}</p>`)
                          .join('')}</div></div>`
                    )
                    .join('')
                : '<div class="bk-info-banner">Lớp chưa có thông báo nào.</div>')
          )
        );
      },
    },

    'student/quizzes': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const mssv = CTX.session.code;
        const items = LMS_DAL.AssignmentDAL.listByClass(c.code, { kind: 'ALL', sortBy: 'deadline_asc' });
        return (
          courseHead('quizzes') +
          tabs('quizzes') +
          card(
            `<h2>Danh sách Bài tập & Quiz (${items.length})</h2>
            <div class="filter-bar">
              <input data-filter-q="#tbl-student-quizzes" placeholder="Tìm bài tập, quiz...">
              <select data-filter-attr="kind" data-filter-target="#tbl-student-quizzes"><option value="">Tất cả loại</option><option value="Quiz">Quiz</option><option value="Bài nộp">Bài nộp</option></select>
              <select data-sort-table="#tbl-student-quizzes"><option value="deadline_asc">Hạn nộp: Sớm nhất</option><option value="deadline_desc">Hạn nộp: Muộn nhất</option><option value="weight_desc">Trọng số: Cao → thấp</option><option value="name_asc">Tên: A → Z</option></select>
            </div>` +
              table(
                ['Bài tập / Quiz', 'Loại', 'Trọng số', 'Mở từ', 'Hạn nộp', 'Trạng thái', 'Điểm', ''],
                items.map((i) => {
                  const rec = getRecord(i, mssv);
                  const href = withClass((i.kind === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(i.code), c.code);
                  const overdueTag = c.status === 'Đang học' && (rec.status === 'Chưa nộp' || rec.status === 'Chưa làm') && isOverdue(i.deadline) ? ' ' + sbadge('Quá hạn') : '';
                  return {
                    attrs: ` data-kind="${esc(i.kind)}" data-deadline="${esc(i.deadline)}" data-posted="${esc(i.posted)}" data-weight="${i.weight}" data-name="${esc(i.name.toLowerCase())}" data-search="${esc(`${i.code} ${i.name}`.toLowerCase())}"`,
                    cells: [
                      `<a class="fw-medium" href="${href}">${esc(shortTitle(i.name))}</a>`, esc(i.kind),
                      `${i.weight}%`, fmtTime(i.posted), fmtTime(i.deadline), `${sbadge(rec.status)}${overdueTag}`, fmt(rec.score), btn('Mở', 'sm', href),
                    ],
                  };
                }),
                { id: 'tbl-student-quizzes', empty: 'Lớp chưa có bài tập hoặc quiz nào.' }
              )
          )
        );
      },
    },

    'student/quiz-intro': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const mssv = CTX.session.code;
        const quizzes = classItems(c.code).filter((x) => x.kind === 'Quiz');
        const q = quizzes.find((x) => x.code === qp('i')) || quizzes[0];
        if (!q) return courseHead('quizzes') + tabs('quizzes') + card('<p class="empty-state">Không tìm thấy bài quiz.</p>');
        const rec = getRecord(q, mssv);
        const attemptsLeft = Math.max(0, (q.maxAttempts || 1) - (rec.attempts || 0));
        const isClosed = c.status !== 'Đang học';
        const overdue = isOverdue(q.deadline);
        const notOpen = isNotOpenYet(q.posted);
        const canAttempt = !isClosed && !overdue && !notOpen && attemptsLeft > 0;
        const blockLabel = isClosed ? 'Lớp đã kết thúc' : overdue ? 'Đã quá hạn làm bài' : notOpen ? 'Chưa đến giờ mở' : 'Đã hết lượt làm bài';
        const justDone = qp('done') === '1';
        return (
          head(
            `${actIcon('quiz')} ${esc(shortTitle(q.name))}`,
            meta([['Trọng số', `${q.weight}%`], ['Mở từ', fmtTime(q.posted)], ['Hạn nộp', fmtTime(q.deadline)]]),
            '',
            [['Bài tập & Quiz', withClass('quizzes.html', c.code)]]
          ) +
          (justDone ? `<div class="alert alert-success" role="status">Đã nộp bài quiz thành công! Điểm tổng hợp hiện tại (${esc(q.scoring)}): <strong>${fmt(rec.score)} / 10.00</strong>.</div>` : '') +
          (isClosed ? `<div class="alert alert-secondary">Lớp hiện ở trạng thái <strong>${esc(c.status)}</strong>, không mở làm lượt mới.</div>` : '') +
          (!isClosed && overdue ? `<div class="alert alert-danger">Bài quiz đã quá hạn (${fmtTime(q.deadline)}), không thể thực hiện lượt làm mới.</div>` : '') +
          `<div class="bk-info-box">
            <div class="bk-dates">
              <div><strong>Mở từ:</strong> ${fmtTime(q.posted)}</div>
              <div><strong>Hạn nộp:</strong> ${fmtTime(q.deadline)}</div>
            </div>
            <hr>
            <p class="mb-2">${esc(q.desc)}</p>
            ${q.attachments && q.attachments.length ? `<div class="mb-2"><strong>Tệp đính kèm:</strong> ${q.attachments.map(esc).join(', ')}</div>` : ''}
            <div class="muted">
              • Thời gian làm bài: <strong>${q.duration > 0 ? q.duration + ' phút' : 'Không giới hạn'}</strong><br>
              • Số lần làm cho phép: <strong>${q.maxAttempts}</strong> (đã làm ${rec.attempts || 0} lần)<br>
              • Cách tính điểm: <strong>${esc(q.scoring)}</strong>
            </div>
          </div>` +
          `<div class="actions mb-3">${
            canAttempt
              ? btn(rec.attempts > 0 ? 'Làm lại bài kiểm tra' : 'Bắt đầu làm bài', 'primary', withClass('quiz.html?i=' + encodeURIComponent(q.code), c.code))
              : `<button class="btn btn-secondary" type="button" disabled>${blockLabel}</button>`
          }${btn('Quay về danh sách', '', withClass('quizzes.html', c.code))}</div>` +
          card(
            `<h2>Tóm tắt các lần làm bài</h2>` +
              (rec.attemptList && rec.attemptList.length
                ? table(
                    ['Lần thử', 'Trạng thái', 'Thời gian bắt đầu', 'Nội dung bài làm', 'Điểm (thang 10)'],
                    rec.attemptList.map((a) => [a.attemptNo, sbadge('Đã làm'), fmtTime(a.startedAt), esc(a.content || '—'), fmt(a.score)])
                  ) + `<div class="mt-2"><strong>Điểm tổng hợp (${esc(q.scoring)}): ${fmt(rec.score)} / 10.00</strong></div>`
                : '<p class="text-muted mb-0">Bạn chưa thực hiện lần làm bài nào cho quiz này.</p>')
          )
        );
      },
    },

    'student/quiz': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const mssv = CTX.session.code;
        const quizzes = classItems(c.code).filter((x) => x.kind === 'Quiz');
        const q = quizzes.find((x) => x.code === qp('i')) || quizzes[0];
        if (!q) return courseHead('quizzes') + tabs('quizzes') + card('<p class="empty-state">Không tìm thấy bài quiz.</p>');
        const rec = getRecord(q, mssv);
        if (c.status !== 'Đang học') {
          return head(`${actIcon('quiz')} ${esc(shortTitle(q.name))}`, '', '', [['Bài tập & Quiz', withClass('quizzes.html', c.code)], ['Chi tiết quiz', withClass('quiz-intro.html?i=' + encodeURIComponent(q.code), c.code)]]) +
            card('<div class="alert alert-warning mb-0">Lớp học phần đã kết thúc, không thể tạo lượt làm Quiz mới.</div>');
        }
        if (isNotOpenYet(q.posted)) {
          return head(`${actIcon('quiz')} ${esc(shortTitle(q.name))}`, '', '', [['Bài tập & Quiz', withClass('quizzes.html', c.code)], ['Chi tiết quiz', withClass('quiz-intro.html?i=' + encodeURIComponent(q.code), c.code)]]) +
            card(`<div class="alert alert-warning mb-0">Bài quiz chưa đến thời gian mở (${fmtTime(q.posted)}).</div>`);
        }
        if (isOverdue(q.deadline)) {
          return head(`${actIcon('quiz')} ${esc(shortTitle(q.name))}`, '', '', [['Bài tập & Quiz', withClass('quizzes.html', c.code)], ['Chi tiết quiz', withClass('quiz-intro.html?i=' + encodeURIComponent(q.code), c.code)]]) +
            card(`<div class="alert alert-danger mb-0">Bài quiz đã quá hạn (${fmtTime(q.deadline)}).</div>`);
        }
        if ((rec.attempts || 0) >= (q.maxAttempts || 1)) {
          return head(`${actIcon('quiz')} ${esc(shortTitle(q.name))}`, '', '', [['Bài tập & Quiz', withClass('quizzes.html', c.code)], ['Chi tiết quiz', withClass('quiz-intro.html?i=' + encodeURIComponent(q.code), c.code)]]) +
            card('<div class="alert alert-warning mb-0">Bạn đã sử dụng hết số lần làm bài tối đa cho quiz này.</div>');
        }
        const startedAt = nowStr(true);
        return (
          head(
            `${actIcon('quiz')} ${esc(shortTitle(q.name))}`,
            meta([['Lần thử thứ', (rec.attempts || 0) + 1], ['Bắt đầu lúc', fmtTime(startedAt)], ['Hạn nộp', fmtTime(q.deadline)]]),
            '',
            [['Bài tập & Quiz', withClass('quizzes.html', c.code)], ['Chi tiết quiz', withClass('quiz-intro.html?i=' + encodeURIComponent(q.code), c.code)]]
          ) +
          (q.duration > 0
            ? card(`<h2>Thời gian còn lại</h2><span class="timer" data-countdown data-seconds="${q.duration * 60}" data-auto-submit="#form-quiz-submit">${String(q.duration).padStart(2, '0')}:00</span>`)
            : card('<h2>Thời gian</h2><p class="mb-0">Không giới hạn thời lượng</p>')) +
          card(`<h2>Mô tả & Đề bài</h2><p style="white-space:pre-wrap" class="mb-2">${esc(q.desc || 'Hoàn thành câu trả lời trắc nghiệm bên dưới.')}</p>${q.attachments && q.attachments.length ? `<div class="muted">Tệp đính kèm: ${q.attachments.map(esc).join(', ')}</div>` : ''}`) +
          card(
            `<form id="form-quiz-submit" data-class="${esc(c.code)}" data-item="${esc(q.code)}" data-started="${esc(startedAt)}"><h2>Bài làm của bạn</h2>
              ${field('Nội dung bài làm', '<textarea name="answer" rows="4" placeholder="VD: 1A-2B-3C-4D-5A-6B-7C-8D..."></textarea>')}
              ${field('Đính kèm (tùy chọn)', '<input type="file" name="file">')}
              <div class="form-actions"><a class="btn" href="${withClass('quiz-intro.html?i=' + encodeURIComponent(q.code), c.code)}">Hủy</a><button class="btn primary" type="submit">Kết thúc & Nộp bài</button></div>
            </form>`
          )
        );
      },
    },

    'student/submit': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const mssv = CTX.session.code;
        const assigns = classItems(c.code).filter((x) => x.kind === 'Bài nộp');
        const a = assigns.find((x) => x.code === qp('i')) || assigns[0];
        if (!a) return courseHead('quizzes') + tabs('quizzes') + card('<p class="empty-state">Không tìm thấy bài tập nộp file.</p>');
        const rec = getRecord(a, mssv);
        const done = rec.status !== 'Chưa nộp';
        const graded = rec.score != null;
        const isClosed = c.status !== 'Đang học';
        const overdue = !done && isOverdue(a.deadline);
        const notOpen = isNotOpenYet(a.posted);
        const canEditSub = !isClosed && !notOpen && !graded;
        const statusCellClass = rec.status === 'Đã nộp' ? 'cell-ok' : rec.status === 'Nộp trễ' || overdue ? 'cell-late' : 'cell-warn';
        const timeCellClass = rec.status === 'Nộp trễ' || overdue ? 'cell-late' : done ? 'cell-ok' : '';
        const deadlineText =
          rec.status === 'Nộp trễ'
            ? 'Nộp trễ'
            : done
            ? 'Đúng hạn'
            : overdue
            ? `Quá hạn (${fmtTime(a.deadline)})`
            : notOpen
            ? `Mở từ ${fmtTime(a.posted)}`
            : 'Còn hạn';

        return (
          head(
            `${actIcon('assign')} ${esc(shortTitle(a.name))}`,
            meta([['Trọng số', `${a.weight}%`]]),
            '',
            [['Bài tập & Quiz', withClass('quizzes.html', c.code)]]
          ) +
          (isClosed ? `<div class="alert alert-secondary">Lớp hiện ở trạng thái <strong>${esc(c.status)}</strong>, không cho phép nộp mới hoặc xóa bài nộp.</div>` : '') +
          `<div class="bk-info-box">
            <div class="bk-dates">
              <div><strong>Mở từ:</strong> ${fmtTime(a.posted)}</div>
              <div><strong>Hạn nộp:</strong> ${fmtTime(a.deadline)}</div>
            </div>
            <hr>
            <p class="mb-2">${esc(a.desc)}</p>
            ${a.attachments && a.attachments.length ? `<div class="muted"><strong>Tệp đính kèm đề bài:</strong> ${a.attachments.map(esc).join(', ')}</div>` : ''}
          </div>` +
          `<div class="actions mb-3" id="submit-actions">
            ${canEditSub ? `<button class="btn btn-primary" type="button" data-show="#submit-form-card" data-hide="#submit-actions">${done ? 'Sửa bài nộp' : 'Thêm bài nộp'}</button>` : ''}
            ${!isClosed && done && !graded ? `<button class="btn btn-outline-danger" type="button" data-remove-submission="${esc(a.code)}" data-class="${esc(c.code)}">Loại bỏ bài nộp</button>` : ''}
            ${btn('Quay về danh sách', '', withClass('quizzes.html', c.code))}
          </div>` +
          `<h2 class="h3 mb-2" style="color:var(--bk-cobalt)">Trạng thái bài nộp</h2>
          <table class="bk-status-table mb-4">
            <tbody>
              <tr><th>Trạng thái bài nộp</th><td class="${statusCellClass}">${done ? esc(rec.status) : overdue ? 'Chưa nộp (Quá hạn)' : 'Chưa nộp'}</td></tr>
              <tr><th>Trạng thái chấm điểm</th><td class="${graded ? 'cell-ok' : ''}">${graded ? `Đã chấm điểm (${fmt(rec.score)} / 10.00)` : 'Chưa chấm điểm'}</td></tr>
              <tr><th>Tình trạng hạn nộp</th><td class="${timeCellClass}">${deadlineText}</td></tr>
              <tr><th>Chỉnh sửa lần cuối</th><td>${fmtTime(rec.time)}</td></tr>
              <tr><th>Nội dung / Tập tin đã nộp</th><td>${rec.contents && rec.contents.length ? rec.contents.map(esc).join('<br>') : '—'}</td></tr>
            </tbody>
          </table>` +
          (canEditSub
            ? `<section class="card hidden" id="submit-form-card"><div class="card-body">
                <h2>${done ? 'Cập nhật bài nộp' : 'Nộp bài tập'}</h2>
                <form id="form-file-submit" data-class="${esc(c.code)}" data-item="${esc(a.code)}">
                  ${field('Nội dung / Danh sách tệp', `<textarea name="content" rows="4" placeholder="Nhập nội dung hoặc tên tệp (mỗi dòng 1 mục)...">${done && rec.contents ? esc(rec.contents.join('\n')) : ''}</textarea>`)}
                  ${field('Đính kèm tệp', '<input type="file" name="file" multiple>')}
                  <div class="form-actions">
                    <button class="btn" type="button" data-hide="#submit-form-card" data-show="#submit-actions">Hủy</button>
                    <button class="btn primary" type="submit">${done ? 'Lưu thay đổi' : 'Nộp bài'}</button>
                  </div>
                </form>
              </div></section>`
            : '')
        );
      },
    },

    'student/submit-success': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const mssv = CTX.session.code;
        const assigns = classItems(c.code).filter((x) => x.kind === 'Bài nộp');
        const a = assigns.find((x) => x.code === qp('i')) || assigns[0];
        if (!a) return courseHead('quizzes') + tabs('quizzes') + card('<p class="empty-state">Không tìm thấy bài tập.</p>');
        const rec = getRecord(a, mssv);
        return (
          head(`${actIcon('assign')} Nộp bài thành công`, esc(shortTitle(a.name)), '', [['Bài tập & Quiz', withClass('quizzes.html', c.code)]]) +
          `<div class="alert alert-success" role="status">Bài nộp của bạn đã được lưu vào hệ thống.</div>` +
          `<table class="bk-status-table mb-3"><tbody>
            <tr><th>Trạng thái</th><td class="${rec.status === 'Nộp trễ' ? 'cell-late' : 'cell-ok'}">${esc(rec.status)}</td></tr>
            <tr><th>Thời gian nộp</th><td>${fmtTime(rec.time ?? nowStr(true))}</td></tr>
            <tr><th>Nội dung / tệp</th><td>${rec.contents && rec.contents.length ? rec.contents.map(esc).join('<br>') : '—'}</td></tr>
            <tr><th>Hạn nộp</th><td>${fmtTime(a.deadline)}</td></tr>
          </tbody></table>` +
          `<div class="actions">${btn('Về danh sách bài tập', 'primary', withClass('quizzes.html', c.code))}${btn('Xem trạng thái bài nộp', '', withClass('submit.html?i=' + encodeURIComponent(a.code), c.code))}</div>`
        );
      },
    },

    'student/grades': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const s = subjectOf(c.subject);
        const mssv = CTX.session.code;
        const report = LMS_DAL.GradebookDAL.getStudentGradeReport(c.code, mssv);
        const avg = report && report.diemTrungBinh != null ? report.diemTrungBinh.toFixed(2) : '—';
        const avgPct = avg !== '—' ? `${(Number(avg) * 10).toFixed(1)} %` : '—';
        const totalW = report ? report.rows.reduce((acc, r) => acc + Number(r.item.weight || 0), 0) : 0;

        const rows = (report ? report.rows : []).map(({ item: i, rec }) => {
          const href = withClass((i.kind === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(i.code), c.code);
          const pct = rec.score != null ? `${(Number(rec.score) * 10).toFixed(1)} %` : '—';
          return [
            `<div class="d-flex align-items-center gap-2">${actIcon(i.kind === 'Quiz' ? 'quiz' : 'assign')}<div><div class="muted" style="font-size:.72rem;text-transform:uppercase">${esc(i.kind)}</div><a class="fw-medium" href="${href}">${esc(shortTitle(i.name))}</a></div></div>`,
            `${i.weight}%`,
            sbadge(rec.status),
            fmt(rec.score),
            '0–10',
            pct,
          ];
        });
        if (rows.length) {
          rows.push({
            attrs: ' class="row-total"',
            cells: [`Σ Tổng khóa học — ${esc(shortTitle(s.name))}`, `${totalW}%`, '', avg, '0–10', avgPct],
          });
        }

        return (
          courseHead('grades') +
          tabs('grades') +
          `<div class="d-flex align-items-center gap-3 mb-3">
            ${brandImg('profile-avatar-img sm', CTX.session.name)}
            <div>
              <div class="fw-bold" style="color:var(--bk-teal);font-size:1.08rem">${esc(CTX.session.name)}</div>
              <div class="muted">MSSV ${code(mssv)}</div>
            </div>
          </div>` +
          card(
            table(['Hạng mục', 'Trọng số', 'Trạng thái', 'Điểm', 'Khoảng', 'Phần trăm'], rows, { empty: 'Chưa có đầu điểm nào trong lớp này.' })
          )
        );
      },
    },

    'student/forum': { nav: 'courses', courseScoped: true, render: forumPage },
    'student/forum-post': { nav: 'courses', courseScoped: true, render: forumPostPage },
    'student/forum-post-edit': { nav: 'courses', courseScoped: true, render: forumPostEditPage },

    'student/profile': {
      nav: 'profile',
      render: () => {
        const u = CTX.session.user;
        const classes = myClasses();
        const gpaInfo = LMS_DAL.GradebookDAL.computeStudentOverallGPA(u.code);
        const phonesHtml = (u.phones.length ? u.phones : [''])
          .map(
            (p, idx) =>
              `<div class="phone-row"><input name="phone[]" value="${esc(p)}" pattern="(\\+84|0)[0-9]{9}" placeholder="VD: +84901234567"${idx === 0 ? ' required' : ''}>${idx > 0 ? '<button class="btn btn-link btn-sm text-danger" type="button" data-remove-phone>Xóa</button>' : ''}</div>`
          )
          .join('');
        return (
          breadcrumb('Hồ sơ cá nhân') +
          `<div class="profile-hero">
            ${brandImg('profile-avatar-img', u.name)}
            <div class="me-auto">
              <h1 class="h2 mb-0" style="color:var(--bk-cobalt)">${esc(u.name)}</h1>
              <div class="muted">Sinh viên · MSSV ${code(u.code)} · ${sbadge(u.status)}</div>
            </div>
            <button class="btn btn-primary" type="button" data-show="#edit-profile" data-hide="#view-profile">Chỉnh sửa hồ sơ</button>
          </div>` +
          `<div id="view-profile" class="grid-2">
            ${card(
              '<h2>Thông tin cá nhân</h2>' +
                list([
                  `<strong>Họ và tên:</strong> ${esc(u.name)}`,
                  `<strong>Tên tài khoản:</strong> ${code(u.account)}`,
                  `<strong>Email:</strong> ${esc(u.email)}`,
                  `<strong>MSSV:</strong> ${code(u.code)}`,
                  `<strong>Số điện thoại:</strong> ${u.phones.length ? u.phones.map(esc).join(', ') : '—'}`,
                ])
            )}
            ${card(
              '<h2>Khóa học & Kết quả</h2>' +
                list(
                  classes.map((c) => {
                    const s = subjectOf(c.subject);
                    return `<a class="fw-medium" href="${withClass('course.html', c.code)}">${esc(shortTitle(s.name))} (${c.subject} · ${c.name})</a> <span class="muted">· ${esc(c.status)} · Điểm TB: <strong>${studentClassAvg(c.code, u.code)}</strong></span>`;
                  }),
                  'Chưa tham gia khóa học nào.'
                ) +
                `<div class="mt-3 pt-2 border-top d-flex justify-content-between gap-2"><span class="muted">GPA tích lũy (${gpaInfo.soLopDaCoDiem}/${gpaInfo.tongSoLopThamGia} lớp có điểm) </span><strong>${gpaInfo.gpa} / 10.00</strong></div>`
            )}
          </div>` +
          `<section class="card hidden" id="edit-profile"><div class="card-body"><h2>Chỉnh sửa hồ sơ cá nhân</h2><form id="form-profile">
            <div class="form-grid">
              ${field('Tên tài khoản', `<input value="${esc(u.account)}" disabled>`)}
              ${field('MSSV', `<input value="${esc(u.code)}" disabled>`)}
              ${field('Email', `<input value="${esc(u.email)}" disabled>`)}
              ${field('Họ và tên đệm', `<input name="ho" required value="${esc(u.ho)}">`)}
              ${field('Tên', `<input name="ten" required value="${esc(u.ten)}">`)}
              ${field('Số điện thoại', `<div id="phone-list">${phonesHtml}</div><button class="btn btn-secondary btn-sm mt-1" type="button" data-add-phone="#phone-list">+ Thêm số điện thoại</button>`, 'Định dạng +84xxxxxxxxx (tự đổi đầu 0 sang +84)')}
              <div class="full">${field('Mật khẩu mới', '<input type="password" name="password" pattern="[!-~]{6,}" placeholder="Để trống nếu không đổi">')}</div>
            </div>
            <div class="form-actions">
              <button class="btn" type="button" data-show="#view-profile" data-hide="#edit-profile">Hủy</button>
              <button class="btn primary" type="submit">Lưu thay đổi</button>
            </div>
          </form></div></section>`
        );
      },
    },

    /* ==================== GIẢNG VIÊN ==================== */
    'lecturer/courses': {
      nav: 'courses',
      render: () => {
        const sortMode = ssGet(SORT_KEY) || 'term';
        const listCls = sortClasses(myClasses(), sortMode);
        const terms = LMS_DAL.CourseClassDAL.listDistinctTerms(listCls);
        const viewMode = ssGet(VIEW_KEY) || 'card';
        const pendingQueue = LMS_DAL.DashboardNotificationDAL.getLecturerPendingGrading(CTX.session.code);

        const cardsHtml = listCls.length
          ? `<div class="course-grid" id="grid-lect-courses">${listCls
              .map((c, idx) => {
                const s = subjectOf(c.subject);
                return `<article class="course-card" data-term="${esc(c.term)}" data-search="${esc(`${c.code} ${s.code} ${s.name}`.toLowerCase())}">
                  <a class="course-banner pat-${idx % 4}" href="${withClass('course.html', c.code)}" style="text-decoration:none">
                    <span class="course-banner-tag">HK ${esc(c.term)} · ${esc(c.name)} · ${esc(c.status)}</span>
                  </a>
                  <div class="course-card-body">
                    <div class="course-card-code">${esc(s.code)} · Sĩ số: ${c.siSo} SV</div>
                    <a class="course-card-title" href="${withClass('course.html', c.code)}" title="${esc(s.name)}">${esc(shortTitle(s.name))}</a>
                    <div class="course-card-foot">
                      <a href="${withClass('submissions.html', c.code)}">Chấm điểm</a>
                      <a href="${withClass('course.html', c.code)}">Vào lớp →</a>
                    </div>
                  </div>
                </article>`;
              })
              .join('')}</div>`
          : '<div class="bk-info-banner">Bạn chưa được phân công phụ trách lớp học nào.</div>';

        const listHtml = table(
          ['Môn học', 'Học kỳ', 'Lớp', 'Trạng thái', 'Sĩ số', ''],
          listCls.map((c) => {
            const s = subjectOf(c.subject);
            return {
              attrs: ` data-term="${esc(c.term)}" data-search="${esc(`${c.code} ${s.code} ${s.name}`.toLowerCase())}"`,
              cells: [`${code(s.code)} ${esc(shortTitle(s.name))}`, esc(c.term), code(c.name), sbadge(c.status), c.siSo, btn('Vào lớp', 'sm', withClass('course.html', c.code))],
            };
          }),
          { id: 'tbl-lect-courses', empty: 'Bạn chưa được phân công phụ trách lớp học nào.' }
        );

        const filterTarget = viewMode === 'card' ? '#grid-lect-courses' : '#tbl-lect-courses';

        return (
          head('Các lớp đang dạy', `Giảng viên ${esc(CTX.session.name)} · Mã GV ${code(CTX.session.code)}`) +
          `<div class="dash-grid">
            ${card(
              `<h2>Tổng quan lớp giảng dạy</h2>
              <div class="filter-bar">
                <select data-filter-attr="term" data-filter-target="${filterTarget}"><option value="">Tất cả học kỳ</option>${terms.map((t) => `<option value="${esc(t)}">HK ${esc(t)}</option>`).join('')}</select>
                <input data-filter-q="${filterTarget}" placeholder="Tìm kiếm lớp học...">
                <select data-sort-mode><option value="term"${sortMode === 'term' ? ' selected' : ''}>Học kỳ mới nhất</option><option value="name"${sortMode === 'name' ? ' selected' : ''}>Tên môn học</option><option value="code"${sortMode === 'code' ? ' selected' : ''}>Mã lớp</option></select>
                <select data-view-mode><option value="card"${viewMode === 'card' ? ' selected' : ''}>Dạng thẻ</option><option value="list"${viewMode === 'list' ? ' selected' : ''}>Dạng bảng</option></select>
              </div>
              ${viewMode === 'card' ? cardsHtml : listHtml}`
            )}
            ${card(
              `<h2>Bài nộp chờ chấm (${pendingQueue.reduce((s, x) => s + x.count, 0)})</h2>` +
                (pendingQueue.length
                  ? pendingQueue
                      .map(
                        ({ cls, item, count }) => `<div class="bk-activity-row">
                          ${actIcon(item.kind === 'Quiz' ? 'quiz' : 'assign')}
                          <div class="bk-act-main">
                            <a class="bk-act-name" href="${withClass('submissions.html?i=' + encodeURIComponent(item.code), cls.code)}">${esc(shortTitle(item.name))}</a>
                            <div class="bk-act-sub">${esc(cls.subject)} · ${esc(cls.name)} · <strong>${count}</strong> bài chờ chấm</div>
                          </div>
                        </div>`
                      )
                      .join('')
                  : '<p class="text-muted mb-0">Tất cả bài nộp đã được chấm điểm.</p>')
            )}
          </div>`
        );
      },
    },

    'lecturer/course': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const isClosed = c.status !== 'Đang học';
        const anns = classAnnouncements(c.code);
        const mats = classMaterials(c.code);
        const items = classItems(c.code);
        const students = classStudents(c);
        const pendingCount = items.reduce(
          (acc, it) =>
            acc +
            students.filter((st) => {
              const rec = getRecord(it, st.code);
              return rec.status !== 'Chưa nộp' && rec.status !== 'Chưa làm' && rec.score == null;
            }).length,
          0
        );

        return (
          courseHead() +
          tabs('course') +
          `<div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <div class="actions">
              ${!isClosed ? btn('+ Học liệu / thông báo', 'primary', withClass('material-form.html', c.code)) : ''}
              ${!isClosed ? btn('+ Bài tập / quiz', 'teal', withClass('assignment-form.html', c.code)) : ''}
              ${btn(isClosed ? 'Xem bài nộp' : `Chấm điểm (${pendingCount} chờ)`, '', withClass('submissions.html', c.code))}
              ${btn('Bảng điểm lớp', '', withClass('gradebook.html', c.code))}
            </div>
            <button class="btn btn-link btn-sm" type="button" data-toggle-all-sections>Thu gọn toàn bộ</button>
          </div>` +
          `<section class="bk-section">
            <div class="bk-section-head" data-toggle-section><span class="bk-chevron">▾</span><h3 class="bk-section-title">Chung & Thông báo (${anns.length})</h3></div>
            <div class="bk-section-body">
              ${anns.length
                ? anns
                    .map(
                      (a) => `<div class="bk-activity-row">
                        ${actIcon('announce')}
                        <div class="bk-act-main">
                          <strong>${esc(shortTitle(a.title))}</strong>
                          <div class="bk-act-sub">${a.contents.map(esc).join(' · ')}</div>
                        </div>
                        ${!isClosed ? btn('Sửa', 'sm', withClass(`material-form.html?mode=edit&type=announcement&id=${encodeURIComponent(a.code)}`, c.code)) : ''}
                      </div>`
                    )
                    .join('')
                : '<p class="text-muted my-2">Chưa có thông báo nào.</p>'}
            </div>
          </section>` +
          `<section class="bk-section">
            <div class="bk-section-head" data-toggle-section><span class="bk-chevron">▾</span><h3 class="bk-section-title">Học liệu (${mats.length})</h3></div>
            <div class="bk-section-body">
              ${mats.length
                ? mats
                    .map(
                      (m) => `<div class="bk-activity-row">
                        ${actIcon('material')}
                        <div class="bk-act-main">
                          <strong>${esc(shortTitle(m.name))}</strong>
                          <div class="bk-act-sub">${m.contents.map(esc).join(' · ')}</div>
                        </div>
                        ${!isClosed ? btn('Sửa', 'sm', withClass(`material-form.html?mode=edit&type=material&id=${encodeURIComponent(m.code)}`, c.code)) : ''}
                      </div>`
                    )
                    .join('')
                : '<p class="text-muted my-2">Chưa có học liệu nào.</p>'}
            </div>
          </section>` +
          `<section class="bk-section">
            <div class="bk-section-head" data-toggle-section><span class="bk-chevron">▾</span><h3 class="bk-section-title">Bài tập & Quiz (${items.length})</h3></div>
            <div class="bk-section-body">
              ${items.length
                ? items
                    .map((it) => {
                      const subCnt = students.filter((st) => {
                        const r = getRecord(it, st.code);
                        return r.status !== 'Chưa nộp' && r.status !== 'Chưa làm';
                      }).length;
                      return `<div class="bk-activity-row">
                        ${actIcon(it.kind === 'Quiz' ? 'quiz' : 'assign')}
                        <div class="bk-act-main">
                          <a class="bk-act-name" href="${withClass('submissions.html?i=' + encodeURIComponent(it.code), c.code)}">${esc(shortTitle(it.name))}</a>
                          <div class="bk-act-sub">Trọng số: <strong>${it.weight}%</strong> · Hạn: ${fmtTime(it.deadline)} · Đã nộp/làm: <strong>${subCnt}/${students.length}</strong> SV</div>
                        </div>
                        ${btn(isClosed ? 'Xem' : 'Chấm', 'sm', withClass('submissions.html?i=' + encodeURIComponent(it.code), c.code))}
                        ${!isClosed ? btn('Sửa', 'sm', withClass('assignment-form.html?mode=edit&i=' + encodeURIComponent(it.code), c.code)) : ''}
                      </div>`;
                    })
                    .join('')
                : '<p class="text-muted my-2">Chưa có bài tập hoặc quiz nào.</p>'}
            </div>
          </section>`
        );
      },
    },

    'lecturer/members': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const members = LMS_DAL.CourseClassDAL.listClassMembers(c.code);
        return (
          courseHead('members') +
          tabs('members') +
          card(
            `<h2>Danh sách sinh viên (${members.length})</h2>` +
              table(
                ['MSSV', 'Họ tên', 'Email', 'Trạng thái', 'Điểm TB', ''],
                members.map((m) => [
                  code(m.code), esc(m.name), esc(m.email), sbadge(m.status),
                  m.diemTrungBinh, btn('Xem điểm', 'sm', withClass('grade-detail.html?s=' + encodeURIComponent(m.code), c.code)),
                ]),
                { empty: 'Lớp chưa có sinh viên nào.' }
              )
          )
        );
      },
    },

    'lecturer/materials': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const isClosed = c.status !== 'Đang học';
        const mats = classMaterials(c.code);
        const anns = classAnnouncements(c.code);
        return (
          courseHead('materials') +
          tabs('materials') +
          head('Học liệu & thông báo', '', !isClosed ? btn('+ Tạo học liệu / thông báo', 'primary', withClass('material-form.html', c.code)) : '') +
          (isClosed ? '<div class="alert alert-secondary">Lớp học đã kết thúc — học liệu và thông báo ở chế độ chỉ xem.</div>' : '') +
          card(
            `<h2>Học liệu (${mats.length})</h2>` +
              table(
                ['Tiêu đề', 'Nội dung', ...(!isClosed ? ['Thao tác'] : [])],
                mats.map((m) => {
                  const row = [`<span class="fw-medium">${esc(shortTitle(m.name))}</span>`, m.contents.map(esc).join('<br>')];
                  if (!isClosed) {
                    row.push(
                      btn('Sửa', 'sm', withClass(`material-form.html?mode=edit&type=material&id=${encodeURIComponent(m.code)}`, c.code)) +
                        ' ' +
                        `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-material="${esc(m.code)}">Xóa</button>`
                    );
                  }
                  return row;
                }),
                { empty: 'Chưa có học liệu nào.' }
              )
          ) +
          card(
            `<h2>Thông báo (${anns.length})</h2>` +
              table(
                ['Tiêu đề', 'Nội dung', ...(!isClosed ? ['Thao tác'] : [])],
                anns.map((a) => {
                  const row = [`<span class="fw-medium">${esc(shortTitle(a.title))}</span>`, a.contents.map(esc).join('<br>')];
                  if (!isClosed) {
                    row.push(
                      btn('Sửa', 'sm', withClass(`material-form.html?mode=edit&type=announcement&id=${encodeURIComponent(a.code)}`, c.code)) +
                        ' ' +
                        `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-announcement="${esc(a.code)}">Xóa</button>`
                    );
                  }
                  return row;
                }),
                { empty: 'Chưa có thông báo nào.' }
              )
          )
        );
      },
    },

    'lecturer/material-form': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const isClosed = c.status !== 'Đang học';
        const edit = qp('mode') === 'edit';
        const kind = qp('type', 'material');
        const id = qp('id', '');
        const existing = edit
          ? kind === 'announcement'
            ? LMS_DAL.AnnouncementDAL.getByCode(c.code, id)
            : LMS_DAL.MaterialDAL.getByCode(c.code, id)
          : null;
        const isAnn = kind === 'announcement';
        return (
          head(
            existing ? `Chỉnh sửa ${isAnn ? 'thông báo' : 'học liệu'}` : 'Tạo học liệu / thông báo',
            '',
            '',
            [['Học liệu & thông báo', withClass('materials.html', c.code)]]
          ) +
          (isClosed ? `<div class="alert alert-warning">Lớp ở trạng thái <strong>${esc(c.status)}</strong> — không thể thêm hoặc sửa nội dung.</div>` : '') +
          card(
            `<form id="form-material" data-class="${esc(c.code)}" data-edit-id="${existing ? esc(existing.code) : ''}" data-edit-type="${existing ? esc(kind) : ''}"><div class="form-grid">
              ${field('Loại', `<select name="type"${existing ? ' disabled' : ''}><option value="material"${!isAnn ? ' selected' : ''}>Học liệu</option><option value="announcement"${isAnn ? ' selected' : ''}>Thông báo</option></select>`)}
              ${field('Mã', `<input value="${existing ? esc(existing.code) : ''}" placeholder="Tự động tạo" disabled>`)}
              <div class="full">${field('Tiêu đề', `<input name="title" required value="${existing ? esc(existing.name || existing.title) : ''}" placeholder="Nhập tiêu đề học liệu hoặc thông báo">`)}</div>
              <div class="full">${field('Nội dung (mỗi dòng 1 mục)', `<textarea name="content" rows="4" required placeholder="VD:&#10;CO2013_Slide_Ch01.pdf&#10;Mô tả tóm tắt nội dung...">${existing ? esc((existing.contents || []).join('\n')) : ''}</textarea>`)}</div>
              <div class="full">${field('Đính kèm file (tùy chọn)', '<input type="file" name="file" multiple>')}</div>
            </div>
            <div class="form-actions"><a class="btn" href="${withClass('materials.html', c.code)}">Hủy</a><button class="btn primary" type="submit"${isClosed ? ' disabled' : ''}>${existing ? 'Lưu thay đổi' : 'Đăng'}</button></div>
            </form>`
          )
        );
      },
    },

    'lecturer/assignments': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const isClosed = c.status !== 'Đang học';
        const items = LMS_DAL.AssignmentDAL.listByClass(c.code, { kind: 'ALL', keyword: '', sortBy: 'deadline_asc' });
        const totalW = classTotalWeight(c.code);
        return (
          courseHead('assignments') +
          tabs('assignments') +
          head(
            'Bài tập & Quiz',
            `Tổng trọng số của lớp: <strong>${totalW}% / 100%</strong>`,
            !isClosed ? btn('+ Tạo bài tập / quiz', 'primary', withClass('assignment-form.html', c.code)) : ''
          ) +
          card(
            `<div class="filter-bar">
              <input data-filter-q="#tbl-lect-assignments" placeholder="Tìm bài tập, quiz...">
              <select data-filter-attr="kind" data-filter-target="#tbl-lect-assignments"><option value="">Tất cả loại</option><option value="Quiz">Quiz</option><option value="Bài nộp">Bài nộp</option></select>
              <select data-sort-table="#tbl-lect-assignments"><option value="deadline_asc">Hạn nộp: Sớm nhất</option><option value="deadline_desc">Hạn nộp: Muộn nhất</option><option value="posted_desc">Mới đăng nhất</option><option value="weight_desc">Trọng số: Cao → thấp</option><option value="name_asc">Tên: A → Z</option></select>
            </div>` +
              table(
                ['Bài tập / Quiz', 'Loại', 'Trọng số', 'Mở từ', 'Hạn nộp', 'Cấu hình / Đính kèm', 'Thao tác'],
                items.map((i) => {
                  const info =
                    i.kind === 'Quiz'
                      ? `${i.duration > 0 ? i.duration + ' phút' : 'Không giới hạn'}, ${i.maxAttempts} lần, ${i.scoring.toLowerCase()}`
                      : i.attachments && i.attachments.length
                      ? `${i.attachments.length} tệp đính kèm`
                      : '—';
                  const actHtml = isClosed
                    ? btn('Xem bài nộp', 'sm', withClass('submissions.html?i=' + encodeURIComponent(i.code), c.code))
                    : btn('Chấm', 'sm', withClass('submissions.html?i=' + encodeURIComponent(i.code), c.code)) +
                      ' ' +
                      btn('Sửa', 'sm', withClass('assignment-form.html?mode=edit&i=' + encodeURIComponent(i.code), c.code)) +
                      ' ' +
                      `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-item="${esc(i.code)}">Xóa</button>`;
                  return {
                    attrs: ` data-kind="${esc(i.kind)}" data-deadline="${esc(i.deadline)}" data-posted="${esc(i.posted)}" data-weight="${i.weight}" data-name="${esc(i.name.toLowerCase())}" data-search="${esc(`${i.code} ${i.name} ${i.kind}`.toLowerCase())}"`,
                    cells: [
                      `<span class="fw-medium">${esc(shortTitle(i.name))}</span>`, esc(i.kind), `${i.weight}%`, fmtTime(i.posted), fmtTime(i.deadline), info, actHtml,
                    ],
                  };
                }),
                { id: 'tbl-lect-assignments', empty: 'Chưa có bài tập hoặc quiz nào.' }
              )
          )
        );
      },
    },

    'lecturer/assignment-form': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const isClosed = c.status !== 'Đang học';
        const edit = qp('mode') === 'edit';
        const it = edit ? LMS_DAL.AssignmentDAL.getDetail(c.code, qp('i')) : null;
        const isQuiz = !!it && it.kind === 'Quiz';
        const dt = (v) => (v ? v.slice(0, 16).replace(' ', 'T') : '');
        const defaultPosted = nowStr(false).replace(' ', 'T');
        const remainWeight = Math.max(0, 100 - classTotalWeight(c.code, it ? it.code : ''));
        return (
          head(
            it ? `Chỉnh sửa ${shortTitle(it.name)}` : 'Tạo bài tập / quiz',
            `Trọng số còn lại của lớp: <strong>${remainWeight}%</strong>`,
            '',
            [['Bài tập & Quiz', withClass('assignments.html', c.code)]]
          ) +
          (isClosed
            ? `<div class="alert alert-warning">Lớp ở trạng thái <strong>${esc(c.status)}</strong> — không thể thêm, sửa hoặc xóa bài tập.</div>`
            : '') +
          card(
            `<form id="form-assignment" data-class="${esc(c.code)}" data-edit-code="${it ? esc(it.code) : ''}">
              <div class="form-grid">
                ${field('Loại', `<select name="kind" data-switch${it ? ' disabled' : ''}><option value="file"${isQuiz ? '' : ' selected'}>Bài nộp</option><option value="quiz"${isQuiz ? ' selected' : ''}>Quiz</option></select>`)}
                ${field('Mã', `<input value="${it ? esc(it.code) : ''}" placeholder="Tự động tạo" disabled>`)}
                <div class="full">${field('Tên bài tập', `<input name="name" required placeholder="VD: Bài tập 3" value="${it ? esc(it.name) : ''}">`)}</div>
                <div class="full">${field('Mô tả', `<textarea name="desc" rows="3">${it ? esc(it.desc) : ''}</textarea>`)}</div>
                ${field('Trọng số (%)', `<input type="number" name="weight" min="0.01" max="100" step="0.01" required value="${it ? it.weight : Math.min(20, remainWeight) || 10}">`, `Còn lại tối đa: ${remainWeight}%`)}
                ${field('Thời gian đăng', `<input type="datetime-local" name="posted" required value="${it ? dt(it.posted) : defaultPosted}">`)}
                ${field('Hạn nộp', `<input type="datetime-local" name="deadline" required value="${it ? dt(it.deadline) : ''}">`)}
                <div class="full">${field('Tệp đính kèm đề bài (mỗi dòng 1 tệp)', `<textarea name="attachmentsText" rows="2" placeholder="VD: Lab3_Spec.pdf">${it && it.attachments ? esc(it.attachments.join('\n')) : ''}</textarea>`)}</div>
                <div class="full">${field('Chọn file đính kèm (tùy chọn)', '<input type="file" name="file" multiple>')}</div>
              </div>
              <div data-for="file" class="${isQuiz ? 'hidden' : ''}"></div>
              <div data-for="quiz" class="${isQuiz ? '' : 'hidden'}">
                <div class="form-grid">
                  ${field('Thời lượng (phút)', `<input type="number" name="duration" min="0" max="300" placeholder="0 = không giới hạn" value="${isQuiz ? it.duration : 20}">`)}
                  ${field('Số lần làm tối đa', `<input type="number" name="maxAttempts" min="1" value="${isQuiz ? it.maxAttempts : 2}">`)}
                  ${field('Cách tính điểm', `<select name="scoring"><option value="Lần cao nhất"${isQuiz && it.scoring === 'Lần cao nhất' ? ' selected' : ''}>Lần cao nhất</option><option value="Trung bình"${isQuiz && it.scoring === 'Trung bình' ? ' selected' : ''}>Trung bình</option></select>`)}
                </div>
              </div>
              <div class="form-actions"><a class="btn" href="${withClass('assignments.html', c.code)}">Hủy</a><button class="btn primary" type="submit"${isClosed ? ' disabled' : ''}>${it ? 'Lưu thay đổi' : 'Tạo bài'}</button></div>
            </form>`
          )
        );
      },
    },

    'lecturer/submissions': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const isClosed = c.status !== 'Đang học';
        const items = classItems(c.code);
        if (!items.length) return courseHead('submissions') + tabs('submissions') + card('<p class="empty-state">Lớp chưa có bài tập hoặc quiz nào để chấm điểm.</p>');
        const defaultItem = items.find((x) => x.kind === 'Bài nộp') || items[0];
        const selected = items.find((x) => x.code === qp('i')) || defaultItem;
        const students = classStudents(c);

        return (
          courseHead('submissions') +
          tabs('submissions') +
          head('Chấm điểm', meta([['Bài tập', esc(shortTitle(selected.name))], ['Loại', esc(selected.kind)], ['Trọng số', `${selected.weight}%`], ['Hạn nộp', fmtTime(selected.deadline)]])) +
          (isClosed ? '<div class="alert alert-secondary">Lớp học đã kết thúc — bảng điểm ở chế độ chỉ xem.</div>' : '') +
          `<div class="filter-bar"><label class="muted mb-0">Chọn bài cần chấm:</label><select data-nav-select="${withClass('submissions.html', c.code)}" data-nav-param="i">${items
            .map((it) => `<option value="${esc(it.code)}"${it.code === selected.code ? ' selected' : ''}>${esc(shortTitle(it.name))} (${esc(it.kind)}, ${it.weight}%)</option>`)
            .join('')}</select></div>` +
          card(
            `<form id="form-grades" data-class="${esc(c.code)}" data-item="${esc(selected.code)}">${table(
              ['MSSV', 'Họ tên', 'Trạng thái', 'Thời gian nộp / làm', 'Nội dung bài nộp', 'Điểm (0–10)', ''],
              students.map((st) => {
                const rec = getRecord(selected, st.code);
                const gradeCell =
                  selected.kind === 'Quiz' && rec.attemptList.length > 0
                    ? rec.attemptList
                        .map(
                          (a) =>
                            `<div class="d-flex align-items-center justify-content-end gap-1 mb-1"><span class="muted" style="font-size:.78rem">L${a.attemptNo}:</span><input type="number" name="grade_${esc(st.code)}_att_${a.attemptNo}" min="0" max="10" step="0.01" value="${a.score ?? ''}" style="width:82px"${isClosed ? ' disabled' : ''}></div>`
                        )
                        .join('') +
                      (rec.attemptList.length > 1
                        ? `<div class="text-end text-muted" style="font-size:.78rem">${esc(selected.scoring)}: <strong>${fmt(rec.score)}</strong></div>`
                        : '')
                    : `<input type="number" name="grade_${esc(st.code)}" min="0" max="10" step="0.01" value="${rec.score ?? ''}" style="width:104px"${isClosed ? ' disabled' : ''}>`;
                return [
                  code(st.code), esc(st.name), sbadge(rec.status), fmtTime(rec.time),
                  rec.content ? `<span title="${esc(rec.content)}">${esc(rec.content.length > 42 ? rec.content.slice(0, 42) + '…' : rec.content)}</span>` : '—',
                  gradeCell,
                  btn('Chi tiết', 'sm', withClass('grade-detail.html?s=' + encodeURIComponent(st.code), c.code)),
                ];
              }),
              { empty: 'Lớp chưa có sinh viên.' }
            )}
            ${!isClosed ? '<div class="form-actions"><button class="btn primary" type="submit">Lưu điểm</button></div>' : ''}</form>`
          )
        );
      },
    },

    'lecturer/gradebook': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const gb = LMS_DAL.GradebookDAL.getClassGradebook(c.code);
        const items = gb ? gb.items : [];
        const students = gb ? gb.students : [];
        const heads = [
          'MSSV',
          'Họ tên',
          ...items.map((i) => ({ label: `${esc(shortTitle(i.name))} (${i.weight}%)`, title: `${i.name} (${i.weight}%)`, wrap: true, numeric: true })),
          'Điểm TB',
          '',
        ];
        return (
          courseHead('gradebook') +
          tabs('gradebook') +
          card(
            `<h2>Bảng điểm lớp ${esc(c.subject)} · ${esc(c.name)}</h2>` +
              table(
                heads,
                students.map((m) => [
                  code(m.code), esc(m.name), ...items.map((it) => fmt(getRecord(it, m.code).score)),
                  `<strong>${studentClassAvg(c.code, m.code)}</strong>`,
                  btn('Chi tiết', 'sm', withClass('grade-detail.html?s=' + encodeURIComponent(m.code), c.code)),
                ]),
                { empty: 'Chưa có sinh viên trong lớp.' }
              )
          )
        );
      },
    },

    'lecturer/grade-detail': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const students = classStudents(c);
        const m = students.find((x) => x.code === qp('s')) || students[0];
        if (!m) return courseHead('gradebook') + tabs('gradebook') + card('<p class="empty-state">Không tìm thấy sinh viên trong lớp này.</p>');
        const report = LMS_DAL.GradebookDAL.getStudentGradeReport(c.code, m.code);
        const avg = report && report.diemTrungBinh != null ? report.diemTrungBinh.toFixed(2) : '—';
        const totalW = round2((report ? report.rows : []).reduce((s, r) => s + Number(r.item.weight || 0), 0));
        const rows = (report ? report.rows : []).map(({ item: i, rec }) => [
          esc(shortTitle(i.name)),
          esc(i.kind),
          `${i.weight}%`,
          sbadge(rec.status),
          fmtTime(rec.time),
          fmt(rec.score),
        ]);
        if (rows.length) {
          rows.push({ attrs: ' class="row-total"', cells: ['Σ Điểm trung bình (có trọng số)', '', `${totalW}%`, '', '', avg] });
        }
        return (
          head(
            `Chi tiết điểm của ${esc(m.name)}`,
            `<span class="d-inline-flex align-items-center gap-2 mt-1">${brandImg('profile-avatar-img xs', m.name)}<span>MSSV ${code(m.code)} · ${esc(m.email)}</span></span>`,
            '',
            [['Bảng điểm', withClass('gradebook.html', c.code)]]
          ) +
          card(table(['Hạng mục', 'Loại', 'Trọng số', 'Trạng thái', 'Thời gian nộp / làm', 'Điểm'], rows, { empty: 'Chưa có bài tập nào.' }))
        );
      },
    },

    'lecturer/forum': { nav: 'courses', courseScoped: true, render: forumPage },
    'lecturer/forum-post': { nav: 'courses', courseScoped: true, render: forumPostPage },
    'lecturer/forum-post-edit': { nav: 'courses', courseScoped: true, render: forumPostEditPage },
  };

  /* ---------- 7. Mount, Route Guard & Layout BK-LMS ---------- */
  function applySwitch(select) {
    const scope = select.form || document;
    $$('[data-for]', scope).forEach((el) => {
      const hide = el.dataset.for !== select.value;
      el.classList.toggle('hidden', hide);
      $$('input, select, textarea', el).forEach((ctl) => { ctl.disabled = hide; });
    });
  }

  function toast(msg) {
    let t = $('#toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.className = 'toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('show'), 3400);
  }

  const decorate = (html) =>
    html
      .replace(/<(input|select|textarea)(?![^>]*\bclass=)([^>]*)>/g, (m, t, rest) => {
        if (/type="(checkbox|radio)"/.test(rest)) return `<${t} class="form-check-input"${rest}>`;
        return `<${t} class="${t === 'select' ? 'form-select' : 'form-control'}"${rest}>`;
      })
      .replace(/<form(?![^>]*\bclass=)/g, '<form class="mform"')
      .replace(/class="btn((?: (?:primary|teal|danger|sm))*)"/g, (m, rest) => `class="${btnCls(rest)}"`);

  const wrapRegion = (html) => {
    const i = Math.max(html.lastIndexOf('<!--hdr-end-->'), html.lastIndexOf('<!--nav-end-->'));
    const cut = i < 0 ? 0 : i + 14;
    return `${html.slice(0, cut)}<div id="page-content" class="pb-3 d-print-block"><div id="region-main-box"><section id="region-main" aria-label="Nội dung">${html.slice(cut)}</section></div></div>`;
  };

  function renderAccessDenied(requiredRole, session) {
    return `<div class="access-denied">
      <h1>Không có quyền truy cập</h1>
      <p class="mb-2">Trang này thuộc khu vực <strong>${esc(ROLES[requiredRole].label)}</strong>. Bạn đang đăng nhập với tài khoản <strong>${esc(session.name)}</strong> (${esc(ROLES[session.role].label)}).</p>
      <p class="muted mb-3">Vui lòng quay về trang chủ của bạn hoặc đăng xuất để chuyển sang tài khoản phù hợp.</p>
      <div class="actions">
        <a class="btn btn-primary" href="${CTX.root}${ROLES[session.role].home}">Về trang chủ ${esc(ROLES[session.role].label)}</a>
        <button class="btn btn-secondary" type="button" data-logout>Đăng xuất & đổi tài khoản</button>
      </div>
    </div>`;
  }

  function renderShell(innerHtml, activeNav, withDrawer = false) {
    const s = CTX.session;
    const role = s ? s.role : '';
    const R = role ? ROLES[role] : null;
    const brandHref = R ? `${CTX.root}${R.home}` : `${CTX.root}login.html`;
    const items = R
      ? R.nav
          .map(
            ([label, file, k]) =>
              `<li class="nav-item"><a class="nav-link${k === activeNav && CTX.role === role ? ' active' : ''}" href="${CTX.root}${role}/${file}">${label}</a></li>`
          )
          .join('')
      : '';

    const notifs = s ? buildNotifications() : [];
    const notifMenu = s
      ? `<div class="dropdown d-flex align-items-center me-1">
          <button class="nav-icon-btn" type="button" data-menu-toggle aria-label="Thông báo" title="Thông báo">
            ${ICONS.bell}
            ${notifs.length ? `<span class="nav-badge-count">${notifs.length}</span>` : ''}
          </button>
          <div class="dropdown-menu dropdown-menu-end notif-menu">
            <div class="notif-head"><span>Thông báo (${notifs.length})</span></div>
            <div class="notif-list">
              ${notifs.length
                ? notifs.map((n) => `<a class="notif-item" href="${n.href}"><div>${esc(n.title)}</div><div class="notif-sub">${esc(n.sub)}</div></a>`).join('')
                : '<div class="p-3 muted">Không có thông báo mới.</div>'}
            </div>
          </div>
        </div>`
      : '';

    const userMenu = s
      ? `${notifMenu}<div class="d-flex align-items-stretch usermenu-container"><div class="usermenu"><div class="dropdown">
          <a href="#" role="button" id="user-menu-toggle" class="btn dropdown-toggle" data-menu-toggle>
            <span class="role-chip d-none d-md-inline">${esc(R.label)}</span>
            <span class="userbutton"><span class="avatars"><span class="avatar current">${brandImg('bk-nav-avatar', s.name)}</span></span></span>
            <span class="userfirstname d-none d-xl-block">${esc(s.name)}</span>
          </a>
          <div id="user-action-menu" class="dropdown-menu dropdown-menu-end">
            <div class="dropdown-header">${esc(s.name)} (${esc(s.account)})</div>
            ${role === 'student' ? `<a class="dropdown-item" href="${CTX.root}student/profile.html">Hồ sơ cá nhân</a>` : ''}
            <a class="dropdown-item" href="${CTX.root}login.html">Chuyển tài khoản</a>
            <button class="dropdown-item" type="button" data-reset-demo>Khôi phục dữ liệu mẫu</button>
            <div class="dropdown-divider"></div>
            <button class="dropdown-item text-danger" type="button" data-logout>Thoát (Đăng xuất)</button>
          </div></div></div></div>`
      : `<span class="navbar-text">Chưa đăng nhập</span>`;

    document.body.className = 'limitedwidth uses-drawers theme pagelayout-standard path-lms jsenabled';
    document.body.innerHTML = decorate(`<div id="page-wrapper" class="d-print-block">
      <nav class="navbar fixed-top bg-body navbar-expand"><div class="container-fluid navbar-content">
        <a href="${brandHref}" class="navbar-brand d-flex align-items-center m-0 me-3 p-0 aabtn">${brandImg('bk-logo-img', 'BK-LMS')}<span>BK-LMS</span></a>
        <div class="primary-navigation"><div class="primarynav-navbar navigation"><nav class="moremenu observed navigation"><ul class="nav more-nav navbar-nav">${items}</ul></nav></div></div>
        <div id="usernavigation" class="navbar-nav ms-auto h-100 align-items-center">${userMenu}</div>
      </div></nav>
      ${withDrawer ? renderCourseDrawer() : ''}
      <div id="page" class="drawers">
        <div id="topofscroll" class="main-inner">${innerHtml}</div>
        <footer id="page-footer" class="bk-footer">
          <div class="footer-inner">
            <span>BK-LMS · Hệ thống quản lý học tập, Trường Đại học Bách khoa — ĐHQG-HCM</span>
            <div class="footer-links">
              <button type="button" data-reset-demo>Khôi phục dữ liệu mẫu</button>
              <a href="${CTX.root}sitemap.html">Sơ đồ trang (Dev)</a>
            </div>
          </div>
        </footer>
      </div>
      <button class="bk-scroll-top" type="button" data-scroll-top title="Lên đầu trang" aria-label="Lên đầu trang">^</button>
    </div>`);
  }

  let countdownTimers = [];
  function clearTimers() {
    countdownTimers.forEach((h) => clearInterval(h));
    countdownTimers = [];
  }

  function mount() {
    clearTimers();
    const b = document.body;
    const role = b.dataset.role || '';
    const key = b.dataset.page || 'index';
    CTX.role = role;
    CTX.root = b.dataset.root || '';
    CTX.session = getSession();
    CTX.classCode = '';

    if (!role && key === 'index' && CTX.session) {
      location.replace(CTX.root + ROLES[CTX.session.role].home);
      return;
    }

    const page = PAGES[role ? `${role}/${key}` : key];
    if (!page) {
      renderShell('<main class="p-4">Không tìm thấy trang.</main>', '');
      return;
    }

    if (role && !page.public) {
      if (!CTX.session) {
        const next = encodeURIComponent(`${role}/${key}.html${location.search}`);
        location.replace(`${CTX.root}login.html?next=${next}`);
        return;
      }
      if (CTX.session.role !== role) {
        renderShell(wrapRegion(renderAccessDenied(role, CTX.session)), '');
        return;
      }
    }

    if (page.courseScoped) {
      const resolved = resolveCurrentClass();
      if (resolved.denied) {
        renderShell(
          wrapRegion(
            `<div class="access-denied">
              <h1>Không thuộc lớp học ${esc(resolved.requested)}</h1>
              <p class="mb-3">Tài khoản <strong>${esc(CTX.session.name)}</strong> không nằm trong danh sách của lớp này.</p>
              <a class="btn btn-primary" href="courses.html">Quay về danh sách lớp của tôi</a>
            </div>`
          ),
          'courses'
        );
        return;
      }
      if (!resolved.cls) {
        renderShell(
          wrapRegion(head('Chưa có lớp học') + card('<p class="mb-2">Tài khoản hiện tại chưa được phân vào lớp học nào.</p><a class="btn btn-primary" href="courses.html">Quay lại</a>')),
          'courses'
        );
        return;
      }
      CTX.classCode = resolved.cls.code;
    }

    state.headUsed = false;
    state.back = '';
    state.key = key;
    state.nav = page.nav || '';

    const inner = wrapRegion(page.render());
    renderShell(inner, page.nav || '', Boolean(page.courseScoped));

    $$('select[data-switch]').forEach(applySwitch);
    syncCourseCreatePreview();
    syncUserCreatePreview();

    $$('[data-countdown]').forEach((el) => {
      let s = Number(el.dataset.seconds) || 0;
      const autoSel = el.dataset.autoSubmit;
      const show = () => {
        el.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
        if (s <= 0) {
          clearTimers();
          if (autoSel) {
            const f = $(autoSel);
            if (f) {
              toast('Hết giờ làm bài — hệ thống tự động nộp bài.');
              f.requestSubmit();
            }
          }
          return;
        }
        s -= 1;
      };
      show();
      countdownTimers.push(setInterval(show, 1000));
    });

    const flash = popFlash();
    if (flash) toast(flash);
  }

  function syncCourseCreatePreview() {
    const f = $('#form-course-create');
    if (!f) return;
    const sub = f.querySelector('[name="subject"]');
    const term = f.querySelector('[name="term"]');
    const name = f.querySelector('[name="name"]');
    const prev = f.querySelector('[name="codePreview"]');
    if (sub && term && name && prev) {
      prev.value = makeClassCode(sub.value.trim(), term.value.trim(), name.value.trim());
    }
  }

  function syncUserCreatePreview() {
    const f = $('#form-user-create');
    if (!f) return;
    const email = f.querySelector('[name="email"]');
    const acc = f.querySelector('[name="account"]');
    if (email && acc && !acc.dataset.touched) {
      const v = email.value.trim();
      acc.value = v.includes('@') ? v.split('@')[0] : v;
    }
  }

  function applyFilter(targetSelector) {
    const container = $(targetSelector);
    if (!container) return;
    const qEl = $(`[data-filter-q="${targetSelector}"]`);
    const q = qEl ? qEl.value.trim().toLowerCase() : '';
    const controls = $$(`[data-filter-target="${targetSelector}"]`);
    const nodes = container.tagName === 'TABLE' ? $$('tbody tr', container) : $$(`:scope > [data-search]`, container);
    nodes.forEach((node) => {
      if (container.tagName === 'TABLE' && !node.dataset.search && node.children.length === 1) return;
      let ok = true;
      if (q && !(node.dataset.search || node.textContent.toLowerCase()).includes(q)) ok = false;
      controls.forEach((ctl) => {
        const val = String(ctl.value || '').trim();
        if (!val) return;
        if (ctl.dataset.filterMinAttr) {
          if (Number(node.dataset[ctl.dataset.filterMinAttr] || 0) < Number(val)) ok = false;
        } else if (ctl.dataset.filterAttr) {
          if (node.dataset[ctl.dataset.filterAttr] !== val) ok = false;
        }
      });
      node.classList.toggle('hidden', !ok);
    });
  }

  function doLogin(user, pass, nextUrl) {
    const res = authenticate(user, pass);
    if (!res.ok) {
      const box = $('#login-error');
      if (box) { box.textContent = res.error; box.classList.remove('hidden'); }
      else toast(res.error);
      return;
    }
    setFlash(`Đăng nhập thành công: ${res.session.name}`);
    if (nextUrl && nextUrl.startsWith(res.session.role + '/')) {
      location.href = CTX.root + nextUrl;
      return;
    }
    location.href = CTX.root + ROLES[res.session.role].home;
  }

  /* ---------- 8. Sự kiện tương tác toàn cục ---------- */
  document.addEventListener('click', (e) => {
    const tog = e.target.closest('[data-menu-toggle]');
    if (tog) {
      e.preventDefault();
      const dd = tog.closest('.dropdown');
      const wasOpen = dd.classList.contains('show');
      $$('.dropdown.show').forEach((d) => { d.classList.remove('show'); $('.dropdown-menu', d).classList.remove('show'); });
      if (!wasOpen) { dd.classList.add('show'); $('.dropdown-menu', dd).classList.add('show'); }
      return;
    }
    if (!e.target.closest('.dropdown-menu')) {
      $$('.dropdown.show').forEach((d) => { d.classList.remove('show'); $('.dropdown-menu', d).classList.remove('show'); });
    }

    if (e.target.closest('[data-scroll-top]')) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (e.target.closest('[data-drawer-open]')) {
      const d = $('#bk-drawer');
      const bd = $('#bk-drawer-backdrop');
      if (d) d.classList.remove('hidden');
      if (bd) bd.classList.remove('hidden');
      return;
    }
    if (e.target.closest('[data-drawer-close]')) {
      const d = $('#bk-drawer');
      const bd = $('#bk-drawer-backdrop');
      if (d) d.classList.add('hidden');
      if (bd) bd.classList.add('hidden');
      return;
    }

    const secHead = e.target.closest('[data-toggle-section]');
    if (secHead) {
      secHead.closest('.bk-section').classList.toggle('collapsed');
      return;
    }

    const toggleAllBtn = e.target.closest('[data-toggle-all-sections]');
    if (toggleAllBtn) {
      const secs = $$('.bk-section');
      const anyOpen = secs.some((s) => !s.classList.contains('collapsed'));
      secs.forEach((s) => s.classList.toggle('collapsed', anyOpen));
      toggleAllBtn.textContent = anyOpen ? 'Mở rộng toàn bộ' : 'Thu gọn toàn bộ';
      return;
    }

    const logoutBtn = e.target.closest('[data-logout]');
    if (logoutBtn) {
      e.preventDefault();
      clearSession();
      setFlash('Bạn đã đăng xuất.');
      location.href = CTX.root + 'login.html';
      return;
    }

    const resetBtn = e.target.closest('[data-reset-demo]');
    if (resetBtn) {
      e.preventDefault();
      if (!window.confirm('Khôi phục toàn bộ dữ liệu mẫu về trạng thái ban đầu của CSDL? Mọi thay đổi thử nghiệm hiện tại sẽ bị xóa.')) return;
      resetDB();
      setFlash('Đã khôi phục toàn bộ dữ liệu mẫu ban đầu.');
      if (CTX.role && !getSession()) {
        clearSession();
        location.href = CTX.root + 'login.html';
      } else {
        mount();
      }
      return;
    }

    if (e.target.closest('[data-toggle-demo-all]')) {
      state.showAllDemo = !state.showAllDemo;
      mount();
      return;
    }

    const demoFill = e.target.closest('[data-demo-fill]');
    if (demoFill) {
      const u = $('#login-user');
      const p = $('#login-pass');
      if (u && p) {
        u.value = demoFill.dataset.demoFill;
        p.value = demoFill.dataset.demoPass;
        const box = $('#login-error');
        if (box) box.classList.add('hidden');
        u.focus();
        toast(`Đã điền tài khoản mẫu: ${u.value}`);
      }
      return;
    }

    const demoLogin = e.target.closest('[data-demo-login]');
    if (demoLogin) {
      const u = $('#login-user');
      const p = $('#login-pass');
      if (u && p) { u.value = demoLogin.dataset.demoLogin; p.value = demoLogin.dataset.demoPass; }
      const f = $('form[data-login]');
      doLogin(demoLogin.dataset.demoLogin, demoLogin.dataset.demoPass, f ? f.dataset.next : '');
      return;
    }

    const remSub = e.target.closest('[data-remove-submission]');
    if (remSub) {
      const itemCode = remSub.dataset.removeSubmission;
      const clsCode = remSub.dataset.class || CTX.classCode;
      if (!window.confirm('Loại bỏ bài nộp hiện tại của bạn?')) return;
      const res = LMS_DAL.SubmissionAndQuizDAL.deleteFileSubmission(clsCode, itemCode, CTX.session.code);
      if (!res.ok) { toast(res.error); return; }
      toast('Đã loại bỏ bài nộp.');
      mount();
      return;
    }

    const addPhone = e.target.closest('[data-add-phone]');
    if (addPhone) {
      const listEl = $(addPhone.dataset.addPhone);
      if (listEl) {
        const div = document.createElement('div');
        div.className = 'phone-row';
        div.innerHTML =
          '<input class="form-control" name="phone[]" pattern="(\\+84|0)[0-9]{9}" placeholder="VD: +84901234567"><button class="btn btn-link btn-sm text-danger" type="button" data-remove-phone>Xóa</button>';
        listEl.appendChild(div);
        $('input', div).focus();
      }
      return;
    }

    const remPhone = e.target.closest('[data-remove-phone]');
    if (remPhone) {
      const row = remPhone.closest('.phone-row');
      if (row) row.remove();
      return;
    }

    const courseNext = e.target.closest('[data-course-next]');
    if (courseNext) {
      const f = $('#form-course-create');
      if (!f) return;
      const sub = f.querySelector('[name="subject"]');
      const term = f.querySelector('[name="term"]');
      const name = f.querySelector('[name="name"]');
      if (!term.reportValidity() || !name.reportValidity()) return;
      if (LMS_DAL.CourseClassDAL.existsClass(sub.value, term.value.trim(), name.value.trim())) {
        toast(`Lớp (${sub.value}, ${term.value.trim()}, ${name.value.trim()}) đã tồn tại!`);
        return;
      }
      $('#step-1', f).classList.add('hidden');
      $('#step-2', f).classList.remove('hidden');
      return;
    }

    const delSub = e.target.closest('[data-delete-subject]');
    if (delSub) {
      const sc = delSub.dataset.deleteSubject;
      if (!window.confirm(`Xóa môn học ${sc}?`)) return;
      const res = LMS_DAL.SubjectDAL.deleteSubject(sc);
      if (!res.ok) { toast(res.error); return; }
      toast(`Đã xóa môn học ${sc}.`);
      mount();
      return;
    }

    const delCourse = e.target.closest('[data-delete-course]');
    if (delCourse) {
      const cc = delCourse.dataset.deleteCourse;
      if (!window.confirm(`Xóa lớp học ${cc} cùng toàn bộ học liệu, thông báo, bài tập và diễn đàn của lớp?`)) return;
      LMS_DAL.CourseClassDAL.deleteClass(cc);
      toast(`Đã xóa lớp học ${cc}.`);
      mount();
      return;
    }

    const toggleUser = e.target.closest('[data-toggle-user]');
    if (toggleUser) {
      const acc = toggleUser.dataset.toggleUser;
      const res = LMS_DAL.UserDAL.toggleStatus(acc, CTX.session.account);
      if (!res.ok) { toast(res.error); return; }
      toast(`Đã chuyển trạng thái "${acc}" sang ${res.status}.`);
      mount();
      return;
    }

    const delUser = e.target.closest('[data-delete-user]');
    if (delUser) {
      const acc = delUser.dataset.deleteUser;
      const u = LMS_DAL.UserDAL.getByAccount(acc);
      if (!u) return;
      if (!window.confirm(`Xóa tài khoản ${acc} (${u.name})?`)) return;
      const res = LMS_DAL.UserDAL.deleteUser(acc, CTX.session.account);
      if (!res.ok) { toast(res.error); return; }
      toast(`Đã xóa người dùng ${acc}.`);
      mount();
      return;
    }

    const delMat = e.target.closest('[data-delete-material]');
    if (delMat) {
      const mc = delMat.dataset.deleteMaterial;
      if (!window.confirm('Xóa học liệu này?')) return;
      const res = LMS_DAL.MaterialDAL.delete(CTX.classCode, mc);
      if (res && !res.ok) { toast(res.error); return; }
      toast('Đã xóa học liệu.');
      mount();
      return;
    }

    const delAnn = e.target.closest('[data-delete-announcement]');
    if (delAnn) {
      const ac = delAnn.dataset.deleteAnnouncement;
      if (!window.confirm('Xóa thông báo này?')) return;
      const res = LMS_DAL.AnnouncementDAL.delete(CTX.classCode, ac);
      if (res && !res.ok) { toast(res.error); return; }
      toast('Đã xóa thông báo.');
      mount();
      return;
    }

    const delItem = e.target.closest('[data-delete-item]');
    if (delItem) {
      const ic = delItem.dataset.deleteItem;
      if (!window.confirm('Xóa bài tập/quiz này?')) return;
      const res = LMS_DAL.AssignmentDAL.delete(CTX.classCode, ic);
      if (!res.ok) { toast(res.error); return; }
      toast('Đã xóa bài tập.');
      mount();
      return;
    }

    const replyBtn = e.target.closest('[data-reply-to]');
    if (replyBtn) {
      const f = $('#form-reply');
      if (f) {
        f.dataset.parent = replyBtn.dataset.replyTo;
        const prev = $('#reply-parent-preview');
        const titleInp = f.querySelector('[name="title"]');
        if (prev) prev.value = replyBtn.dataset.replyTitle;
        if (titleInp) titleInp.value = `Re: ${replyBtn.dataset.replyTitle.replace(/^Re:\s*/i, '')}`;
        f.scrollIntoView({ behavior: 'smooth', block: 'center' });
        f.querySelector('textarea[name="content"]').focus();
      }
      return;
    }

    const delPost = e.target.closest('[data-delete-post]');
    if (delPost) {
      const pc = delPost.dataset.deletePost;
      if (!window.confirm('Xóa bài viết này và toàn bộ phản hồi?')) return;
      const res = LMS_DAL.ForumDAL.deletePost(pc);
      if (res && !res.ok) { toast(res.error); return; }
      if (delPost.dataset.after) {
        setFlash('Đã xóa bài viết.');
        location.href = delPost.dataset.after;
      } else {
        toast('Đã xóa bài viết.');
        mount();
      }
      return;
    }

    const el = e.target.closest('[data-show],[data-hide],[data-alert]');
    if (!el) return;
    if (el.dataset.alert) toast(el.dataset.alert);
    if (el.dataset.show) $$(el.dataset.show).forEach((x) => x.classList.remove('hidden'));
    if (el.dataset.hide) $$(el.dataset.hide).forEach((x) => x.classList.add('hidden'));
  });

  document.addEventListener('input', (e) => {
    if (e.target.closest('#form-course-create')) syncCourseCreatePreview();
    if (e.target.closest('#form-user-create')) {
      if (e.target.name === 'account') e.target.dataset.touched = '1';
      syncUserCreatePreview();
    }
    if (e.target.matches('[data-filter-q], [data-filter-min-attr]')) applyFilter(e.target.dataset.filterTarget || e.target.dataset.filterQ);
  });

  document.addEventListener('change', (e) => {
    if (e.target.matches('select[data-switch]')) applySwitch(e.target);
    if (e.target.matches('[data-filter-target]')) applyFilter(e.target.dataset.filterTarget);
    if (e.target.matches('[data-sort-table]')) {
      const tbl = $(e.target.dataset.sortTable);
      const tbody = tbl && tbl.querySelector('tbody');
      if (tbody) {
        const rows = Array.from(tbody.querySelectorAll('tr')).filter((r) => r.dataset.deadline !== undefined || r.dataset.name !== undefined);
        const mode = e.target.value;
        rows.sort((a, b) => {
          if (mode === 'deadline_desc') return (b.dataset.deadline || '').localeCompare(a.dataset.deadline || '');
          if (mode === 'posted_desc') return (b.dataset.posted || '').localeCompare(a.dataset.posted || '');
          if (mode === 'weight_desc') return Number(b.dataset.weight || 0) - Number(a.dataset.weight || 0);
          if (mode === 'name_asc') return (a.dataset.name || '').localeCompare(b.dataset.name || '', 'vi');
          return (a.dataset.deadline || '').localeCompare(b.dataset.deadline || '');
        });
        rows.forEach((r) => tbody.appendChild(r));
      }
      return;
    }
    if (e.target.matches('[data-view-mode]')) {
      ssSet(VIEW_KEY, e.target.value);
      mount();
      return;
    }
    if (e.target.matches('[data-sort-mode]')) {
      ssSet(SORT_KEY, e.target.value);
      mount();
      return;
    }
    if (e.target.matches('[data-nav-select]')) {
      const base = e.target.dataset.navSelect;
      const param = e.target.dataset.navParam;
      location.href = `${base}${base.includes('?') ? '&' : '?'}${param}=${encodeURIComponent(e.target.value)}`;
    }
  });

  document.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;

    if (f.hasAttribute('data-login')) {
      doLogin(f.querySelector('[name="user"]').value, f.querySelector('[name="pass"]').value, f.dataset.next || '');
      return;
    }

    // Lọc kiểu GET giữ tham số URL (SP 2.3 trên admin/courses, lecturer/assignments, student/quizzes)
    if (f.id === 'form-filter-admin-courses' || f.hasAttribute('data-get-filter')) {
      const params = new URLSearchParams();
      new FormData(f).forEach((val, k) => {
        const s = String(val).trim();
        if (s !== '' && !(k === 'kind' && s === 'ALL')) params.set(k, s);
      });
      const qs = params.toString();
      location.href = qs ? `${location.pathname}?${qs}` : location.pathname;
      return;
    }

    if (f.id === 'form-subject') {
      const editCode = f.dataset.edit;
      const sCode = f.querySelector('[name="code"]').value.trim().toUpperCase();
      const sName = f.querySelector('[name="name"]').value.trim();
      const admins = Array.from(f.querySelector('[name="admins"]').selectedOptions).map((o) => o.value);
      const res = editCode
        ? LMS_DAL.SubjectDAL.updateSubject(editCode, { name: sName }, admins)
        : LMS_DAL.SubjectDAL.createSubject({ code: sCode, name: sName }, admins);
      if (!res.ok) { toast(res.error); return; }
      setFlash(editCode ? `Đã cập nhật môn học ${editCode}.` : `Đã tạo môn học ${sCode}.`);
      location.href = 'subjects.html';
      return;
    }

    if (f.id === 'form-course-create') {
      const subject = f.querySelector('[name="subject"]').value;
      const term = f.querySelector('[name="term"]').value.trim();
      const name = f.querySelector('[name="name"]').value.trim().toUpperCase();
      const status = f.querySelector('[name="status"]').value;
      const teacherCode = f.querySelector('[name="teacherCode"]').value;
      const studentCodes = Array.from(f.querySelector('[name="studentCodes"]').selectedOptions).map((o) => o.value);
      const res = LMS_DAL.CourseClassDAL.createClass({ subject, term, name, teacherCode, status }, studentCodes);
      if (!res.ok) { toast(res.error); return; }
      setFlash(`Đã tạo lớp học ${res.cls.code}.`);
      location.href = 'courses.html';
      return;
    }

    if (f.id === 'form-course-edit') {
      const clsCode = f.dataset.code;
      const status = f.querySelector('[name="status"]').value;
      const teacherCode = f.querySelector('[name="teacherCode"]').value;
      const studentCodes = Array.from(f.querySelector('[name="studentCodes"]').selectedOptions).map((o) => o.value);
      const res = LMS_DAL.CourseClassDAL.updateClass(clsCode, { status, teacherCode }, studentCodes);
      if (!res.ok) { toast(res.error); return; }
      setFlash(`Đã cập nhật lớp học ${clsCode} (Sĩ số mới: ${res.cls.siSo}).`);
      location.href = 'courses.html';
      return;
    }

    if (f.id === 'form-user-create') {
      const roleVal = f.querySelector('[name="role"]').value;
      const role = roleVal === 'admin' ? 'Quản trị viên' : roleVal === 'lecturer' ? 'Giảng viên' : 'Sinh viên';
      const status = f.querySelector('[name="status"]').value;
      const ho = f.querySelector('[name="ho"]').value.trim();
      const ten = f.querySelector('[name="ten"]').value.trim();
      const email = f.querySelector('[name="email"]').value.trim().toLowerCase();
      const account = f.querySelector('[name="account"]').value.trim();
      const password = f.querySelector('[name="password"]').value;
      const codeInput =
        roleVal === 'admin'
          ? f.querySelector('[name="adminCode"]')
          : roleVal === 'lecturer'
          ? f.querySelector('[name="teacherCode"]')
          : f.querySelector('[name="mssv"]');
      const uCode = codeInput ? codeInput.value.trim() : '';
      const phones = $$('input[name="phone[]"]', f).map((i) => i.value.trim()).filter(Boolean);
      const managerAdminCode =
        roleVal === 'admin'
          ? f.querySelector('[name="managerAdminCode"]').value
          : CTX.session.code;
      const res = LMS_DAL.UserDAL.createUser({
        account, email, ho, ten, password, status, role, code: uCode, phones, managerAdminCode,
      });
      if (!res.ok) { toast(res.error); return; }
      setFlash(`Đã tạo tài khoản ${account} (${role}).`);
      location.href = 'users.html';
      return;
    }

    if (f.id === 'form-user-edit') {
      const account = f.dataset.account;
      const ho = f.querySelector('[name="ho"]').value.trim();
      const ten = f.querySelector('[name="ten"]').value.trim();
      const statusSel = f.querySelector('[name="status"]');
      const status = statusSel ? statusSel.value : 'Active';
      const phones = $$('input[name="phone[]"]', f).map((i) => i.value.trim()).filter(Boolean);
      const pw = f.querySelector('[name="password"]').value;
      const mgrSel = f.querySelector('[name="managerAdminCode"]');
      const managerAdminCode = mgrSel ? mgrSel.value : undefined;
      const res = LMS_DAL.UserDAL.updateUser(
        account,
        { ho, ten, status, password: pw, phones, managerAdminCode },
        CTX.session.account
      );
      if (!res.ok) { toast(res.error); return; }
      setFlash(`Đã lưu thông tin người dùng ${account}.`);
      location.href = 'users.html';
      return;
    }

    if (f.id === 'form-material') {
      const cc = f.dataset.class;
      const editId = f.dataset.editId;
      const type = editId ? f.dataset.editType : f.querySelector('[name="type"]').value;
      const title = f.querySelector('[name="title"]').value.trim();
      const rawLines = f.querySelector('[name="content"]').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const fileInput = f.querySelector('[name="file"]');
      if (fileInput && fileInput.files && fileInput.files.length) {
        Array.from(fileInput.files).forEach((file) => {
          if (!rawLines.includes(file.name)) rawLines.push(file.name);
        });
      }
      const res =
        type === 'announcement'
          ? editId
            ? LMS_DAL.AnnouncementDAL.update(cc, editId, { title }, rawLines)
            : LMS_DAL.AnnouncementDAL.create(cc, { title, teacherCode: CTX.session.code }, rawLines)
          : editId
          ? LMS_DAL.MaterialDAL.update(cc, editId, { name: title }, rawLines)
          : LMS_DAL.MaterialDAL.create(cc, { name: title, teacherCode: CTX.session.code }, rawLines);
      if (!res.ok) { toast(res.error); return; }
      setFlash(editId ? 'Đã lưu thay đổi.' : `Đã đăng ${type === 'announcement' ? 'thông báo' : 'học liệu'} mới.`);
      location.href = withClass('materials.html', cc);
      return;
    }

    if (f.id === 'form-assignment') {
      const cc = f.dataset.class;
      const editCode = f.dataset.editCode;
      const kind = f.querySelector('[name="kind"]').value === 'quiz' ? 'Quiz' : 'Bài nộp';
      const name = f.querySelector('[name="name"]').value.trim();
      const desc = f.querySelector('[name="desc"]').value.trim();
      const weight = Number(f.querySelector('[name="weight"]').value);
      const toSqlDt = (val) => {
        const s = String(val || '').replace('T', ' ');
        return s.length === 16 ? s + ':00' : s;
      };
      const posted = toSqlDt(f.querySelector('[name="posted"]').value);
      const deadline = toSqlDt(f.querySelector('[name="deadline"]').value);
      const attachments = f.querySelector('[name="attachmentsText"]').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const fileInput = f.querySelector('[name="file"]');
      if (fileInput && fileInput.files && fileInput.files.length) {
        Array.from(fileInput.files).forEach((file) => {
          if (!attachments.includes(file.name)) attachments.push(file.name);
        });
      }
      const quizConfig =
        kind === 'Quiz'
          ? {
              duration: Number(f.querySelector('[name="duration"]').value || 0),
              maxAttempts: Number(f.querySelector('[name="maxAttempts"]').value || 1),
              scoring: f.querySelector('[name="scoring"]').value,
            }
          : {};
      const res = editCode
        ? LMS_DAL.AssignmentDAL.update(cc, editCode, { name, desc, posted, deadline, weight }, quizConfig, attachments)
        : LMS_DAL.AssignmentDAL.create(cc, { name, desc, posted, deadline, weight, teacherCode: CTX.session.code }, kind, quizConfig, attachments);
      if (!res.ok) { toast(res.error); return; }
      setFlash(editCode ? 'Đã cập nhật bài tập.' : `Đã tạo "${res.item.name}".`);
      location.href = withClass('assignments.html', cc);
      return;
    }

    if (f.id === 'form-grades') {
      const cc = f.dataset.class;
      const itemCode = f.dataset.item;
      const cls = classOf(cc);
      if (!cls) return;
      const gradesByMssv = {};
      cls.studentCodes.forEach((mssv) => {
        const attInps = Array.from(f.querySelectorAll(`[name^="grade_${mssv}_att_"]`));
        if (attInps.length) {
          const attempts = {};
          attInps.forEach((inp) => {
            const no = inp.name.split('_att_')[1];
            attempts[no] = inp.value.trim();
          });
          gradesByMssv[mssv] = { attempts };
        } else {
          const inp = f.querySelector(`[name="grade_${mssv}"]`);
          if (inp) gradesByMssv[mssv] = inp.value.trim();
        }
      });
      const res = LMS_DAL.SubmissionAndQuizDAL.saveGradesBatch(cc, itemCode, gradesByMssv);
      if (!res.ok) { toast(res.error); return; }
      toast('Đã lưu bảng điểm và cập nhật điểm trung bình.');
      mount();
      return;
    }

    if (f.id === 'form-quiz-submit') {
      const cc = f.dataset.class;
      const itemCode = f.dataset.item;
      const startedAt = f.dataset.started || nowStr(true);
      const ans = f.querySelector('[name="answer"]').value.trim();
      const fileInput = f.querySelector('[name="file"]');
      const fn = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0].name : '';
      const content = [ans, fn ? `File: ${fn}` : ''].filter(Boolean).join(' | ') || '(Nộp bài trống)';
      const simScore = !ans && !fn ? 0 : Math.min(10, round2(7 + Math.min(3, ans.length / 40)));
      const res = LMS_DAL.SubmissionAndQuizDAL.createQuizAttempt(cc, itemCode, CTX.session.code, {
        thoiGianBatDau: startedAt,
        noiDungBaiLam: content,
        diemSo: simScore,
      });
      if (!res.ok) { toast(res.error); return; }
      clearTimers();
      setFlash(`Đã nộp bài quiz (lần ${res.attempt.attemptNo})! Điểm lượt này: ${simScore.toFixed(2)}.`);
      location.href = withClass(`quiz-intro.html?i=${encodeURIComponent(itemCode)}&done=1`, cc);
      return;
    }

    if (f.id === 'form-file-submit') {
      const cc = f.dataset.class;
      const itemCode = f.dataset.item;
      const contents = f.querySelector('[name="content"]').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const fileInput = f.querySelector('[name="file"]');
      if (fileInput && fileInput.files && fileInput.files.length) {
        Array.from(fileInput.files).forEach((file) => {
          if (!contents.includes(file.name)) contents.push(file.name);
        });
      }
      const res = LMS_DAL.SubmissionAndQuizDAL.upsertFileSubmission(
        cc,
        itemCode,
        CTX.session.code,
        { thoiGianNop: nowStr(true) },
        contents
      );
      if (!res.ok) { toast(res.error); return; }
      location.href = withClass(`submit-success.html?i=${encodeURIComponent(itemCode)}`, cc);
      return;
    }

    if (f.id === 'form-profile') {
      const ho = f.querySelector('[name="ho"]').value.trim();
      const ten = f.querySelector('[name="ten"]').value.trim();
      const phones = $$('input[name="phone[]"]', f).map((i) => i.value.trim()).filter(Boolean);
      const pw = f.querySelector('[name="password"]').value;
      const res = LMS_DAL.UserDAL.updateStudentProfile(CTX.session.account, { ho, ten, password: pw, phones });
      if (!res.ok) { toast(res.error); return; }
      toast(pw ? 'Đã cập nhật hồ sơ và mật khẩu mới.' : 'Đã cập nhật hồ sơ cá nhân.');
      mount();
      return;
    }

    if (f.id === 'form-new-forum') {
      const cc = f.dataset.class;
      const name = f.querySelector('[name="name"]').value.trim();
      const res = LMS_DAL.ForumDAL.createForum(cc, { name, teacherCode: CTX.session.code });
      if (!res.ok) { toast(res.error); return; }
      setFlash('Đã tạo diễn đàn mới.');
      location.href = withClass('forum.html?f=' + encodeURIComponent(res.forum.code), cc);
      return;
    }

    if (f.id === 'form-new-thread') {
      const cc = f.dataset.class;
      const forumCode = f.dataset.forum;
      const title = f.querySelector('[name="title"]').value.trim();
      let content = f.querySelector('[name="content"]').value.trim();
      const fileInput = f.querySelector('[name="file"]');
      if (fileInput && fileInput.files && fileInput.files[0]) content += `\n[Đính kèm: ${fileInput.files[0].name}]`;
      const res = LMS_DAL.ForumDAL.createPost(cc, forumCode, { title, content, session: CTX.session, parent: null });
      if (!res.ok) { toast(res.error); return; }
      toast('Đã đăng chủ đề thảo luận.');
      mount();
      return;
    }

    if (f.id === 'form-reply') {
      const cc = f.dataset.class;
      const forumCode = f.dataset.forum;
      const parentCode = f.dataset.parent;
      const title = f.querySelector('[name="title"]').value.trim();
      const content = f.querySelector('[name="content"]').value.trim();
      const res = LMS_DAL.ForumDAL.createPost(cc, forumCode, { title, content, session: CTX.session, parent: parentCode });
      if (!res.ok) { toast(res.error); return; }
      toast('Đã gửi phản hồi.');
      mount();
      return;
    }

    if (f.id === 'form-edit-post') {
      const postCode = f.dataset.code;
      const title = f.querySelector('[name="title"]').value.trim();
      let content = f.querySelector('[name="content"]').value.trim();
      const fileInput = f.querySelector('[name="file"]');
      if (fileInput && fileInput.files && fileInput.files[0]) content += `\n[Đính kèm: ${fileInput.files[0].name}]`;
      const res = LMS_DAL.ForumDAL.updatePost(postCode, CTX.session.account, { title, content });
      if (!res.ok) { toast(res.error); return; }
      setFlash('Đã lưu chỉnh sửa bài viết.');
      location.href = f.dataset.back;
      return;
    }
  });

  document.addEventListener('DOMContentLoaded', mount);
})();

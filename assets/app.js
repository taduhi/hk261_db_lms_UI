/* LMS_UI - Giao diện BK-LMS khớp 100% thiết kế EERD v3 & Mapping v3, lưu trữ giả lập qua localStorage. */
(function () {
  'use strict';

  // TV6 API mode is explicit: a missing API/server must never activate mock writes.
  let liveSession = null;
  let liveSchemaKind = 'demo';
  let mountVersion = 0;
  const liveData = { departments: [], classes: [] };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const STORE_KEY = 'lms_hcmut_state_v3';
  const SESSION_KEY = 'lms_hcmut_session_v3';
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

  function nowStr() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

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

  /* ---------- 1. Dữ liệu mẫu gốc (khớp 100% EERD v3 & Mapping v3) ---------- */
  function createSeed() {
    return {
      // NGUOI_DUNG(TenTaiKhoan, Email, Ho, Ten, MatKhau, TrangThai) + SO_DIEN_THOAI + QUAN_TRI_VIEN / GIANG_VIEN / SINH_VIEN
      // + QUAN_LY_QTV / QUAN_LY_GIANG_VIEN / QUAN_LY_SINH_VIEN (managedBy: danh sách MaCanBo quản lý)
      users: [
        { account: 'admin1', ho: 'Nguyễn Quản', ten: 'Trị 1', role: 'Quản trị viên', code: '00001', phones: ['0900000101'], status: 'Active', password: 'Admin@123', managedBy: ['00001'] },
        { account: 'admin2', ho: 'Trần Quản', ten: 'Trị 2', role: 'Quản trị viên', code: '00002', phones: ['0900000102'], status: 'Active', password: 'Admin@123', managedBy: ['00001'] },
        { account: 'a.nguyen', ho: 'Nguyễn Văn', ten: 'A', role: 'Giảng viên', code: '00001', phones: ['0900000001'], status: 'Active', password: 'Lecturer@123', managedBy: ['00001'] },
        { account: 'b.tran', ho: 'Trần Thị', ten: 'B', role: 'Giảng viên', code: '00002', phones: ['0900000002'], status: 'Active', password: 'Lecturer@123', managedBy: ['00001', '00002'] },
        { account: 'c.le', ho: 'Lê Văn', ten: 'C', role: 'Sinh viên', code: '240001', phones: ['0900000011', '0900000012'], status: 'Active', password: 'Student@123', managedBy: ['00001'] },
        { account: 'd.pham', ho: 'Phạm Thị', ten: 'D', role: 'Sinh viên', code: '240002', phones: ['0900000013'], status: 'Active', password: 'Student@123', managedBy: ['00001'] },
        { account: 'e.vo', ho: 'Võ Văn', ten: 'E', role: 'Sinh viên', code: '240003', phones: ['0900000014'], status: 'Inactive', password: 'Student@123', managedBy: ['00001'] },
        { account: 'f.do', ho: 'Đỗ Thị', ten: 'F', role: 'Sinh viên', code: '240004', phones: ['0900000015'], status: 'Active', password: 'Student@123', managedBy: ['00002'] },
      ],
      // MON_HOC(MaMon, TenMon) + QUAN_LY_MON(MaCanBo, MaMon) — EERD v3 không có thực thể KHOA
      subjects: [
        { code: 'MT2013', name: 'Cơ sở dữ liệu', admins: ['00001'] },
        { code: 'MT2003', name: 'Cấu trúc dữ liệu và giải thuật', admins: ['00001', '00002'] },
        { code: 'MT2039', name: 'Lập trình Web', admins: ['00001'] },
        { code: 'UD1001', name: 'Giải tích 1', admins: ['00002'] },
      ],
      // LOP_HOC(MaMon, HocKy, TenLop [PK], MaGiangVien, TrangThai) + THAM_GIA(MSSV, MaMon, HocKy, TenLop) + Sĩ số (dẫn xuất)
      classes: [
        { code: 'MT2013_261_A1', subject: 'MT2013', term: '261', name: 'A1', teacherCode: '00001', status: 'Đang mở', studentCodes: ['240001', '240002', '240003', '240004'] },
        { code: 'MT2003_261_A2', subject: 'MT2003', term: '261', name: 'A2', teacherCode: '00002', status: 'Đang mở', studentCodes: ['240001', '240002', '240004'] },
        { code: 'MT2039_261_A3', subject: 'MT2039', term: '261', name: 'A3', teacherCode: '00001', status: 'Đang mở', studentCodes: ['240001', '240004'] },
        { code: 'UD1001_251_A1', subject: 'UD1001', term: '251', name: 'A1', teacherCode: '00002', status: 'Đã đóng', studentCodes: ['240002', '240003'] },
      ],
      // HOC_LIEU(MaMon, HocKy, TenLop, MaHocLieu, TieuDe, MaGiangVien) + NOI_DUNG_HOC_LIEU(..., NoiDung đa trị)
      materials: [
        { code: 'HL1', classCode: 'MT2013_261_A1', title: 'Đề cương môn học', teacherCode: '00001', contents: ['File de-cuong-co2013.pdf', 'Lịch trình giảng dạy 15 tuần.pdf'] },
        { code: 'HL2', classCode: 'MT2013_261_A1', title: 'Slide Chương 1 - Tổng quan CSDL', teacherCode: '00001', contents: ['File chuong1-tong-quan.pdf'] },
        { code: 'HL3', classCode: 'MT2013_261_A1', title: 'Slide Chương 2 - Mô hình EERD & Mapping', teacherCode: '00001', contents: ['File chuong2-eerd.pdf', 'File bai-tap-mapping-mau.pdf'] },
        { code: 'HL1', classCode: 'MT2003_261_A2', title: 'Đề cương Cấu trúc dữ liệu & Giải thuật', teacherCode: '00002', contents: ['File ctdl-decuong.pdf'] },
        { code: 'HL2', classCode: 'MT2003_261_A2', title: 'Slide Chương 3 - Cây nhị phân & AVL', teacherCode: '00002', contents: ['File cay-avl.pdf', 'Code minh-hoa-avl.cpp'] },
        { code: 'HL1', classCode: 'MT2039_261_A3', title: 'Slide Tuần 1 - HTML5 & CSS3', teacherCode: '00001', contents: ['File web-w1.pdf'] },
        { code: 'HL2', classCode: 'MT2039_261_A3', title: 'Hướng dẫn thiết kế REST API', teacherCode: '00001', contents: ['File rest-api.pdf'] },
        { code: 'HL1', classCode: 'UD1001_251_A1', title: 'Bài giảng Giải tích 1 - Giới hạn và Đạo hàm', teacherCode: '00002', contents: ['File gt1-ch1.pdf'] },
      ],
      // THONG_BAO(MaMon, HocKy, TenLop, MaThongBao, TieuDe, MaGiangVien) + NOI_DUNG_THONG_BAO(..., NoiDung đa trị)
      announcements: [
        { code: 'TB1', classCode: 'MT2013_261_A1', title: 'Lịch thi giữa kỳ', teacherCode: '00001', contents: ['Lịch thi giữa kỳ đã được cập nhật trên hệ thống.', 'Sinh viên kiểm tra phòng thi trước ngày thi 3 ngày và mang theo thẻ SV.'] },
        { code: 'TB2', classCode: 'MT2013_261_A1', title: 'Thay đổi phòng học tuần 12', teacherCode: '00001', contents: ['Buổi học tuần 12 chuyển sang phòng B4-205 (tiết 7–9).'] },
        { code: 'TB1', classCode: 'MT2003_261_A2', title: 'Thông báo lịch thực hành Lab 3', teacherCode: '00002', contents: ['Các nhóm nộp bài Lab 3 trước 23:59 Chủ nhật trên hệ thống LMS.'] },
        { code: 'TB1', classCode: 'MT2039_261_A3', title: 'Đăng ký đề tài bài tập lớn Web', teacherCode: '00001', contents: ['Sinh viên chốt nhóm (3-4 thành viên) và gửi tên đề tài trên diễn đàn lớp.'] },
        { code: 'TB1', classCode: 'UD1001_251_A1', title: 'Công bố điểm thành phần học kỳ 251', teacherCode: '00002', contents: ['Điểm kiểm tra giữa kỳ đã được cập nhật trong mục Điểm số.'] },
      ],
      // BAI_TAP(MaMon, HocKy, TenLop, MaBaiTap, TenBaiTap, MoTa, ThoiGianDang, HanNop, TrongSo, MaGiangVien)
      // + TEP_BAI_TAP(..., TepDinhKem đa trị) + QUIZ(ThoiLuong, CachTinhDiem, SoLanLamToiDa) / BAI_NOP_FILE
      items: [
        {
          code: 'BT1', classCode: 'MT2013_261_A1', kind: 'Quiz', name: 'Quiz 1 - Mô hình ER',
          desc: 'Câu 1. Thực thể yếu (weak entity) được xác định bằng gì?\nCâu 2. Nêu ý nghĩa của ràng buộc khóa ngoại.\nCâu 3. Phát biểu điều kiện của dạng chuẩn BCNF.',
          posted: '2026-10-01 08:00', deadline: '2026-10-07 23:59', weight: 20, teacherCode: '00001',
          attachments: ['huong-dan-quiz1.pdf'],
          duration: 20, maxAttempts: 2, scoring: 'Lần cao nhất',
        },
        {
          code: 'BT2', classCode: 'MT2013_261_A1', kind: 'Bài nộp file', name: 'Bài tập 1 - Thiết kế EERD',
          desc: 'Thiết kế sơ đồ EERD hoàn chỉnh cho hệ thống LMS (nộp tệp báo cáo PDF và file drawio).',
          posted: '2026-11-10 08:00', deadline: '2026-11-30 23:59', weight: 30, teacherCode: '00001',
          attachments: ['de-bt1-eerd.pdf', 'mau-bao-cao.docx'],
        },
        {
          code: 'BT3', classCode: 'MT2013_261_A1', kind: 'Bài nộp file', name: 'Bài tập 2 - Chuyển đổi sang lược đồ quan hệ',
          desc: 'Ánh xạ EERD sang lược đồ quan hệ và giải thích các bước mapping.',
          posted: '2026-11-20 08:00', deadline: '2026-12-10 23:59', weight: 30, teacherCode: '00001',
          attachments: ['de-bt2-mapping.pdf'],
        },
        {
          code: 'BT4', classCode: 'MT2013_261_A1', kind: 'Quiz', name: 'Quiz 2 - Đại số quan hệ',
          desc: 'Câu 1. Viết biểu thức đại số quan hệ cho phép chọn (Selection).\nCâu 2. Phân biệt phép hợp (Union) và phép giao (Intersection).\nCâu 3. Cho biết điều kiện khả hợp của hai quan hệ.',
          posted: '2026-11-20 08:00', deadline: '2026-12-05 23:59', weight: 20, teacherCode: '00001',
          attachments: [],
          duration: 15, maxAttempts: 2, scoring: 'Trung bình',
        },
        {
          code: 'BT1', classCode: 'MT2003_261_A2', kind: 'Quiz', name: 'Quiz 1 - Độ phức tạp thuật toán',
          desc: 'Câu 1. Độ phức tạp trung bình của QuickSort là bao nhiêu?\nCâu 2. So sánh tìm kiếm nhị phân và tìm kiếm tuyến tính.',
          posted: '2026-10-15 08:00', deadline: '2026-12-15 23:59', weight: 40, teacherCode: '00002',
          attachments: [],
          duration: 15, maxAttempts: 2, scoring: 'Lần cao nhất',
        },
        {
          code: 'BT2', classCode: 'MT2003_261_A2', kind: 'Bài nộp file', name: 'Lab 1 - Cài đặt Linked List & Stack',
          desc: 'Nộp mã nguồn C++ cài đặt danh sách liên kết đơn và ngăn xếp.',
          posted: '2026-11-12 08:00', deadline: '2026-12-12 23:59', weight: 60, teacherCode: '00002',
          attachments: ['lab1-spec.pdf', 'starter-code.zip'],
        },
        {
          code: 'BT1', classCode: 'MT2039_261_A3', kind: 'Bài nộp file', name: 'Assignment 1 - Dựng giao diện tĩnh HTML/CSS',
          desc: 'Thiết kế trang web đáp ứng (responsive) không dùng framework.',
          posted: '2026-11-18 08:00', deadline: '2026-12-18 23:59', weight: 100, teacherCode: '00001',
          attachments: ['assignment1-rubric.pdf'],
        },
        {
          code: 'BT1', classCode: 'UD1001_251_A1', kind: 'Quiz', name: 'Kiểm tra giữa kỳ Giải tích 1',
          desc: 'Câu 1. Tính giới hạn lim(x->0) sin(x)/x.\nCâu 2. Tìm đạo hàm cấp 1 của f(x) = x^2 * ln(x).',
          posted: '2025-10-20 08:00', deadline: '2025-10-25 23:59', weight: 100, teacherCode: '00002',
          attachments: [],
          duration: 45, maxAttempts: 1, scoring: 'Lần cao nhất',
        },
      ],
      // LAM_QUIZ(MSSV, MaMon, HocKy, TenLop, MaBaiTap, LanLamThu, ThoiGianBatDau, NoiDungBaiLam, DiemSo)
      quizAttempts: [
        { classCode: 'MT2013_261_A1', itemCode: 'BT1', mssv: '240001', lanLamThu: 1, thoiGianBatDau: '2026-10-05 19:02', noiDungBaiLam: 'Câu 1: Khóa bộ phận + khóa chính thực thể chủ. Câu 2: Đảm bảo toàn vẹn tham chiếu. Câu 3: Mọi phụ thuộc hàm X->Y không tầm thường có X là siêu khóa.', diemSo: 8.5 },
        { classCode: 'MT2013_261_A1', itemCode: 'BT1', mssv: '240002', lanLamThu: 1, thoiGianBatDau: '2026-10-06 13:55', noiDungBaiLam: 'Trả lời 3 câu hỏi về ER và BCNF.', diemSo: 7.0 },
        { classCode: 'MT2013_261_A1', itemCode: 'BT1', mssv: '240004', lanLamThu: 1, thoiGianBatDau: '2026-10-04 09:48', noiDungBaiLam: 'Trình bày đầy đủ 3 câu hỏi mô hình ER và chuẩn BCNF.', diemSo: 9.0 },
        { classCode: 'MT2003_261_A2', itemCode: 'BT1', mssv: '240001', lanLamThu: 1, thoiGianBatDau: '2026-10-18 20:45', noiDungBaiLam: 'QuickSort trung bình O(n log n); Binary search O(log n).', diemSo: 7.5 },
        { classCode: 'MT2003_261_A2', itemCode: 'BT1', mssv: '240002', lanLamThu: 1, thoiGianBatDau: '2026-10-19 08:15', noiDungBaiLam: 'Hoàn thành bài quiz độ phức tạp thuật toán.', diemSo: 8.0 },
        { classCode: 'UD1001_251_A1', itemCode: 'BT1', mssv: '240002', lanLamThu: 1, thoiGianBatDau: '2025-10-22 09:00', noiDungBaiLam: 'Câu 1: 1. Câu 2: 2x*ln(x) + x.', diemSo: 8.25 },
        { classCode: 'UD1001_251_A1', itemCode: 'BT1', mssv: '240003', lanLamThu: 1, thoiGianBatDau: '2025-10-23 09:30', noiDungBaiLam: 'Bài làm giữa kỳ Giải tích 1.', diemSo: 6.5 },
      ],
      // NOP_BAI(MSSV, MaMon, HocKy, TenLop, MaBaiTap, TrangThaiNop, ThoiGianNop, DiemSo) + NOI_DUNG_BAI_NOP(..., NoiDungBaiNop đa trị)
      submissions: [
        { classCode: 'MT2013_261_A1', itemCode: 'BT2', mssv: '240001', status: 'Đã nộp', time: '2026-11-28 20:15', contents: ['bt1_240001_report.pdf', 'bt1_240001_eerd.drawio'], score: 9.0 },
        { classCode: 'MT2013_261_A1', itemCode: 'BT2', mssv: '240002', status: 'Nộp trễ', time: '2026-12-01 09:00', contents: ['bt1_240002.pdf'], score: null },
        { classCode: 'MT2013_261_A1', itemCode: 'BT2', mssv: '240004', status: 'Đã nộp', time: '2026-11-27 16:40', contents: ['bt1_240004.pdf'], score: 8.0 },
        { classCode: 'MT2003_261_A2', itemCode: 'BT2', mssv: '240002', status: 'Đã nộp', time: '2026-11-20 15:10', contents: ['lab1_240002.zip'], score: 8.5 },
        { classCode: 'MT2003_261_A2', itemCode: 'BT2', mssv: '240004', status: 'Đã nộp', time: '2026-11-22 11:25', contents: ['lab1_240004.zip', 'readme.txt'], score: null },
        { classCode: 'MT2039_261_A3', itemCode: 'BT1', mssv: '240004', status: 'Đã nộp', time: '2026-11-25 18:00', contents: ['assignment1_240004.zip'], score: 9.25 },
      ],
      // FORUM(MaMon, HocKy, TenLop, MaForum, TenForum, MaGiangVien)
      forums: [
        { code: 'FR1', classCode: 'MT2013_261_A1', name: 'Thảo luận chung & Hỏi đáp bài tập', teacherCode: '00001' },
        { code: 'FR1', classCode: 'MT2003_261_A2', name: 'Hỏi đáp Cấu trúc dữ liệu & Lab', teacherCode: '00002' },
        { code: 'FR1', classCode: 'MT2039_261_A3', name: 'Đăng ký nhóm & Thảo luận đồ án Web', teacherCode: '00001' },
        { code: 'FR1', classCode: 'UD1001_251_A1', name: 'Trao đổi bài tập Giải tích 1', teacherCode: '00002' },
      ],
      // BAI_VIET(MaMon, HocKy, TenLop, MaForum, MaBaiViet, TieuDeBaiViet, NoiDung, ThoiGianDang, MaGiangVien, MSSV, ..._Goc)
      posts: [
        { code: 'BV1', forum: 'FR1', classCode: 'MT2013_261_A1', title: 'Thảo luận: chuẩn hóa BCNF', content: 'Có ai đã thử tách BCNF cho bài tập 2 không? Mình bị mất phụ thuộc hàm.', time: '2026-11-19 21:40', authorAccount: 'e.vo', authorRole: 'Sinh viên', authorCode: '240003', parent: null },
        { code: 'BV2', forum: 'FR1', classCode: 'MT2013_261_A1', title: 'Hỏi về khóa ngoại trong EERD', content: 'Khi chuyển quan hệ 1-n sang lược đồ, khóa ngoại nên đặt ở phía nào?', time: '2026-11-20 10:12', authorAccount: 'c.le', authorRole: 'Sinh viên', authorCode: '240001', parent: null },
        { code: 'BV3', forum: 'FR1', classCode: 'MT2013_261_A1', title: 'Re: Hỏi về khóa ngoại trong EERD', content: 'Khóa ngoại đặt ở phía bên nhiều (n) để tránh lặp dữ liệu.', time: '2026-11-20 15:00', authorAccount: 'a.nguyen', authorRole: 'Giảng viên', authorCode: '00001', parent: 'BV2' },
        { code: 'BV4', forum: 'FR1', classCode: 'MT2013_261_A1', title: 'Re: Hỏi về khóa ngoại trong EERD', content: 'Mình cũng nghĩ vậy, cảm ơn thầy.', time: '2026-11-20 16:30', authorAccount: 'd.pham', authorRole: 'Sinh viên', authorCode: '240002', parent: 'BV2' },
        { code: 'BV1', forum: 'FR1', classCode: 'MT2003_261_A2', title: 'Tài liệu ôn tập cây AVL và Heap', content: 'Các em xem thêm ví dụ phép xoay trái/phải trước khi làm Lab 3.', time: '2026-11-18 09:00', authorAccount: 'b.tran', authorRole: 'Giảng viên', authorCode: '00002', parent: null },
        { code: 'BV2', forum: 'FR1', classCode: 'MT2003_261_A2', title: 'Re: Tài liệu ôn tập cây AVL và Heap', content: 'Cảm ơn cô, em đã nắm rõ trường hợp xoay kép LR/RL.', time: '2026-11-18 14:20', authorAccount: 'c.le', authorRole: 'Sinh viên', authorCode: '240001', parent: 'BV1' },
        { code: 'BV1', forum: 'FR1', classCode: 'MT2039_261_A3', title: 'Chia nhóm làm đồ án môn Lập trình Web', content: 'Mỗi nhóm bình luận danh sách thành viên và chủ đề dự kiến tại đây.', time: '2026-11-21 08:30', authorAccount: 'a.nguyen', authorRole: 'Giảng viên', authorCode: '00001', parent: null },
      ],
      activity: [
        ['2026-11-21 09:10', '00001', 'Tạo lớp học', 'MT2013_261_A1'],
        ['2026-11-20 14:02', '00001', 'Khóa tài khoản (Inactive)', 'e.vo'],
        ['2026-11-18 10:45', '00001', 'Tạo người dùng', 'b.tran'],
      ],
    };
  }

  /* ---------- 2. Store & Phiên đăng nhập ---------- */
  function loadDB() {
<<<<<<< HEAD
    const raw = lsGet(STORE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.classes) && Array.isArray(parsed.quizAttempts) && Array.isArray(parsed.submissions)) {
          return parsed;
        }
      } catch (_) {}
    }
    const seed = createSeed();
    lsSet(STORE_KEY, JSON.stringify(seed));
    return seed;
  }

  let DB = loadDB();
  function saveDB() { lsSet(STORE_KEY, JSON.stringify(DB)); }
  function resetDB() { DB = createSeed(); saveDB(); }
  function logActivity(action, target) {
    const s = getSession();
    const actor = s ? s.code : '00001';
    DB.activity.unshift([nowStr(), actor, action, target]);
    if (DB.activity.length > 50) DB.activity.length = 50;
=======
    return { users: [], subjects: [], classes: [], enrollments: [], quanLyQtv: [], quanLyGv: [], quanLySv: [],
      announcements: [], materials: [], items: [], quizAttempts: [], fileSubmissions: [], forums: [], posts: [] };

  }

  let DB = loadDB();
  function saveDB() {
    throw new Error('Không được ghi dữ liệu mock trong chế độ MySQL.');
    /*
    syncDerivedAllOn(DB);
    lsSet(STORE_KEY, JSON.stringify(DB));
    */
  }
  function resetDB() {
    DB = createSeed();
    saveDB();
>>>>>>> 458b88a (feat(tv6): add MySQL backend and CO2014 integration)
  }

  const fullName = (u) => (u ? `${u.ho || ''} ${u.ten || ''}`.trim() : '');
  const roleKeyOf = (u) => (u.role === 'Quản trị viên' ? 'admin' : u.role === 'Giảng viên' ? 'lecturer' : 'student');

  function getSession() {
<<<<<<< HEAD
    const raw = lsGet(SESSION_KEY);
    if (!raw) return null;
    try {
      const s = JSON.parse(raw);
      if (!s || !s.role || !s.account) return null;
      const u = DB.users.find((x) => x.account === s.account);
      if (!u || u.status !== 'Active') return null;
      const expectedRole = roleKeyOf(u);
      if (expectedRole !== s.role) return null;
      return { role: expectedRole, account: u.account, code: u.code, name: fullName(u), user: u };
    } catch (_) {
      return null;
    }
=======
    return liveSession;
  }
  function setSession(s) {
    lsSet(SESSION_KEY, JSON.stringify({ role: s.role, account: s.account, code: s.code }));
  }
  function clearSession() { lsDel(SESSION_KEY); }
  function authenticate(identifier, password) {
    return LMS_DAL.AuthDAL.login(identifier, password);
>>>>>>> 458b88a (feat(tv6): add MySQL backend and CO2014 integration)
  }

  function setSession(s) { lsSet(SESSION_KEY, JSON.stringify({ role: s.role, account: s.account, code: s.code })); }
  function clearSession() { lsDel(SESSION_KEY); }

  function authenticate(identifier, password) {
    const id = String(identifier || '').trim().toLowerCase();
    const pass = String(password || '');
    if (!id) return { ok: false, error: 'Vui lòng nhập tên tài khoản hoặc mã định danh.' };
    if (!pass) return { ok: false, error: 'Vui lòng nhập mật khẩu.' };

    // Ưu tiên khớp chính xác TenTaiKhoan hoặc Email; nếu nhập mã số (MaCanBo / MaGiangVien / MSSV): ưu tiên QTV cho 5 số nếu trùng mã với GV
    let u = DB.users.find((x) => x.account.toLowerCase() === id || `${x.account.toLowerCase()}@hcmut.edu.vn` === id);
    if (!u) {
      u =
        DB.users.find((x) => x.role === 'Quản trị viên' && x.code.toLowerCase() === id) ||
        DB.users.find((x) => x.code.toLowerCase() === id);
    }
    if (!u) return { ok: false, error: `Không tìm thấy tài khoản "${identifier}".` };
    if (u.status !== 'Active') {
      return {
        ok: false,
        error: `Tài khoản "${u.account}" (${fullName(u)}) hiện ở trạng thái Inactive (đã bị khóa). Vui lòng liên hệ quản trị viên để mở khóa.`,
      };
    }
    if (u.password !== pass) return { ok: false, error: 'Mật khẩu không chính xác.' };
    const role = roleKeyOf(u);
    const sess = { role, account: u.account, code: u.code, name: fullName(u) };
    setSession(sess);
    return { ok: true, session: sess };
  }

  /* ---------- 3. Helpers & Truy vấn quan hệ theo EERD v3 ---------- */
  const CTX = { role: '', root: '', session: null, classCode: '' };
  const state = { headUsed: false, back: '', key: '', nav: '' };

  const qp = (k, d = '') => new URLSearchParams(location.search).get(k) || d;
  const subjectOf = (c) => DB.subjects.find((s) => s.code === c) || { code: c, name: c, admins: [] };
  const adminsList = () => DB.users.filter((u) => u.role === 'Quản trị viên');
  const teacherOf = (c) => DB.users.find((u) => u.role === 'Giảng viên' && u.code === c) || { code: c, ho: 'Chưa', ten: 'phân công', account: '' };
  const studentOf = (mssv) => DB.users.find((u) => u.role === 'Sinh viên' && u.code === mssv);
  const userByAccount = (acc) => DB.users.find((u) => u.account === acc);
  const classOf = (c) => DB.classes.find((x) => x.code === c);
  const classKey = (subject, term, name) => `${subject}_${term}_${name}`;
  const classLabel = (c) => `${c.subject} · HK${c.term} · ${c.name}`;
  const fmt = (v) => (v == null || v === '' ? '—' : Number(v).toFixed(2));
  const code = (c) => `<span class="code">${esc(c)}</span>`;

  function authorDisplay(p) {
    const u = userByAccount(p.authorAccount);
    const name = u ? fullName(u) : p.authorAccount;
    const tag = p.authorRole === 'Giảng viên' ? `GV ${p.authorCode}` : `SV ${p.authorCode}`;
    return `${name} (${tag})`;
  }

  function myClasses() {
    const s = CTX.session;
    if (!s) return [];
    if (s.role === 'student') return DB.classes.filter((c) => c.studentCodes.includes(s.code));
    if (s.role === 'lecturer') return DB.classes.filter((c) => c.teacherCode === s.code);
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

  function getQuizAttempts(classCode, itemCode, mssv) {
    return DB.quizAttempts
      .filter((a) => a.classCode === classCode && a.itemCode === itemCode && a.mssv === mssv)
      .sort((a, b) => a.lanLamThu - b.lanLamThu);
  }

  function computeQuizScore(scoring, attempts) {
    const scores = attempts.map((a) => a.diemSo).filter((x) => x != null && !Number.isNaN(Number(x))).map(Number);
    if (!scores.length) return null;
    if (scoring === 'Trung bình') return Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2));
    return Number(Math.max(...scores).toFixed(2));
  }

  function getSubmission(classCode, itemCode, mssv) {
    return DB.submissions.find((s) => s.classCode === classCode && s.itemCode === itemCode && s.mssv === mssv) || null;
  }

  function upsertSubmission(classCode, itemCode, mssv, patch) {
    let sub = getSubmission(classCode, itemCode, mssv);
    if (!sub) {
      sub = { classCode, itemCode, mssv, status: 'Chưa nộp', time: null, contents: [], score: null };
      DB.submissions.push(sub);
    }
    Object.assign(sub, patch);
    return sub;
  }

  // Trạng thái & điểm tổng hợp cho một BAI_TAP (QUIZ lấy từ LAM_QUIZ; BAI_NOP_FILE lấy từ NOP_BAI)
  function getItemSummary(item, mssv) {
    if (item.kind === 'Quiz') {
      const attempts = getQuizAttempts(item.classCode, item.code, mssv);
      const last = attempts[attempts.length - 1] || null;
      return {
        status: attempts.length ? 'Đã làm' : 'Chưa làm',
        time: last ? last.thoiGianBatDau : null,
        contents: last ? [last.noiDungBaiLam] : [],
        attempts,
        score: computeQuizScore(item.scoring, attempts),
      };
    }
    const sub = getSubmission(item.classCode, item.code, mssv);
    if (!sub) {
      return { status: 'Chưa nộp', time: null, contents: [], attempts: [], score: null };
    }
    return {
      status: sub.status,
      time: sub.time,
      contents: sub.contents || [],
      attempts: [],
      score: sub.score,
    };
  }

  // Điểm trung bình lớp (thuộc tính dẫn xuất của THAM_GIA) tính theo trọng số TrongSo (%) của BAI_TAP
  function studentClassAvg(classCode, mssv) {
    const items = classItems(classCode);
    let weightedSum = 0;
    let totalW = 0;
    let plainSum = 0;
    let plainCnt = 0;
    items.forEach((it) => {
      const sc = getItemSummary(it, mssv).score;
      if (sc != null && !Number.isNaN(Number(sc))) {
        const w = Number(it.weight) || 0;
        if (w > 0) {
          weightedSum += Number(sc) * w;
          totalW += w;
        }
        plainSum += Number(sc);
        plainCnt += 1;
      }
    });
    if (totalW > 0) return (weightedSum / totalW).toFixed(2);
    if (plainCnt > 0) return (plainSum / plainCnt).toFixed(2);
    return '—';
  }

  function nextSeq(prefix, existingCodes) {
    let max = 0;
    const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d+)$`);
    existingCodes.forEach((c) => {
      const m = re.exec(c);
      if (m) max = Math.max(max, Number(m[1]));
    });
    return `${prefix}${max + 1}`;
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

<<<<<<< HEAD
=======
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
  // Public contract is async and server-backed; legacy render getters remain private.
  window.LMS_DAL = Object.freeze({
    AuthDAL: Object.freeze({
      getActiveSessionUser: () => window.LMS_API.request('/auth/session'),
      login: (identifier, password) => window.LMS_API.request('/auth/login', { method: 'POST', body: { identifier, password } }),
    }),
    UserDAL: Object.freeze({
      listUsers: (filters = {}) => window.LMS_API.request('/users?' + new URLSearchParams(filters)),
      listByRole: role => window.LMS_API.request('/users?' + new URLSearchParams({ role })),
      getByAccount: account => window.LMS_API.request('/users/' + encodeURIComponent(account)),
    }),
    SubjectDAL: Object.freeze({
      listSubjects: () => window.LMS_API.request('/subjects'),
      getByCode: value => window.LMS_API.request('/subjects/' + encodeURIComponent(value)),
    }),
  });

>>>>>>> 458b88a (feat(tv6): add MySQL backend and CO2014 integration)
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
    const ok = ['Active', 'Đang mở', 'Đã nộp', 'Đã làm', 'Đã chấm điểm'];
    const warn = ['Inactive', 'Chưa nộp', 'Chưa làm', 'Chưa chấm điểm', 'Đã đóng'];
    return badge(s, ok.includes(s) ? 'bg-success' : warn.includes(s) ? 'bg-warning text-dark' : s === 'Nộp trễ' ? 'bg-danger' : 'bg-secondary');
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
        ['Các khoá học của tôi', 'courses.html', 'courses'],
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
      ['Khoá học', 'course.html', 'course'],
      ['Học liệu', 'materials.html', 'materials'],
      ['Thông báo', 'announcements.html', 'announcements'],
      ['Bài tập & Quiz', 'quizzes.html', 'quizzes'],
      ['Điểm số', 'grades.html', 'grades'],
      ['Diễn đàn', 'forum.html', 'forum'],
    ],
    lecturer: [
      ['Khoá học', 'course.html', 'course'],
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
      ['dashboard', 'Bảng điều khiển'], ['subjects', 'Danh sách môn học'], ['subject-create', 'Tạo / sửa môn học'],
      ['courses', 'Danh sách lớp học'], ['course-create', 'Tạo lớp học (2 bước)'], ['course-edit', 'Sửa lớp học'],
      ['users', 'Quản lý người dùng (QTV/GV/SV)'], ['user-create', 'Tạo người dùng'], ['user-edit', 'Sửa người dùng'],
    ]],
    ['Sinh viên', 'student', [
      ['courses', 'Các khoá học của tôi'], ['course', 'Trang lớp học'], ['materials', 'Học liệu'],
      ['announcements', 'Thông báo'], ['quizzes', 'Bài tập & Quiz'], ['quiz-intro', 'Chi tiết quiz & Lần làm'], ['quiz', 'Làm bài quiz'],
      ['submit', 'Nộp bài tập file'], ['submit-success', 'Nộp bài thành công'], ['grades', 'Điểm số (theo trọng số)'],
      ['forum', 'Diễn đàn'], ['forum-post', 'Chi tiết bài viết'], ['forum-post-edit', 'Sửa bài đăng'], ['profile', 'Hồ sơ cá nhân'],
    ]],
    ['Giảng viên', 'lecturer', [
      ['courses', 'Các lớp đang dạy'], ['course', 'Trang lớp học'], ['members', 'Thành viên lớp'],
      ['materials', 'Học liệu & thông báo'], ['material-form', 'Tạo / sửa học liệu & thông báo'],
      ['assignments', 'Bài tập & Quiz'], ['assignment-form', 'Tạo / sửa bài tập & quiz'],
      ['submissions', 'Chấm điểm bài nộp / Quiz'], ['gradebook', 'Bảng điểm lớp'], ['grade-detail', 'Chi tiết điểm sinh viên'],
      ['forum', 'Diễn đàn (tạo forum)'], ['forum-post', 'Chi tiết bài viết'], ['forum-post-edit', 'Sửa bài đăng'],
    ]],
  ];

  const breadcrumb = (title, extraCrumbs = []) => {
    const role = CTX.role;
    if (!role || !ROLES[role]) return '';
    const home = role === 'admin' ? 'dashboard.html' : 'courses.html';
    const items = [[ROLES[role].label, home]];
    const inCourse = COURSE_TABS[role] && state.nav === 'courses' && state.key !== 'courses';
    const c = cur();
    if (inCourse && c) {
      const s = subjectOf(c.subject);
      const courseTitle = `${s.name} (${s.code}) — HK${c.term} · ${c.name}`;
      if (title !== courseTitle) items.push([classLabel(c), withClass('course.html', c.code)]);
    }
    extraCrumbs.forEach((ec) => items.push(ec));
    const plainTitle = String(title).replace(/<[^>]*>/g, '').trim();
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
    const txt = (c) => String(c).replace(/<[^>]*>/g, '').trim();
    if (/^(Điểm|Sĩ số|Số sinh viên|Số lần|Phản hồi|Số lớp|Phần trăm|Trọng số|Lần)/.test(txt(heads[i]))) return true;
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
      .map((h, i) => `<th class="header${num[i] ? ' text-end' : ''}" scope="col">${h}</th>`)
      .join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  };

  const meta = (pairs) => `<dl class="meta">${pairs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const btn = (label, cls = '', href = '') =>
    href ? `<a class="${btnCls(cls)}" href="${href}">${label}</a>` : `<button class="${btnCls(cls)}" type="button">${label}</button>`;
  const stat = (label, value) => `<div class="kv"><span>${label}</span><strong>${value}</strong></div>`;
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

  const multiTextRows = (listId, inputName, values, placeholder, requiredFirst = false) => {
    const arr = values && values.length ? values : [''];
    return `<div id="${listId}">${arr
      .map(
        (v, idx) =>
          `<div class="phone-row"><input name="${inputName}" value="${esc(v)}" placeholder="${esc(placeholder)}" style="max-width:460px"${requiredFirst && idx === 0 ? ' required' : ''}>${idx > 0 ? '<button class="btn btn-link btn-sm text-danger" type="button" data-remove-row>Xóa</button>' : ''}</div>`
      )
      .join('')}</div><button class="btn btn-secondary btn-sm mt-1" type="button" data-add-row="#${listId}" data-row-name="${inputName}" data-row-ph="${esc(placeholder)}">+ Thêm mục</button>`;
  };

  const courseHead = () => {
    const c = cur();
    const s = subjectOf(c.subject);
    const t = teacherOf(c.teacherCode);
    return head(
      `${s.name} (${s.code}) — HK${c.term} · ${c.name}`,
      meta([
        ['Mã môn', code(c.subject)],
        ['Học kỳ', esc(c.term)],
        ['Tên lớp', code(c.name)],
        ['Trạng thái', sbadge(c.status)],
        ['Giảng viên', esc(fullName(t))],
        ['Sĩ số', c.studentCodes.length],
      ])
    );
  };

  const tabs = (active) => {
    const c = cur();
    return `<div class="secondary-navigation d-print-none"><div class="secondarynav-tabbar navigation"><nav class="moremenu navigation"><ul class="nav more-nav nav-tabs">${COURSE_TABS[CTX.role]
      .map(([l, f, k]) => `<li class="nav-item"><a class="nav-link${k === active ? ' active' : ''}" href="${withClass(f, c ? c.code : '')}">${l}</a></li>`)
      .join('')}</ul></nav></div></div><!--nav-end-->`;
  };

  function renderCourseDrawer() {
    const c = cur();
    if (!c || (CTX.role !== 'student' && CTX.role !== 'lecturer')) return '';
    const isLect = CTX.role === 'lecturer';
    const anns = classAnnouncements(c.code);
    const mats = classMaterials(c.code);
    const items = classItems(c.code);
    const forums = classForums(c.code);
    return `<button class="bk-drawer-btn" type="button" data-drawer-open title="Mở chỉ mục khóa học" aria-label="Mở chỉ mục khóa học">${ICONS.menu}</button>
      <div class="bk-drawer-backdrop hidden" id="bk-drawer-backdrop" data-drawer-close></div>
      <aside class="bk-drawer hidden" id="bk-drawer" aria-label="Chỉ mục khóa học">
        <div class="bk-drawer-head">
          <span>Chỉ mục ${esc(classLabel(c))}</span>
          <button class="btn btn-link btn-sm p-0" type="button" data-drawer-close>Đóng ✕</button>
        </div>
        <div class="bk-drawer-body">
          <div class="bk-drawer-group">
            <div class="bk-drawer-group-title">Thông báo (${anns.length})</div>
            ${anns.length
              ? anns.map((a) => `<a class="bk-drawer-link" href="${withClass(isLect ? 'materials.html' : 'announcements.html', c.code)}">• ${esc(a.title)}</a>`).join('')
              : '<div class="muted px-2">Chưa có thông báo</div>'}
          </div>
          <div class="bk-drawer-group">
            <div class="bk-drawer-group-title">Học liệu (${mats.length})</div>
            ${mats.length
              ? mats.map((m) => `<a class="bk-drawer-link" href="${withClass('materials.html', c.code)}">• ${esc(m.title)}</a>`).join('')
              : '<div class="muted px-2">Chưa có học liệu</div>'}
          </div>
          <div class="bk-drawer-group">
            <div class="bk-drawer-group-title">Bài tập & Quiz (${items.length})</div>
            ${items.length
              ? items.map((it) => {
                  const target = isLect
                    ? withClass('submissions.html?i=' + encodeURIComponent(it.code), c.code)
                    : withClass((it.kind === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(it.code), c.code);
                  return `<a class="bk-drawer-link" href="${target}">• ${esc(it.name)} (${it.weight}%)</a>`;
                }).join('')
              : '<div class="muted px-2">Chưa có bài tập</div>'}
          </div>
          <div class="bk-drawer-group">
            <div class="bk-drawer-group-title">Diễn đàn (${forums.length})</div>
            ${forums.map((f) => `<a class="bk-drawer-link" href="${withClass('forum.html?f=' + encodeURIComponent(f.code), c.code)}">• ${esc(f.name)}</a>`).join('')}
          </div>
        </div>
      </aside>`;
  }

<<<<<<< HEAD
  function buildNotifications() {
    const s = CTX.session;
    if (!s) return [];
    const out = [];
    if (s.role === 'student') {
      myClasses().forEach((c) => {
        classItems(c.code).forEach((it) => {
          const rec = getItemSummary(it, s.code);
          if (rec.status === 'Chưa nộp' || rec.status === 'Chưa làm') {
            out.push({
              title: `${it.name} (${classLabel(c)})`,
              sub: `Hạn nộp: ${it.deadline} · Trọng số ${it.weight}%`,
              href: `${CTX.root}student/${withClass((it.kind === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(it.code), c.code)}`,
            });
          }
        });
        classAnnouncements(c.code).slice(0, 1).forEach((a) => {
          out.push({
            title: `Thông báo: ${a.title} (${classLabel(c)})`,
            sub: (a.contents[0] || '').slice(0, 68),
            href: `${CTX.root}student/${withClass('announcements.html', c.code)}`,
          });
        });
      });
    } else if (s.role === 'lecturer') {
      myClasses().forEach((c) => {
        classItems(c.code).forEach((it) => {
          const pending = classStudents(c).filter((st) => {
            const rec = getItemSummary(it, st.code);
            return rec.status !== 'Chưa nộp' && rec.status !== 'Chưa làm' && rec.score == null;
          });
          if (pending.length) {
            out.push({
              title: `${pending.length} bài chờ chấm — ${it.name}`,
              sub: `${classLabel(c)} · Bấm để chấm điểm`,
              href: `${CTX.root}lecturer/${withClass('submissions.html?i=' + encodeURIComponent(it.code), c.code)}`,
            });
          }
        });
      });
    } else if (s.role === 'admin') {
      DB.activity.slice(0, 5).forEach(([time, actor, act, obj]) => {
        out.push({ title: `${act}: ${obj}`, sub: `${time} · Mã cán bộ ${actor}`, href: `${CTX.root}admin/dashboard.html` });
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

    const demoRows = DB.users.map((u) => {
      let note = '';
      if (u.status !== 'Active') {
        note = 'Tài khoản bị khóa — test chặn đăng nhập';
      } else if (u.role === 'Quản trị viên') {
        note = `Mã CB ${u.code} · Quản lý Môn học, Lớp học, Người dùng`;
      } else {
        const clsList =
          u.role === 'Giảng viên'
            ? DB.classes.filter((c) => c.teacherCode === u.code).map((c) => `${c.subject}-${c.name}`)
            : DB.classes.filter((c) => c.studentCodes.includes(u.code)).map((c) => `${c.subject}-${c.name}`);
        note = clsList.length ? `${u.role === 'Giảng viên' ? 'Phụ trách' : 'Tham gia'}: ${clsList.join(', ')}` : 'Chưa có lớp học';
      }
      const idLabel = u.role === 'Quản trị viên' ? `${u.account} / ${u.code}` : u.account;
      return { role: u.role, user: u.account, idLabel, pass: u.password, name: `${fullName(u)} (${u.code})`, status: u.status, note };
    });

    return `<div class="login-shell">
      ${existingBanner}
      <div class="login-box">
        <div class="login-logo-wrap">${brandImg('login-logo-img', 'BK-LMS')}</div>
        <h1>Đăng nhập hệ thống BK-LMS</h1>
        <p class="muted text-center mb-3">Nhập tên tài khoản (hoặc mã cán bộ / email). Hệ thống tự nhận diện vai trò theo phân lớp NGUOI_DUNG.</p>
        <div id="login-error" class="alert alert-danger${err ? '' : ' hidden'}" role="alert">${esc(err)}</div>
        <form data-login data-next="${esc(nextUrl)}">
          <div class="mb-3">
            <label class="form-label fw-medium" for="login-user">Tên tài khoản / Mã cán bộ</label>
            <input id="login-user" name="user" autocomplete="username" placeholder="VD: c.le, a.nguyen hoặc admin1 / 00001" required>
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
          <div>
            <h2 class="mb-0" style="border:0;padding:0">Tài khoản đăng nhập mẫu</h2>
            <div class="muted">Chọn <strong>Điền nhanh</strong> để điền sẵn thông tin hoặc <strong>Vào ngay</strong> để vào thẳng từng vai trò.</div>
          </div>
          <button class="btn btn-secondary btn-sm" type="button" data-reset-demo>Khôi phục dữ liệu mẫu</button>
        </div>
        ${table(
          ['Vai trò', 'Tài khoản', 'Mật khẩu', 'Họ và tên', 'Trạng thái', 'Phạm vi', 'Thao tác'],
          demoRows.map((d) => [
            esc(d.role), code(d.idLabel), code(d.pass), esc(d.name), sbadge(d.status),
            `<span class="muted">${esc(d.note)}</span>`,
            `<button class="btn btn-link btn-sm px-1" type="button" data-demo-fill="${esc(d.user)}" data-demo-pass="${esc(d.pass)}">Điền nhanh</button> ` +
              `<button class="btn btn-link btn-sm px-1" type="button" data-demo-login="${esc(d.user)}" data-demo-pass="${esc(d.pass)}">Vào ngay</button>`,
          ])
        )}
      </section>
    </div>`;
  }
=======
  // Thông báo nhanh trên chuông navbar theo từng vai trò
  function buildNotifications() { return []; }

  function renderLoginView() { return renderLiveLogin(); }
>>>>>>> 458b88a (feat(tv6): add MySQL backend and CO2014 integration)

  function forumPage() {
    const c = cur();
    const lect = CTX.role === 'lecturer';
    const forums = classForums(c.code);
    const activeCode = qp('f', forums[0] ? forums[0].code : '');
    const activeForum = forums.find((f) => f.code === activeCode) || forums[0] || null;
    const roots = activeForum ? classPosts(c.code).filter((p) => !p.parent && p.forum === activeForum.code) : [];
    const creator = activeForum ? teacherOf(activeForum.teacherCode) : null;

    return (
      courseHead() +
      tabs('forum') +
      head(
        `${actIcon('forum')} ${activeForum ? esc(activeForum.name) : 'Diễn đàn thảo luận'}`,
        meta([
          ['Mã forum', activeForum ? code(activeForum.code) : 'Chưa có'],
          ...(creator ? [['Giảng viên tạo', `${esc(fullName(creator))} (${esc(creator.code)})`]] : []),
          ['Số diễn đàn', forums.length],
          ['Chủ đề', roots.length],
        ])
      ) +
      `<div class="bk-info-box"><div class="muted">Các thành viên (Giảng viên & Sinh viên) trong lớp ${code(classLabel(c))} đăng bài viết và phản hồi thảo luận tại đây.</div></div>` +
      `<div class="filter-bar">
        <input data-filter-q="#tbl-forum-posts" placeholder="Tìm kiếm chủ đề thảo luận...">
        ${forums.length > 1
          ? `<select data-nav-select="${withClass('forum.html', c.code)}" data-nav-param="f">${forums
              .map((f) => `<option value="${esc(f.code)}"${activeForum && f.code === activeForum.code ? ' selected' : ''}>${esc(f.code)} — ${esc(f.name)}</option>`)
              .join('')}</select>`
          : ''}
        ${activeForum ? '<button class="btn btn-teal" type="button" data-show="#new-thread">Thêm một chủ đề thảo luận mới</button>' : ''}
        ${lect ? '<button class="btn btn-primary" type="button" data-show="#new-forum">Tạo forum mới</button>' : ''}
      </div>` +
      (lect
        ? `<section class="card hidden" id="new-forum"><div class="card-body"><h2>Tạo forum mới cho lớp ${code(classLabel(c))}</h2><form id="form-new-forum" data-class="${esc(c.code)}">
            ${field('Tên forum (TenForum)', '<input name="name" required placeholder="VD: Thảo luận bài tập lớn">')}
            <div class="form-actions"><button class="btn" type="button" data-hide="#new-forum">Hủy</button><button class="btn primary" type="submit">Tạo forum</button></div>
          </form></div></section>`
        : '') +
      (activeForum
        ? `<section class="card hidden" id="new-thread"><div class="card-body"><h2>Đăng bài viết mới vào ${esc(activeForum.name)} (${code(activeForum.code)})</h2><form id="form-new-thread" data-class="${esc(c.code)}" data-forum="${esc(activeForum.code)}">
            ${field('Tiêu đề bài viết', '<input name="title" required placeholder="Nhập tiêu đề bài viết">')}
            ${field('Nội dung', '<textarea name="content" rows="4" required placeholder="Nội dung bài viết..."></textarea>')}
            <div class="form-actions"><button class="btn" type="button" data-hide="#new-thread">Hủy</button><button class="btn primary" type="submit">Đăng bài viết</button></div>
          </form></div></section>`
        : '') +
      (roots.length
        ? card(
            table(
              ['Mã bài viết', 'Tiêu đề bài viết', 'Người đăng', 'Phản hồi', 'Thời gian đăng', ...(lect ? ['Thao tác'] : [])],
              roots.map((p) => {
                const replyCount = DB.posts.filter((x) => x.classCode === c.code && x.forum === p.forum && x.parent === p.code).length;
                const cells = [
                  code(p.code),
                  `<a class="fw-medium" href="${withClass(`forum-post.html?f=${encodeURIComponent(p.forum)}&p=${encodeURIComponent(p.code)}`, c.code)}">${esc(p.title)}</a>`,
                  esc(authorDisplay(p)),
                  replyCount,
                  p.time,
                ];
                if (lect) cells.push(`<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-post="${esc(p.code)}" data-forum="${esc(p.forum)}">Xóa</button>`);
                return { attrs: ` data-search="${esc(`${p.code} ${p.title} ${authorDisplay(p)}`.toLowerCase())}"`, cells };
              }),
              { id: 'tbl-forum-posts' }
            )
          )
        : '<div class="bk-info-banner">Chưa có chủ đề thảo luận nào trong diễn đàn này.</div>')
    );
  }

  function forumPostPage() {
    const c = cur();
    const fCode = qp('f', '');
    const postsInClass = classPosts(c.code).filter((p) => !fCode || p.forum === fCode);
    const roots = postsInClass.filter((p) => !p.parent);
    const pCode = qp('p', roots[0] ? roots[0].code : '');
    const root = postsInClass.find((p) => p.code === pCode) || roots[0];
    if (!root) {
      return courseHead() + tabs('forum') + crumb(withClass('forum.html', c.code), 'Diễn đàn') + card('<p class="empty-state">Không tìm thấy bài viết này trong lớp học.</p>');
    }
    const forumObj = classForums(c.code).find((f) => f.code === root.forum);
    const replies = classPosts(c.code).filter((p) => p.forum === root.forum && p.parent === root.code);
    const ownAcc = CTX.session.account;
    const isLect = CTX.role === 'lecturer';
    const editLink = (p) =>
      p.authorAccount === ownAcc ? ` · <a href="${withClass(`forum-post-edit.html?f=${encodeURIComponent(p.forum)}&p=${encodeURIComponent(p.code)}`, c.code)}">Chỉnh sửa</a>` : '';
    const delLink = (p) =>
      isLect ? ` · <button class="btn btn-link btn-sm px-0 text-danger" type="button" data-delete-post="${esc(p.code)}" data-forum="${esc(p.forum)}">Xóa</button>` : '';

    return (
      head(
        `${actIcon('forum')} ${esc(root.title)}`,
        meta([['Mã bài viết', code(root.code)], ['Forum', `${code(root.forum)} ${forumObj ? esc(forumObj.name) : ''}`], ['Người đăng', esc(authorDisplay(root))], ['Đăng lúc', root.time]]),
        (root.authorAccount === ownAcc ? btn('Chỉnh sửa bài viết', '', withClass(`forum-post-edit.html?f=${encodeURIComponent(root.forum)}&p=${encodeURIComponent(root.code)}`, c.code)) : '') +
          (isLect ? `<button class="btn btn-outline-danger" type="button" data-delete-post="${esc(root.code)}" data-forum="${esc(root.forum)}" data-after="${esc(withClass('forum.html?f=' + encodeURIComponent(root.forum), c.code))}">Xóa chủ đề</button>` : ''),
        [[forumObj ? forumObj.name : 'Diễn đàn', withClass('forum.html?f=' + encodeURIComponent(root.forum), c.code)]]
      ) +
      card(
        `<div class="d-flex align-items-center gap-2 mb-2 pb-2 border-bottom">
          ${brandImg('profile-avatar-img xs', authorDisplay(root))}
          <div><strong>${esc(authorDisplay(root))}</strong><div class="muted" style="font-size:.78rem">Đăng lúc ${root.time}</div></div>
        </div>
        <p class="mb-0" style="white-space:pre-wrap">${esc(root.content)}</p>`
      ) +
      card(
        `<h2>Bài phản hồi (${replies.length})</h2>` +
          (replies.length
            ? replies
                .map(
                  (r) =>
                    `<div class="post"><div class="d-flex align-items-start gap-2">${brandImg('profile-avatar-img xs', authorDisplay(r))}<div class="flex-grow-1"><strong>${esc(r.title)}</strong> ${code(r.code)}<div class="muted">${esc(authorDisplay(r))} đăng lúc ${r.time}${editLink(r)}${delLink(r)}</div><p class="mb-0 mt-1" style="white-space:pre-wrap">${esc(r.content)}</p></div></div></div>`
                )
                .join('')
            : '<p class="text-muted mb-0">Chưa có phản hồi nào.</p>')
      ) +
      card(
        `<h2>Gửi bài phản hồi</h2><form id="form-reply" data-class="${esc(c.code)}" data-forum="${esc(root.forum)}" data-parent="${esc(root.code)}">
          ${field('Tiêu đề bài viết', `<input name="title" required value="Re: ${esc(root.title)}">`)}
          ${field('Nội dung', '<textarea name="content" rows="3" required placeholder="Nhập nội dung phản hồi..."></textarea>')}
          <div class="form-actions"><button class="btn primary" type="submit">Gửi phản hồi</button></div>
        </form>`
      )
    );
  }

  function forumPostEditPage() {
    const c = cur();
    const fCode = qp('f', '');
    const p = classPosts(c.code).find((x) => x.code === qp('p', '') && (!fCode || x.forum === fCode));
    if (!p) return courseHead() + tabs('forum') + card('<p class="empty-state">Không tìm thấy bài viết cần sửa.</p>');
    const targetPost = p.parent || p.code;
    const backHref = withClass(`forum-post.html?f=${encodeURIComponent(p.forum)}&p=${encodeURIComponent(targetPost)}`, c.code);
    if (p.authorAccount !== CTX.session.account) {
      return head('Chỉnh sửa bài viết', '', '', [['Diễn đàn', withClass('forum.html', c.code)]]) +
        card('<div class="alert alert-warning mb-0">Bạn chỉ được phép chỉnh sửa bài viết do chính mình đăng.</div>');
    }
    return (
      head('Chỉnh sửa bài viết', meta([['Mã bài viết', code(p.code)], ['Đăng lúc', p.time]]), '', [['Diễn đàn', withClass('forum.html?f=' + encodeURIComponent(p.forum), c.code)], ['Bài viết', backHref]]) +
      card(
        `<form id="form-edit-post" data-class="${esc(c.code)}" data-forum="${esc(p.forum)}" data-code="${esc(p.code)}" data-back="${esc(backHref)}">
          ${field('Tiêu đề bài viết', `<input name="title" required value="${esc(p.title)}">`)}
          ${field('Nội dung', `<textarea name="content" rows="4" required>${esc(p.content)}</textarea>`)}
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
            'Sơ đồ trang (Chế độ nhà phát triển)',
            s
              ? `Đang đăng nhập: <strong>${esc(s.name)}</strong> (${esc(ROLES[s.role].label)}). Lưu ý: mở trang khác vai trò đang đăng nhập sẽ kích hoạt màn hình chặn phân quyền.`
              : 'Chưa đăng nhập. Hãy đăng nhập ở trang Đăng nhập trước khi kiểm thử các trang theo vai trò.',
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
      render: () =>
        head(
          'Bảng điều khiển quản trị',
          `<span class="d-inline-flex align-items-center gap-2 mt-1">${brandImg('profile-avatar-img xs', CTX.session.name)}<span>Xin chào, <strong>${esc(CTX.session.name)}</strong> (Mã CB ${code(CTX.session.code)})</span></span>`,
          btn('Tạo lớp học', 'primary', 'course-create.html') + btn('Tạo người dùng', 'teal', 'user-create.html')
        ) +
        `<div class="stats-grid">
          ${statTile('Môn học', DB.subjects.length)}
          ${statTile('Lớp học phần', DB.classes.length)}
          ${statTile('Quản trị viên', DB.users.filter((u) => u.role === 'Quản trị viên').length)}
          ${statTile('Giảng viên', DB.users.filter((u) => u.role === 'Giảng viên').length)}
          ${statTile('Sinh viên', DB.users.filter((u) => u.role === 'Sinh viên').length)}
          ${statTile('Tài khoản bị khóa', DB.users.filter((u) => u.status === 'Inactive').length)}
        </div>` +
        `<div class="grid-2">` +
          card(
            '<h2>Quản lý danh mục & tài khoản</h2>' +
              list([
                '<a class="fw-medium" href="subjects.html">Quản lý Môn học</a> — tạo, cập nhật môn học và phân công quản trị viên quản lý (QUAN_LY_MON)',
                '<a class="fw-medium" href="courses.html">Quản lý Lớp học</a> — xem, lọc học kỳ/trạng thái, tạo mới 2 bước, phân công giảng viên và sinh viên (THAM_GIA)',
                '<a class="fw-medium" href="users.html">Quản lý Người dùng</a> — quản lý Quản trị viên, Giảng viên và Sinh viên (Họ/Tên, SĐT đa trị, Active/Inactive)',
              ])
          ) +
          card('<h2>Hoạt động quản trị gần đây</h2>' + table(['Thời gian', 'Mã CB', 'Hành động', 'Đối tượng'], DB.activity.slice(0, 8))) +
        `</div>`,
    },

    'admin/subjects': {
      nav: 'subjects',
      render: () =>
        head(
          'Môn học',
          'Mỗi môn học (MON_HOC) gồm Mã môn, Tên môn và do ít nhất một Quản trị viên quản lý (QUAN_LY_MON)',
          btn('Tạo môn học', 'primary', 'subject-create.html')
        ) +
        card(
          `<h2>Danh sách môn học (${DB.subjects.length})</h2>` +
            table(
              ['Mã môn', 'Tên môn', 'Số lớp học', 'Quản trị viên quản lý (MaCanBo)', 'Thao tác'],
              DB.subjects.map((s) => [
                code(s.code), esc(s.name), DB.classes.filter((c) => c.subject === s.code).length, s.admins.join(', '),
                btn('Sửa', 'sm', 'subject-create.html?mode=edit&s=' + encodeURIComponent(s.code)) +
                  ' ' +
                  `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-subject="${esc(s.code)}">Xóa</button>`,
              ])
            )
        ),
    },

    'admin/subject-create': {
      nav: 'subjects',
      render: () => {
        const edit = qp('mode') === 'edit';
        const sub = edit ? DB.subjects.find((x) => x.code === qp('s')) : null;
        return (
          head(edit && sub ? `Chỉnh sửa môn học ${sub.code}` : 'Tạo môn học', '', '', [['Môn học', 'subjects.html']]) +
          card(
            `<form id="form-subject" data-edit="${edit && sub ? esc(sub.code) : ''}"><div class="form-grid">
              ${field('Mã môn (MaMon)', `<input name="code" value="${sub ? esc(sub.code) : ''}" placeholder="VD: MT2013" pattern="[A-Z]{2}[0-9]{4}" required${sub ? ' readonly' : ''}>`, '2 chữ cái in hoa + 4 chữ số')}
              ${field('Tên môn (TenMon)', `<input name="name" value="${sub ? esc(sub.name) : ''}" required placeholder="Tên môn học">`, 'Bắt buộc, không để trống')}
              ${field('Quản trị viên quản lý', `<select name="admins" multiple size="3" required>${adminsList().map((a) => `<option value="${esc(a.code)}"${(sub ? sub.admins.includes(a.code) : a.code === CTX.session.code) ? ' selected' : ''}>${esc(a.code)} - ${esc(fullName(a))}</option>`).join('')}</select>`, 'Quan hệ QUAN_LY_MON: giữ Ctrl để chọn nhiều; bắt buộc ít nhất một quản trị viên')}
            </div><div class="form-actions"><a class="btn" href="subjects.html">Hủy</a><button class="btn primary" type="submit">${sub ? 'Lưu thay đổi' : 'Tạo môn học'}</button></div></form>`
          )
        );
      },
    },

    'admin/courses': {
      nav: 'courses',
      render: () => {
        const terms = Array.from(new Set(DB.classes.map((c) => c.term))).sort().reverse();
        return (
          head('Lớp học', 'Thực thể yếu LOP_HOC xác định bởi (Mã môn, Học kỳ, Tên lớp), có Trạng thái và Sĩ số dẫn xuất', btn('Tạo lớp học', 'primary', 'course-create.html')) +
          card(
            `<div class="filter-bar">
              <input data-filter-q="#tbl-admin-courses" placeholder="Tìm theo mã môn, tên lớp, giảng viên...">
              <select data-filter-attr="term" data-filter-target="#tbl-admin-courses"><option value="">Tất cả học kỳ</option>${terms.map((t) => `<option value="${esc(t)}">Học kỳ ${esc(t)}</option>`).join('')}</select>
              <select data-filter-attr="status" data-filter-target="#tbl-admin-courses"><option value="">Mọi trạng thái</option><option value="Đang mở">Đang mở</option><option value="Đã đóng">Đã đóng</option></select>
            </div>` +
              table(
                ['Mã môn', 'Học kỳ', 'Tên lớp', 'Môn học', 'Giảng viên phụ trách', 'Sĩ số', 'Trạng thái', 'Thao tác'],
                DB.classes.map((c) => {
                  const s = subjectOf(c.subject);
                  const t = teacherOf(c.teacherCode);
                  return {
                    attrs: ` data-term="${esc(c.term)}" data-status="${esc(c.status)}" data-search="${esc(`${c.code} ${c.name} ${s.code} ${s.name} ${fullName(t)} ${t.code}`.toLowerCase())}"`,
                    cells: [
                      code(c.subject), esc(c.term), code(c.name), esc(s.name),
                      `${esc(fullName(t))} (${esc(c.teacherCode)})`, c.studentCodes.length, sbadge(c.status),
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
        const lecturers = DB.users.filter((u) => u.role === 'Giảng viên');
        const students = DB.users.filter((u) => u.role === 'Sinh viên');
        return (
          head('Tạo lớp học', 'LOP_HOC là thực thể yếu của MON_HOC — khóa chính phức hợp (MaMon, HocKy, TenLop)', '', [['Lớp học', 'courses.html']]) +
          card(
            `<form id="form-course-create">
              <div id="step-1">
                <h2>Bước 1 / 2: Thông tin lớp học</h2>
                <div class="form-grid">
                  <div class="full">${field('Môn học (MaMon)', `<select name="subject">${DB.subjects.map((s) => `<option value="${esc(s.code)}">${esc(s.code)} - ${esc(s.name)}</option>`).join('')}</select>`)}</div>
                  ${field('Học kỳ (HocKy)', '<input name="term" value="261" placeholder="VD: 261" pattern="[0-9]{3}" required>', '3 chữ số: 2 số cuối năm + số học kỳ (VD: 261)')}
                  ${field('Tên lớp (TenLop)', '<input name="name" placeholder="VD: A4" pattern="A[0-9]+" required>', 'Dạng "A" + số thứ tự, duy nhất trong cùng (Môn học, Học kỳ)')}
                  ${field('Khóa định danh lớp', '<input name="codePreview" placeholder="VD: MT2013_261_A4" disabled>', 'Xác định bởi bộ 3 (MaMon, HocKy, TenLop)')}
                  ${field('Trạng thái (TrangThai)', '<select name="status"><option value="Đang mở" selected>Đang mở</option><option value="Đã đóng">Đã đóng</option></select>')}
                </div>
                <div class="form-actions"><a class="btn" href="courses.html">Hủy</a><button class="btn primary" type="button" data-course-next>Tiếp theo →</button></div>
              </div>
              <div id="step-2" class="hidden">
                <h2>Bước 2 / 2: Giảng viên phụ trách & Sinh viên tham gia</h2>
                <div class="form-grid">
                  ${field('Giảng viên phụ trách', `<select name="teacherCode" required>${lecturers.map((u) => `<option value="${esc(u.code)}">${esc(u.code)} - ${esc(fullName(u))}</option>`).join('')}</select>`, 'Quan hệ phụ trách (1:N): mỗi lớp có đúng một giảng viên')}
                  ${field('Sinh viên tham gia (THAM_GIA)', `<select name="studentCodes" multiple size="5">${students.map((u) => `<option value="${esc(u.code)}">${esc(u.code)} - ${esc(fullName(u))} (${u.status})</option>`).join('')}</select>`, 'Giữ Ctrl để chọn nhiều sinh viên; Sĩ số sẽ tự tính từ danh sách này')}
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
        const lecturers = DB.users.filter((u) => u.role === 'Giảng viên');
        const students = DB.users.filter((u) => u.role === 'Sinh viên');
        return (
          head(`Chỉnh sửa lớp ${classLabel(c)}`, meta([['Mã môn', code(c.subject)], ['Học kỳ', esc(c.term)], ['Tên lớp', code(c.name)], ['Sĩ số hiện tại', c.studentCodes.length]]), '', [['Lớp học', 'courses.html']]) +
          card(
            `<form id="form-course-edit" data-code="${esc(c.code)}">
              ${field('Môn học (MaMon)', `<input value="${esc(c.subject)} - ${esc(subjectOf(c.subject).name)}" disabled>`, 'Thuộc khóa chính phức hợp (MaMon, HocKy, TenLop)')}
              ${field('Học kỳ (HocKy)', `<input value="${esc(c.term)}" disabled>`)}
              ${field('Tên lớp (TenLop)', `<input value="${esc(c.name)}" disabled>`)}
              ${field('Trạng thái (TrangThai)', `<select name="status"><option value="Đang mở"${c.status === 'Đang mở' ? ' selected' : ''}>Đang mở</option><option value="Đã đóng"${c.status === 'Đã đóng' ? ' selected' : ''}>Đã đóng</option></select>`)}
              ${field('Giảng viên phụ trách', `<select name="teacherCode">${lecturers.map((u) => `<option value="${esc(u.code)}"${u.code === c.teacherCode ? ' selected' : ''}>${esc(u.code)} - ${esc(fullName(u))}</option>`).join('')}</select>`)}
              ${field('Sinh viên tham gia (THAM_GIA)', `<select name="studentCodes" multiple size="5">${students.map((u) => `<option value="${esc(u.code)}"${c.studentCodes.includes(u.code) ? ' selected' : ''}>${esc(u.code)} - ${esc(fullName(u))}</option>`).join('')}</select>`, 'Giữ Ctrl để chọn hoặc bỏ chọn sinh viên')}
              <div class="form-actions"><a class="btn" href="courses.html">Hủy</a><button class="btn primary" type="submit">Lưu thay đổi</button></div>
            </form>`
          )
        );
      },
    },

    'admin/users': {
      nav: 'users',
      render: () =>
        head('Người dùng', 'Quản lý toàn bộ phân lớp NGUOI_DUNG: Quản trị viên (MaCanBo), Giảng viên (MaGiangVien) và Sinh viên (MSSV)', btn('Tạo người dùng', 'primary', 'user-create.html')) +
        card(
          `<div class="filter-bar">
            <input data-filter-q="#tbl-admin-users" placeholder="Tìm theo tên tài khoản, họ tên, mã số...">
            <select data-filter-attr="role" data-filter-target="#tbl-admin-users"><option value="">Tất cả vai trò</option><option value="Quản trị viên">Quản trị viên</option><option value="Giảng viên">Giảng viên</option><option value="Sinh viên">Sinh viên</option></select>
            <select data-filter-attr="status" data-filter-target="#tbl-admin-users"><option value="">Mọi trạng thái</option><option value="Active">Active</option><option value="Inactive">Inactive</option></select>
          </div>` +
            table(
              ['Tên tài khoản', 'Họ', 'Tên', 'Email', 'Vai trò', 'Mã định danh', 'Số điện thoại', 'Trạng thái', 'Thao tác'],
              DB.users.map((u) => ({
                attrs: ` data-role="${esc(u.role)}" data-status="${esc(u.status)}" data-search="${esc(`${u.account} ${u.ho} ${u.ten} ${u.code} ${u.account}@hcmut.edu.vn`.toLowerCase())}"`,
                cells: [
                  code(u.account), esc(u.ho), esc(u.ten), `${esc(u.account)}@hcmut.edu.vn`, esc(u.role), code(u.code),
                  u.phones.map(esc).join('<br>'), sbadge(u.status),
                  btn('Sửa', 'sm', 'user-edit.html?u=' + encodeURIComponent(u.account)) +
                    ' ' +
                    (u.account !== CTX.session.account
                      ? `<button class="btn btn-link btn-sm px-1" type="button" data-toggle-user="${esc(u.account)}">${u.status === 'Active' ? 'Khóa' : 'Mở khóa'}</button> ` +
                        `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-user="${esc(u.account)}">Xóa</button>`
                      : '<span class="muted">(Đang dùng)</span>'),
                ],
              })),
              { id: 'tbl-admin-users', empty: 'Không có người dùng nào.' }
            )
        ),
    },

    'admin/user-create': {
      nav: 'user-create',
<<<<<<< HEAD
      render: () =>
        head('Tạo người dùng', 'Thuộc tính phức hợp Họ và tên tách thành Họ (Ho) + Tên (Ten); chọn phân lớp để nhập đúng mã', '', [['Người dùng', 'users.html']]) +
        card(
          `<form id="form-user-create">
            <div class="form-grid">
              ${field('Phân lớp người dùng', '<select name="role" data-switch><option value="student">Sinh viên (MSSV)</option><option value="lecturer">Giảng viên (MaGiangVien)</option><option value="admin">Quản trị viên (MaCanBo)</option></select>')}
              ${field('Trạng thái (TrangThai)', '<select name="status"><option value="Active">Active</option><option value="Inactive">Inactive</option></select>')}
              ${field('Họ (Ho)', '<input name="ho" required placeholder="VD: Nguyễn Minh">')}
              ${field('Tên (Ten)', '<input name="ten" required placeholder="VD: Khôi">')}
              ${field('Email', '<input name="email" required placeholder="khoi.nguyen@hcmut.edu.vn" pattern="[a-z0-9.]+@hcmut[.]edu[.]vn">', 'Định dạng [ten_tai_khoan]@hcmut.edu.vn')}
              ${field('Tên tài khoản (TenTaiKhoan)', '<input name="accountPreview" placeholder="Tự sinh từ phần trước @ của email" disabled>', 'Khóa chính của bảng NGUOI_DUNG')}
              ${field('Mật khẩu (MatKhau)', '<input type="password" name="password" required pattern="[!-~]{6,}" placeholder="Tối thiểu 6 ký tự ASCII">', 'Ký tự ASCII từ 33 đến 126, không khoảng trắng')}
              <div data-for="student">${field('MSSV', '<input name="mssv" pattern="[0-9]{6}" placeholder="6 chữ số (VD: 240005)">', 'Khóa chính của bảng SINH_VIEN')}</div>
              <div data-for="lecturer" class="hidden">${field('Mã giảng viên (MaGiangVien)', '<input name="teacherCode" pattern="[0-9]{5}" placeholder="5 chữ số (VD: 00003)">', 'Khóa chính của bảng GIANG_VIEN')}</div>
              <div data-for="admin" class="hidden">${field('Mã cán bộ (MaCanBo)', '<input name="adminCode" pattern="[0-9]{5}" placeholder="5 chữ số (VD: 00003)">', 'Khóa chính của bảng QUAN_TRI_VIEN (QUAN_LY_QTV)')}</div>
              <div class="full">${field(
                'Số điện thoại (SO_DIEN_THOAI)',
                '<div id="phone-list"><div class="phone-row"><input name="phone[]" pattern="0[0-9]{9}" placeholder="VD: 0900000099" required></div></div><button class="btn btn-secondary btn-sm mt-1" type="button" data-add-phone="#phone-list">+ Thêm số điện thoại</button>',
                'Thuộc tính đa trị: số điện thoại Việt Nam 10 chữ số, bắt đầu bằng 0'
              )}</div>
            </div>
            <div class="form-actions"><a class="btn" href="users.html">Hủy</a><button class="btn primary" type="submit">Tạo tài khoản</button></div>
          </form>`
        ),
=======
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
                ${field('Mật khẩu', '<input type="password" name="password" required pattern="[!-~]{8,200}" placeholder="Từ 8 đến 200 ký tự ASCII">')}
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
>>>>>>> 458b88a (feat(tv6): add MySQL backend and CO2014 integration)
    },

    'admin/user-edit': {
      nav: 'users',
      render: () => {
        const u = DB.users.find((x) => x.account === qp('u', DB.users[0] ? DB.users[0].account : ''));
        if (!u) return head('Chỉnh sửa người dùng', '', '', [['Người dùng', 'users.html']]) + card('<p class="empty-state">Không tìm thấy người dùng.</p>');
        const idTitle = u.role === 'Sinh viên' ? 'MSSV' : u.role === 'Giảng viên' ? 'Mã giảng viên (MaGiangVien)' : 'Mã cán bộ (MaCanBo)';
        const phonesHtml = (u.phones.length ? u.phones : [''])
          .map(
            (p, idx) =>
              `<div class="phone-row"><input name="phone[]" value="${esc(p)}" pattern="0[0-9]{9}" placeholder="VD: 0900000099"${idx === 0 ? ' required' : ''}>${idx > 0 ? '<button class="btn btn-link btn-sm text-danger" type="button" data-remove-phone>Xóa</button>' : ''}</div>`
          )
          .join('');
        return (
          head(`Chỉnh sửa người dùng ${u.account}`, meta([['Tên tài khoản', code(u.account)], ['Vai trò', esc(u.role)]]), '', [['Người dùng', 'users.html']]) +
          card(
            `<form id="form-user-edit" data-account="${esc(u.account)}">
<<<<<<< HEAD
              ${field(idTitle, `<input value="${esc(u.code)}" disabled>`)}
              ${field('Họ (Ho)', `<input name="ho" required value="${esc(u.ho)}">`)}
              ${field('Tên (Ten)', `<input name="ten" required value="${esc(u.ten)}">`)}
              ${field('Email', `<input value="${esc(u.account)}@hcmut.edu.vn" disabled>`, 'Tên tài khoản lấy từ email nên không đổi')}
              ${field('Trạng thái (TrangThai)', `<select name="status"${u.account === CTX.session.account ? ' disabled' : ''}><option value="Active"${u.status === 'Active' ? ' selected' : ''}>Active</option><option value="Inactive"${u.status === 'Inactive' ? ' selected' : ''}>Inactive</option></select>`)}
              ${field('Số điện thoại (đa trị)', `<div id="phone-list">${phonesHtml}</div><button class="btn btn-secondary btn-sm mt-1" type="button" data-add-phone="#phone-list">+ Thêm số điện thoại</button>`)}
              ${field('Mật khẩu mới', '<input type="password" name="password" pattern="[!-~]{6,}" placeholder="Để trống nếu không đổi">', 'Ký tự ASCII từ 33 đến 126')}
=======
              ${field(codeLabel, `<input value="${esc(u.code)}" disabled>`)}
              ${field('Họ và tên đệm', `<input name="ho" required value="${esc(u.ho)}">`)}
              ${field('Tên', `<input name="ten" required value="${esc(u.ten)}">`)}
              ${field('Email', `<input value="${esc(u.email)}" disabled>`)}
              ${field('Trạng thái', `<select name="status"${isSelf ? ' disabled' : ''}><option value="Active"${u.status === 'Active' ? ' selected' : ''}>Active</option><option value="Inactive"${u.status === 'Inactive' ? ' selected' : ''}>Inactive</option></select>`, isSelf ? 'Không thể tự khóa tài khoản đang đăng nhập' : '')}
              ${u.role === 'Quản trị viên'
                ? field('QTV cấp trên', `<select name="managerAdminCode"><option value="">-- Không có --</option>${admins.map((a) => `<option value="${esc(a.code)}"${curManager === a.code ? ' selected' : ''}>${esc(a.code)} - ${esc(a.name)}</option>`).join('')}</select>`)
                : ''}
              ${field('Số điện thoại', `<div id="phone-list">${phonesHtml}</div><button class="btn btn-secondary btn-sm mt-1" type="button" data-add-phone="#phone-list">+ Thêm số điện thoại</button>`)}
              ${field('Mật khẩu mới', '<input type="password" name="password" pattern="[!-~]{8,200}" placeholder="Để trống nếu không đổi">')}
>>>>>>> 458b88a (feat(tv6): add MySQL backend and CO2014 integration)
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
        const terms = Array.from(new Set(listCls.map((c) => c.term))).sort().reverse();
        const mssv = CTX.session.code;
        const viewMode = ssGet(VIEW_KEY) || 'card';

        const timeline = [];
        listCls.forEach((c) => {
          classItems(c.code).forEach((it) => {
            const rec = getItemSummary(it, mssv);
            if (rec.status === 'Chưa nộp' || rec.status === 'Chưa làm') {
              timeline.push({ cls: c, item: it, rec });
            }
          });
        });
        timeline.sort((a, b) => String(a.item.deadline).localeCompare(String(b.item.deadline)));

        const cardsHtml = listCls.length
          ? `<div class="course-grid" id="grid-student-courses">${listCls
              .map((c, idx) => {
                const s = subjectOf(c.subject);
                const t = teacherOf(c.teacherCode);
                const avg = studentClassAvg(c.code, mssv);
                return `<article class="course-card" data-term="${esc(c.term)}" data-status="${esc(c.status)}" data-search="${esc(`${c.code} ${c.name} ${s.code} ${s.name} ${fullName(t)}`.toLowerCase())}">
                  <a class="course-banner pat-${idx % 4}" href="${withClass('course.html', c.code)}" style="text-decoration:none">
                    <span class="course-banner-tag">HK ${esc(c.term)} · ${esc(c.name)} · ${esc(c.status)}</span>
                  </a>
                  <div class="course-card-body">
                    <div class="course-card-code">${esc(s.code)} · ${esc(fullName(t))}</div>
                    <a class="course-card-title" href="${withClass('course.html', c.code)}">${esc(s.name)} (${esc(s.code)}) [${esc(c.name)}]</a>
                    <div class="course-card-foot">
                      <span>Điểm TB: <strong>${avg}</strong></span>
                      <a href="${withClass('course.html', c.code)}">Vào lớp →</a>
                    </div>
                  </div>
                </article>`;
              })
              .join('')}</div>`
          : '<div class="bk-info-banner">Bạn chưa tham gia lớp học nào.</div>';

        const listHtml = table(
          ['Mã môn', 'Học kỳ', 'Tên lớp', 'Môn học', 'Giảng viên', 'Trạng thái', 'Điểm TB', ''],
          listCls.map((c) => {
            const s = subjectOf(c.subject);
            const t = teacherOf(c.teacherCode);
            return {
              attrs: ` data-term="${esc(c.term)}" data-status="${esc(c.status)}" data-search="${esc(`${c.code} ${c.name} ${s.code} ${s.name} ${fullName(t)}`.toLowerCase())}"`,
              cells: [
                code(c.subject), esc(c.term), code(c.name), esc(s.name), esc(fullName(t)), sbadge(c.status),
                studentClassAvg(c.code, mssv), btn('Vào lớp', 'sm', withClass('course.html', c.code)),
              ],
            };
          }),
          { id: 'tbl-student-courses', empty: 'Bạn chưa tham gia lớp học nào.' }
        );

        const filterTarget = viewMode === 'card' ? '#grid-student-courses' : '#tbl-student-courses';

        return (
          head('Các khoá học của tôi', `Sinh viên ${esc(CTX.session.name)} · MSSV ${code(mssv)}`) +
          `<div class="dash-grid">
            ${card(
              `<h2>Tổng quan về khóa học</h2>
              <div class="filter-bar">
                <select data-filter-attr="term" data-filter-target="${filterTarget}"><option value="">Tất cả học kỳ</option>${terms.map((t) => `<option value="${esc(t)}">Học kỳ ${esc(t)}</option>`).join('')}</select>
                <input data-filter-q="${filterTarget}" placeholder="Tìm kiếm khóa học...">
                <select data-sort-mode><option value="term"${sortMode === 'term' ? ' selected' : ''}>Sắp xếp: Học kỳ mới nhất</option><option value="name"${sortMode === 'name' ? ' selected' : ''}>Sắp xếp: Tên môn học</option><option value="code"${sortMode === 'code' ? ' selected' : ''}>Sắp xếp: Mã lớp</option></select>
                <select data-view-mode><option value="card"${viewMode === 'card' ? ' selected' : ''}>Hiển thị: Thẻ (Card)</option><option value="list"${viewMode === 'list' ? ' selected' : ''}>Hiển thị: Bảng (List)</option></select>
              </div>
              ${viewMode === 'card' ? cardsHtml : listHtml}`
            )}
            ${card(
              `<h2>Mốc thời gian (${timeline.length})</h2>` +
                (timeline.length
                  ? timeline
                      .map(({ cls, item }) => {
                        const href = withClass((item.kind === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(item.code), cls.code);
                        return `<div class="bk-activity-row">
                          ${actIcon(item.kind === 'Quiz' ? 'quiz' : 'assign')}
                          <div class="bk-act-main">
                            <a class="bk-act-name" href="${href}">${esc(item.name)}</a>
                            <div class="bk-act-sub">${esc(classLabel(cls))} · Hạn: ${esc(item.deadline)} (${item.weight}%)</div>
                          </div>
                        </div>`;
                      })
                      .join('')
                  : '<p class="text-muted mb-0">Không có bài tập hay quiz nào sắp đến hạn.</p>')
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
                          <a class="bk-act-name" href="${withClass('announcements.html', c.code)}">${esc(a.title)}</a>
                          <div class="bk-act-sub">${a.contents.map(esc).join(' · ')}</div>
                        </div>
                        ${code(a.code)}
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
                          <a class="bk-act-name" href="${withClass('materials.html', c.code)}">${esc(m.title)}</a>
                          <div class="bk-act-sub">${m.contents.map(esc).join(' · ')} · ${code(m.code)}</div>
                        </div>
                        <button class="btn btn-link btn-sm" type="button" data-alert="${esc('Đang tải xuống ' + (m.contents[0] || m.title) + ' (mô phỏng)')}">Tải về</button>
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
                      const rec = getItemSummary(it, mssv);
                      const href = withClass((it.kind === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(it.code), c.code);
                      return `<div class="bk-activity-row">
                        ${actIcon(it.kind === 'Quiz' ? 'quiz' : 'assign')}
                        <div class="bk-act-main">
                          <a class="bk-act-name" href="${href}">${esc(it.name)}</a>
                          <div class="bk-act-sub">Trọng số: <strong>${it.weight}%</strong> · Hạn nộp: ${esc(it.deadline)} · Điểm: ${fmt(rec.score)}</div>
                        </div>
                        ${sbadge(rec.status)}
                      </div>`;
                    })
                    .join('')
                : '<p class="text-muted my-2">Chưa có bài tập hoặc quiz nào.</p>'}
            </div>
          </section>` +
          `<section class="bk-section">
            <div class="bk-section-head" data-toggle-section><span class="bk-chevron">▾</span><h3 class="bk-section-title">Diễn đàn thảo luận (${forums.length})</h3></div>
            <div class="bk-section-body">
              ${forums
                .map((f) => {
                  const cnt = classPosts(c.code).filter((p) => !p.parent && p.forum === f.code).length;
                  return `<div class="bk-activity-row">
                    ${actIcon('forum')}
                    <div class="bk-act-main">
                      <a class="bk-act-name" href="${withClass('forum.html?f=' + encodeURIComponent(f.code), c.code)}">${esc(f.name)}</a>
                      <div class="bk-act-sub">${code(f.code)} · ${cnt} chủ đề thảo luận</div>
                    </div>
                  </div>`;
                })
                .join('')}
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
          courseHead() +
          tabs('materials') +
          card(
            `<h2>Học liệu (${mats.length})</h2>` +
              table(
                ['Mã học liệu', 'Tiêu đề', 'Nội dung (đa trị)', 'Giảng viên đăng', ''],
                mats.map((m) => [
                  code(m.code), esc(m.title), m.contents.map(esc).join('<br>'), esc(fullName(teacherOf(m.teacherCode))),
                  `<button class="btn btn-link btn-sm px-1" type="button" data-alert="${esc('Đang tải xuống ' + (m.contents[0] || m.title) + ' (mô phỏng)')}">Tải về</button>`,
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
          courseHead() +
          tabs('announcements') +
          card(
            `<h2>Thông báo lớp học (${anns.length})</h2>` +
              (anns.length
                ? anns
                    .map(
                      (a) =>
                        `<div class="post"><strong>${esc(a.title)}</strong> ${code(a.code)}<div class="muted">Đăng bởi ${esc(fullName(teacherOf(a.teacherCode)))}</div>${a.contents
                          .map((line) => `<p class="mb-1 mt-1" style="white-space:pre-wrap">${esc(line)}</p>`)
                          .join('')}</div>`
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
        const items = classItems(c.code);
        return (
          courseHead() +
          tabs('quizzes') +
          card(
            `<h2>Danh sách Bài tập & Quiz (${items.length})</h2>` +
              table(
                ['Mã', 'Tên bài tập', 'Loại', 'Trọng số (%)', 'Thời gian đăng', 'Hạn nộp', 'Trạng thái', 'Điểm', ''],
                items.map((i) => {
                  const rec = getItemSummary(i, mssv);
                  const href = withClass((i.kind === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(i.code), c.code);
                  return [
                    code(i.code), `<a class="fw-medium" href="${href}">${esc(i.name)}</a>`, esc(i.kind),
                    `${i.weight}%`, esc(i.posted), esc(i.deadline), sbadge(rec.status), fmt(rec.score), btn('Mở', 'sm', href),
                  ];
                }),
                { empty: 'Lớp chưa có bài tập hoặc quiz nào.' }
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
        if (!q) return courseHead() + tabs('quizzes') + card('<p class="empty-state">Không tìm thấy bài quiz.</p>');
        const rec = getItemSummary(q, mssv);
        const attemptsLeft = Math.max(0, (q.maxAttempts || 1) - rec.attempts.length);
        const justDone = qp('done') === '1';
        const attHtml = q.attachments && q.attachments.length
          ? `<div class="mt-2"><strong>Tệp đính kèm đề bài:</strong> ${q.attachments.map((f) => `<button class="btn btn-link btn-sm px-1" type="button" data-alert="${esc('Đang tải ' + f + ' (mô phỏng)')}">${esc(f)}</button>`).join(' ')}</div>`
          : '';
        return (
          head(
            `${actIcon('quiz')} ${esc(q.name)}`,
            meta([['Mã bài tập', code(q.code)], ['Trọng số', `${q.weight}%`], ['Thời gian đăng', esc(q.posted)], ['Hạn nộp', esc(q.deadline)]]),
            '',
            [['Bài tập & Quiz', withClass('quizzes.html', c.code)]]
          ) +
          (justDone ? `<div class="alert alert-success" role="status">Đã lưu lượt làm bài (LAM_QUIZ) thành công! Điểm tổng hợp hiện tại: <strong>${fmt(rec.score)} / 10.00</strong>.</div>` : '') +
          `<div class="bk-info-box">
            <div class="bk-dates">
              <div><strong>Thời gian đăng:</strong> ${esc(q.posted)}</div>
              <div><strong>Hạn nộp:</strong> ${esc(q.deadline)} · <strong>Trọng số:</strong> ${q.weight}%</div>
            </div>
            <hr>
            <p class="mb-2" style="white-space:pre-wrap">${esc(q.desc)}</p>
            ${attHtml}
            <div class="muted mt-2">
              • Thời lượng: <strong>${q.duration ? q.duration + ' phút' : 'Không giới hạn'}</strong><br>
              • Số lần làm tối đa: <strong>${q.maxAttempts}</strong> (đã làm ${rec.attempts.length} lần)<br>
              • Cách tính điểm: <strong>${esc(q.scoring)}</strong>
            </div>
          </div>` +
          `<div class="actions mb-3">${
            attemptsLeft > 0 && c.status === 'Đang mở'
              ? btn(rec.attempts.length > 0 ? 'Làm lại bài kiểm tra' : 'Bắt đầu làm bài', 'primary', withClass('quiz.html?i=' + encodeURIComponent(q.code), c.code))
              : `<button class="btn btn-secondary" type="button" disabled>${c.status !== 'Đang mở' ? 'Lớp học đã đóng' : 'Đã hết lượt làm bài'}</button>`
          }${btn('Trở về khóa học', '', withClass('course.html', c.code))}</div>` +
          card(
            `<h2>Lịch sử các lần làm bài (LAM_QUIZ)</h2>` +
              (rec.attempts.length
                ? table(
                    ['Lần làm thứ', 'Thời gian bắt đầu', 'Nội dung bài làm', 'Điểm số'],
                    rec.attempts.map((a) => [a.lanLamThu, esc(a.thoiGianBatDau), esc(a.noiDungBaiLam), fmt(a.diemSo)])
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
        if (!q) return courseHead() + tabs('quizzes') + card('<p class="empty-state">Không tìm thấy bài quiz.</p>');
        const rec = getItemSummary(q, mssv);
        if (rec.attempts.length >= (q.maxAttempts || 1) || c.status !== 'Đang mở') {
          return head(`${actIcon('quiz')} ${esc(q.name)}`, '', '', [['Chi tiết quiz', withClass('quiz-intro.html?i=' + encodeURIComponent(q.code), c.code)]]) +
            card('<div class="alert alert-warning mb-0">Không thể bắt đầu lần làm mới (đã hết số lần làm tối đa hoặc lớp học đã đóng).</div>');
        }
        const startedAt = nowStr();
        return (
          head(
            `${actIcon('quiz')} ${esc(q.name)}`,
            meta([['Mã bài tập', code(q.code)], ['Lần làm thứ', rec.attempts.length + 1], ['Thời gian bắt đầu', startedAt], ['Hạn nộp', esc(q.deadline)]]),
            '',
            [['Bài tập & Quiz', withClass('quizzes.html', c.code)], ['Chi tiết quiz', withClass('quiz-intro.html?i=' + encodeURIComponent(q.code), c.code)]]
          ) +
          (q.duration
            ? card(`<h2>Thời gian còn lại</h2><span class="timer" data-countdown data-seconds="${q.duration * 60}" data-auto-submit="#form-quiz-submit">${String(q.duration).padStart(2, '0')}:00</span>`)
            : card('<h2>Thời gian</h2><p class="mb-0">Không giới hạn thời lượng</p>')) +
          card(
            `<h2>Đề bài Quiz (MoTa)</h2><p style="white-space:pre-wrap" class="mb-0">${esc(q.desc)}</p>` +
              (q.attachments && q.attachments.length ? `<div class="mt-2 muted">Tệp đính kèm: ${q.attachments.map(esc).join(', ')}</div>` : '')
          ) +
          card(
            `<form id="form-quiz-submit" data-class="${esc(c.code)}" data-item="${esc(q.code)}"><h2>Bài làm của bạn (LAM_QUIZ)</h2>
              <input type="hidden" name="startedAt" value="${esc(startedAt)}">
              ${field('Nội dung bài làm', '<textarea name="answer" rows="5" required placeholder="Nhập câu trả lời của bạn..."></textarea>')}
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
        const assigns = classItems(c.code).filter((x) => x.kind === 'Bài nộp file');
        const a = assigns.find((x) => x.code === qp('i')) || assigns[0];
        if (!a) return courseHead() + tabs('quizzes') + card('<p class="empty-state">Không tìm thấy bài nộp file.</p>');
        const rec = getItemSummary(a, mssv);
        const done = rec.status !== 'Chưa nộp';
        const graded = rec.score != null;
        const statusCellClass = done ? 'cell-ok' : 'cell-warn';
        const timeCellClass = rec.status === 'Nộp trễ' ? 'cell-late' : '';
        const attHtml = a.attachments && a.attachments.length
          ? `<div class="mt-2"><strong>Tệp đính kèm bài tập (TEP_BAI_TAP):</strong> ${a.attachments.map((f) => `<button class="btn btn-link btn-sm px-1" type="button" data-alert="${esc('Đang tải ' + f + ' (mô phỏng)')}">${esc(f)}</button>`).join(' ')}</div>`
          : '';

        return (
          head(`${actIcon('assign')} ${esc(a.name)}`, '', '', [['Bài tập & Quiz', withClass('quizzes.html', c.code)]]) +
          `<div class="bk-info-box">
            <div class="bk-dates">
              <div><strong>Thời gian đăng:</strong> ${esc(a.posted)}</div>
              <div><strong>Hạn nộp:</strong> ${esc(a.deadline)} · <strong>Trọng số:</strong> ${a.weight}%</div>
            </div>
            <hr>
            <p class="mb-0" style="white-space:pre-wrap">${esc(a.desc)}</p>
            ${attHtml}
          </div>` +
          `<div class="actions mb-3">
            ${c.status === 'Đang mở'
              ? `<button class="btn btn-primary" type="button" data-show="#submit-form-card">${done ? 'Sửa bài làm' : 'Thêm bài nộp'}</button>`
              : '<button class="btn btn-secondary" type="button" disabled>Lớp học đã đóng</button>'}
            ${done && !graded && c.status === 'Đang mở' ? `<button class="btn btn-primary" type="button" data-remove-submission="${esc(a.code)}" data-class="${esc(c.code)}">Loại bỏ bài nộp</button>` : ''}
            ${btn('Quay về danh sách', '', withClass('quizzes.html', c.code))}
          </div>` +
          `<h2 class="h3 mb-2" style="color:var(--bk-cobalt)">Trạng thái bài nộp (NOP_BAI)</h2>
          <table class="bk-status-table mb-4">
            <tbody>
              <tr><th>Mã bài tập</th><td>${code(a.code)} · Trọng số ${a.weight}%</td></tr>
              <tr><th>Trạng thái nộp</th><td class="${statusCellClass}">${done ? 'Đã nộp để chấm điểm' : 'Chưa nộp bài'}</td></tr>
              <tr><th>Trạng thái chấm điểm</th><td class="${graded ? 'cell-ok' : ''}">${graded ? `Đã chấm điểm (${fmt(rec.score)} / 10.00)` : 'Chưa chấm điểm'}</td></tr>
              <tr><th>Tình trạng hạn nộp</th><td class="${timeCellClass}">${rec.status === 'Nộp trễ' ? 'Bài tập đã nộp muộn sau Hạn nộp' : done ? 'Đã nộp đúng hạn' : `Hạn nộp: ${esc(a.deadline)}`}</td></tr>
              <tr><th>Thời gian nộp</th><td>${esc(rec.time ?? '—')}</td></tr>
              <tr><th>Nội dung bài nộp (NOI_DUNG_BAI_NOP)</th><td>${rec.contents.length ? rec.contents.map(esc).join('<br>') : '—'}</td></tr>
            </tbody>
          </table>` +
          `<section class="card${done ? ' hidden' : ''}" id="submit-form-card"><div class="card-body">
            <h2>${done ? 'Cập nhật bài nộp' : 'Nộp bài tập file'}</h2>
            <form id="form-file-submit" data-class="${esc(c.code)}" data-item="${esc(a.code)}">
              ${field('Nội dung bài nộp (đa trị)', multiTextRows('sub-content-list', 'subContent[]', rec.contents, 'VD: bt1_240001.pdf hoặc liên kết/ghi chú bài nộp', false), 'Có thể thêm nhiều tệp/nội dung nộp cho bảng NOI_DUNG_BAI_NOP')}
              ${field('Chọn tệp từ máy (tùy chọn)', '<input type="file" name="file" multiple>')}
              <p class="muted">Lưu ý: nộp sau Hạn nộp (${esc(a.deadline)}) sẽ tự động ghi nhận trạng thái "Nộp trễ".</p>
              <div class="form-actions">
                ${done ? '<button class="btn" type="button" data-hide="#submit-form-card">Hủy</button>' : ''}
                <button class="btn primary" type="submit">${done ? 'Lưu thay đổi' : 'Nộp bài'}</button>
              </div>
            </form>
          </div></section>`
        );
      },
    },

    'student/submit-success': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const mssv = CTX.session.code;
        const assigns = classItems(c.code).filter((x) => x.kind === 'Bài nộp file');
        const a = assigns.find((x) => x.code === qp('i')) || assigns[0];
        if (!a) return courseHead() + tabs('quizzes') + card('<p class="empty-state">Không tìm thấy bài tập.</p>');
        const rec = getItemSummary(a, mssv);
        return (
          head(`${actIcon('assign')} Nộp bài thành công`, esc(a.name), '', [['Bài tập & Quiz', withClass('quizzes.html', c.code)]]) +
          `<div class="alert alert-success" role="status">Bài nộp của bạn đã được lưu (NOP_BAI & NOI_DUNG_BAI_NOP) và đồng bộ tới giảng viên phụ trách.</div>` +
          `<table class="bk-status-table mb-3"><tbody>
            <tr><th>Mã bài tập</th><td>${code(a.code)}</td></tr>
            <tr><th>Trạng thái nộp</th><td class="${rec.status === 'Nộp trễ' ? 'cell-late' : 'cell-ok'}">${esc(rec.status)}</td></tr>
            <tr><th>Thời gian nộp</th><td>${esc(rec.time ?? nowStr())}</td></tr>
            <tr><th>Nội dung bài nộp</th><td>${rec.contents.length ? rec.contents.map(esc).join('<br>') : '—'}</td></tr>
            <tr><th>Hạn nộp</th><td>${esc(a.deadline)}</td></tr>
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
        const items = classItems(c.code);
        const avg = studentClassAvg(c.code, mssv);
        const avgPct = avg !== '—' ? `${(Number(avg) * 10).toFixed(1)} %` : '—';
        const totalW = items.reduce((sum, x) => sum + (Number(x.weight) || 0), 0);

        const rows = items.map((i) => {
          const rec = getItemSummary(i, mssv);
          const href = withClass((i.kind === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(i.code), c.code);
          const pct = rec.score != null ? `${(Number(rec.score) * 10).toFixed(1)} %` : '—';
          return [
            `<div class="d-flex align-items-center gap-2">${actIcon(i.kind === 'Quiz' ? 'quiz' : 'assign')}<div><div class="muted" style="font-size:.72rem;text-transform:uppercase">${esc(i.kind)}</div><a class="fw-medium" href="${href}">${esc(i.name)}</a></div></div>`,
            `${i.weight}%`,
            sbadge(rec.status),
            fmt(rec.score),
            '0–10',
            pct,
          ];
        });
        if (items.length) {
          rows.push({
            attrs: ' class="row-total"',
            cells: [`Σ Điểm trung bình lớp (THAM_GIA) — ${esc(s.name)} (${esc(c.name)})`, `${totalW}%`, '', avg, '0–10', avgPct],
          });
        }

        return (
          courseHead() +
          tabs('grades') +
          `<div class="d-flex align-items-center gap-3 mb-3">
            ${brandImg('profile-avatar-img sm', CTX.session.name)}
            <div>
              <div class="fw-bold" style="color:var(--bk-teal);font-size:1.08rem">${esc(CTX.session.name)}</div>
              <div class="muted">Báo cáo người dùng · MSSV ${code(mssv)}</div>
            </div>
          </div>` +
          card(
            table(['Mục điểm', 'Trọng số', 'Trạng thái', 'Điểm', 'Khoảng', 'Phần trăm'], rows, { empty: 'Chưa có đầu điểm nào trong lớp này.' }) +
              '<p class="muted mt-2 mb-0">Điểm trung bình lớp được tính theo trọng số (%) của các bài tập/quiz đã có điểm (thang 10, làm tròn 2 chữ số thập phân).</p>'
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
        const avgs = classes.map((c) => studentClassAvg(c.code, u.code)).filter((x) => x !== '—');
        const gpa = avgs.length ? (avgs.reduce((a, b) => a + Number(b), 0) / avgs.length).toFixed(2) : '—';
        const phonesHtml = (u.phones.length ? u.phones : [''])
          .map(
            (p, idx) =>
              `<div class="phone-row"><input name="phone[]" value="${esc(p)}" pattern="0[0-9]{9}" placeholder="VD: 0900000011"${idx === 0 ? ' required' : ''}>${idx > 0 ? '<button class="btn btn-link btn-sm text-danger" type="button" data-remove-phone>Xóa</button>' : ''}</div>`
          )
          .join('');
        return (
          breadcrumb('Hồ sơ cá nhân') +
          `<div class="profile-hero">
            ${brandImg('profile-avatar-img', fullName(u))}
            <div class="me-auto">
              <h1 class="h2 mb-0" style="color:var(--bk-cobalt)">${esc(fullName(u))}</h1>
              <div class="muted">Sinh viên · MSSV ${code(u.code)} · ${sbadge(u.status)}</div>
            </div>
            <button class="btn btn-primary" type="button" data-show="#edit-profile" data-hide="#view-profile">Chỉnh sửa hồ sơ</button>
          </div>` +
          `<div id="view-profile" class="grid-2">
            ${card(
              '<h2>Chi tiết người dùng (NGUOI_DUNG)</h2>' +
                list([
                  `<strong>Họ (Ho):</strong> ${esc(u.ho)}`,
                  `<strong>Tên (Ten):</strong> ${esc(u.ten)}`,
                  `<strong>Địa chỉ thư điện tử:</strong> ${esc(u.account)}@hcmut.edu.vn`,
                  `<strong>Tên tài khoản:</strong> ${code(u.account)}`,
                  `<strong>MSSV:</strong> ${code(u.code)}`,
                  `<strong>Số điện thoại (đa trị):</strong> ${u.phones.map(esc).join(', ')}`,
                ])
            )}
            ${card(
              '<h2>Chi tiết khóa học (THAM_GIA)</h2>' +
                list(
                  classes.map((c) => {
                    const s = subjectOf(c.subject);
                    return `<a class="fw-medium" href="${withClass('course.html', c.code)}">${esc(s.name)} (${esc(classLabel(c))})</a> <span class="muted">· ${sbadge(c.status)} · Điểm TB: ${studentClassAvg(c.code, u.code)}</span>`;
                  }),
                  'Chưa tham gia khóa học nào.'
                ) +
                `<div class="mt-3 pt-2 border-top d-flex justify-content-between"><span class="muted">Điểm trung bình các lớp đã có điểm</span><strong>${gpa} / 10.00</strong></div>`
            )}
          </div>` +
          `<section class="card hidden" id="edit-profile"><div class="card-body"><h2>Chỉnh sửa hồ sơ cá nhân</h2><form id="form-profile">
            <div class="form-grid">
              ${field('Tên tài khoản', `<input value="${esc(u.account)}" disabled>`)}
              ${field('MSSV', `<input value="${esc(u.code)}" disabled>`)}
<<<<<<< HEAD
              ${field('Email', `<input value="${esc(u.account)}@hcmut.edu.vn" disabled>`)}
              ${field('Họ (Ho)', `<input name="ho" required value="${esc(u.ho)}">`)}
              ${field('Tên (Ten)', `<input name="ten" required value="${esc(u.ten)}">`)}
              ${field('Số điện thoại (đa trị)', `<div id="phone-list">${phonesHtml}</div><button class="btn btn-secondary btn-sm mt-1" type="button" data-add-phone="#phone-list">+ Thêm số điện thoại</button>`)}
              <div class="full">${field('Mật khẩu mới', '<input type="password" name="password" pattern="[!-~]{6,}" placeholder="Để trống nếu không đổi">', 'Ký tự ASCII từ 33 đến 126, áp dụng ngay cho lần đăng nhập kế tiếp')}</div>
=======
              ${field('Email', `<input value="${esc(u.email)}" disabled>`)}
              ${field('Họ và tên đệm', `<input name="ho" required value="${esc(u.ho)}">`)}
              ${field('Tên', `<input name="ten" required value="${esc(u.ten)}">`)}
              ${field('Số điện thoại', `<div id="phone-list">${phonesHtml}</div><button class="btn btn-secondary btn-sm mt-1" type="button" data-add-phone="#phone-list">+ Thêm số điện thoại</button>`, 'Định dạng +84xxxxxxxxx (tự đổi đầu 0 sang +84)')}
              <div class="full">${field('Mật khẩu mới', '<input type="password" name="password" pattern="[!-~]{8,200}" placeholder="Để trống nếu không đổi">')}</div>
>>>>>>> 458b88a (feat(tv6): add MySQL backend and CO2014 integration)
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
        const terms = Array.from(new Set(listCls.map((c) => c.term))).sort().reverse();
        const viewMode = ssGet(VIEW_KEY) || 'card';

        const pendingQueue = [];
        listCls.forEach((c) => {
          classItems(c.code).forEach((it) => {
            const cnt = classStudents(c).filter((st) => {
              const rec = getItemSummary(it, st.code);
              return rec.status !== 'Chưa nộp' && rec.status !== 'Chưa làm' && rec.score == null;
            }).length;
            if (cnt > 0) pendingQueue.push({ cls: c, item: it, count: cnt });
          });
        });

        const cardsHtml = listCls.length
          ? `<div class="course-grid" id="grid-lect-courses">${listCls
              .map((c, idx) => {
                const s = subjectOf(c.subject);
                return `<article class="course-card" data-term="${esc(c.term)}" data-status="${esc(c.status)}" data-search="${esc(`${c.code} ${c.name} ${s.code} ${s.name}`.toLowerCase())}">
                  <a class="course-banner pat-${idx % 4}" href="${withClass('course.html', c.code)}" style="text-decoration:none">
                    <span class="course-banner-tag">HK ${esc(c.term)} · ${esc(c.name)} · ${esc(c.status)}</span>
                  </a>
                  <div class="course-card-body">
                    <div class="course-card-code">${esc(s.code)} · Sĩ số: ${c.studentCodes.length} SV</div>
                    <a class="course-card-title" href="${withClass('course.html', c.code)}">${esc(s.name)} (${esc(s.code)}) [${esc(c.name)}]</a>
                    <div class="course-card-foot">
                      <a href="${withClass('submissions.html', c.code)}">Chấm điểm</a>
                      <a href="${withClass('course.html', c.code)}">Quản lý lớp →</a>
                    </div>
                  </div>
                </article>`;
              })
              .join('')}</div>`
          : '<div class="bk-info-banner">Bạn chưa được phân công phụ trách lớp học nào.</div>';

        const listHtml = table(
          ['Mã môn', 'Học kỳ', 'Tên lớp', 'Môn học', 'Sĩ số', 'Trạng thái', ''],
          listCls.map((c) => {
            const s = subjectOf(c.subject);
            return {
              attrs: ` data-term="${esc(c.term)}" data-status="${esc(c.status)}" data-search="${esc(`${c.code} ${c.name} ${s.code} ${s.name}`.toLowerCase())}"`,
              cells: [code(c.subject), esc(c.term), code(c.name), esc(s.name), c.studentCodes.length, sbadge(c.status), btn('Vào lớp', 'sm', withClass('course.html', c.code))],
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
                <select data-filter-attr="term" data-filter-target="${filterTarget}"><option value="">Tất cả học kỳ</option>${terms.map((t) => `<option value="${esc(t)}">Học kỳ ${esc(t)}</option>`).join('')}</select>
                <input data-filter-q="${filterTarget}" placeholder="Tìm kiếm lớp học...">
                <select data-sort-mode><option value="term"${sortMode === 'term' ? ' selected' : ''}>Sắp xếp: Học kỳ mới nhất</option><option value="name"${sortMode === 'name' ? ' selected' : ''}>Sắp xếp: Tên môn học</option><option value="code"${sortMode === 'code' ? ' selected' : ''}>Sắp xếp: Mã lớp</option></select>
                <select data-view-mode><option value="card"${viewMode === 'card' ? ' selected' : ''}>Hiển thị: Thẻ (Card)</option><option value="list"${viewMode === 'list' ? ' selected' : ''}>Hiển thị: Bảng (List)</option></select>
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
                            <a class="bk-act-name" href="${withClass('submissions.html?i=' + encodeURIComponent(item.code), cls.code)}">${esc(item.name)}</a>
                            <div class="bk-act-sub">${esc(classLabel(cls))} · <strong>${count}</strong> bài chờ chấm</div>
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
        const anns = classAnnouncements(c.code);
        const mats = classMaterials(c.code);
        const items = classItems(c.code);
        const students = classStudents(c);
        const pendingCount = items.reduce(
          (acc, it) =>
            acc +
            students.filter((st) => {
              const rec = getItemSummary(it, st.code);
              return rec.status !== 'Chưa nộp' && rec.status !== 'Chưa làm' && rec.score == null;
            }).length,
          0
        );

        return (
          courseHead() +
          tabs('course') +
          `<div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <div class="actions">
              ${btn('+ Học liệu / thông báo', 'primary', withClass('material-form.html', c.code))}
              ${btn('+ Bài tập / quiz', 'teal', withClass('assignment-form.html', c.code))}
              ${btn(`Chấm điểm (${pendingCount} chờ)`, '', withClass('submissions.html', c.code))}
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
                          <strong>${esc(a.title)}</strong> ${code(a.code)}
                          <div class="bk-act-sub">${a.contents.map(esc).join(' · ')}</div>
                        </div>
                        ${btn('Sửa', 'sm', withClass(`material-form.html?mode=edit&type=announcement&id=${encodeURIComponent(a.code)}`, c.code))}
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
                          <strong>${esc(m.title)}</strong> ${code(m.code)}
                          <div class="bk-act-sub">${m.contents.map(esc).join(' · ')}</div>
                        </div>
                        ${btn('Sửa', 'sm', withClass(`material-form.html?mode=edit&type=material&id=${encodeURIComponent(m.code)}`, c.code))}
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
                        const r = getItemSummary(it, st.code);
                        return r.status !== 'Chưa nộp' && r.status !== 'Chưa làm';
                      }).length;
                      return `<div class="bk-activity-row">
                        ${actIcon(it.kind === 'Quiz' ? 'quiz' : 'assign')}
                        <div class="bk-act-main">
                          <a class="bk-act-name" href="${withClass('submissions.html?i=' + encodeURIComponent(it.code), c.code)}">${esc(it.name)}</a>
                          <div class="bk-act-sub">Trọng số: <strong>${it.weight}%</strong> · Hạn: ${esc(it.deadline)} · Đã nộp/làm: <strong>${subCnt}/${students.length}</strong> SV</div>
                        </div>
                        ${btn('Chấm', 'sm', withClass('submissions.html?i=' + encodeURIComponent(it.code), c.code))}
                        ${btn('Sửa', 'sm', withClass('assignment-form.html?mode=edit&i=' + encodeURIComponent(it.code), c.code))}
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
        const students = classStudents(c);
        return (
          courseHead() +
          tabs('members') +
          card(
            `<h2>Danh sách sinh viên tham gia (${students.length})</h2>` +
              table(
                ['MSSV', 'Họ', 'Tên', 'Email', 'Trạng thái', 'Điểm TB lớp', ''],
                students.map((m) => [
                  code(m.code), esc(m.ho), esc(m.ten), `${esc(m.account)}@hcmut.edu.vn`, sbadge(m.status),
                  studentClassAvg(c.code, m.code), btn('Xem điểm', 'sm', withClass('grade-detail.html?s=' + encodeURIComponent(m.code), c.code)),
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
        const mats = classMaterials(c.code);
        const anns = classAnnouncements(c.code);
        return (
          courseHead() +
          tabs('materials') +
          head('Học liệu & thông báo', 'Mỗi học liệu/thông báo có Tiêu đề và Nội dung đa trị (NOI_DUNG_HOC_LIEU / NOI_DUNG_THONG_BAO)', btn('+ Tạo học liệu / thông báo', 'primary', withClass('material-form.html', c.code))) +
          card(
            `<h2>Học liệu (${mats.length})</h2>` +
              table(
                ['Mã học liệu', 'Tiêu đề', 'Nội dung (đa trị)', 'Giảng viên đăng', 'Thao tác'],
                mats.map((m) => [
                  code(m.code), esc(m.title), m.contents.map(esc).join('<br>'), esc(fullName(teacherOf(m.teacherCode))),
                  btn('Sửa', 'sm', withClass(`material-form.html?mode=edit&type=material&id=${encodeURIComponent(m.code)}`, c.code)) +
                    ' ' +
                    `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-material="${esc(m.code)}" data-class="${esc(c.code)}">Xóa</button>`,
                ]),
                { empty: 'Chưa có học liệu nào.' }
              )
          ) +
          card(
            `<h2>Thông báo (${anns.length})</h2>` +
              table(
                ['Mã thông báo', 'Tiêu đề', 'Nội dung (đa trị)', 'Giảng viên đăng', 'Thao tác'],
                anns.map((a) => [
                  code(a.code), esc(a.title), a.contents.map(esc).join('<br>'), esc(fullName(teacherOf(a.teacherCode))),
                  btn('Sửa', 'sm', withClass(`material-form.html?mode=edit&type=announcement&id=${encodeURIComponent(a.code)}`, c.code)) +
                    ' ' +
                    `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-announcement="${esc(a.code)}" data-class="${esc(c.code)}">Xóa</button>`,
                ]),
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
        const edit = qp('mode') === 'edit';
        const kind = qp('type', 'material');
        const id = qp('id', '');
        const existing = edit
          ? kind === 'announcement'
            ? DB.announcements.find((x) => x.code === id && x.classCode === c.code)
            : DB.materials.find((x) => x.code === id && x.classCode === c.code)
          : null;
        const isAnn = kind === 'announcement';
        return (
          head(
            existing ? `Chỉnh sửa ${isAnn ? 'thông báo' : 'học liệu'} ${existing.code}` : 'Tạo học liệu / thông báo',
            'Khớp bảng HOC_LIEU / THONG_BAO (Tiêu đề + Nội dung đa trị)',
            '',
            [['Học liệu & thông báo', withClass('materials.html', c.code)]]
          ) +
          card(
            `<form id="form-material" data-class="${esc(c.code)}" data-edit-id="${existing ? esc(existing.code) : ''}" data-edit-type="${existing ? esc(kind) : ''}"><div class="form-grid">
              ${field('Loại', `<select name="type"${existing ? ' disabled' : ''}><option value="material"${!isAnn ? ' selected' : ''}>Học liệu (HOC_LIEU)</option><option value="announcement"${isAnn ? ' selected' : ''}>Thông báo (THONG_BAO)</option></select>`)}
              ${field('Mã bộ phận (tự sinh)', `<input value="${existing ? esc(existing.code) : ''}" placeholder="VD: HL4 hoặc TB3" disabled>`, 'Khóa bộ phận trong phạm vi lớp học')}
              <div class="full">${field('Tiêu đề (TieuDe)', `<input name="title" required value="${existing ? esc(existing.title) : ''}" placeholder="Nhập tiêu đề học liệu hoặc thông báo">`)}</div>
              <div class="full">${field('Nội dung (đa trị)', multiTextRows('mat-content-list', 'content[]', existing ? existing.contents : [''], 'Nhập nội dung hoặc tên tệp...', true), 'Có thể thêm nhiều mục nội dung (NOI_DUNG_HOC_LIEU / NOI_DUNG_THONG_BAO)')}</div>
              <div class="full">${field('Chọn thêm tệp từ máy (tùy chọn)', '<input type="file" name="file" multiple>')}</div>
            </div>
            <div class="form-actions"><a class="btn" href="${withClass('materials.html', c.code)}">Hủy</a><button class="btn primary" type="submit">${existing ? 'Lưu thay đổi' : 'Đăng'}</button></div>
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
        const items = classItems(c.code);
        const totalW = items.reduce((sum, x) => sum + (Number(x.weight) || 0), 0);
        return (
          courseHead() +
          tabs('assignments') +
          head('Bài tập & Quiz', `Tổng trọng số hiện tại của lớp: <strong>${totalW}%</strong>`, btn('+ Tạo bài tập / quiz', 'primary', withClass('assignment-form.html', c.code))) +
          card(
            table(
              ['Mã', 'Tên bài tập', 'Loại', 'Trọng số (%)', 'Thời gian đăng', 'Hạn nộp', 'Tệp đính kèm / Cấu hình Quiz', 'Thao tác'],
              items.map((i) => [
                code(i.code), esc(i.name), esc(i.kind), `${i.weight}%`, esc(i.posted), esc(i.deadline),
                [
                  i.kind === 'Quiz' ? `${i.duration ? i.duration + ' phút' : 'Không giới hạn'}, ${i.maxAttempts} lần, ${i.scoring.toLowerCase()}` : '',
                  i.attachments && i.attachments.length ? `Tệp: ${i.attachments.join(', ')}` : '',
                ].filter(Boolean).join('<br>') || '—',
                btn('Chấm', 'sm', withClass('submissions.html?i=' + encodeURIComponent(i.code), c.code)) +
                  ' ' +
                  btn('Sửa', 'sm', withClass('assignment-form.html?mode=edit&i=' + encodeURIComponent(i.code), c.code)) +
                  ' ' +
                  `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-item="${esc(i.code)}" data-class="${esc(c.code)}">Xóa</button>`,
              ]),
              { empty: 'Lớp chưa có bài tập hoặc quiz nào.' }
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
        const edit = qp('mode') === 'edit';
        const it = edit ? DB.items.find((x) => x.code === qp('i') && x.classCode === c.code) : null;
        const isQuiz = !!it && it.kind === 'Quiz';
        const dt = (v) => (v ? v.replace(' ', 'T') : '');
        const defaultPosted = nowStr().replace(' ', 'T');
        return (
          head(
            it ? `Chỉnh sửa ${it.code}` : 'Tạo bài tập / quiz',
            'Khớp bảng BAI_TAP (TrongSo %, TEP_BAI_TAP đa trị) và chuyên biệt hóa QUIZ / BAI_NOP_FILE',
            '',
            [['Bài tập & Quiz', withClass('assignments.html', c.code)]]
          ) +
          card(
            `<form id="form-assignment" data-class="${esc(c.code)}" data-edit-code="${it ? esc(it.code) : ''}">
              <div class="form-grid">
                ${field('Loại bài tập', `<select name="kind" data-switch${it ? ' disabled' : ''}><option value="file"${isQuiz ? '' : ' selected'}>Bài nộp file (BAI_NOP_FILE)</option><option value="quiz"${isQuiz ? ' selected' : ''}>Quiz (QUIZ)</option></select>`, it ? 'Không đổi được loại sau khi đã tạo' : '')}
                ${field('Mã bài tập (tự sinh)', `<input value="${it ? esc(it.code) : ''}" placeholder="VD: BT5" disabled>`)}
                <div class="full">${field('Tên bài tập (TenBaiTap)', `<input name="name" required placeholder="VD: Bài tập 3" value="${it ? esc(it.name) : ''}">`)}</div>
                <div class="full">${field('Mô tả / Đề bài (MoTa)', `<textarea name="desc" rows="4" required placeholder="Nhập yêu cầu bài tập hoặc danh sách câu hỏi quiz...">${it ? esc(it.desc) : ''}</textarea>`)}</div>
                ${field('Trọng số % (TrongSo)', `<input type="number" name="weight" min="1" max="100" step="1" required value="${it ? it.weight : 20}">`, 'Tỷ trọng phần trăm tính điểm trung bình lớp')}
                ${field('Thời gian đăng', `<input type="datetime-local" name="posted" required value="${it ? dt(it.posted) : defaultPosted}">`)}
                ${field('Hạn nộp (HanNop)', `<input type="datetime-local" name="deadline" required value="${it ? dt(it.deadline) : ''}">`, 'Phải sau thời gian đăng')}
                <div class="full">${field('Tệp đính kèm (TEP_BAI_TAP)', multiTextRows('att-list', 'attachment[]', it ? it.attachments : [], 'VD: de-bai.pdf', false), 'Thuộc tính đa trị: có thể đính kèm nhiều tệp hướng dẫn/biểu mẫu')}</div>
                <div class="full">${field('Chọn thêm tệp từ máy (tùy chọn)', '<input type="file" name="file" multiple>')}</div>
              </div>
              <div data-for="file" class="${isQuiz ? 'hidden' : ''}"><p class="muted">Sinh viên nộp nhiều nội dung/tệp bài nộp (NOI_DUNG_BAI_NOP). Trạng thái nộp: Chưa nộp, Đã nộp hoặc Nộp trễ.</p></div>
              <div data-for="quiz" class="${isQuiz ? '' : 'hidden'}">
                <div class="form-grid">
                  ${field('Thời lượng (phút)', `<input type="number" name="duration" min="1" max="180" placeholder="Để trống = không giới hạn" value="${isQuiz && it.duration ? it.duration : ''}">`, 'ThoiLuong của bảng QUIZ')}
                  ${field('Số lần làm tối đa', `<input type="number" name="maxAttempts" min="1" value="${isQuiz ? it.maxAttempts : 1}">`, 'SoLanLamToiDa của bảng QUIZ')}
                  ${field('Cách tính điểm', `<select name="scoring"><option value="Lần cao nhất"${isQuiz && it.scoring === 'Lần cao nhất' ? ' selected' : ''}>Lần cao nhất</option><option value="Trung bình"${isQuiz && it.scoring === 'Trung bình' ? ' selected' : ''}>Trung bình</option></select>`, 'CachTinhDiem của bảng QUIZ')}
                </div>
              </div>
              <div class="form-actions"><a class="btn" href="${withClass('assignments.html', c.code)}">Hủy</a><button class="btn primary" type="submit">${it ? 'Lưu thay đổi' : 'Tạo bài'}</button></div>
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
        const items = classItems(c.code);
        if (!items.length) return courseHead() + tabs('submissions') + card('<p class="empty-state">Lớp chưa có bài tập hoặc quiz nào để chấm điểm.</p>');
        const defaultItem = items.find((x) => x.kind === 'Bài nộp file') || items[0];
        const selected = items.find((x) => x.code === qp('i')) || defaultItem;
        const students = classStudents(c);

        return (
          courseHead() +
          tabs('submissions') +
          head('Chấm điểm', meta([['Bài tập', esc(selected.name)], ['Mã', code(selected.code)], ['Loại', esc(selected.kind)], ['Trọng số', `${selected.weight}%`], ['Hạn nộp', esc(selected.deadline)]])) +
          `<div class="filter-bar"><label class="muted mb-0">Chọn bài cần chấm:</label><select data-nav-select="${withClass('submissions.html', c.code)}" data-nav-param="i">${items
            .map((it) => `<option value="${esc(it.code)}"${it.code === selected.code ? ' selected' : ''}>${esc(it.code)} — ${esc(it.name)} (${esc(it.kind)}, ${it.weight}%)</option>`)
            .join('')}</select></div>` +
          card(
            `<form id="form-grades" data-class="${esc(c.code)}" data-item="${esc(selected.code)}">${table(
              selected.kind === 'Quiz'
                ? ['MSSV', 'Họ và tên', 'Trạng thái', 'Số lượt (LAM_QUIZ)', 'Lần làm gần nhất', 'Điểm tổng hợp (0–10)', '']
                : ['MSSV', 'Họ và tên', 'Trạng thái nộp', 'Thời gian nộp', 'Nội dung bài nộp (đa trị)', 'Điểm (0–10)', ''],
              students.map((st) => {
                const rec = getItemSummary(selected, st.code);
                if (selected.kind === 'Quiz') {
                  const lastAtt = rec.attempts[rec.attempts.length - 1];
                  return [
                    code(st.code), esc(fullName(st)), sbadge(rec.status),
                    `${rec.attempts.length} / ${selected.maxAttempts}`,
                    lastAtt ? `${esc(lastAtt.thoiGianBatDau)} — ${esc(lastAtt.noiDungBaiLam.slice(0, 38))}${lastAtt.noiDungBaiLam.length > 38 ? '…' : ''}` : '—',
                    `<input type="number" name="grade_${esc(st.code)}" min="0" max="10" step="0.01" value="${rec.score ?? ''}" style="width:104px">`,
                    btn('Chi tiết', 'sm', withClass('grade-detail.html?s=' + encodeURIComponent(st.code), c.code)),
                  ];
                }
                return [
                  code(st.code), esc(fullName(st)), sbadge(rec.status), esc(rec.time ?? '—'),
                  rec.contents.length ? rec.contents.map(esc).join('<br>') : '—',
                  `<input type="number" name="grade_${esc(st.code)}" min="0" max="10" step="0.01" value="${rec.score ?? ''}" style="width:104px">`,
                  btn('Chi tiết', 'sm', withClass('grade-detail.html?s=' + encodeURIComponent(st.code), c.code)),
                ];
              }),
              { empty: 'Lớp chưa có sinh viên.' }
            )}
            <p class="muted mt-2">Điểm theo thang 10, làm tròn 2 chữ số thập phân. Lưu điểm tự động tính lại Điểm trung bình theo trọng số (%).</p>
            <div class="form-actions"><button class="btn primary" type="submit">Lưu điểm</button></div></form>`
          )
        );
      },
    },

    'lecturer/gradebook': {
      nav: 'courses',
      courseScoped: true,
      render: () => {
        const c = cur();
        const items = classItems(c.code);
        const students = classStudents(c);
        return (
          courseHead() +
          tabs('gradebook') +
          card(
            `<h2>Bảng điểm lớp ${code(classLabel(c))}</h2>` +
              table(
                ['MSSV', 'Họ và tên', ...items.map((i) => `${esc(i.name)} (${i.weight}%)`), 'Điểm TB (trọng số)', ''],
                students.map((m) => [
                  code(m.code), esc(fullName(m)), ...items.map((it) => fmt(getItemSummary(it, m.code).score)),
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
        if (!m) return courseHead() + tabs('gradebook') + card('<p class="empty-state">Không tìm thấy sinh viên trong lớp này.</p>');
        const items = classItems(c.code);
        const avg = studentClassAvg(c.code, m.code);
        const totalW = items.reduce((s, x) => s + (Number(x.weight) || 0), 0);
        const rows = items.map((i) => {
          const rec = getItemSummary(i, m.code);
          return [code(i.code), esc(i.name), esc(i.kind), `${i.weight}%`, sbadge(rec.status), esc(rec.time ?? '—'), fmt(rec.score)];
        });
        if (items.length) {
          rows.push({ attrs: ' class="row-total"', cells: ['', `Σ Điểm trung bình lớp (${classLabel(c)})`, '', `${totalW}%`, '', '', avg] });
        }
        return (
          head(
            `Chi tiết điểm của ${esc(fullName(m))}`,
            `<span class="d-inline-flex align-items-center gap-2 mt-1">${brandImg('profile-avatar-img xs', fullName(m))}<span>MSSV ${code(m.code)} · ${esc(m.account)}@hcmut.edu.vn</span></span>`,
            '',
            [['Bảng điểm', withClass('gradebook.html', c.code)]]
          ) +
          card(table(['Mã', 'Tên bài tập', 'Loại', 'Trọng số', 'Trạng thái', 'Thời gian', 'Điểm'], rows, { empty: 'Chưa có bài tập nào.' }))
        );
      },
    },

    'lecturer/forum': { nav: 'courses', courseScoped: true, render: forumPage },
    'lecturer/forum-post': { nav: 'courses', courseScoped: true, render: forumPostPage },
    'lecturer/forum-post-edit': { nav: 'courses', courseScoped: true, render: forumPostEditPage },
  };

  /* ---------- 7. Mount, Route Guard & Layout BK-LMS ---------- */
  /* TV6: load only authorized page data, then reuse the existing templates. */
  const apiRequest = (path, options) => {
    if (!window.LMS_API) return Promise.reject(new Error('Thiếu API client. Hãy mở trang qua server ứng dụng.'));
    return window.LMS_API.request(path, options);
  };
  function renderLiveLogin() {
    return `<div class="login-shell"><div class="login-box">
      <div class="login-logo-wrap">${brandImg('login-logo-img', 'BK-LMS')}</div>
      <h1 class="mb-3">Đăng nhập BK-LMS</h1>
      ${liveSession ? `<p>Đang đăng nhập: <strong>${esc(liveSession.name)}</strong>. <a href="${CTX.root}${ROLES[liveSession.role].home}">Vào trang chủ</a></p><button type="button" class="btn btn-secondary mb-3" data-logout>Đăng xuất</button>` : ''}
      <div id="login-error" class="alert alert-danger hidden" role="alert"></div>
      <form data-login data-next="${esc(qp('next'))}">
        <label for="login-user" class="form-label">Tên tài khoản / Email / Mã số</label>
        <input id="login-user" name="user" autocomplete="username" required>
        <label for="login-pass" class="form-label mt-3">Mật khẩu</label>
        <input id="login-pass" type="password" name="pass" autocomplete="current-password" required>
        <button class="btn primary mt-3" type="submit">Đăng nhập</button>
      </form>
    </div><p class="alert alert-info mt-3">Bản thử TV6 · dữ liệu MySQL thử nghiệm, chưa phải CSDL chính thức của nhóm. Tài khoản thử được ghi trong hướng dẫn chạy local.</p></div>`;
  }
  function renderLiveProfile() {
    const u = liveSession.user;
    const phoneRows = (u.phones.length ? u.phones : ['']).map((p, i) =>
      `<div class="phone-row"><input name="phone[]" value="${esc(p)}" pattern="(\\+84|0)[0-9]{9}" placeholder="+84901234567">${i ? '<button type="button" class="btn btn-link" data-remove-phone>Xóa</button>' : ''}</div>`).join('');
    return head('Hồ sơ cá nhân', meta([['Tài khoản', code(u.account)], ['MSSV', code(u.code)], ['Email', esc(u.email)]])) +
      card(`<form id="form-profile"><div class="form-grid">
        ${field('Họ và tên đệm', `<input name="ho" required value="${esc(u.ho)}">`)}
        ${field('Tên', `<input name="ten" required value="${esc(u.ten)}">`)}
        ${field('Số điện thoại', `<div id="phone-list">${phoneRows}</div><button type="button" class="btn btn-secondary btn-sm mt-1" data-add-phone="#phone-list">+ Thêm số điện thoại</button>`)}
        ${field('Mật khẩu mới', '<input type="password" name="password" autocomplete="new-password" pattern="[!-~]{8,200}" placeholder="Để trống nếu không đổi">')}
        </div><div class="form-actions"><button type="submit" class="btn primary">Lưu thay đổi</button></div></form>`) +
      card('<h2>Kết quả học tập</h2><p>GPA và bảng điểm sẽ được nối khi module TV4 được bàn giao.</p>');
  }
  function renderLiveClasses() {
    return head(CTX.role === 'lecturer' ? 'Các lớp đang dạy' : 'Các lớp của tôi') +
      card(table(['Môn học', 'Học kỳ', 'Lớp', 'Trạng thái'], liveData.classes.map(c =>
        [`${code(c.subject)} ${esc(c.subjectName || '')}`, esc(c.term), code(c.name), sbadge(c.status)]), { empty: 'Chưa được phân vào lớp nào.' })) +
      '<p class="muted">Danh sách đọc từ MySQL thử nghiệm. Quản lý lớp và nội dung học tập sẽ được nối bởi các module còn lại.</p>';
  }
  PAGES['student/profile'].render = renderLiveProfile;
  PAGES['student/courses'].render = renderLiveClasses;
  PAGES['lecturer/courses'].render = renderLiveClasses;
  PAGES['admin/dashboard'].render = () => head('Quản trị TV6') + card(
    '<h2>Quản lý hệ thống</h2>' + list(['<a href="users.html">Người dùng</a>', '<a href="subjects.html">Môn học</a>']) +
    '<p class="muted">Thống kê và quản lý lớp học thuộc TV5, chưa được nối trong bản thử TV6.</p>');

  let apiPageReady = false;
  async function mount() {
    const version = ++mountVersion;
    apiPageReady = false;
    CTX.role = document.body.dataset.role || '';
    CTX.root = document.body.dataset.root || '';
    document.body.innerHTML = '<main class="p-4" role="status">Đang kết nối hệ thống…</main>';
    try {
      const session = await apiRequest('/auth/session');
      if (version !== mountVersion) return;
      liveSchemaKind = session.schemaKind || 'demo';
      const u = session.user;
      liveSession = u ? { ...u, role: u.roleKey, user: u } : null;
      CTX.session = liveSession;
      const key = document.body.dataset.page || 'index';
      const pageKey = CTX.role ? `${CTX.role}/${key}` : key;
      const allowed = new Set(['index', 'login', 'sitemap', 'admin/dashboard', 'admin/users', 'admin/user-create', 'admin/user-edit', 'admin/subjects', 'admin/subject-create', 'student/profile', 'student/courses', 'lecturer/courses']);
      if (CTX.role && liveSession && CTX.role === liveSession.role) {
        if (['admin/users', 'admin/user-create', 'admin/user-edit', 'admin/subjects', 'admin/subject-create'].includes(pageKey)) {
          DB.users = await apiRequest('/users');
          DB.quanLyQtv = DB.users.filter(x => x.roleKey === 'admin' && x.managerAdminCode).map(x => [x.managerAdminCode, x.code]);
        }
        if (['admin/subjects', 'admin/subject-create'].includes(pageKey)) {
          [DB.subjects, liveData.departments] = await Promise.all([apiRequest('/subjects'), apiRequest('/departments')]);
        }
        if (pageKey === 'student/profile') {
          const me = await apiRequest('/me');
          liveSession = { ...me, role: me.roleKey, user: me };
        }
        if (['student/courses', 'lecturer/courses'].includes(pageKey)) liveData.classes = await apiRequest('/my-classes');
        if (version !== mountVersion) return;
        if (!allowed.has(pageKey)) {
          CTX.session = liveSession;
          renderShell(wrapRegion(head('Chức năng chưa tích hợp') + card('<p>Trang này thuộc module khác của nhóm. Bản thử hiện chỉ nối phần TV6 với MySQL.</p>')), '');
          finishApiShell();
          return;
        }
      }
      if (version !== mountVersion) return;
      mountLegacy();
      apiPageReady = true;
      finishApiShell();
      const subjectForm = $('#form-subject');
      if (subjectForm && liveSchemaKind !== 'co2014') {
        const current = DB.subjects.find(s => s.code === subjectForm.dataset.edit);
        const options = liveData.departments.map(d => `<option value="${esc(d.code)}"${(current?.departmentCode || current?.khoa) === d.code ? ' selected' : ''}>${esc(d.code)} — ${esc(d.name)}</option>`).join('');
        $('.form-grid', subjectForm).insertAdjacentHTML('beforeend', field('Khoa', `<select name="departmentCode" required>${options}</select>`));
        // The field was added after the template decoration pass.
        $('[name="departmentCode"]', subjectForm).className = 'form-select';
      }
    } catch (error) {
      if (version !== mountVersion) return;
      document.body.innerHTML = `<main class="p-4"><h1>Chưa tải được dữ liệu</h1><p role="alert">${esc(error.message)}</p><button type="button" class="btn btn-primary" data-api-retry>Thử lại</button> <a href="${CTX.root}login.html">Trang đăng nhập</a></main>`;
    }
  }
  function finishApiShell() {
    $$('[data-reset-demo], [data-demo-fill], [data-demo-login], [data-toggle-demo-all]').forEach(el => el.remove());
  }
  async function runApiAction(el, action) {
    const buttons = el.matches('form') ? $$('button[type="submit"]', el) : [el];
    if (el.dataset.busy) return;
    el.dataset.busy = '1';
    const states = buttons.map(button => button.disabled);
    buttons.forEach(button => { button.disabled = true; });
    try { await action(); }
    catch (error) {
      if (error.status === 401 && !el.hasAttribute('data-login')) {
        liveSession = null;
        location.href = CTX.root + 'login.html';
        return;
      }
      const box = $('#login-error');
      if (box) { box.textContent = error.message; box.classList.remove('hidden'); }
      else toast(error.message);
    } finally {
      delete el.dataset.busy;
      buttons.forEach((button, i) => { button.disabled = states[i]; });
    }
  }
  document.addEventListener('submit', e => {
    e.preventDefault();
    e.stopImmediatePropagation();
    const f = e.target;
    if (!apiPageReady) return;
    const val = name => f.elements.namedItem(name)?.value.trim() || '';
    const phones = () => $$('input[name="phone[]"]', f).map(x => x.value.trim()).filter(Boolean);
    const selected = name => Array.from(f.elements.namedItem(name)?.selectedOptions || []).map(x => x.value);
    runApiAction(f, async () => {
      if (f.hasAttribute('data-login')) {
        const result = await apiRequest('/auth/login', { method: 'POST', body: { identifier: val('user'), password: f.elements.password?.value || f.elements.pass.value } });
        const role = result.user.roleKey;
        const next = f.dataset.next || '';
        // Only the known role's relative HTML paths may be redirect targets.
        const target = new URL(next || ROLES[role].home, location.origin + '/');
        const safe = target.origin === location.origin && target.pathname.startsWith('/' + role + '/') && target.pathname.endsWith('.html') && !next.includes('\\');
        location.href = CTX.root + (safe ? target.pathname.slice(1) + target.search : ROLES[role].home);
        return;
      }
      if (f.id === 'form-user-create') {
        const roleKey = val('role');
        await apiRequest('/users', { method: 'POST', body: { account: val('account'), email: val('email'), ho: val('ho'), ten: val('ten'), password: f.elements.password.value, status: val('status'), roleKey,
          code: val(roleKey === 'admin' ? 'adminCode' : roleKey === 'lecturer' ? 'teacherCode' : 'mssv'), phones: phones(), managerAdminCode: val('managerAdminCode') } });
        setFlash('Đã tạo tài khoản trong MySQL.'); location.href = 'users.html'; return;
      }
      if (f.id === 'form-user-edit') {
        const body = { ho: val('ho'), ten: val('ten'), status: val('status'), phones: phones(), password: f.elements.password.value };
        if (f.elements.managerAdminCode) body.managerAdminCode = val('managerAdminCode');
        await apiRequest('/users/' + encodeURIComponent(f.dataset.account), { method: 'PATCH', body });
        setFlash('Đã cập nhật người dùng.'); location.href = 'users.html'; return;
      }
      if (f.id === 'form-subject') {
        const edit = f.dataset.edit;
        await apiRequest('/subjects' + (edit ? '/' + encodeURIComponent(edit) : ''), { method: edit ? 'PATCH' : 'POST', body: { code: val('code'), name: val('name'), departmentCode: val('departmentCode'), admins: selected('admins') } });
        setFlash('Đã lưu môn học trong MySQL.'); location.href = 'subjects.html'; return;
      }
      if (f.id === 'form-profile') {
        await apiRequest('/me', { method: 'PATCH', body: { ho: val('ho'), ten: val('ten'), password: f.elements.password.value, phones: phones() } });
        setFlash('Đã cập nhật hồ sơ cá nhân.'); await mount(); return;
      }
      throw new Error('Chức năng này chưa được nối API trong phần TV6.');
    });
  }, true);
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-api-retry], [data-logout], [data-delete-user], [data-toggle-user], [data-delete-subject], [data-reset-demo], [data-demo-login], [data-demo-fill]');
    if (!el) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (el.disabled) return;
    if (el.hasAttribute('data-api-retry')) { mount(); return; }
    runApiAction(el, async () => {
      if (el.hasAttribute('data-logout')) {
        await apiRequest('/auth/logout', { method: 'POST' });
        liveSession = null; location.href = CTX.root + 'login.html'; return;
      }
      if (el.dataset.deleteUser) {
        if (!confirm('Xóa người dùng ' + el.dataset.deleteUser + '?')) return;
        await apiRequest('/users/' + encodeURIComponent(el.dataset.deleteUser), { method: 'DELETE' });
      } else if (el.dataset.toggleUser) {
        const u = DB.users.find(x => x.account === el.dataset.toggleUser);
        await apiRequest('/users/' + encodeURIComponent(u.account) + '/status', { method: 'PATCH', body: { status: u.status === 'Active' ? 'Inactive' : 'Active' } });
      } else if (el.dataset.deleteSubject) {
        if (!confirm('Xóa môn học ' + el.dataset.deleteSubject + '?')) return;
        await apiRequest('/subjects/' + encodeURIComponent(el.dataset.deleteSubject), { method: 'DELETE' });
      } else throw new Error('Thao tác mock không được phép trong chế độ MySQL.');
      setFlash('Đã cập nhật dữ liệu MySQL.'); await mount();
    });
  }, true);

  function applySwitch(select) {
    const scope = select.form || document;
    $$('[data-for]', scope).forEach((el) => el.classList.toggle('hidden', el.dataset.for !== select.value));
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
    t._h = setTimeout(() => t.classList.remove('show'), 2800);
  }

  const decorate = (html) =>
    html
      .replace(/<(input|select|textarea)(?![^>]*\bclass=)([^>]*)>/g, (m, t, rest) => {
        if (/type="(checkbox|radio)"/.test(rest)) return `<${t} class="form-check-input"${rest}>`;
        if (/type="hidden"/.test(rest)) return m;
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
            <div class="dropdown-divider"></div>
            <button class="dropdown-item text-danger" type="button" data-logout>Thoát (Đăng xuất)</button>
          </div></div></div></div>`
      : `<span class="navbar-text">Chưa đăng nhập</span>`;

    document.body.className = 'limitedwidth uses-drawers theme pagelayout-standard path-lms';
    document.body.innerHTML = decorate(`<div id="page-wrapper" class="d-print-block">
      <nav class="navbar fixed-top bg-body navbar-expand"><div class="container-fluid navbar-content">
        <a href="${brandHref}" class="navbar-brand d-flex align-items-center m-0 me-3 p-0 aabtn">${brandImg('bk-logo-img', 'BK-LMS')}<span>BK-LMS</span></a>
        <div class="primary-navigation"><div class="primarynav-navbar navigation"><nav class="moremenu observed navigation"><ul class="nav more-nav navbar-nav">${items}</ul></nav></div></div>
        <div id="usernavigation" class="navbar-nav ms-auto h-100 align-items-center">${userMenu}</div>
      </div></nav>
      ${withDrawer ? renderCourseDrawer() : ''}
      <div id="page" class="drawers">
        <div id="topofscroll" class="main-inner"><div class="alert alert-info" role="note">TV6 · DỮ LIỆU MYSQL THỬ NGHIỆM · Chưa đối chiếu schema chính thức.</div>${innerHtml}</div>
        <footer id="page-footer" class="bk-footer">
          <div class="footer-inner">
            <span>BK-LMS · Hệ thống quản lý học tập, Trường Đại học Bách khoa — ĐHQG-HCM</span>
            <div class="footer-links">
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

  function mountLegacy() {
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
      prev.value = name.value.trim() ? classKey(sub.value, term.value.trim(), name.value.trim()) : '';
    }
  }

  function syncUserCreatePreview() {
    const f = $('#form-user-create');
    if (!f) return;
    const email = f.querySelector('[name="email"]');
    const prev = f.querySelector('[name="accountPreview"]');
    if (email && prev) {
      const v = email.value.trim();
      prev.value = v.includes('@') ? v.split('@')[0] : v;
    }
  }

  function applyFilter(targetSelector) {
    const container = $(targetSelector);
    if (!container) return;
    const qEl = $(`[data-filter-q="${targetSelector}"]`);
    const q = qEl ? qEl.value.trim().toLowerCase() : '';
    const selects = $$(`[data-filter-target="${targetSelector}"]`);
    const nodes = container.tagName === 'TABLE' ? $$('tbody tr', container) : $$(`:scope > [data-search]`, container);
    nodes.forEach((node) => {
      if (container.tagName === 'TABLE' && !node.dataset.search && node.children.length === 1) return;
      let ok = true;
      if (q && !(node.dataset.search || node.textContent.toLowerCase()).includes(q)) ok = false;
      selects.forEach((sel) => {
        const val = sel.value;
        if (val && node.dataset[sel.dataset.filterAttr] !== val) ok = false;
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
      if (!window.confirm('Khôi phục toàn bộ dữ liệu mẫu EERD v3 về trạng thái ban đầu?')) return;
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
      const cc = remSub.dataset.class;
      if (!window.confirm('Loại bỏ bài nộp hiện tại của bạn?')) return;
      DB.submissions = DB.submissions.filter((s) => !(s.classCode === cc && s.itemCode === itemCode && s.mssv === CTX.session.code));
      saveDB();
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
          '<input class="form-control" name="phone[]" pattern="0[0-9]{9}" placeholder="VD: 0900000099"><button class="btn btn-link btn-sm text-danger" type="button" data-remove-phone>Xóa</button>';
        listEl.appendChild(div);
        $('input', div).focus();
      }
      return;
    }

    const addRow = e.target.closest('[data-add-row]');
    if (addRow) {
      const listEl = $(addRow.dataset.addRow);
      if (listEl) {
        const div = document.createElement('div');
        div.className = 'phone-row';
        div.innerHTML = `<input class="form-control" name="${esc(addRow.dataset.rowName)}" placeholder="${esc(addRow.dataset.rowPh || '')}" style="max-width:460px"><button class="btn btn-link btn-sm text-danger" type="button" data-remove-row>Xóa</button>`;
        listEl.appendChild(div);
        $('input', div).focus();
      }
      return;
    }

    const remRow = e.target.closest('[data-remove-phone],[data-remove-row]');
    if (remRow) {
      const row = remRow.closest('.phone-row');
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
      const newCode = classKey(sub.value, term.value.trim(), name.value.trim());
      if (DB.classes.some((c) => c.code === newCode)) {
        toast(`Lớp (${sub.value}, HK${term.value.trim()}, ${name.value.trim()}) đã tồn tại!`);
        return;
      }
      $('#step-1', f).classList.add('hidden');
      $('#step-2', f).classList.remove('hidden');
      return;
    }

    const delSub = e.target.closest('[data-delete-subject]');
    if (delSub) {
      const sc = delSub.dataset.deleteSubject;
      if (DB.classes.some((c) => c.subject === sc)) { toast(`Không thể xóa môn ${sc} vì đang có lớp học trực thuộc.`); return; }
      if (!window.confirm(`Xóa môn học ${sc}?`)) return;
      DB.subjects = DB.subjects.filter((s) => s.code !== sc);
      logActivity('Xóa môn học', sc);
      saveDB();
      toast(`Đã xóa môn học ${sc}.`);
      mount();
      return;
    }

    const delCourse = e.target.closest('[data-delete-course]');
    if (delCourse) {
      const cc = delCourse.dataset.deleteCourse;
      if (!window.confirm(`Xóa lớp học ${cc} cùng toàn bộ học liệu, thông báo, bài tập, bài nộp và diễn đàn của lớp?`)) return;
      DB.classes = DB.classes.filter((c) => c.code !== cc);
      DB.materials = DB.materials.filter((m) => m.classCode !== cc);
      DB.announcements = DB.announcements.filter((a) => a.classCode !== cc);
      DB.items = DB.items.filter((i) => i.classCode !== cc);
      DB.quizAttempts = DB.quizAttempts.filter((a) => a.classCode !== cc);
      DB.submissions = DB.submissions.filter((s) => s.classCode !== cc);
      DB.forums = DB.forums.filter((f) => f.classCode !== cc);
      DB.posts = DB.posts.filter((p) => p.classCode !== cc);
      logActivity('Xóa lớp học', cc);
      saveDB();
      toast(`Đã xóa lớp học ${cc}.`);
      mount();
      return;
    }

    const toggleUser = e.target.closest('[data-toggle-user]');
    if (toggleUser) {
      const acc = toggleUser.dataset.toggleUser;
      const u = DB.users.find((x) => x.account === acc);
      if (!u) return;
      u.status = u.status === 'Active' ? 'Inactive' : 'Active';
      logActivity(u.status === 'Inactive' ? 'Khóa tài khoản (Inactive)' : 'Mở khóa tài khoản (Active)', acc);
      saveDB();
      toast(`Đã chuyển trạng thái "${acc}" sang ${u.status}.`);
      mount();
      return;
    }

    const delUser = e.target.closest('[data-delete-user]');
    if (delUser) {
      const acc = delUser.dataset.deleteUser;
      const u = DB.users.find((x) => x.account === acc);
      if (!u) return;
      if (u.role === 'Giảng viên' && DB.classes.some((c) => c.teacherCode === u.code)) {
        toast(`Không thể xóa giảng viên ${fullName(u)} vì đang phụ trách lớp học.`);
        return;
      }
      if (u.role === 'Quản trị viên' && adminsList().length <= 1) {
        toast('Phải giữ lại ít nhất một quản trị viên trong hệ thống.');
        return;
      }
      if (!window.confirm(`Xóa tài khoản ${acc} (${fullName(u)})?`)) return;
      DB.users = DB.users.filter((x) => x.account !== acc);
      if (u.role === 'Sinh viên') {
        DB.classes.forEach((c) => { c.studentCodes = c.studentCodes.filter((s) => s !== u.code); });
        DB.quizAttempts = DB.quizAttempts.filter((a) => a.mssv !== u.code);
        DB.submissions = DB.submissions.filter((s) => s.mssv !== u.code);
      }
      logActivity('Xóa người dùng', acc);
      saveDB();
      toast(`Đã xóa người dùng ${acc}.`);
      mount();
      return;
    }

    const delMat = e.target.closest('[data-delete-material]');
    if (delMat) {
      const mc = delMat.dataset.deleteMaterial;
      const cc = delMat.dataset.class;
      if (!window.confirm(`Xóa học liệu ${mc}?`)) return;
      DB.materials = DB.materials.filter((m) => !(m.classCode === cc && m.code === mc));
      saveDB();
      toast(`Đã xóa học liệu ${mc}.`);
      mount();
      return;
    }

    const delAnn = e.target.closest('[data-delete-announcement]');
    if (delAnn) {
      const ac = delAnn.dataset.deleteAnnouncement;
      const cc = delAnn.dataset.class;
      if (!window.confirm(`Xóa thông báo ${ac}?`)) return;
      DB.announcements = DB.announcements.filter((a) => !(a.classCode === cc && a.code === ac));
      saveDB();
      toast(`Đã xóa thông báo ${ac}.`);
      mount();
      return;
    }

    const delItem = e.target.closest('[data-delete-item]');
    if (delItem) {
      const ic = delItem.dataset.deleteItem;
      const cc = delItem.dataset.class;
      if (!window.confirm(`Xóa bài tập/quiz ${ic} cùng toàn bộ lượt làm bài và bài nộp liên quan?`)) return;
      DB.items = DB.items.filter((i) => !(i.classCode === cc && i.code === ic));
      DB.quizAttempts = DB.quizAttempts.filter((a) => !(a.classCode === cc && a.itemCode === ic));
      DB.submissions = DB.submissions.filter((s) => !(s.classCode === cc && s.itemCode === ic));
      saveDB();
      toast(`Đã xóa ${ic}.`);
      mount();
      return;
    }

    const delPost = e.target.closest('[data-delete-post]');
    if (delPost) {
      const pc = delPost.dataset.deletePost;
      const fc = delPost.dataset.forum;
      const cc = CTX.classCode;
      if (!window.confirm(`Xóa bài viết ${pc}?`)) return;
      DB.posts = DB.posts.filter((p) => !(p.classCode === cc && p.forum === fc && (p.code === pc || p.parent === pc)));
      saveDB();
      if (delPost.dataset.after) {
        setFlash(`Đã xóa bài viết ${pc}.`);
        location.href = delPost.dataset.after;
      } else {
        toast(`Đã xóa bài viết ${pc}.`);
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
    if (e.target.closest('#form-user-create')) syncUserCreatePreview();
    if (e.target.matches('[data-filter-q]')) applyFilter(e.target.dataset.filterQ);
  });

  document.addEventListener('change', (e) => {
    if (e.target.closest('#form-course-create')) syncCourseCreatePreview();
    if (e.target.matches('select[data-switch]')) applySwitch(e.target);
    if (e.target.matches('[data-filter-target]')) applyFilter(e.target.dataset.filterTarget);
    if (e.target.matches('[data-view-mode]')) { ssSet(VIEW_KEY, e.target.value); mount(); return; }
    if (e.target.matches('[data-sort-mode]')) { ssSet(SORT_KEY, e.target.value); mount(); return; }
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

    if (f.id === 'form-subject') {
      const editCode = f.dataset.edit;
      const sCode = f.querySelector('[name="code"]').value.trim().toUpperCase();
      const sName = f.querySelector('[name="name"]').value.trim();
      const admins = Array.from(f.querySelector('[name="admins"]').selectedOptions).map((o) => o.value);
      if (!admins.length) { toast('Cần chọn ít nhất một quản trị viên quản lý.'); return; }
      if (editCode) {
        const sub = DB.subjects.find((x) => x.code === editCode);
        if (sub) { sub.name = sName; sub.admins = admins; }
        logActivity('Cập nhật môn học', editCode);
        saveDB();
        setFlash(`Đã cập nhật môn học ${editCode}.`);
      } else {
        if (DB.subjects.some((x) => x.code === sCode)) { toast(`Mã môn ${sCode} đã tồn tại.`); return; }
        DB.subjects.push({ code: sCode, name: sName, admins });
        logActivity('Tạo môn học', sCode);
        saveDB();
        setFlash(`Đã tạo môn học ${sCode}.`);
      }
      location.href = 'subjects.html';
      return;
    }

    if (f.id === 'form-course-create') {
      const subject = f.querySelector('[name="subject"]').value;
      const term = f.querySelector('[name="term"]').value.trim();
      const name = f.querySelector('[name="name"]').value.trim();
      const status = f.querySelector('[name="status"]').value;
      const clsCode = classKey(subject, term, name);
      const teacherCode = f.querySelector('[name="teacherCode"]').value;
      const studentCodes = Array.from(f.querySelector('[name="studentCodes"]').selectedOptions).map((o) => o.value);
      if (DB.classes.some((c) => c.code === clsCode)) { toast(`Lớp ${clsCode} đã tồn tại.`); return; }
      DB.classes.push({ code: clsCode, subject, term, name, teacherCode, status, studentCodes });
      DB.forums.push({ code: 'FR1', classCode: clsCode, name: 'Diễn đàn thảo luận chung', teacherCode });
      logActivity('Tạo lớp học', clsCode);
      saveDB();
      setFlash(`Đã tạo lớp học ${clsCode}.`);
      location.href = 'courses.html';
      return;
    }

    if (f.id === 'form-course-edit') {
      const cls = classOf(f.dataset.code);
      if (!cls) return;
      cls.status = f.querySelector('[name="status"]').value;
      cls.teacherCode = f.querySelector('[name="teacherCode"]').value;
      cls.studentCodes = Array.from(f.querySelector('[name="studentCodes"]').selectedOptions).map((o) => o.value);
      logActivity('Cập nhật lớp học', cls.code);
      saveDB();
      setFlash(`Đã cập nhật lớp học ${cls.code}.`);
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
      const account = email.split('@')[0];
      const password = f.querySelector('[name="password"]').value;
      const codeInput = roleVal === 'admin' ? f.querySelector('[name="adminCode"]') : roleVal === 'lecturer' ? f.querySelector('[name="teacherCode"]') : f.querySelector('[name="mssv"]');
      const uCode = codeInput ? codeInput.value.trim() : '';
      const phones = $$('input[name="phone[]"]', f).map((i) => i.value.trim()).filter(Boolean);
      if (!uCode) { toast('Vui lòng nhập mã định danh cho vai trò đã chọn.'); return; }
      if (DB.users.some((u) => u.account.toLowerCase() === account)) { toast(`Tên tài khoản "${account}" đã tồn tại.`); return; }
      if (DB.users.some((u) => u.role === role && u.code === uCode)) { toast(`Mã ${uCode} đã tồn tại trong phân lớp ${role}.`); return; }
      DB.users.push({ account, ho, ten, role, code: uCode, phones, status, password, managedBy: [CTX.session.code] });
      logActivity('Tạo người dùng', `${account} (${role})`);
      saveDB();
      setFlash(`Đã tạo tài khoản ${account} (${role}).`);
      location.href = 'users.html';
      return;
    }

    if (f.id === 'form-user-edit') {
      const u = DB.users.find((x) => x.account === f.dataset.account);
      if (!u) return;
      u.ho = f.querySelector('[name="ho"]').value.trim();
      u.ten = f.querySelector('[name="ten"]').value.trim();
      if (u.account !== CTX.session.account) u.status = f.querySelector('[name="status"]').value;
      u.phones = $$('input[name="phone[]"]', f).map((i) => i.value.trim()).filter(Boolean);
      const pw = f.querySelector('[name="password"]').value;
      if (pw) u.password = pw;
      logActivity('Cập nhật người dùng', u.account);
      saveDB();
      setFlash(`Đã lưu thông tin người dùng ${u.account}.`);
      location.href = 'users.html';
      return;
    }

    if (f.id === 'form-material') {
      const cc = f.dataset.class;
      const editId = f.dataset.editId;
      const type = editId ? f.dataset.editType : f.querySelector('[name="type"]').value;
      const title = f.querySelector('[name="title"]').value.trim();
      const contents = $$('input[name="content[]"]', f).map((i) => i.value.trim()).filter(Boolean);
      const fileInput = f.querySelector('[name="file"]');
      if (fileInput && fileInput.files && fileInput.files.length) {
        Array.from(fileInput.files).forEach((fl) => {
          const entry = `File ${fl.name}`;
          if (!contents.includes(entry)) contents.push(entry);
        });
      }
      if (!contents.length) { toast('Cần ít nhất một nội dung.'); return; }
      if (type === 'announcement') {
        if (editId) {
          const a = DB.announcements.find((x) => x.classCode === cc && x.code === editId);
          if (a) { a.title = title; a.contents = contents; }
          setFlash(`Đã cập nhật thông báo ${editId}.`);
        } else {
          const newCode = nextSeq('TB', classAnnouncements(cc).map((x) => x.code));
          DB.announcements.push({ code: newCode, classCode: cc, title, teacherCode: CTX.session.code, contents });
          setFlash(`Đã đăng thông báo ${newCode}.`);
        }
      } else {
        if (editId) {
          const m = DB.materials.find((x) => x.classCode === cc && x.code === editId);
          if (m) { m.title = title; m.contents = contents; }
          setFlash(`Đã cập nhật học liệu ${editId}.`);
        } else {
          const newCode = nextSeq('HL', classMaterials(cc).map((x) => x.code));
          DB.materials.push({ code: newCode, classCode: cc, title, teacherCode: CTX.session.code, contents });
          setFlash(`Đã tạo học liệu ${newCode}.`);
        }
      }
      saveDB();
      location.href = withClass('materials.html', cc);
      return;
    }

    if (f.id === 'form-assignment') {
      const cc = f.dataset.class;
      const editCode = f.dataset.editCode;
      const kind = f.querySelector('[name="kind"]').value === 'quiz' ? 'Quiz' : 'Bài nộp file';
      const name = f.querySelector('[name="name"]').value.trim();
      const desc = f.querySelector('[name="desc"]').value.trim();
      const weight = Math.max(1, Math.min(100, Number(f.querySelector('[name="weight"]').value) || 10));
      const posted = f.querySelector('[name="posted"]').value.replace('T', ' ');
      const deadline = f.querySelector('[name="deadline"]').value.replace('T', ' ');
      if (deadline <= posted) { toast('Hạn nộp phải diễn ra sau thời gian đăng!'); return; }
      const attachments = $$('input[name="attachment[]"]', f).map((i) => i.value.trim()).filter(Boolean);
      const fileInput = f.querySelector('[name="file"]');
      if (fileInput && fileInput.files && fileInput.files.length) {
        Array.from(fileInput.files).forEach((fl) => {
          if (!attachments.includes(fl.name)) attachments.push(fl.name);
        });
      }
      const quizProps =
        kind === 'Quiz'
          ? {
              duration: f.querySelector('[name="duration"]').value ? Number(f.querySelector('[name="duration"]').value) : null,
              maxAttempts: Math.max(1, Number(f.querySelector('[name="maxAttempts"]').value) || 1),
              scoring: f.querySelector('[name="scoring"]').value,
            }
          : {};
      if (editCode) {
        const it = DB.items.find((x) => x.classCode === cc && x.code === editCode);
        if (it) Object.assign(it, { name, desc, weight, posted, deadline, attachments, ...quizProps });
        setFlash(`Đã cập nhật ${editCode}.`);
      } else {
        const newCode = nextSeq('BT', classItems(cc).map((x) => x.code));
        DB.items.push({ code: newCode, classCode: cc, kind, name, desc, weight, posted, deadline, teacherCode: CTX.session.code, attachments, ...quizProps });
        setFlash(`Đã tạo ${kind.toLowerCase()} ${newCode}.`);
      }
      saveDB();
      location.href = withClass('assignments.html', cc);
      return;
    }

    if (f.id === 'form-grades') {
      const cc = f.dataset.class;
      const itemCode = f.dataset.item;
      const item = DB.items.find((x) => x.classCode === cc && x.code === itemCode);
      const cls = classOf(cc);
      if (!item || !cls) return;
      cls.studentCodes.forEach((mssv) => {
        const inp = f.querySelector(`[name="grade_${mssv}"]`);
        if (!inp) return;
        const raw = inp.value.trim();
        if (item.kind === 'Quiz') {
          const attempts = getQuizAttempts(cc, itemCode, mssv);
          if (raw === '') {
            attempts.forEach((a) => { a.diemSo = null; });
            return;
          }
          const rounded = Number(Math.max(0, Math.min(10, Number(raw))).toFixed(2));
          if (attempts.length) {
            attempts[attempts.length - 1].diemSo = rounded;
          } else {
            DB.quizAttempts.push({ classCode: cc, itemCode, mssv, lanLamThu: 1, thoiGianBatDau: nowStr(), noiDungBaiLam: 'Chấm trực tiếp bởi giảng viên', diemSo: rounded });
          }
        } else {
          if (raw === '') {
            const existing = getSubmission(cc, itemCode, mssv);
            if (existing) existing.score = null;
            return;
          }
          const rounded = Number(Math.max(0, Math.min(10, Number(raw))).toFixed(2));
          const existing = getSubmission(cc, itemCode, mssv);
          if (existing) existing.score = rounded;
          else upsertSubmission(cc, itemCode, mssv, { status: 'Đã nộp', time: nowStr(), contents: ['Chấm trực tiếp'], score: rounded });
        }
      });
      saveDB();
      toast('Đã lưu bảng điểm và cập nhật Điểm trung bình theo trọng số.');
      mount();
      return;
    }

    if (f.id === 'form-quiz-submit') {
      const cc = f.dataset.class;
      const itemCode = f.dataset.item;
      const q = DB.items.find((x) => x.classCode === cc && x.code === itemCode);
      if (!q) return;
      const mssv = CTX.session.code;
      const ans = f.querySelector('[name="answer"]').value.trim();
      const startedAt = f.querySelector('[name="startedAt"]').value || nowStr();
      const prev = getQuizAttempts(cc, itemCode, mssv);
      const lanLamThu = prev.length + 1;
      const simScore = !ans ? 0 : Math.min(10, Number((7 + Math.min(3, ans.length / 40)).toFixed(2)));
      DB.quizAttempts.push({
        classCode: cc, itemCode, mssv, lanLamThu,
        thoiGianBatDau: startedAt,
        noiDungBaiLam: ans || '(Nộp bài trống)',
        diemSo: simScore,
      });
      saveDB();
      clearTimers();
      setFlash(`Đã lưu lượt làm thứ ${lanLamThu} (LAM_QUIZ)! Điểm lượt này: ${simScore.toFixed(2)}.`);
      location.href = withClass(`quiz-intro.html?i=${encodeURIComponent(itemCode)}&done=1`, cc);
      return;
    }

    if (f.id === 'form-file-submit') {
      const cc = f.dataset.class;
      const itemCode = f.dataset.item;
      const a = DB.items.find((x) => x.classCode === cc && x.code === itemCode);
      if (!a) return;
      const mssv = CTX.session.code;
      const contents = $$('input[name="subContent[]"]', f).map((i) => i.value.trim()).filter(Boolean);
      const fileInput = f.querySelector('[name="file"]');
      if (fileInput && fileInput.files && fileInput.files.length) {
        Array.from(fileInput.files).forEach((fl) => {
          if (!contents.includes(fl.name)) contents.push(fl.name);
        });
      }
      if (!contents.length) { toast('Vui lòng nhập ít nhất một nội dung bài nộp hoặc chọn tệp.'); return; }
      const tNow = nowStr();
      const status = tNow <= a.deadline ? 'Đã nộp' : 'Nộp trễ';
      const prev = getSubmission(cc, itemCode, mssv);
      upsertSubmission(cc, itemCode, mssv, { status, time: tNow, contents, score: prev ? prev.score : null });
      saveDB();
      location.href = withClass(`submit-success.html?i=${encodeURIComponent(itemCode)}`, cc);
      return;
    }

    if (f.id === 'form-profile') {
      const u = DB.users.find((x) => x.account === CTX.session.account);
      if (!u) return;
      u.ho = f.querySelector('[name="ho"]').value.trim();
      u.ten = f.querySelector('[name="ten"]').value.trim();
      u.phones = $$('input[name="phone[]"]', f).map((i) => i.value.trim()).filter(Boolean);
      const pw = f.querySelector('[name="password"]').value;
      if (pw) u.password = pw;
      saveDB();
      toast(pw ? 'Đã cập nhật hồ sơ và mật khẩu mới.' : 'Đã cập nhật hồ sơ cá nhân.');
      mount();
      return;
    }

    if (f.id === 'form-new-forum') {
      const cc = f.dataset.class;
      const name = f.querySelector('[name="name"]').value.trim();
      const newCode = nextSeq('FR', classForums(cc).map((x) => x.code));
      DB.forums.push({ code: newCode, classCode: cc, name, teacherCode: CTX.session.code });
      saveDB();
      setFlash(`Đã tạo forum "${name}" (${newCode}).`);
      location.href = withClass('forum.html?f=' + encodeURIComponent(newCode), cc);
      return;
    }

    if (f.id === 'form-new-thread') {
      const cc = f.dataset.class;
      const forumCode = f.dataset.forum;
      const title = f.querySelector('[name="title"]').value.trim();
      const content = f.querySelector('[name="content"]').value.trim();
      const newCode = nextSeq('BV', classPosts(cc).filter((p) => p.forum === forumCode).map((p) => p.code));
      DB.posts.push({
        code: newCode, forum: forumCode, classCode: cc, title, content, time: nowStr(),
        authorAccount: CTX.session.account,
        authorRole: CTX.session.user.role,
        authorCode: CTX.session.code,
        parent: null,
      });
      saveDB();
      toast(`Đã đăng bài viết ${newCode}.`);
      mount();
      return;
    }

    if (f.id === 'form-reply') {
      const cc = f.dataset.class;
      const forumCode = f.dataset.forum;
      const parentCode = f.dataset.parent;
      const title = f.querySelector('[name="title"]').value.trim();
      const content = f.querySelector('[name="content"]').value.trim();
      const newCode = nextSeq('BV', classPosts(cc).filter((p) => p.forum === forumCode).map((p) => p.code));
      DB.posts.push({
        code: newCode, forum: forumCode, classCode: cc, title, content, time: nowStr(),
        authorAccount: CTX.session.account,
        authorRole: CTX.session.user.role,
        authorCode: CTX.session.code,
        parent: parentCode,
      });
      saveDB();
      toast('Đã gửi bài phản hồi.');
      mount();
      return;
    }

    if (f.id === 'form-edit-post') {
      const p = DB.posts.find((x) => x.classCode === f.dataset.class && x.forum === f.dataset.forum && x.code === f.dataset.code);
      if (!p || p.authorAccount !== CTX.session.account) return;
      p.title = f.querySelector('[name="title"]').value.trim();
      p.content = f.querySelector('[name="content"]').value.trim();
      saveDB();
      setFlash('Đã lưu chỉnh sửa bài viết.');
      location.href = f.dataset.back;
      return;
    }
  });

  document.addEventListener('DOMContentLoaded', mount);
})();

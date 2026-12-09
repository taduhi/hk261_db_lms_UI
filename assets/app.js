/* LMS_UI - Giao diện BK-LMS khớp 100% thiết kế EERD v3 & Mapping v3, lưu trữ giả lập qua localStorage. */
(function () {
  'use strict';

  // TV6 API mode is explicit: a missing API/server must never activate mock writes.
  let liveSession = null;
  let liveSchemaKind = 'demo';
  let mountVersion = 0;
  const liveData = {
    departments: [],
    classes: [],
    gpa: null,
    gradeReport: null,
    classGradebook: null,
    assignmentsData: null,
    assignmentDetail: null,
    adminClassesData: null,
    classDetail: null,
    classMembersData: null,
    adminDashboard: null,
    studentTimeline: [],
    lecturerPending: null,
    notifications: [],
    fileSubmissionData: null,
    quizAttemptsData: null,
    gradingData: null,
    courseOverviewData: null,
    materialsData: null,
    announcementsData: null,
    forumsData: null,
    forumPostData: null,
  };

  const $ = (s, r = document) => (r && typeof r.querySelector === 'function' ? r.querySelector(s) : null);
  const $$ = (s, r = document) => (r && typeof r.querySelectorAll === 'function' ? Array.from(r.querySelectorAll(s)) : []);
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const STORE_KEY = 'lms_hcmut_state_v3';
  const SESSION_KEY = 'lms_hcmut_session_v3';
  const FLASH_KEY = 'lms_hcmut_flash_v1';
  const VIEW_KEY = 'lms_hcmut_course_view_v1';
  const SORT_KEY = 'lms_hcmut_course_sort_v1';
  const NOTIF_READ_PREFIX = 'lms_hcmut_notif_read_v1:';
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
      // NGUOI_DUNG(TenTaiKhoan, Email, Ho, Ten, MatKhau, TrangThai) + SO_DIEN_THOAI + QUAN_TRI_VIEN (MaCanBo_QuanLy) / GIANG_VIEN / SINH_VIEN
      // + QUAN_LY_GIANG_VIEN / QUAN_LY_SINH_VIEN (managedBy: danh sách MaCanBo quản lý)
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
    return { users: [], subjects: [], classes: [], enrollments: [], quanLyGv: [], quanLySv: [],
      announcements: [], materials: [], items: [], quizAttempts: [], fileSubmissions: [], forums: [], posts: [], activity: [] };
  }

  let DB = loadDB();
  function saveDB() {
    throw new Error('Không được ghi dữ liệu mock trong chế độ MySQL.');
  }
  function resetDB() {
    DB = loadDB();
  }
  function logActivity() {}

  const fullName = (u) => (u ? `${u.ho || ''} ${u.ten || ''}`.trim() : '');
  const roleKeyOf = (u) => (u.role === 'Quản trị viên' ? 'admin' : u.role === 'Giảng viên' ? 'lecturer' : 'student');

  function getSession() {
    return liveSession;
  }

  function setSession(s) { lsSet(SESSION_KEY, JSON.stringify({ role: s.role, account: s.account, code: s.code })); }
  function clearSession() { lsDel(SESSION_KEY); }

  function authenticate(identifier, password) {
    return window.LMS_DAL.AuthDAL.login(identifier, password);
  }

  window.LMS_DAL = Object.freeze({
    AuthDAL: Object.freeze({
      getActiveSessionUser: () => window.LMS_API.request('/auth/session'),
      login: (identifier, password) => window.LMS_API.request('/auth/login', { method: 'POST', body: { identifier, password } }),
    }),
    UserDAL: Object.freeze({
      listUsers: (filters = {}) => window.LMS_API.request('/users?' + new URLSearchParams(filters)),
      listByRole: (role) => window.LMS_API.request('/users?' + new URLSearchParams({ role })),
      getByAccount: (account) => window.LMS_API.request('/users/' + encodeURIComponent(account)),
    }),
    SubjectDAL: Object.freeze({
      listSubjects: () => window.LMS_API.request('/subjects'),
      getByCode: (value) => window.LMS_API.request('/subjects/' + encodeURIComponent(value)),
    }),
    GradebookDAL: Object.freeze({
      getStudentGpa: () => window.LMS_API.request('/grades/gpa'),
      getStudentGradeReport: (subject, term, name) =>
        window.LMS_API.request('/grades/student?' + new URLSearchParams({ subject, term, name })),
      getClassGradebook: (subject, term, name) =>
        window.LMS_API.request('/grades/class?' + new URLSearchParams({ subject, term, name })),
      getStudentGradeDetail: (subject, term, name, mssv = '') =>
        window.LMS_API.request('/grades/detail?' + new URLSearchParams(mssv ? { subject, term, name, mssv } : { subject, term, name })),
    }),
    AssignmentDAL: Object.freeze({
      listByClass: (subject, term, name, filters = {}) => {
        const qs = new URLSearchParams({ subject, term, name });
        if (filters.type) qs.set('type', filters.type);
        if (filters.keyword) qs.set('keyword', filters.keyword);
        if (filters.sort) qs.set('sort', filters.sort);
        return window.LMS_API.request('/assignments?' + qs);
      },
      getDetail: (subject, term, name, codeVal) =>
        window.LMS_API.request('/assignments/' + encodeURIComponent(codeVal) + '?' + new URLSearchParams({ subject, term, name })),
      create: (payload) => window.LMS_API.request('/assignments', { method: 'POST', body: payload }),
      update: (codeVal, payload) => window.LMS_API.request('/assignments/' + encodeURIComponent(codeVal), { method: 'PUT', body: payload }),
      delete: (subject, term, name, codeVal) =>
        window.LMS_API.request('/assignments/' + encodeURIComponent(codeVal) + '?' + new URLSearchParams({ subject, term, name }), { method: 'DELETE' }),
    }),
    CourseClassDAL: Object.freeze({
      listAllClasses: (filters = {}) => {
        const qs = new URLSearchParams();
        if (filters.term) qs.set('term', filters.term);
        if (filters.status) qs.set('status', filters.status);
        if (filters.keyword) qs.set('keyword', filters.keyword);
        if (filters.minSiSo !== undefined && filters.minSiSo !== '') qs.set('minSiSo', String(filters.minSiSo));
        const q = qs.toString();
        return window.LMS_API.request('/classes' + (q ? '?' + q : ''));
      },
      getClassDetail: (subject, term, name) =>
        window.LMS_API.request('/classes/detail?' + new URLSearchParams({ subject, term, name })),
      createClass: (payload) => window.LMS_API.request('/classes', { method: 'POST', body: payload }),
      updateClass: (payload) => window.LMS_API.request('/classes', { method: 'PATCH', body: payload }),
      deleteClass: (subject, term, name) =>
        window.LMS_API.request('/classes?' + new URLSearchParams({ subject, term, name }), { method: 'DELETE' }),
      listClassMembers: (subject, term, name) =>
        window.LMS_API.request('/classes/members?' + new URLSearchParams({ subject, term, name })),
    }),
    DashboardNotificationDAL: Object.freeze({
      getAdminStats: () => window.LMS_API.request('/dashboard/admin'),
      getStudentTimeline: () => window.LMS_API.request('/dashboard/student'),
      getLecturerPendingGrading: (filters = {}) => {
        const qs = new URLSearchParams();
        if (filters.term) qs.set('term', filters.term);
        if (filters.minPending !== undefined && filters.minPending !== '') qs.set('minPending', String(filters.minPending));
        const q = qs.toString();
        return window.LMS_API.request('/dashboard/lecturer' + (q ? '?' + q : ''));
      },
      getNotifications: () => window.LMS_API.request('/notifications'),
    }),
    SubmissionAndQuizDAL: Object.freeze({
      getFileSubmission: (subject, term, name, item = '') =>
        window.LMS_API.request('/submissions/file?' + new URLSearchParams(item ? { subject, term, name, item } : { subject, term, name })),
      upsertFileSubmission: (payload) => window.LMS_API.request('/submissions/file', { method: 'POST', body: payload }),
      deleteFileSubmission: (subject, term, name, item) =>
        window.LMS_API.request('/submissions/file?' + new URLSearchParams({ subject, term, name, item }), { method: 'DELETE' }),
      listQuizAttempts: (subject, term, name, item = '') =>
        window.LMS_API.request('/quiz/attempts?' + new URLSearchParams(item ? { subject, term, name, item } : { subject, term, name })),
      createQuizAttempt: (payload) => window.LMS_API.request('/quiz/attempts', { method: 'POST', body: payload }),
      getGradingData: (subject, term, name, item = '') =>
        window.LMS_API.request('/submissions/grading?' + new URLSearchParams(item ? { subject, term, name, item } : { subject, term, name })),
      saveGradesBatch: (payload) => window.LMS_API.request('/submissions/grade-batch', { method: 'POST', body: payload }),
    }),
    MaterialDAL: Object.freeze({
      listByClass: (subject, term, name) =>
        window.LMS_API.request('/materials?' + new URLSearchParams({ subject, term, name })),
      create: (payload) => window.LMS_API.request('/materials', { method: 'POST', body: payload }),
      update: (codeVal, payload) => window.LMS_API.request('/materials/' + encodeURIComponent(codeVal), { method: 'PUT', body: payload }),
      delete: (subject, term, name, codeVal) =>
        window.LMS_API.request('/materials/' + encodeURIComponent(codeVal) + '?' + new URLSearchParams({ subject, term, name }), { method: 'DELETE' }),
    }),
    AnnouncementDAL: Object.freeze({
      listByClass: (subject, term, name) =>
        window.LMS_API.request('/announcements?' + new URLSearchParams({ subject, term, name })),
      create: (payload) => window.LMS_API.request('/announcements', { method: 'POST', body: payload }),
      update: (codeVal, payload) => window.LMS_API.request('/announcements/' + encodeURIComponent(codeVal), { method: 'PUT', body: payload }),
      delete: (subject, term, name, codeVal) =>
        window.LMS_API.request('/announcements/' + encodeURIComponent(codeVal) + '?' + new URLSearchParams({ subject, term, name }), { method: 'DELETE' }),
    }),
    ForumDAL: Object.freeze({
      getCourseOverview: (subject, term, name) =>
        window.LMS_API.request('/course/overview?' + new URLSearchParams({ subject, term, name })),
      listForums: (subject, term, name, forum = '') =>
        window.LMS_API.request('/forums?' + new URLSearchParams(forum ? { subject, term, name, forum } : { subject, term, name })),
      createForum: (payload) => window.LMS_API.request('/forums', { method: 'POST', body: payload }),
      getPostDetail: (subject, term, name, forum, post) =>
        window.LMS_API.request('/forums/post?' + new URLSearchParams({ subject, term, name, forum, post })),
      createPost: (payload) => window.LMS_API.request('/forums/posts', { method: 'POST', body: payload }),
      updatePost: (codeVal, payload) => window.LMS_API.request('/forums/posts/' + encodeURIComponent(codeVal), { method: 'PATCH', body: payload }),
      deletePost: (subject, term, name, forum, codeVal) =>
        window.LMS_API.request('/forums/posts/' + encodeURIComponent(codeVal) + '?' + new URLSearchParams({ subject, term, name, forum }), { method: 'DELETE' }),
    }),
  });

  /* ---------- 3. Helpers & Truy vấn quan hệ theo EERD v3 ---------- */
  const CTX = { role: '', root: '', session: null, classCode: '' };
  const state = { headUsed: false, back: '', key: '', nav: '' };

  const qp = (k, d = '') => new URLSearchParams(location.search).get(k) || d;
  const subjectOf = (c) => DB.subjects.find((s) => s.code === c) || { code: c, name: c, admins: [] };
  const adminsList = () => DB.users.filter((u) => u.role === 'Quản trị viên' || u.roleKey === 'admin');
  const isTopAdminUser = (u) => Boolean(u && (u.roleKey === 'admin' || u.role === 'Quản trị viên' || u.role === 'admin') && !u.managerAdminCode);
  const getTopAdmin = () => adminsList().find((a) => !a.managerAdminCode) || null;
  const teacherOf = (c) => DB.users.find((u) => u.role === 'Giảng viên' && u.code === c) || { code: c, ho: 'Chưa', ten: 'phân công', account: '' };
  const studentOf = (mssv) => DB.users.find((u) => u.role === 'Sinh viên' && u.code === mssv);
  const userByAccount = (acc) => DB.users.find((u) => u.account === acc);
  const classOf = (c) => DB.classes.find((x) => x.code === c);
  const classKey = (subject, term, name) => `${subject}_${term}_${name}`;
  const classLabel = (c) => `${c.subject} · HK${c.term} · ${c.name}`;
  const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
  const pendingFileMap = new Map();
  let pendingFileSeq = 0;

  const formatBytes = (bytes) => {
    const n = Number(bytes || 0);
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  };
  const fileDownloadUrl = (c, filename, inline = false) => {
    if (!c || !filename) return '';
    const text = String(filename).trim();
    if (/^https?:\/\//i.test(text)) return text;
    const params = { subject: c.subject, term: c.term, name: c.name, file: text };
    if (inline) params.inline = '1';
    return '/api/files/download?' + new URLSearchParams(params).toString();
  };
  const isDownloadableFileName = (text) => {
    const t = String(text || '').trim();
    if (!t || t.length > 255 || /[\r\n]/.test(t) || /\s{2,}/.test(t)) return false;
    if (/^https?:\/\//i.test(t)) return true;
    return /^[^\\/:*?"<>|\r\n]+\.(pdf|docx?|pptx?|xlsx?|zip|rar|7z|sql|txt|md|csv|json|xml|html|css|js|ts|py|java|cpp|c|h|hpp|drawio|png|jpe?g|gif|webp|svg)$/i.test(t);
  };
  const isUploadedFileName = (text) => {
    const t = String(text || '').trim();
    return Boolean(t) && !/^https?:\/\//i.test(t) && isDownloadableFileName(t);
  };
  const isInlineViewableFileName = (text) => {
    const t = String(text || '').trim();
    return isUploadedFileName(t) && /\.(pdf|png|jpe?g|gif|webp|svg|txt|sql|md|csv|json|xml|css|js|ts|py|java|cpp|c|h|hpp)$/i.test(t);
  };
  const renderFileBadgeOrLink = (c, text) => {
    const t = String(text || '').trim();
    if (!t) return '';
    if (/^https?:\/\//i.test(t)) {
      return `<a class="bk-file-chip" href="${esc(t)}" target="_blank" rel="noopener noreferrer">${esc(t)} ↗</a>`;
    }
    if (isUploadedFileName(t)) {
      const dlLink = `<a class="bk-file-chip" href="${esc(fileDownloadUrl(c, t, false))}" download="${esc(t)}">${esc(t)} ⬇</a>`;
      if (isInlineViewableFileName(t)) {
        const previewLink = `<a class="bk-file-preview" href="${esc(fileDownloadUrl(c, t, true))}" target="_blank" rel="noopener noreferrer" title="Xem trực tiếp trên trình duyệt">Xem ↗</a>`;
        return `<span class="bk-file-group">${dlLink}${previewLink}</span>`;
      }
      return dlLink;
    }
    return esc(t);
  };
  const readFileAsBase64 = (file) =>
    new Promise((resolve, reject) => {
      if (!file) return resolve('');
      if (file.size > MAX_UPLOAD_BYTES) {
        return reject(new Error(`Tệp "${file.name}" vượt quá giới hạn tối đa 5 MB.`));
      }
      if (typeof FileReader === 'undefined') return resolve('');
      const reader = new FileReader();
      reader.onload = () => {
        const raw = String(reader.result || '');
        const comma = raw.indexOf(',');
        resolve(comma >= 0 ? raw.slice(comma + 1) : raw);
      };
      reader.onerror = () => reject(new Error(`Không đọc được tệp "${file.name}".`));
      reader.readAsDataURL(file);
    });
  async function uploadSingleFile(formEl, fl) {
    if (!fl || !fl.name) return '';
    if (typeof FileReader === 'undefined' || !formEl?.dataset?.subject) return fl.name;
    const b64 = await readFileAsBase64(fl);
    if (!b64) {
      throw new Error(`Tệp "${fl.name}" rỗng (0 byte), không thể tải lên.`);
    }
    const res = await apiRequest('/files/upload', {
      method: 'POST',
      body: {
        subject: formEl.dataset.subject,
        term: formEl.dataset.term,
        name: formEl.dataset.name,
        filename: fl.name,
        contentBase64: b64,
      },
    });
    return res?.filename || fl.name;
  }
  async function uploadSelectedFiles(formEl, fileInput) {
    if (!fileInput || !fileInput.files || !fileInput.files.length) return [];
    const uploaded = [];
    for (const fl of Array.from(fileInput.files)) {
      if (!fl.name) continue;
      const savedName = await uploadSingleFile(formEl, fl);
      if (savedName) uploaded.push(savedName);
    }
    return uploaded;
  }
  function autoResizeTextarea(el) {
    if (!el || el.tagName !== 'TEXTAREA') return;
    el.style.height = 'auto';
    if (el.scrollHeight > 0) {
      el.style.height = `${Math.max(38, el.scrollHeight + 2)}px`;
    }
  }
  function syncAllAutoGrow(root = document) {
    $$('textarea[data-autogrow]', root).forEach(autoResizeTextarea);
  }
  function syncReorderButtons(container) {
    if (!container) return;
    const rows = Array.from(container.children || []).filter((el) => el.classList?.contains?.('content-item-row'));
    rows.forEach((row, idx) => {
      const up = $('[data-move-up]', row);
      const down = $('[data-move-down]', row);
      if (up) up.disabled = idx === 0;
      if (down) down.disabled = idx === rows.length - 1;
    });
  }
  const fmt = (v) => (v == null || v === '' ? '—' : Number(v).toFixed(2));
  const fmtTableDate = (v) => {
    const raw = String(v || '').trim();
    if (!raw || raw === '—') return '—';
    const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)/.exec(raw);
    if (!m) return esc(raw);
    return `<span class="text-nowrap">${esc(m[1])}</span> <span class="text-nowrap muted">${esc(m[2])}</span>`;
  };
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
    const subName = (c) => c.subjectName || subjectOf(c.subject).name || c.subject || '';
    const clsCode = (c) => c.code || classKey(c.subject, c.term, c.name);
    if (mode === 'name') {
      return copy.sort((a, b) => subName(a).localeCompare(subName(b), 'vi'));
    }
    if (mode === 'code') {
      return copy.sort((a, b) => clsCode(a).localeCompare(clsCode(b)));
    }
    return copy.sort((a, b) => String(b.term || '').localeCompare(String(a.term || '')) || clsCode(a).localeCompare(clsCode(b)));
  }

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
    const ok = ['Active', 'Đang mở', 'Đang học', 'Đã nộp', 'Đã làm', 'Đã chấm điểm'];
    const warn = ['Inactive', 'Chưa nộp', 'Chưa làm', 'Chưa chấm điểm', 'Đã đóng', 'Đã kết thúc'];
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
      nav: [
        ['Các lớp đang dạy', 'courses.html', 'courses'],
        ['Hồ sơ cá nhân', 'profile.html', 'profile'],
      ],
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
      ['forum', 'Diễn đàn (tạo forum)'], ['forum-post', 'Chi tiết bài viết'], ['forum-post-edit', 'Sửa bài đăng'], ['profile', 'Hồ sơ cá nhân'],
    ]],
  ];

  const COURSE_PARENT_TAB = {
    submit: ['Bài tập & Quiz', 'quizzes.html'],
    'submit-success': ['Bài tập & Quiz', 'quizzes.html'],
    'quiz-intro': ['Bài tập & Quiz', 'quizzes.html'],
    quiz: ['Bài tập & Quiz', 'quizzes.html'],
    'forum-post': ['Diễn đàn', 'forum.html'],
    'forum-post-edit': ['Diễn đàn', 'forum.html'],
    'material-form': ['Học liệu & thông báo', 'materials.html'],
    'assignment-form': ['Bài tập & Quiz', 'assignments.html'],
    'grade-detail': ['Bảng điểm', 'gradebook.html'],
  };

  const breadcrumb = (title, extraCrumbs = []) => {
    const role = CTX.role;
    if (!role || !ROLES[role]) return '';
    const home = role === 'admin' ? 'dashboard.html' : 'courses.html';
    const items = [[ROLES[role].label, home]];
    const inCourse = COURSE_TABS[role] && state.nav === 'courses' && state.key !== 'courses';
    const c = cur();
    const tabEntry = inCourse ? COURSE_TABS[role].find(([, , k]) => k === state.key) : null;
    if (inCourse && c) {
      const shortTitle = `${c.subject} · HK${c.term} · ${c.name}`;
      if (state.key !== 'course') items.push([shortTitle, withClass('course.html', c.code)]);
      if (!tabEntry && COURSE_PARENT_TAB[state.key]) {
        const [pLabel, pFile] = COURSE_PARENT_TAB[state.key];
        items.push([pLabel, withClass(pFile, c.code)]);
      }
    }
    if (!COURSE_PARENT_TAB[state.key] && !tabEntry) {
      extraCrumbs.forEach((ec) => items.push(ec));
    }
    const plainTitle = String(title)
      .replace(/<[^>]*>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
    const s = c ? subjectOf(c.subject) : null;
    const courseFullTitle = c && s ? `${s.name} (${s.code}) — HK${c.term} · ${c.name}` : '';
    let crumbLabel = plainTitle;
    if (inCourse && c) {
      if (state.key === 'course') crumbLabel = `${c.subject} · HK${c.term} · ${c.name}`;
      else if (tabEntry) crumbLabel = tabEntry[0];
      else if (COURSE_PARENT_TAB[state.key] && plainTitle === courseFullTitle) crumbLabel = 'Không tìm thấy';
    }
    const displayLabel = crumbLabel.length > 68 ? `${crumbLabel.slice(0, 65).trimEnd()}…` : crumbLabel;
    const lis = items.map(([t, h]) => `<li><a href="${h}">${esc(t)}</a></li>`).join('');
    return `<nav aria-label="Đường dẫn"><ol class="bk-breadcrumb">${lis}<li class="active" aria-current="page" title="${esc(crumbLabel)}">${esc(displayLabel)}</li></ol></nav>`;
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
    `<div class="mb-3 row fitem"><div class="col-md-3 col-form-label d-flex align-items-start pe-md-2"><label class="d-inline word-break">${label}</label></div><div class="col-md-9 felement">${control}${hint ? `<div class="form-text">${hint}</div>` : ''}</div></div>`;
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
          `<div class="phone-row"><input name="${inputName}" value="${esc(v)}" placeholder="${esc(placeholder)}"${requiredFirst && idx === 0 ? ' required' : ''}><button class="btn btn-link btn-sm text-danger" type="button" data-remove-row>Xóa</button></div>`
      )
      .join('')}</div><button class="btn btn-secondary btn-sm mt-1" type="button" data-add-row="#${listId}" data-row-name="${inputName}" data-row-ph="${esc(placeholder)}">+ Thêm mục</button>`;
  };

  const renderContentEditorRow = (c, inputName, value, placeholder, { reorderable = false, maxlength = 500 } = {}) => {
    const moveBtns = reorderable
      ? `<div class="bk-row-move" role="group" aria-label="Di chuyển thứ tự">
          <button class="btn btn-secondary btn-sm bk-move-btn" type="button" data-move-up title="Di chuyển lên">↑</button>
          <button class="btn btn-secondary btn-sm bk-move-btn" type="button" data-move-down title="Di chuyển xuống">↓</button>
        </div>`
      : '';
    if (isUploadedFileName(value)) {
      return `<div class="phone-row content-item-row" data-item-kind="file">
        ${moveBtns}
        <div class="bk-staged-file flex-grow-1">
          ${renderFileBadgeOrLink(c, value)}
          <input type="hidden" name="${esc(inputName)}" value="${esc(value)}">
        </div>
        <button class="btn btn-link btn-sm text-danger" type="button" data-remove-row>Xóa</button>
      </div>`;
    }
    return `<div class="phone-row content-item-row" data-item-kind="text">
      ${moveBtns}
      <textarea class="form-control bk-autogrow" name="${esc(inputName)}" rows="1" maxlength="${maxlength}" data-autogrow placeholder="${esc(placeholder)}">${esc(value)}</textarea>
      <button class="btn btn-link btn-sm text-danger" type="button" data-remove-row>Xóa</button>
    </div>`;
  };

  const renderAttachmentChipRow = (c, inputName, filename) =>
    `<div class="phone-row content-item-row" data-item-kind="file">
      <div class="bk-staged-file flex-grow-1">
        ${renderFileBadgeOrLink(c, filename)}
        <input type="hidden" name="${esc(inputName)}" value="${esc(filename)}">
      </div>
      <button class="btn btn-link btn-sm text-danger" type="button" data-remove-row>Xóa</button>
    </div>`;

  const courseHead = () => {
    const c = cur();
    const s = subjectOf(c.subject);
    const t = teacherOf(c.teacherCode);
    const teacherDisplay = c.teacherName || fullName(t);
    const sizeDisplay = c.classCount != null ? c.classCount : c.studentCodes.length;
    return head(
      `${s.name} (${s.code}) — HK${c.term} · ${c.name}`,
      meta([
        ['Trạng thái', sbadge(c.status)],
        ['Giảng viên', esc(teacherDisplay)],
        ['Sĩ số', sizeDisplay],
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
            ${forums.length
              ? forums.map((f) => `<a class="bk-drawer-link" href="${withClass('forum.html?f=' + encodeURIComponent(f.code), c.code)}">• ${esc(f.name)}</a>`).join('')
              : '<div class="muted px-2">Chưa có diễn đàn</div>'}
          </div>
        </div>
      </aside>`;
  }

  function buildNotifications() { return Array.isArray(liveData.notifications) ? liveData.notifications : []; }
  function notifIdOf(n) { return String(n?.id || `${n?.type || 'n'}:${n?.href || ''}:${n?.title || ''}`); }
  function getReadNotifs(account) {
    if (!account) return new Set();
    try {
      const parsed = JSON.parse(lsGet(NOTIF_READ_PREFIX + account) || '[]');
      return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
    } catch (_) {
      return new Set();
    }
  }
  function saveReadNotifs(account, set) {
    if (!account) return;
    lsSet(NOTIF_READ_PREFIX + account, JSON.stringify(Array.from(set).slice(-200)));
  }
  function syncNotificationUi() {
    const account = CTX.session?.account || '';
    const notifs = buildNotifications();
    const readSet = getReadNotifs(account);
    const unreadCount = notifs.filter((n) => !readSet.has(notifIdOf(n))).length;
    const badgeEl = $('#notif-badge');
    if (badgeEl) {
      badgeEl.textContent = String(unreadCount);
      badgeEl.classList?.toggle?.('hidden', unreadCount === 0);
    }
    const titleEl = $('#notif-head-title');
    if (titleEl) {
      titleEl.textContent = unreadCount ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo';
    }
    const readAllBtn = $('[data-notif-read-all]');
    if (readAllBtn) {
      readAllBtn.classList?.toggle?.('hidden', unreadCount === 0);
    }
    $$('.notif-row[data-notif-id]').forEach((row) => {
      const isRead = readSet.has(row.dataset.notifId);
      row.classList?.toggle?.('is-read', isRead);
      row.classList?.toggle?.('is-unread', !isRead);
      const dot = $('.notif-dot', row);
      if (dot && isRead) dot.remove?.();
      const markBtn = $('.notif-mark-btn', row);
      if (markBtn && isRead) markBtn.remove?.();
    });
  }
  function markNotifRead(id) {
    const account = CTX.session?.account || '';
    if (!account || !id) return;
    const set = getReadNotifs(account);
    if (set.has(String(id))) return;
    set.add(String(id));
    saveReadNotifs(account, set);
    syncNotificationUi();
  }
  function markAllNotifsRead() {
    const account = CTX.session?.account || '';
    if (!account) return;
    const set = getReadNotifs(account);
    buildNotifications().forEach((n) => set.add(notifIdOf(n)));
    saveReadNotifs(account, set);
    syncNotificationUi();
  }

  /* ---------- 5. Đăng nhập & Diễn đàn dùng chung ---------- */
  function renderLoginView() { return renderLiveLogin(); }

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
          'Mỗi môn học gồm Mã môn, Tên môn và ít nhất một Quản trị viên quản lý',
          btn('Tạo môn học', 'primary', 'subject-create.html')
        ) +
        card(
          `<h2>Danh sách môn học (${DB.subjects.length})</h2>` +
            table(
              ['Mã môn', 'Tên môn', 'Số lớp học', 'Quản trị viên quản lý', 'Thao tác'],
              DB.subjects.map((s) => [
                code(s.code), esc(s.name), s.classCount ?? DB.classes.filter((c) => c.subject === s.code).length, (s.admins || []).join(', '),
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
              ${field('Mã môn', `<input name="code" value="${sub ? esc(sub.code) : ''}" placeholder="VD: CO2013" pattern="[A-Za-z0-9_-]{2,20}" required${sub ? ' readonly' : ''}>`)}
              ${field('Tên môn', `<input name="name" value="${sub ? esc(sub.name) : ''}" required placeholder="Tên môn học">`)}
              ${field('Quản trị viên quản lý', `<select name="admins" multiple size="5" required>${adminsList().map((a) => `<option value="${esc(a.code)}"${(sub ? sub.admins.includes(a.code) : a.code === CTX.session.code) ? ' selected' : ''}>${esc(a.code)} - ${esc(fullName(a))}</option>`).join('')}</select>`, 'Bắt buộc chọn ít nhất một quản trị viên')}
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
      render: () => {
        const actorIsTopAdmin = isTopAdminUser(CTX.session);
        const subtitle = actorIsTopAdmin
          ? 'Quản lý Quản trị viên đồng cấp, Giảng viên và Sinh viên (bạn là QTV cấp cao nhất)'
          : 'Quản lý Giảng viên và Sinh viên (chỉ QTV cấp cao nhất có quyền quản lý các QTV khác)';
        return (
          head('Người dùng', subtitle, btn('Tạo người dùng', 'primary', 'user-create.html')) +
          '<div id="users-error" class="alert alert-danger hidden" role="alert"></div>' +
          card(
            `<div class="filter-bar">
              <input data-filter-q="#tbl-admin-users" placeholder="Tìm tài khoản, họ tên, email, mã số...">
              <select data-filter-attr="role" data-filter-target="#tbl-admin-users"><option value="">Tất cả vai trò</option><option value="Quản trị viên">Quản trị viên</option><option value="Giảng viên">Giảng viên</option><option value="Sinh viên">Sinh viên</option></select>
              <select data-filter-attr="status" data-filter-target="#tbl-admin-users"><option value="">Mọi trạng thái</option><option value="Active">Active</option><option value="Inactive">Inactive</option></select>
            </div>` +
              table(
                ['Tài khoản', 'Họ và tên đệm', 'Tên', 'Email', 'Vai trò', 'Mã số', 'SĐT', 'Trạng thái', 'Thao tác'],
                DB.users.map((u) => {
                  const emailText = u.email || `${u.account}@hcmut.edu.vn`;
                  const isAdminRow = u.role === 'Quản trị viên' || u.roleKey === 'admin';
                  const isSelf = u.account === CTX.session.account;
                  const targetIsTop = isTopAdminUser(u);
                  const roleDisplay = isAdminRow
                    ? (targetIsTop
                        ? `${esc(u.role)} <span class="badge bg-primary ms-1">Cấp cao nhất</span>`
                        : `${esc(u.role)} <span class="muted">(Đồng cấp · QL: ${code(u.managerAdminCode)})</span>`)
                    : esc(u.role);
                  let actionCell = '';
                  if (isSelf) {
                    actionCell = `${btn('Sửa', 'sm', 'user-edit.html?u=' + encodeURIComponent(u.account))} <span class="muted">(Đang dùng)</span>`;
                  } else if (isAdminRow) {
                    actionCell = actorIsTopAdmin && !targetIsTop
                      ? btn('Sửa', 'sm', 'user-edit.html?u=' + encodeURIComponent(u.account)) +
                        ' ' +
                        `<button class="btn btn-link btn-sm px-1" type="button" data-toggle-user="${esc(u.account)}">${u.status === 'Active' ? 'Khóa' : 'Mở khóa'}</button> ` +
                        `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-user="${esc(u.account)}">Xóa</button>`
                      : `<span class="muted">${targetIsTop ? 'QTV cấp cao nhất' : 'Đồng cấp (chỉ xem)'}</span>`;
                  } else {
                    actionCell =
                      btn('Sửa', 'sm', 'user-edit.html?u=' + encodeURIComponent(u.account)) +
                      ' ' +
                      `<button class="btn btn-link btn-sm px-1" type="button" data-toggle-user="${esc(u.account)}">${u.status === 'Active' ? 'Khóa' : 'Mở khóa'}</button> ` +
                      `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-user="${esc(u.account)}">Xóa</button>`;
                  }
                  return {
                    attrs: ` data-role="${esc(u.role)}" data-status="${esc(u.status)}" data-search="${esc(`${u.account} ${u.ho} ${u.ten} ${u.code} ${emailText} ${u.managerAdminCode || ''}`.toLowerCase())}"`,
                    cells: [
                      code(u.account), esc(u.ho), esc(u.ten), esc(emailText), roleDisplay, code(u.code),
                      (u.phones || []).map(esc).join('<br>'), sbadge(u.status), actionCell,
                    ],
                  };
                }),
                { id: 'tbl-admin-users', empty: 'Không có người dùng nào.' }
              )
          ) +
          `<div id="modal-replace-lecturer" class="bk-modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="modal-replace-title">
            <div class="bk-modal-card">
              <div class="bk-modal-head">
                <h2 id="modal-replace-title" class="h4 mb-0">Chọn giảng viên thay thế trước khi xóa</h2>
                <button type="button" class="btn btn-link btn-sm p-0" data-close-modal>Đóng ✕</button>
              </div>
              <div class="bk-modal-body">
                <p id="replace-lecturer-summary" class="mb-3"></p>
                <div id="replace-lecturer-error" class="alert alert-danger hidden" role="alert"></div>
                <form id="form-replace-lecturer">
                  <input type="hidden" name="account" value="">
                  <div class="mb-3">
                    <label for="replace-lecturer-select" class="form-label fw-medium">Giảng viên thay thế (đang hoạt động)</label>
                    <select id="replace-lecturer-select" name="replacementLecturerCode" class="form-select" required></select>
                    <div class="form-text">Toàn bộ lớp học phần, thông báo, học liệu, diễn đàn, bài tập và bài viết của giảng viên cũ sẽ được chuyển sang giảng viên này.</div>
                  </div>
                  <div class="d-flex justify-content-end gap-2">
                    <button type="button" class="btn btn-secondary" data-close-modal>Hủy</button>
                    <button type="submit" class="btn btn-danger">Xác nhận thay thế &amp; Xóa</button>
                  </div>
                </form>
              </div>
            </div>
          </div>`
        );
      },
    },

    'admin/user-create': {
      nav: 'user-create',
      render: () => {
        const actorIsTopAdmin = isTopAdminUser(CTX.session);
        const topAdmin = getTopAdmin() || (actorIsTopAdmin ? CTX.session : null);
        const topLabel = topAdmin ? `${topAdmin.code} - ${fullName(topAdmin) || topAdmin.name || topAdmin.account}` : '';
        return (
          head('Tạo người dùng', '', '', [['Người dùng', 'users.html']]) +
          '<div id="user-form-error" class="alert alert-danger hidden" role="alert"></div>' +
          card(
            `<form id="form-user-create">
              <div class="form-grid">
                ${field(
                  'Vai trò',
                  `<select name="role" data-switch><option value="student">Sinh viên</option><option value="lecturer">Giảng viên</option>${actorIsTopAdmin ? '<option value="admin">Quản trị viên</option>' : ''}</select>`,
                  actorIsTopAdmin ? '' : 'Chỉ quản trị viên cấp cao nhất mới có quyền tạo thêm quản trị viên.'
                )}
                ${field('Trạng thái', '<select name="status"><option value="Active">Active</option><option value="Inactive">Inactive</option></select>')}
                ${field('Họ và tên đệm', '<input name="ho" required placeholder="VD: Nguyễn Minh">')}
                ${field('Tên', '<input name="ten" required placeholder="VD: Khôi">')}
                ${field('Email', '<input type="email" name="email" required placeholder="khoi.nguyen@gmail.com">')}
                ${field('Tên tài khoản', '<input name="account" required placeholder="VD: khoi.nguyen">')}
                ${field('Mật khẩu', '<input type="password" name="password" required pattern="[!-~]{8,200}" placeholder="Từ 8 đến 200 ký tự ASCII">')}
                <div data-for="student">${field('MSSV', '<input name="mssv" pattern="[0-9]{6}" placeholder="6 chữ số (VD: 250999)" required>')}</div>
                <div data-for="lecturer" class="hidden">${field('Mã giảng viên', '<input name="teacherCode" pattern="[0-9]{6}" placeholder="6 chữ số (VD: 230001)" required>')}</div>
                ${actorIsTopAdmin
                  ? `<div data-for="admin" class="hidden">
                      ${field('Mã cán bộ', '<input name="adminCode" pattern="[0-9]{5}" placeholder="5 chữ số (VD: 00007)" required>')}
                      ${field(
                        'QTV quản lý (cấp cao nhất)',
                        `<input value="${esc(topLabel)}" disabled><input type="hidden" name="managerAdminCode" value="${esc(topAdmin?.code || '')}">`,
                        'Hệ thống chỉ gồm 2 phân tầng: mọi QTV mới đều đồng cấp và trực thuộc QTV cấp cao nhất.'
                      )}
                    </div>`
                  : ''}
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
        const codeLabel = u.role === 'Sinh viên' ? 'MSSV' : u.role === 'Giảng viên' ? 'Mã giảng viên' : 'Mã cán bộ';
        const isSelf = u.account === CTX.session.account;
        const targetIsAdmin = u.role === 'Quản trị viên' || u.roleKey === 'admin';
        const actorIsTopAdmin = isTopAdminUser(CTX.session);
        if (targetIsAdmin && !isSelf && (!actorIsTopAdmin || isTopAdminUser(u))) {
          return (
            head(`Chỉnh sửa người dùng ${u.account}`, meta([['Tên tài khoản', code(u.account)], ['Vai trò', esc(u.role)]]), '', [['Người dùng', 'users.html']]) +
            card(
              '<div class="alert alert-warning mb-3" role="alert">Bạn không có quyền chỉnh sửa tài khoản quản trị viên này. Chỉ quản trị viên cấp cao nhất mới có quyền quản lý các quản trị viên đồng cấp khác.</div>' +
              btn('Quay lại danh sách người dùng', 'primary', 'users.html')
            )
          );
        }
        const topAdmin = getTopAdmin();
        const curManager = u.managerAdminCode || '';
        const tierDisplay = isTopAdminUser(u)
          ? 'Quản trị viên cấp cao nhất (quản lý tất cả QTV đồng cấp)'
          : `Quản trị viên đồng cấp — trực thuộc ${curManager}${topAdmin && topAdmin.code === curManager ? ` (${fullName(topAdmin)})` : ''}`;
        const phonesHtml = ((u.phones || []).length ? u.phones : [''])
          .map(
            (p, idx) =>
              `<div class="phone-row"><input name="phone[]" value="${esc(p)}" pattern="(\\+84|0)[0-9]{9}" placeholder="VD: +84901234567"${idx === 0 ? ' required' : ''}>${idx > 0 ? '<button class="btn btn-link btn-sm text-danger" type="button" data-remove-phone>Xóa</button>' : ''}</div>`
          )
          .join('');
        return (
          head(`Chỉnh sửa người dùng ${u.account}`, meta([['Tên tài khoản', code(u.account)], ['Vai trò', esc(u.role)]]), '', [['Người dùng', 'users.html']]) +
          '<div id="user-form-error" class="alert alert-danger hidden" role="alert"></div>' +
          card(
            `<form id="form-user-edit" data-account="${esc(u.account)}">
              ${field(codeLabel, `<input value="${esc(u.code)}" disabled>`)}
              ${field('Họ và tên đệm', `<input name="ho" required value="${esc(u.ho)}">`)}
              ${field('Tên', `<input name="ten" required value="${esc(u.ten)}">`)}
              ${field('Email', `<input value="${esc(u.email || `${u.account}@hcmut.edu.vn`)}" disabled>`)}
              ${field('Trạng thái', `<select name="status"${isSelf ? ' disabled' : ''}><option value="Active"${u.status === 'Active' ? ' selected' : ''}>Active</option><option value="Inactive"${u.status === 'Inactive' ? ' selected' : ''}>Inactive</option></select>`, isSelf ? 'Không thể tự khóa tài khoản đang đăng nhập' : '')}
              ${targetIsAdmin
                ? field('Phân tầng quản trị', `<input value="${esc(tierDisplay)}" disabled>`, 'Cấu trúc cố định 2 phân tầng: duy nhất 1 QTV cấp cao nhất quản lý các QTV đồng cấp.')
                : ''}
              ${field('Số điện thoại', `<div id="phone-list">${phonesHtml}</div><button class="btn btn-secondary btn-sm mt-1" type="button" data-add-phone="#phone-list">+ Thêm số điện thoại</button>`)}
              ${field('Mật khẩu mới', '<input type="password" name="password" pattern="[!-~]{8,200}" placeholder="Để trống nếu không đổi">')}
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
              ${field('Email', `<input value="${esc(u.account)}@hcmut.edu.vn" disabled>`)}
              ${field('Họ (Ho)', `<input name="ho" required value="${esc(u.ho)}">`)}
              ${field('Tên (Ten)', `<input name="ten" required value="${esc(u.ten)}">`)}
              ${field('Số điện thoại (đa trị)', `<div id="phone-list">${phonesHtml}</div><button class="btn btn-secondary btn-sm mt-1" type="button" data-add-phone="#phone-list">+ Thêm số điện thoại</button>`)}
              <div class="full">${field('Mật khẩu mới', '<input type="password" name="password" pattern="[!-~]{6,}" placeholder="Để trống nếu không đổi">', 'Ký tự ASCII từ 33 đến 126, áp dụng ngay cho lần đăng nhập kế tiếp')}</div>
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
    'lecturer/profile': { nav: 'profile', render: () => '' },
  };

  /* ---------- 7. Mount, Route Guard & Layout BK-LMS ---------- */
  /* TV6: load only authorized page data, then reuse the existing templates. */
  const apiRequest = (path, options) => {
    if (!window.LMS_API) return Promise.reject(new Error('Thiếu API client. Hãy mở trang qua server ứng dụng.'));
    return window.LMS_API.request(path, options);
  };
  function renderLiveLogin() {
    if (liveSession) {
      return `<div class="login-shell"><div class="login-box">
        <div class="login-logo-wrap">${brandImg('login-logo-img', 'BK-LMS')}</div>
        <h1 class="mb-3">BK-LMS</h1>
        <p class="mb-3">Bạn đang đăng nhập với tài khoản <strong>${esc(liveSession.name)}</strong>.</p>
        <div class="d-flex gap-2">
          <a class="btn btn-primary flex-grow-1" href="${CTX.root}${ROLES[liveSession.role].home}">Vào trang chủ</a>
          <button type="button" class="btn btn-secondary" data-logout>Đăng xuất</button>
        </div>
      </div></div>`;
    }
    return `<div class="login-shell"><div class="login-box">
      <div class="login-logo-wrap">${brandImg('login-logo-img', 'BK-LMS')}</div>
      <h1 class="mb-3">Đăng nhập BK-LMS</h1>
      <div id="login-error" class="alert alert-danger hidden" role="alert"></div>
      <form data-login data-next="${esc(qp('next'))}">
        <label for="login-user" class="form-label">Tên tài khoản / Email / Mã số</label>
        <input id="login-user" name="user" autocomplete="username" required>
        <label for="login-pass" class="form-label mt-3">Mật khẩu</label>
        <input id="login-pass" type="password" name="pass" autocomplete="current-password" required>
        <button class="btn btn-primary mt-3 w-100" type="submit">Đăng nhập</button>
      </form>
    </div>${
      liveSchemaKind === 'official'
        ? ''
        : '<p class="alert alert-info mt-3">Bản thử TV6 · dữ liệu MySQL thử nghiệm, chưa phải CSDL chính thức của nhóm. Tài khoản thử được ghi trong hướng dẫn chạy local.</p>'
    }</div>`;
  }
  function renderLiveProfile() {
    const u = liveSession.user;
    const isLect = CTX.role === 'lecturer' || u.roleKey === 'lecturer';
    const phoneRows = (u.phones.length ? u.phones : ['']).map((p, i) =>
      `<div class="phone-row"><input name="phone[]" value="${esc(p)}" pattern="(\\+84|0)[0-9]{9}" placeholder="+84901234567">${i ? '<button type="button" class="btn btn-link btn-sm text-danger" data-remove-phone>Xóa</button>' : ''}</div>`).join('');
    let secondaryCardHtml = '';
    if (isLect) {
      const clsRows = (liveData.classes || []).map((c) => {
        const cc = classKey(c.subject, c.term, c.name);
        return `<a class="fw-medium" href="${withClass('course.html', cc)}">${esc(c.subjectName || c.subject)} (${esc(c.subject)} · HK${esc(c.term)} · ${esc(c.name)})</a> <span class="muted">· ${sbadge(c.status)} · Sĩ số: <strong>${c.classCount ?? 0}</strong> SV</span>`;
      });
      secondaryCardHtml = card(
        `<h2>Các lớp đang phụ trách (${clsRows.length})</h2>` +
        list(clsRows, 'Hiện chưa được phân công lớp học phần nào.')
      );
    } else {
      const gpaInfo = liveData.gpa;
      if (gpaInfo) {
        const clsRows = (gpaInfo.classes || []).map((c) => {
          const cc = classKey(c.subject, c.term, c.name);
          return `<a class="fw-medium" href="${withClass('grades.html', cc)}">${esc(c.subjectName || c.subject)} (${esc(c.subject)} · HK${esc(c.term)} · ${esc(c.name)})</a> <span class="muted">· ${sbadge(c.status)} · Điểm TB: <strong>${fmt(c.average)}</strong></span>`;
        });
        secondaryCardHtml = card(
          `<h2>Kết quả học tập</h2>` +
          `<div class="kv"><span>GPA tích lũy (${gpaInfo.soLopDaCoDiem}/${gpaInfo.tongSoLopThamGia} lớp đã có điểm)</span><strong>${esc(gpaInfo.gpa)} / 10.00</strong></div>` +
          `<div class="mt-3">${list(clsRows, 'Chưa tham gia lớp học phần nào.')}</div>`
        );
      } else {
        secondaryCardHtml = card('<h2>Kết quả học tập</h2><p class="text-muted mb-0">Chưa có dữ liệu GPA.</p>');
      }
    }
    return head('Hồ sơ cá nhân') +
      '<div id="profile-error" class="alert alert-danger hidden" role="alert"></div>' +
      `<div class="profile-hero">
        ${brandImg('profile-avatar-img', u.name || `${u.ho} ${u.ten}`)}
        <div>
          <h2 class="h4 mb-1" style="border:0;padding:0">${esc(u.name || `${u.ho} ${u.ten}`)}</h2>
          <div class="muted">Tài khoản: ${code(u.account)} · ${isLect ? 'Mã giảng viên' : 'MSSV'}: ${code(u.code)} · ${esc(u.email)}</div>
        </div>
      </div>` +
      card(`<form id="form-profile"><div class="form-grid">
        ${field('Họ và tên đệm', `<input name="ho" required value="${esc(u.ho)}">`)}
        ${field('Tên', `<input name="ten" required value="${esc(u.ten)}">`)}
        ${field('Email', `<input value="${esc(u.email)}" disabled>`)}
        ${field('Số điện thoại', `<div id="phone-list">${phoneRows}</div><button type="button" class="btn btn-secondary btn-sm mt-1" data-add-phone="#phone-list">+ Thêm số điện thoại</button>`)}
        ${field('Mật khẩu mới', '<input type="password" name="password" autocomplete="new-password" pattern="[!-~]{8,200}" placeholder="Để trống nếu không đổi">', 'Từ 8 đến 200 ký tự ASCII không có khoảng trắng')}
        </div><div class="form-actions"><button type="submit" class="btn primary">Lưu thay đổi</button></div></form>`) +
      secondaryCardHtml;
  }
  function renderLiveClasses() {
    const isLect = CTX.role === 'lecturer';
    const sortMode = ssGet(SORT_KEY) || 'term';
    const viewMode = ssGet(VIEW_KEY) || 'card';
    const rawRows = (liveData.classes || []).map((c) => ({ ...c, code: classKey(c.subject, c.term, c.name) }));
    const rows = sortClasses(rawRows, sortMode);
    const terms = Array.from(new Set(rows.map((c) => c.term))).sort().reverse();
    const gridId = isLect ? 'grid-lect-courses' : 'grid-student-courses';
    const tableId = isLect ? 'tbl-lect-courses' : 'tbl-student-courses';
    const filterTarget = viewMode === 'card' ? `#${gridId}` : `#${tableId}`;

    const cardsHtml = rows.length
      ? `<div class="course-grid" id="${gridId}">${rows
          .map((c, idx) => {
            const cc = c.code;
            const subName = c.subjectName || c.subject;
            const searchStr = `${cc} ${c.subject} ${subName} ${c.name} ${c.teacherName || ''}`.toLowerCase();
            return `<article class="course-card" data-term="${esc(c.term)}" data-status="${esc(c.status)}" data-search="${esc(searchStr)}">
              <a class="course-banner pat-${idx % 4}" href="${withClass('course.html', cc)}" style="text-decoration:none">
                <span class="course-banner-tag">HK ${esc(c.term)} · ${esc(c.name)} · ${esc(c.status)}</span>
              </a>
              <div class="course-card-body">
                <div class="course-card-code">${
                  isLect
                    ? `${esc(c.subject)} · Sĩ số: ${c.classCount ?? 0} SV`
                    : `${esc(c.subject)}${c.teacherName ? ` · ${esc(c.teacherName)}` : ''}`
                }</div>
                <a class="course-card-title" href="${withClass('course.html', cc)}">${esc(subName)}</a>
                <div class="course-card-foot">
                  ${
                    isLect
                      ? `<span class="d-flex gap-2"><a href="${withClass('members.html', cc)}">Thành viên</a><a href="${withClass('submissions.html', cc)}">Chấm điểm</a></span>`
                      : `<span>Điểm TB: <strong>${fmt(c.average)}</strong></span>`
                  }
                  <a href="${withClass('course.html', cc)}">Vào lớp →</a>
                </div>
              </div>
            </article>`;
          })
          .join('')}</div>`
      : `<div class="bk-info-banner">${isLect ? 'Bạn chưa được phân công phụ trách lớp học nào.' : 'Bạn chưa tham gia lớp học nào.'}</div>`;

    const heads = isLect
      ? ['Môn học', 'Học kỳ', 'Lớp', 'Sĩ số', 'Trạng thái', 'Thao tác']
      : ['Môn học', 'Học kỳ', 'Lớp', 'Giảng viên', 'Trạng thái', 'Điểm TB', 'Thao tác'];
    const listHtml = table(
      heads,
      rows.map((c) => {
        const cc = c.code;
        const link = isLect
          ? btn('Vào lớp', 'sm', withClass('course.html', cc)) +
            ' ' +
            btn('Thành viên', 'sm', withClass('members.html', cc)) +
            ' ' +
            btn('Chấm điểm', 'sm', withClass('submissions.html', cc))
          : btn('Vào lớp', 'sm', withClass('course.html', cc)) +
            ' ' +
            btn('Điểm số', 'sm', withClass('grades.html', cc));
        return {
          attrs: ` data-term="${esc(c.term)}" data-status="${esc(c.status)}" data-search="${esc(`${cc} ${c.subject} ${c.subjectName || ''} ${c.name} ${c.teacherName || ''}`.toLowerCase())}"`,
          cells: isLect
            ? [`${code(c.subject)} ${esc(c.subjectName || '')}`, esc(c.term), code(c.name), c.classCount ?? 0, sbadge(c.status), link]
            : [`${code(c.subject)} ${esc(c.subjectName || '')}`, esc(c.term), code(c.name), esc(c.teacherName || '—'), sbadge(c.status), fmt(c.average), link],
        };
      }),
      { id: tableId, empty: isLect ? 'Bạn chưa được phân công phụ trách lớp học nào.' : 'Bạn chưa tham gia lớp học nào.' }
    );

    const mainCard = card(
      `<h2>${isLect ? 'Tổng quan lớp giảng dạy' : 'Tổng quan khóa học'} (${rows.length})</h2>` +
        `<div class="filter-bar mb-3">
          <select data-filter-attr="term" data-filter-target="${filterTarget}"><option value="">Tất cả học kỳ</option>${terms.map((t) => `<option value="${esc(t)}">Học kỳ ${esc(t)}</option>`).join('')}</select>
          <input data-filter-q="${filterTarget}" placeholder="Tìm kiếm khóa học...">
          <select data-sort-mode><option value="term"${sortMode === 'term' ? ' selected' : ''}>Sắp xếp: Học kỳ mới nhất</option><option value="name"${sortMode === 'name' ? ' selected' : ''}>Sắp xếp: Tên môn học</option><option value="code"${sortMode === 'code' ? ' selected' : ''}>Sắp xếp: Mã lớp</option></select>
          <select data-view-mode><option value="card"${viewMode === 'card' ? ' selected' : ''}>Hiển thị: Thẻ</option><option value="list"${viewMode === 'list' ? ' selected' : ''}>Hiển thị: Bảng</option></select>
        </div>` +
        (viewMode === 'card' ? cardsHtml : listHtml)
    );

    let sideCard = '';
    if (isLect) {
      const pending = liveData.lecturerPending || { items: [], totalPending: 0 };
      const pItems = pending.items || [];
      sideCard = card(
        `<h2>Bài nộp chờ chấm (${pending.totalPending || 0})</h2>` +
          (pItems.length
            ? pItems
                .map(
                  (it) => `<div class="bk-activity-row">
                    ${actIcon(it.loaiBaiTap === 'QUIZ' ? 'quiz' : 'assign')}
                    <div class="bk-act-main">
                      <a class="bk-act-name" href="${withClass('submissions.html?i=' + encodeURIComponent(it.maBaiTap), it.classCode)}">${esc(it.tenBaiTap)}</a>
                      <div class="bk-act-sub">${esc(it.maMon)} · HK${esc(it.hocKy)} · ${esc(it.tenLop)} · <strong>${it.soBaiChoCham}</strong> bài chờ chấm · Hạn: ${esc(it.hanNop)}</div>
                    </div>
                  </div>`
                )
                .join('')
            : '<p class="text-muted mb-0">Không có bài nộp nào đang chờ chấm điểm.</p>')
      );
    } else {
      const timeline = liveData.studentTimeline || [];
      sideCard = card(
        `<h2>Mốc thời gian (${timeline.length})</h2>` +
          (timeline.length
            ? timeline
                .map(
                  (it) => `<div class="bk-activity-row">
                    ${actIcon(it.loai === 'Quiz' ? 'quiz' : 'assign')}
                    <div class="bk-act-main">
                      <a class="bk-act-name" href="${withClass((it.loai === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(it.maBaiTap), it.classCode)}">${esc(it.tenBaiTap)}</a>
                      <div class="bk-act-sub">${esc(it.maMon)} · HK${esc(it.hocKy)} · ${esc(it.tenLop)} · Hạn: ${esc(it.hanNop)} (${it.trongSo}%) · ${sbadge(it.trangThai)}</div>
                    </div>
                  </div>`
                )
                .join('')
            : '<p class="text-muted mb-0">Không có bài tập hay quiz nào sắp đến hạn.</p>')
      );
    }

    return (
      head(
        isLect ? 'Các lớp đang dạy' : 'Các khoá học của tôi',
        isLect
          ? `Giảng viên ${esc(CTX.session.name)} · Mã GV ${code(CTX.session.code)}`
          : `Sinh viên ${esc(CTX.session.name)} · MSSV ${code(CTX.session.code)}`
      ) + `<div class="dash-grid">${mainCard}${sideCard}</div>`
    );
  }
  function renderLiveStudentGrades() {
    const c = cur();
    const s = subjectOf(c.subject);
    const mssv = CTX.session.code;
    const report = liveData.gradeReport || { items: [], diemTrungBinh: c.average ?? null, demoOnly: false };
    const items = report.items || [];
    const avg = report.diemTrungBinh != null ? Number(report.diemTrungBinh).toFixed(2) : '—';
    const avgPct = avg !== '—' ? `${(Number(avg) * 10).toFixed(1)} %` : '—';
    const totalW = items.reduce((sum, x) => sum + (Number(x.trongSo) || 0), 0);
    const rows = items.map((it) => {
      const pct = it.diem != null ? `${(Number(it.diem) * 10).toFixed(1)} %` : '—';
      const itemHref = withClass((it.loai === 'Quiz' ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(it.maBaiTap), c.code);
      return [
        `<div class="d-flex align-items-center gap-2">${actIcon(it.loai === 'Quiz' ? 'quiz' : 'assign')}<div><div class="muted" style="font-size:.72rem;text-transform:uppercase">${esc(it.loai)}</div><a class="fw-medium" href="${itemHref}">${esc(it.tenBaiTap)}</a></div></div>`,
        `${it.trongSo}%`,
        sbadge(it.trangThai),
        esc(it.thoiGian ?? '—'),
        fmt(it.diem),
        '0–10',
        pct,
      ];
    });
    if (items.length || avg !== '—') {
      rows.push({
        attrs: ' class="row-total"',
        cells: [`Σ Điểm trung bình môn — ${esc(s.name)} (${esc(c.name)})`, items.length ? `${totalW}%` : '—', '', '', avg, '0–10', avgPct],
      });
    }
    return (
      courseHead() +
      tabs('grades') +
      `<div class="d-flex align-items-center gap-3 mb-3">
        ${brandImg('profile-avatar-img sm', CTX.session.name)}
        <div>
          <div class="fw-bold" style="color:var(--bk-teal);font-size:1.08rem">${esc(CTX.session.name)}</div>
          <div class="muted">Báo cáo điểm · MSSV ${code(mssv)}</div>
        </div>
      </div>` +
      (report.demoOnly
        ? '<p class="alert alert-warning">Chế độ thử nghiệm hiện chỉ hiển thị điểm trung bình lớp.</p>'
        : '') +
      card(
        table(['Mục điểm', 'Trọng số', 'Trạng thái', 'Thời gian', 'Điểm', 'Khoảng', 'Phần trăm'], rows, { empty: 'Chưa có đầu điểm nào trong lớp này.' }) +
          '<p class="muted mt-2 mb-0">Điểm trung bình lớp được tính theo trọng số (%) các bài đã chấm.</p>'
      )
    );
  }
  function renderLiveLecturerGradebook() {
    const c = cur();
    const gb = liveData.classGradebook || { items: [], students: [], demoOnly: false };
    const items = gb.items || [];
    const students = gb.students || [];
    return (
      courseHead() +
      tabs('gradebook') +
      (gb.demoOnly
        ? '<p class="alert alert-warning">Chế độ thử nghiệm hiện chỉ hiển thị danh sách sinh viên và điểm trung bình lớp.</p>'
        : '') +
      card(
        `<h2>Bảng điểm lớp ${code(classLabel(c))}</h2>` +
          table(
            ['MSSV', 'Họ và tên', ...items.map((i) => `${esc(i.tenBaiTap)} (${i.trongSo}%)`), 'Điểm TB', ''],
            students.map((st) => [
              code(st.mssv),
              esc(st.hoTen),
              ...items.map((it) => fmt(st.diemThanhPhan ? st.diemThanhPhan[it.maBaiTap] : null)),
              `<strong>${fmt(st.diemTrungBinh)}</strong>`,
              btn('Chi tiết', 'sm', withClass('grade-detail.html?s=' + encodeURIComponent(st.mssv), c.code)),
            ]),
            { empty: 'Chưa có sinh viên trong lớp.' }
          )
      )
    );
  }
  function renderLiveLecturerGradeDetail() {
    const c = cur();
    const report = liveData.gradeReport || { studentInfo: null, items: [], diemTrungBinh: null, demoOnly: false };
    const st = report.studentInfo;
    if (!st) {
      return courseHead() + tabs('gradebook') + card('<p class="empty-state">Không tìm thấy sinh viên trong lớp này.</p>');
    }
    const items = report.items || [];
    const avg = report.diemTrungBinh != null ? Number(report.diemTrungBinh).toFixed(2) : '—';
    const totalW = items.reduce((sum, x) => sum + (Number(x.trongSo) || 0), 0);
    const rows = items.map((it) => [
      esc(it.tenBaiTap),
      esc(it.loai),
      `${it.trongSo}%`,
      sbadge(it.trangThai),
      esc(it.thoiGian ?? '—'),
      fmt(it.diem),
    ]);
    if (items.length || avg !== '—') {
      rows.push({
        attrs: ' class="row-total"',
        cells: [`Σ Điểm trung bình lớp (${classLabel(c)})`, '', items.length ? `${totalW}%` : '—', '', '', avg],
      });
    }
    return (
      head(
        `Chi tiết điểm của ${esc(st.hoTen)}`,
        `<span class="d-inline-flex align-items-center gap-2 mt-1">${brandImg('profile-avatar-img xs', st.hoTen)}<span>MSSV ${code(st.mssv)}${st.email ? ` · ${esc(st.email)}` : ''}</span></span>`,
        '',
        [['Bảng điểm', withClass('gradebook.html', c.code)]]
      ) +
      (report.demoOnly
        ? '<p class="alert alert-warning">Chế độ thử nghiệm hiện chỉ đọc điểm trung bình lớp.</p>'
        : '') +
      card(table(['Tên bài tập', 'Loại', 'Trọng số', 'Trạng thái', 'Thời gian', 'Điểm'], rows, { empty: 'Chưa có bài tập nào.' }))
    );
  }
  function fmtDtInput(v) {
    if (!v) return '';
    return String(v).trim().replace(' ', 'T').slice(0, 16);
  }
  function renderLiveLecturerAssignments() {
    const c = cur();
    const data = liveData.assignmentsData || { items: [], totalWeight: 0, demoOnly: false };
    const items = data.items || [];
    const totalW = Number(data.totalWeight ?? 0);
    const remainW = Math.max(0, Math.round((100 - totalW) * 100) / 100);
    const fType = qp('type', 'ALL').toUpperCase();
    const fKeyword = qp('keyword', '');
    const fSort = qp('sort', 'HAN_NOP').toUpperCase();

    return (
      courseHead() +
      tabs('assignments') +
      head(
        'Bài tập & Quiz',
        `Tổng trọng số hiện tại của lớp: <strong>${totalW}% / 100%</strong> (còn tối đa <strong>${remainW}%</strong>)` +
          (c.status === 'Đã kết thúc' ? ' · <span class="text-danger fw-medium">Lớp đã kết thúc — không thể thêm, sửa hoặc xóa bài tập</span>' : ''),
        btn('+ Tạo bài tập / quiz', 'primary', withClass('assignment-form.html', c.code))
      ) +
      (data.demoOnly
        ? '<p class="alert alert-warning">Chế độ thử nghiệm chưa hỗ trợ quản lý bài tập và quiz.</p>'
        : '') +
      '<div id="assignments-error" class="alert alert-danger hidden" role="alert"></div>' +
      card(
        `<form id="form-assignments-filter" class="filter-bar mb-3" data-class="${esc(c.code)}">
          <input name="keyword" value="${esc(fKeyword)}" placeholder="Tìm theo tên bài tập...">
          <select name="type">
            <option value="ALL"${fType === 'ALL' ? ' selected' : ''}>Tất cả loại bài</option>
            <option value="QUIZ"${fType === 'QUIZ' ? ' selected' : ''}>Quiz</option>
            <option value="BAI_NOP_FILE"${fType === 'BAI_NOP_FILE' ? ' selected' : ''}>Bài nộp file</option>
          </select>
          <select name="sort">
            <option value="HAN_NOP"${fSort === 'HAN_NOP' ? ' selected' : ''}>Sắp xếp: Hạn nộp tăng dần</option>
            <option value="THOI_GIAN_DANG"${fSort === 'THOI_GIAN_DANG' ? ' selected' : ''}>Sắp xếp: Thời gian đăng mới nhất</option>
            <option value="TRONG_SO"${fSort === 'TRONG_SO' ? ' selected' : ''}>Sắp xếp: Trọng số giảm dần</option>
            <option value="TEN_BAI_TAP"${fSort === 'TEN_BAI_TAP' ? ' selected' : ''}>Sắp xếp: Tên bài tập (A–Z)</option>
          </select>
          <button class="btn btn-secondary btn-sm" type="submit">Lọc</button>
          ${fKeyword || fType !== 'ALL' || fSort !== 'HAN_NOP' ? `<a class="btn btn-link btn-sm" href="${withClass('assignments.html', c.code)}">Đặt lại</a>` : ''}
        </form>` +
        table(
          ['Tên bài tập', 'Loại', 'Trọng số', 'Thời gian đăng', 'Hạn nộp', 'Tệp đính kèm / Cấu hình Quiz', 'Thao tác'],
          items.map((it) => {
            const isQuiz = it.loaiBaiTap === 'QUIZ';
            const quizMeta = isQuiz
              ? `${it.thoiLuong > 0 ? it.thoiLuong + ' phút' : 'Không giới hạn'}, ${it.soLanLamToiDa} lần, ${String(it.cachTinhDiem || '').toLowerCase()}`
              : '';
            const attMeta = it.tepDinhKem && it.tepDinhKem.length ? `Tệp: ${it.tepDinhKem.map((f) => renderFileBadgeOrLink(c, f)).join(' ')}` : '';
            const gradedBadge = it.daChamDiem ? '<div><span class="badge bg-info text-dark mt-1">Đã có điểm chấm</span></div>' : '';
              return [
              `<strong>${esc(it.tenBaiTap)}</strong>${gradedBadge}`,
              `<span class="text-nowrap">${esc(it.loaiLabel || (isQuiz ? 'Quiz' : 'Bài nộp file'))}</span>`,
              `${it.trongSo}%`,
              fmtTableDate(it.thoiGianDang),
              fmtTableDate(it.hanNop),
              [quizMeta ? esc(quizMeta) : '', attMeta].filter(Boolean).join('<br>') || '—',
              `<div class="table-actions">${
                btn('Chấm', 'sm', withClass('submissions.html?i=' + encodeURIComponent(it.maBaiTap), c.code)) +
                btn('Sửa', 'sm', withClass('assignment-form.html?mode=edit&i=' + encodeURIComponent(it.maBaiTap), c.code)) +
                `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-item="${esc(it.maBaiTap)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}" data-class="${esc(c.code)}">Xóa</button>`
              }</div>`,
            ];
          }),
          { empty: 'Lớp chưa có bài tập hoặc quiz nào khớp điều kiện.' }
        )
      )
    );
  }
  function renderLiveLecturerAssignmentForm() {
    const c = cur();
    const edit = qp('mode') === 'edit';
    const it = edit ? liveData.assignmentDetail : null;
    if (edit && !it) {
      return (
        head('Không tìm thấy bài tập', '', '', [['Bài tập & Quiz', withClass('assignments.html', c.code)]]) +
        card('<p class="text-danger mb-2">Không tìm thấy bài tập cần chỉnh sửa trong lớp học phần này.</p>' + btn('Quay lại danh sách', 'primary', withClass('assignments.html', c.code)))
      );
    }
    const isQuiz = !!it && it.loaiBaiTap === 'QUIZ';
    const data = liveData.assignmentsData || { totalWeight: 0, demoOnly: false };
    const totalW = Number(it?.tongTrongSoLop ?? data.totalWeight ?? 0);
    const otherW = edit ? Math.max(0, Math.round((totalW - Number(it.trongSo || 0)) * 100) / 100) : totalW;
    const maxAllowedW = Math.max(0, Math.round((100 - otherW) * 100) / 100);
    const defaultPosted = nowStr().replace(' ', 'T');
    return (
      head(
        it ? `Chỉnh sửa bài tập: ${esc(it.tenBaiTap)}` : 'Tạo bài tập / quiz mới',
        `Lớp ${code(classLabel(c))} · ${sbadge(c.status)} · Tổng trọng số hiện có: <strong>${totalW}%</strong> (bài này tối đa <strong>${maxAllowedW}%</strong>)`,
        '',
        [['Bài tập & Quiz', withClass('assignments.html', c.code)]]
      ) +
      (data.demoOnly
        ? '<p class="alert alert-warning">Chế độ thử nghiệm chưa hỗ trợ lưu bài tập và quiz.</p>'
        : '') +
      card(
        `<div id="assignment-form-error" class="alert alert-danger hidden" role="alert"></div>
        <form id="form-assignment" data-class="${esc(c.code)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}" data-edit-code="${it ? esc(it.maBaiTap) : ''}" data-edit-kind="${it ? esc(it.loaiBaiTap) : ''}">
          <div class="form-grid">
            ${field('Loại bài tập', `<select name="kind" data-switch${it ? ' disabled' : ''}><option value="file"${isQuiz ? '' : ' selected'}>Bài nộp file</option><option value="quiz"${isQuiz ? ' selected' : ''}>Quiz</option></select>`, it ? 'Không thể đổi loại bài tập sau khi đã tạo' : '')}
            <div class="full">${field('Tên bài tập', `<input name="name" required maxlength="255" placeholder="VD: Lab 3 - Tối ưu truy vấn SQL" value="${it ? esc(it.tenBaiTap) : ''}">`)}</div>
            <div class="full">${field('Mô tả / Đề bài', `<textarea class="form-control bk-autogrow" name="desc" rows="3" data-autogrow placeholder="Nhập yêu cầu bài tập hoặc hướng dẫn làm quiz...">${it ? esc(it.moTa || '') : ''}</textarea>`)}</div>
            ${field('Trọng số (%)', `<input type="number" name="weight" min="0.01" max="100" step="any" required value="${it ? esc(it.trongSo) : Math.min(20, maxAllowedW || 20)}">`, `Tổng trọng số các bài khác: ${otherW}% · Còn lại tối đa: ${maxAllowedW}%`)}
            ${field('Thời gian đăng', `<input type="datetime-local" name="posted" required value="${it ? fmtDtInput(it.thoiGianDang) : defaultPosted}">`)}
            ${field('Hạn nộp', `<input type="datetime-local" name="deadline" required value="${it ? fmtDtInput(it.hanNop) : ''}">`, 'Phải diễn ra sau thời gian đăng')}
            <div class="full">${field(
              'Tệp đính kèm',
              `<div id="att-list">${(it?.tepDinhKem || []).map((f) => renderAttachmentChipRow(c, 'attachment[]', f)).join('')}</div>` +
                '<input type="file" name="file" multiple data-file-stage="#att-list" data-stage-name="attachment[]">',
              'Chọn tệp từ máy (tối đa 5 MB/tệp). Các tệp đã chọn sẽ hiển thị ngay bên trên và có thể xóa trước khi lưu.'
            )}</div>
          </div>
          <div data-for="file" class="${isQuiz ? 'hidden' : ''}"><p class="muted">Sinh viên nộp tệp hoặc liên kết bài làm trực tuyến.</p></div>
          <div data-for="quiz" class="${isQuiz ? '' : 'hidden'}">
            <div class="form-grid">
              ${field('Thời lượng (phút)', `<input type="number" name="duration" min="0" step="1" placeholder="0 = không giới hạn" value="${isQuiz && it.thoiLuong != null ? esc(it.thoiLuong) : 0}">`, 'Nhập 0 nếu không giới hạn thời gian')}
              ${field('Số lần làm tối đa', `<input type="number" name="maxAttempts" min="1" step="1" required value="${isQuiz && it.soLanLamToiDa != null ? esc(it.soLanLamToiDa) : 1}">`)}
              ${field('Cách tính điểm', `<select name="scoring"><option value="Lần cao nhất"${isQuiz && it.cachTinhDiem === 'Lần cao nhất' ? ' selected' : ''}>Lần cao nhất</option><option value="Trung bình"${isQuiz && it.cachTinhDiem === 'Trung bình' ? ' selected' : ''}>Trung bình</option></select>`)}
            </div>
          </div>
          <div class="form-actions"><a class="btn" href="${withClass('assignments.html', c.code)}">Hủy</a><button class="btn primary" type="submit">${it ? 'Lưu thay đổi' : 'Tạo bài'}</button></div>
        </form>`
      )
    );
  }
  function renderLiveAdminDashboard() {
    const stats = liveData.adminDashboard;
    if (!stats) {
      return (
        head('Bảng điều khiển quản trị', '', btn('Tạo lớp học', 'primary', 'course-create.html') + btn('Tạo người dùng', 'teal', 'user-create.html')) +
        card(
          '<h2>Quản lý hệ thống</h2>' +
            list([
              '<a href="subjects.html">Quản lý Môn học</a>',
              '<a href="courses.html">Quản lý Lớp học phần</a>',
              '<a href="users.html">Quản lý Người dùng</a>',
            ])
        )
      );
    }
    const topRows = (stats.topClasses || []).map((c) => [
      code(c.subject),
      esc(c.term),
      code(c.name),
      esc(c.subjectName || c.subject),
      esc(c.teacherName || c.teacherCode || '—'),
      c.classCount ?? 0,
      fmt(c.avgScore),
      sbadge(c.status),
    ]);
    return (
      head(
        'Bảng điều khiển quản trị',
        `<span class="d-inline-flex align-items-center gap-2 mt-1">${brandImg('profile-avatar-img xs', CTX.session.name)}<span>Xin chào, <strong>${esc(CTX.session.name)}</strong></span></span>`,
        btn('Tạo lớp học', 'primary', 'course-create.html') + btn('Tạo người dùng', 'teal', 'user-create.html')
      ) +
      `<div class="stats-grid">
        ${statTile('Môn học', stats.subjects)}
        ${statTile('Lớp học phần', `${stats.classes} (${stats.activeClasses} đang học)`)}
        ${statTile('Lượt tham gia', stats.totalEnrollments)}
        ${statTile('Quản trị viên', stats.admins)}
        ${statTile('Giảng viên', stats.lecturers)}
        ${statTile('Sinh viên', stats.students)}
        ${statTile('Tài khoản bị khóa', stats.inactiveUsers)}
        ${!stats.demoOnly ? statTile('Bài chờ chấm', stats.pendingSubmissions) : ''}
      </div>` +
      `<div class="grid-2">` +
        card(
          '<h2>Quản lý danh mục & tài khoản</h2>' +
            list([
              '<a class="fw-medium" href="subjects.html">Quản lý Môn học</a> — tạo, cập nhật môn học và phân công quản trị viên phụ trách',
              '<a class="fw-medium" href="courses.html">Quản lý Lớp học phần</a> — theo dõi sĩ số, thống kê và quản lý lớp học',
              '<a class="fw-medium" href="users.html">Quản lý Người dùng</a> — quản lý Quản trị viên, Giảng viên và Sinh viên',
            ])
        ) +
        card(
          `<h2>Thống kê lớp học phần nổi bật</h2>` +
            table(['Mã môn', 'HK', 'Lớp', 'Môn học', 'Giảng viên', 'Sĩ số', 'Điểm TB', 'Trạng thái'], topRows, {
              empty: 'Chưa có lớp học phần nào.',
            }) +
            '<div class="mt-2"><a href="courses.html">Xem toàn bộ & lọc theo sĩ số →</a></div>'
        ) +
      `</div>`
    );
  }

  function renderLiveAdminCourses() {
    const data = liveData.adminClassesData || { classes: [], terms: [], demoOnly: false };
    const rows = data.classes || [];
    const terms = data.terms || [];
    const fTerm = qp('term', '');
    const fStatus = qp('status', '');
    const fKeyword = qp('keyword', '');
    const fMinSiSo = qp('minSiSo', '');
    const hasFilter = Boolean(fTerm || fStatus || fKeyword || (fMinSiSo !== '' && fMinSiSo !== '0'));

    return (
      head(
        'Quản lý Lớp học phần',
        'Theo dõi danh sách lớp học, giảng viên phụ trách, sĩ số và điểm trung bình theo học kỳ.',
        btn('+ Tạo lớp học', 'primary', 'course-create.html')
      ) +
      '<div id="courses-error" class="alert alert-danger hidden" role="alert"></div>' +
      card(
        `<form id="form-admin-courses-filter" class="filter-bar mb-3">
          <input name="keyword" value="${esc(fKeyword)}" placeholder="Tìm mã môn, tên môn, tên lớp, giảng viên...">
          <select name="term">
            <option value="">Tất cả học kỳ</option>
            ${terms.map((t) => `<option value="${esc(t)}"${fTerm === t ? ' selected' : ''}>Học kỳ ${esc(t)}</option>`).join('')}
          </select>
          <select name="status">
            <option value="">Mọi trạng thái</option>
            <option value="Đang học"${fStatus === 'Đang học' ? ' selected' : ''}>Đang học</option>
            <option value="Đã kết thúc"${fStatus === 'Đã kết thúc' ? ' selected' : ''}>Đã kết thúc</option>
          </select>
          <input type="number" name="minSiSo" min="0" step="1" value="${esc(fMinSiSo)}" placeholder="Sĩ số tối thiểu" title="Lọc các lớp có sĩ số tối thiểu" style="max-width:180px">
          <button class="btn btn-primary btn-sm" type="submit">Lọc</button>
          ${hasFilter ? '<a class="btn btn-link btn-sm" href="courses.html">Đặt lại</a>' : ''}
        </form>` +
        table(
          ['Mã môn', 'Học kỳ', 'Tên lớp', 'Môn học', 'Giảng viên phụ trách', 'Sĩ số', 'Điểm TB', 'Trạng thái', 'Thao tác'],
          rows.map((c) => {
            const editQs = new URLSearchParams({ c: c.code, subject: c.subject, term: c.term, name: c.name }).toString();
            return [
              code(c.subject),
              esc(c.term),
              code(c.name),
              esc(c.subjectName || c.subject),
              `${esc(c.teacherName || '—')} (${esc(c.teacherCode || '—')})`,
              `<strong>${c.classCount}</strong>`,
              fmt(c.avgScore),
              sbadge(c.status),
              `<div class="table-actions">${
                btn('Sửa', 'sm', 'course-edit.html?' + editQs) +
                `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-course="${esc(c.code)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}">Xóa</button>`
              }</div>`,
            ];
          }),
          { id: 'tbl-admin-courses', empty: 'Không tìm thấy lớp học phần nào khớp điều kiện lọc.' }
        )
      )
    );
  }

  function renderLiveAdminCourseCreate() {
    const lecturers = DB.users.filter((u) => u.roleKey === 'lecturer' || u.role === 'Giảng viên');
    const students = DB.users.filter((u) => u.roleKey === 'student' || u.role === 'Sinh viên');
    return (
      head(
        'Tạo lớp học phần mới',
        'Nhập thông tin lớp học phần, chọn giảng viên phụ trách và danh sách sinh viên tham gia.',
        '',
        [['Lớp học', 'courses.html']]
      ) +
      '<div id="course-form-error" class="alert alert-danger hidden" role="alert"></div>' +
      card(
        `<form id="form-course-create">
          <div id="step-1">
            <h2>Bước 1 / 2: Thông tin lớp học</h2>
            <div class="form-grid">
              <div class="full">${field('Môn học', `<select name="subject" required>${DB.subjects.map((s) => `<option value="${esc(s.code)}">${esc(s.code)} - ${esc(s.name)}</option>`).join('')}</select>`)}</div>
              ${field('Học kỳ', '<input name="term" value="261" placeholder="VD: 261" pattern="[A-Za-z0-9_-]{1,20}" required>', 'VD: 261 (HK1 năm học 2026–2027)')}
              ${field('Tên lớp', '<input name="name" placeholder="VD: A03" pattern="[A-Za-z0-9_-]{1,50}" required>', 'Duy nhất trong cùng (Môn học, Học kỳ)')}
              ${field('Trạng thái', '<select name="status"><option value="Đang học" selected>Đang học</option><option value="Đã kết thúc">Đã kết thúc</option></select>')}
            </div>
            <div class="form-actions"><a class="btn" href="courses.html">Hủy</a><button class="btn primary" type="button" data-course-next>Tiếp theo →</button></div>
          </div>
          <div id="step-2" class="hidden">
            <h2>Bước 2 / 2: Giảng viên phụ trách & Sinh viên tham gia</h2>
            <div class="form-grid">
              ${field('Giảng viên phụ trách', `<select name="teacherCode" required>${lecturers.map((u) => `<option value="${esc(u.code)}">${esc(u.code)} - ${esc(fullName(u))}</option>`).join('')}</select>`)}
              ${field('Sinh viên tham gia', `<select name="studentCodes" multiple size="6">${students.map((u) => `<option value="${esc(u.code)}">${esc(u.code)} - ${esc(fullName(u))} (${esc(u.status)})</option>`).join('')}</select>`, 'Giữ Ctrl để chọn nhiều sinh viên')}
            </div>
            <div class="form-actions">
              <button class="btn" type="button" data-show="#step-1" data-hide="#step-2">← Quay lại</button>
              <button class="btn primary" type="submit">Tạo lớp học</button>
            </div>
          </div>
        </form>`
      )
    );
  }

  function renderLiveAdminCourseEdit() {
    const c = liveData.classDetail;
    if (!c) {
      return (
        head('Chỉnh sửa lớp học', '', '', [['Lớp học', 'courses.html']]) +
        card('<p class="empty-state">Không tìm thấy lớp học phần cần chỉnh sửa.</p>' + btn('Quay lại danh sách', 'primary', 'courses.html'))
      );
    }
    const lecturers = DB.users.filter((u) => u.roleKey === 'lecturer' || u.role === 'Giảng viên');
    const students = DB.users.filter((u) => u.roleKey === 'student' || u.role === 'Sinh viên');
    const enrolledSet = new Set(c.studentCodes || []);
    return (
      head(
        `Chỉnh sửa lớp ${c.subject} · HK${c.term} · ${c.name}`,
        meta([
          ['Môn học', esc(c.subjectName || c.subject)],
          ['Sĩ số hiện tại', c.classCount ?? enrolledSet.size],
        ]),
        '',
        [['Lớp học', 'courses.html']]
      ) +
      '<div id="course-form-error" class="alert alert-danger hidden" role="alert"></div>' +
      card(
        `<form id="form-course-edit" data-code="${esc(c.code)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}">
          ${field('Môn học', `<input value="${esc(c.subject)} - ${esc(c.subjectName || c.subject)}" disabled>`)}
          ${field('Học kỳ', `<input value="${esc(c.term)}" disabled>`)}
          ${field('Tên lớp', `<input value="${esc(c.name)}" disabled>`)}
          ${field('Trạng thái', `<select name="status"><option value="Đang học"${c.status === 'Đang học' ? ' selected' : ''}>Đang học</option><option value="Đã kết thúc"${c.status === 'Đã kết thúc' ? ' selected' : ''}>Đã kết thúc</option></select>`)}
          ${field('Giảng viên phụ trách', `<select name="teacherCode" required>${lecturers.map((u) => `<option value="${esc(u.code)}"${u.code === c.teacherCode ? ' selected' : ''}>${esc(u.code)} - ${esc(fullName(u))}</option>`).join('')}</select>`)}
          ${field('Sinh viên tham gia', `<select name="studentCodes" multiple size="6">${students.map((u) => `<option value="${esc(u.code)}"${enrolledSet.has(u.code) ? ' selected' : ''}>${esc(u.code)} - ${esc(fullName(u))} (${esc(u.status)})</option>`).join('')}</select>`, 'Giữ Ctrl để thêm hoặc gỡ sinh viên')}
          <div class="form-actions"><a class="btn" href="courses.html">Hủy</a><button class="btn primary" type="submit">Lưu thay đổi</button></div>
        </form>`
      )
    );
  }

  function renderLiveLecturerMembers() {
    const c = cur();
    const data = liveData.classMembersData || { members: [] };
    const members = data.members || [];
    return (
      courseHead() +
      tabs('members') +
      card(
        `<h2>Danh sách sinh viên tham gia (${members.length})</h2>` +
          table(
            ['MSSV', 'Họ và tên', 'Email', 'Số điện thoại', 'Trạng thái', 'Điểm TB', ''],
            members.map((m) => [
              code(m.mssv),
              esc(m.hoTen),
              esc(m.email || '—'),
              (m.phones || []).length ? m.phones.map(esc).join('<br>') : '—',
              sbadge(m.status),
              fmt(m.diemTrungBinh),
              btn('Xem điểm', 'sm', withClass('grade-detail.html?s=' + encodeURIComponent(m.mssv), c.code)),
            ]),
            { empty: 'Lớp học phần chưa có sinh viên tham gia.' }
          )
      )
    );
  }

  function renderLiveStudentSubmit() {
    const c = cur();
    const data = liveData.fileSubmissionData || { assignment: null, submission: null, demoOnly: false };
    if (data.demoOnly) {
      return courseHead() + tabs('quizzes') + card('<p class="alert alert-warning mb-0">Chế độ <code>lms_tv6_demo</code> chưa có bảng BAI_TAP / NOP_BAI. Chạy với bản sao CO2014 để sử dụng chức năng Nộp bài (TV3).</p>');
    }
    const a = data.assignment;
    if (!a) {
      return courseHead() + tabs('quizzes') + card('<p class="empty-state">Lớp học phần chưa có bài tập nộp file nào.</p>');
    }
    const sub = data.submission || { trangThaiNop: 'Chưa nộp', thoiGianNop: null, diemSo: null, contents: [] };
    const done = sub.trangThaiNop !== 'Chưa nộp';
    const graded = sub.diemSo != null;
    const isActive = c.status === 'Đang học';
    const statusCellClass = done ? 'cell-ok' : 'cell-warn';
    const timeCellClass = sub.trangThaiNop === 'Nộp trễ' ? 'cell-late' : '';
    const attHtml = a.tepDinhKem && a.tepDinhKem.length
      ? `<div class="mt-2 d-flex flex-wrap align-items-center gap-1"><strong>Tệp đính kèm đề bài:</strong> ${a.tepDinhKem.map((f) => renderFileBadgeOrLink(c, f)).join(' ')}</div>`
      : '';

    return (
      head(`${actIcon('assign')} ${esc(a.tenBaiTap)}`, `Lớp ${code(classLabel(c))} · ${sbadge(c.status)}`, '', [['Bài tập & Quiz', withClass('quizzes.html', c.code)]]) +
      '<div id="submit-error" class="alert alert-danger hidden" role="alert"></div>' +
      `<div class="bk-info-box">
        <div class="bk-dates">
          <div><strong>Thời gian đăng:</strong> ${esc(a.thoiGianDang)}</div>
          <div><strong>Hạn nộp:</strong> ${esc(a.hanNop)} · <strong>Trọng số:</strong> ${a.trongSo}%</div>
        </div>
        <hr>
        <p class="mb-0" style="white-space:pre-wrap">${esc(a.moTa)}</p>
        ${attHtml}
      </div>` +
      `<div class="actions mb-3">
        ${isActive
          ? `<button class="btn btn-primary" type="button" data-show="#submit-form-card">${done ? 'Sửa bài làm' : 'Thêm bài nộp'}</button>`
          : '<span class="badge bg-secondary">Lớp đã kết thúc — không thể nộp hoặc chỉnh sửa</span>'}
        ${done && !graded && isActive
          ? `<button class="btn btn-danger" type="button" data-remove-submission="${esc(a.maBaiTap)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}" data-class="${esc(c.code)}">Loại bỏ bài nộp</button>`
          : ''}
        ${btn('Xem điểm của tôi', '', withClass('grades.html', c.code))}
      </div>` +
      `<h2 class="h3 mb-2" style="color:var(--bk-cobalt)">Trạng thái bài nộp</h2>
      <table class="bk-status-table mb-4">
        <tbody>
          <tr><th>Trạng thái nộp</th><td class="${statusCellClass}">${esc(sub.trangThaiNop)}</td></tr>
          <tr><th>Trạng thái chấm điểm</th><td class="${graded ? 'cell-ok' : ''}">${graded ? `Đã chấm điểm (${fmt(sub.diemSo)} / 10.00)` : 'Chưa chấm điểm'}</td></tr>
          <tr><th>Tình trạng hạn nộp</th><td class="${timeCellClass}">${sub.trangThaiNop === 'Nộp trễ' ? 'Bài tập đã nộp muộn sau Hạn nộp' : done ? 'Đã nộp đúng hạn' : `Hạn nộp: ${esc(a.hanNop)}`}</td></tr>
          <tr><th>Thời gian nộp</th><td>${esc(sub.thoiGianNop ?? '—')}</td></tr>
          <tr><th>Nội dung bài nộp</th><td>${sub.contents.length ? sub.contents.map((x) => renderFileBadgeOrLink(c, x)).join('<br>') : '—'}</td></tr>
        </tbody>
      </table>` +
      `<section class="card${done || !isActive ? ' hidden' : ''}" id="submit-form-card"><div class="card-body">
        <h2>${done ? 'Cập nhật bài nộp' : 'Nộp bài tập'}</h2>
        <form id="form-file-submit" data-class="${esc(c.code)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}" data-item="${esc(a.maBaiTap)}">
          ${(() => {
            const existingFiles = (sub.contents || []).filter((x) => isUploadedFileName(x));
            const existingLinks = (sub.contents || []).filter((x) => !isUploadedFileName(x));
            const filesHtml = existingFiles.map((f) => renderAttachmentChipRow(c, 'subFile[]', f)).join('');
            const linksHtml = existingLinks
              .map((l) => renderContentEditorRow(c, 'subLink[]', l, 'VD: https://github.com/... hoặc ghi chú bài nộp', { reorderable: false }))
              .join('');
            return (
              field(
                'Tệp bài nộp',
                `<div id="sub-file-list" class="mb-2">${filesHtml}</div>` +
                  '<input type="file" name="file" multiple data-file-stage="#sub-file-list" data-stage-name="subFile[]">',
              ) +
              field(
                'Liên kết / Ghi chú (tùy chọn)',
                `<div id="sub-link-list">${linksHtml}</div>` +
                  '<button class="btn btn-secondary btn-sm mt-1" type="button" data-add-content-row="#sub-link-list" data-row-name="subLink[]" data-row-ph="VD: https://github.com/... hoặc ghi chú bài nộp">+ Thêm liên kết / ghi chú</button>',
              )
            );
          })()}
          <p class="muted">Lưu ý: nộp sau hạn nộp (${esc(a.hanNop)}) sẽ ghi nhận trạng thái "Nộp trễ".</p>
          <div class="form-actions">
            ${done ? '<button class="btn" type="button" data-hide="#submit-form-card">Hủy</button>' : ''}
            <button class="btn primary" type="submit">${done ? 'Lưu thay đổi' : 'Nộp bài'}</button>
          </div>
        </form>
      </div></section>`
    );
  }

  function renderLiveStudentSubmitSuccess() {
    const c = cur();
    const data = liveData.fileSubmissionData || { assignment: null, submission: null, demoOnly: false };
    const a = data.assignment;
    const sub = data.submission;
    if (!a || !sub) {
      return courseHead() + card('<p class="empty-state">Không tìm thấy thông tin bài nộp.</p>' + btn('Về Bài tập & Quiz', 'primary', withClass('quizzes.html', c.code)));
    }
    return (
      head(`${actIcon('assign')} Nộp bài thành công`, esc(a.tenBaiTap), '', [['Bài tập & Quiz', withClass('quizzes.html', c.code)]]) +
      `<div class="alert alert-success" role="status">Bài nộp của bạn đã được ghi nhận và gửi tới giảng viên phụ trách.</div>` +
      `<table class="bk-status-table mb-3"><tbody>
        <tr><th>Bài tập</th><td>${esc(a.tenBaiTap)}</td></tr>
        <tr><th>Trạng thái nộp</th><td class="${sub.trangThaiNop === 'Nộp trễ' ? 'cell-late' : 'cell-ok'}">${esc(sub.trangThaiNop)}</td></tr>
        <tr><th>Thời gian nộp</th><td>${esc(sub.thoiGianNop ?? '—')}</td></tr>
        <tr><th>Nội dung bài nộp</th><td>${sub.contents.length ? sub.contents.map((x) => renderFileBadgeOrLink(c, x)).join('<br>') : '—'}</td></tr>
        <tr><th>Hạn nộp</th><td>${esc(a.hanNop)}</td></tr>
      </tbody></table>` +
      `<div class="actions">${btn('Xem trạng thái bài nộp', 'primary', withClass('submit.html?i=' + encodeURIComponent(a.maBaiTap), c.code))}${btn('Về danh sách bài tập', '', withClass('quizzes.html', c.code))}</div>`
    );
  }

  function renderLiveStudentQuizIntro() {
    const c = cur();
    const data = liveData.quizAttemptsData || { quiz: null, attempts: [], diemCuoi: null, attemptsLeft: 0, demoOnly: false };
    if (data.demoOnly) {
      return courseHead() + tabs('quizzes') + card('<p class="alert alert-warning mb-0">Chế độ thử nghiệm chưa hỗ trợ làm bài Quiz.</p>');
    }
    const q = data.quiz;
    if (!q) {
      return courseHead() + tabs('quizzes') + card('<p class="empty-state">Lớp học phần chưa có bài Quiz nào.</p>');
    }
    const attempts = data.attempts || [];
    const attemptsLeft = Number(data.attemptsLeft ?? 0);
    const isActive = c.status === 'Đang học';
    const justDone = qp('done') === '1';
    const attHtml = q.tepDinhKem && q.tepDinhKem.length
      ? `<div class="mt-2 d-flex flex-wrap align-items-center gap-1"><strong>Tệp đính kèm đề bài:</strong> ${q.tepDinhKem.map((f) => renderFileBadgeOrLink(c, f)).join(' ')}</div>`
      : '';

    return (
      head(
        `${actIcon('quiz')} ${esc(q.tenBaiTap)}`,
        `Lớp ${code(classLabel(c))} · ${sbadge(c.status)}`,
        '',
        [['Bài tập & Quiz', withClass('quizzes.html', c.code)]]
      ) +
      (justDone ? `<div class="alert alert-success" role="status">Đã hoàn thành lượt làm bài! Điểm tổng hợp hiện tại: <strong>${fmt(data.diemCuoi)} / 10.00</strong>.</div>` : '') +
      `<div class="bk-info-box">
        <div class="bk-dates">
          <div><strong>Thời gian đăng:</strong> ${esc(q.thoiGianDang)}</div>
          <div><strong>Hạn nộp:</strong> ${esc(q.hanNop)} · <strong>Trọng số:</strong> ${q.trongSo}%</div>
        </div>
        <hr>
        <p class="mb-2" style="white-space:pre-wrap">${esc(q.moTa)}</p>
        ${attHtml}
        <div class="muted mt-2">
          • Thời lượng: <strong>${q.thoiLuong > 0 ? q.thoiLuong + ' phút' : 'Không giới hạn'}</strong><br>
          • Số lần làm tối đa: <strong>${q.soLanLamToiDa}</strong> (đã làm ${attempts.length} lần, còn ${attemptsLeft} lần)<br>
          • Cách tính điểm: <strong>${esc(q.cachTinhDiem)}</strong>
        </div>
      </div>` +
      `<div class="actions mb-3">${
        attemptsLeft > 0 && isActive
          ? btn(attempts.length > 0 ? 'Làm lại bài kiểm tra' : 'Bắt đầu làm bài', 'primary', withClass('quiz.html?i=' + encodeURIComponent(q.maBaiTap), c.code))
          : `<span class="badge ${!isActive ? 'bg-secondary' : 'bg-warning text-dark'}">${!isActive ? 'Lớp đã kết thúc' : 'Đã hết lượt làm bài'}</span>`
      }${btn('Xem điểm của tôi', '', withClass('grades.html', c.code))}</div>` +
      card(
        `<h2>Lịch sử các lần làm bài</h2>` +
          (attempts.length
            ? table(
                ['Lần làm thứ', 'Thời gian bắt đầu', 'Nội dung bài làm', 'Điểm số'],
                attempts.map((a) => [a.lanLamThu, esc(a.thoiGianBatDau), esc(a.noiDungBaiLam), fmt(a.diemSo)])
              ) + `<div class="mt-2"><strong>Điểm tổng hợp (${esc(q.cachTinhDiem)}): ${fmt(data.diemCuoi)} / 10.00</strong></div>`
            : '<p class="text-muted mb-0">Bạn chưa thực hiện lần làm bài nào cho quiz này.</p>')
      )
    );
  }

  function renderLiveStudentQuiz() {
    const c = cur();
    const data = liveData.quizAttemptsData || { quiz: null, attempts: [], attemptsLeft: 0, demoOnly: false };
    if (data.demoOnly) {
      return courseHead() + card('<p class="alert alert-warning mb-0">Chế độ thử nghiệm chưa hỗ trợ làm bài Quiz.</p>');
    }
    const q = data.quiz;
    if (!q) {
      return courseHead() + card('<p class="empty-state">Không tìm thấy bài Quiz.</p>');
    }
    const attempts = data.attempts || [];
    const attemptsLeft = Number(data.attemptsLeft ?? 0);
    const isActive = c.status === 'Đang học';
    const startedAt = nowStr() + ':00';

    return (
      head(
        `${actIcon('quiz')} ${esc(q.tenBaiTap)}`,
        meta([['Lần làm thứ', attempts.length + 1], ['Giới hạn', `${attempts.length} / ${q.soLanLamToiDa}`], ['Hạn nộp', esc(q.hanNop)]]),
        '',
        [['Chi tiết quiz', withClass('quiz-intro.html?i=' + encodeURIComponent(q.maBaiTap), c.code)]]
      ) +
      '<div id="quiz-error" class="alert alert-danger hidden" role="alert"></div>' +
      (attemptsLeft <= 0 || !isActive
        ? `<div class="alert alert-warning" role="alert">${!isActive ? 'Lớp học phần đã kết thúc.' : `Bạn đã đạt số lần làm tối đa (${q.soLanLamToiDa} lần).`} Hệ thống sẽ không tiếp nhận thêm lượt làm mới.</div>`
        : '') +
      (q.thoiLuong > 0
        ? card(`<h2>Thời gian còn lại</h2><span class="timer" data-countdown data-seconds="${q.thoiLuong * 60}" data-auto-submit="#form-quiz-submit">${String(q.thoiLuong).padStart(2, '0')}:00</span>`)
        : card('<h2>Thời gian</h2><p class="mb-0">Không giới hạn thời gian</p>')) +
      card(
        `<h2>Đề bài Quiz</h2><p style="white-space:pre-wrap" class="mb-0">${esc(q.moTa)}</p>` +
          (q.tepDinhKem && q.tepDinhKem.length ? `<div class="mt-2 d-flex flex-wrap align-items-center gap-1 muted"><strong>Tệp đính kèm:</strong> ${q.tepDinhKem.map((f) => renderFileBadgeOrLink(c, f)).join(' ')}</div>` : '')
      ) +
      card(
        `<form id="form-quiz-submit" data-class="${esc(c.code)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}" data-item="${esc(q.maBaiTap)}">
          <h2>Bài làm của bạn</h2>
          <input type="hidden" name="startedAt" value="${esc(startedAt)}">
          ${field('Nội dung bài làm', '<textarea name="answer" rows="5" required placeholder="Nhập câu trả lời của bạn (VD: 1A-2C-3B-4D)..."></textarea>')}
          <div class="form-actions"><a class="btn" href="${withClass('quiz-intro.html?i=' + encodeURIComponent(q.maBaiTap), c.code)}">Hủy</a><button class="btn primary" type="submit">Kết thúc &amp; Nộp bài</button></div>
        </form>`
      )
    );
  }

  function renderLiveLecturerSubmissions() {
    const c = cur();
    const data = liveData.gradingData || { items: [], selected: null, rows: [], demoOnly: false };
    if (data.demoOnly) {
      return courseHead() + tabs('submissions') + card('<p class="alert alert-warning mb-0">Chế độ thử nghiệm chưa hỗ trợ chấm điểm bài nộp.</p>');
    }
    const items = data.items || [];
    const selected = data.selected;
    const rows = data.rows || [];
    if (!items.length || !selected) {
      return courseHead() + tabs('submissions') + card('<p class="empty-state">Lớp chưa có bài tập hoặc quiz nào để chấm điểm.</p>');
    }
    const isQuiz = selected.loaiBaiTap === 'QUIZ';

    return (
      courseHead() +
      tabs('submissions') +
      head(
        'Chấm điểm bài nộp & Quiz',
        meta([
          ['Bài tập', esc(selected.tenBaiTap)],
          ['Loại', esc(selected.loaiLabel)],
          ['Trọng số', `${selected.trongSo}%`],
          ['Hạn nộp', esc(selected.hanNop)],
        ])
      ) +
      '<div id="grading-error" class="alert alert-danger hidden" role="alert"></div>' +
      `<div class="filter-bar mb-3"><label class="muted mb-0">Chọn bài cần chấm:</label><select data-nav-select="${withClass('submissions.html', c.code)}" data-nav-param="i">${items
        .map((it) => `<option value="${esc(it.maBaiTap)}"${it.maBaiTap === selected.maBaiTap ? ' selected' : ''}>${esc(it.tenBaiTap)} (${esc(it.loaiLabel)}, ${it.trongSo}%)</option>`)
        .join('')}</select></div>` +
      card(
        `<form id="form-grades" data-class="${esc(c.code)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}" data-item="${esc(selected.maBaiTap)}">${table(
          isQuiz
            ? ['MSSV', 'Họ và tên', 'Trạng thái', 'Số lượt', 'Lần làm gần nhất', 'Điểm cuối', 'Nhập/Sửa điểm (0–10)', '']
            : ['MSSV', 'Họ và tên', 'Trạng thái nộp', 'Thời gian nộp', 'Nội dung bài nộp', 'Điểm (0–10)', ''],
          rows.map((st) => {
            if (isQuiz) {
              const last = st.latestAttempt;
              const summaryText = last
                ? `${esc(last.thoiGianBatDau)} — ${esc(last.noiDungBaiLam.slice(0, 38))}${last.noiDungBaiLam.length > 38 ? '…' : ''}`
                : '—';
              const inputVal = last && last.diemSo != null ? last.diemSo : (st.diemCuoi != null ? st.diemCuoi : '');
              return [
                code(st.mssv),
                esc(st.hoTen),
                sbadge(st.trangThai),
                `${st.attemptsCount} / ${st.maxAttempts}`,
                summaryText,
                `<strong>${fmt(st.diemCuoi)}</strong>`,
                `<input type="number" name="grade_${esc(st.mssv)}" data-grade-mssv="${esc(st.mssv)}" min="0" max="10" step="0.01" value="${esc(inputVal)}" style="width:104px">`,
                btn('Chi tiết', 'sm', withClass('grade-detail.html?s=' + encodeURIComponent(st.mssv), c.code)),
              ];
            }
            return [
              code(st.mssv),
              esc(st.hoTen),
              sbadge(st.trangThaiNop),
              esc(st.thoiGianNop ?? '—'),
              st.contents && st.contents.length ? st.contents.map((x) => renderFileBadgeOrLink(c, x)).join('<br>') : '—',
              `<input type="number" name="grade_${esc(st.mssv)}" data-grade-mssv="${esc(st.mssv)}" min="0" max="10" step="0.01" value="${st.diemSo != null ? esc(st.diemSo) : ''}" style="width:104px">`,
              btn('Chi tiết', 'sm', withClass('grade-detail.html?s=' + encodeURIComponent(st.mssv), c.code)),
            ];
          }),
          { empty: 'Lớp chưa có sinh viên.' }
        )}
        <p class="muted mt-2">Điểm trung bình lớp sẽ tự động cập nhật sau khi lưu.</p>
        <div class="form-actions"><button class="btn primary" type="submit">Lưu điểm</button> ${btn('Xem bảng điểm lớp', '', withClass('gradebook.html', c.code))}</div></form>`
      )
    );
  }

  /* ---------- Nội dung lớp học, Học liệu, Thông báo & Diễn đàn ---------- */
  function renderLiveCourseOverview() {
    const c = cur();
    const isLect = CTX.role === 'lecturer';
    const data = liveData.courseOverviewData || { announcements: [], materials: [], assignments: [], forums: [], totalWeight: 0, demoOnly: false };
    const anns = data.announcements || [];
    const mats = data.materials || [];
    const items = data.assignments || [];
    const forums = data.forums || [];

    const topBar = isLect
      ? `<div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <div class="actions">
            ${btn('+ Học liệu / thông báo', 'primary', withClass('material-form.html', c.code))}
            ${btn('+ Bài tập / quiz', 'teal', withClass('assignment-form.html', c.code))}
          </div>
          <button class="btn btn-link btn-sm" type="button" data-toggle-all-sections>Thu gọn toàn bộ</button>
        </div>`
      : `<div class="d-flex justify-content-end mb-2"><button class="btn btn-link btn-sm" type="button" data-toggle-all-sections>Thu gọn toàn bộ</button></div>`;

    return (
      courseHead() +
      tabs('course') +
      (data.demoOnly
        ? '<p class="alert alert-warning">Chế độ thử nghiệm chưa có đầy đủ nội dung lớp học.</p>'
        : '') +
      topBar +
      `<section class="bk-section">
        <div class="bk-section-head" data-toggle-section><span class="bk-chevron">▾</span><h3 class="bk-section-title">Chung &amp; Thông báo (${anns.length})</h3></div>
        <div class="bk-section-body">
          ${anns.length
            ? anns
                .map(
                  (a) => `<div class="bk-activity-row">
                    ${actIcon('announce')}
                    <div class="bk-act-main">
                      <a class="bk-act-name" href="${withClass(isLect ? 'materials.html' : 'announcements.html', c.code)}">${esc(a.title)}</a>
                      <div class="bk-act-sub">${(a.contents || []).map((line) => renderFileBadgeOrLink(c, line)).join(' · ')}</div>
                    </div>
                    ${isLect ? btn('Sửa', 'sm', withClass(`material-form.html?mode=edit&type=announcement&id=${encodeURIComponent(a.code)}`, c.code)) : ''}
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
                      <a class="bk-act-name" href="${withClass('materials.html', c.code)}">${esc(m.title)}</a>
                      <div class="bk-act-sub">${(m.contents || []).map((line) => renderFileBadgeOrLink(c, line)).join(' · ')}</div>
                    </div>
                    ${isLect ? btn('Sửa', 'sm', withClass(`material-form.html?mode=edit&type=material&id=${encodeURIComponent(m.code)}`, c.code)) : ''}
                  </div>`
                )
                .join('')
            : '<p class="text-muted my-2">Chưa có học liệu nào.</p>'}
        </div>
      </section>` +
      `<section class="bk-section">
        <div class="bk-section-head" data-toggle-section><span class="bk-chevron">▾</span><h3 class="bk-section-title">Bài tập &amp; Quiz (${items.length} · Tổng trọng số ${Number(data.totalWeight ?? 0)}%)</h3></div>
        <div class="bk-section-body">
          ${items.length
            ? items
                .map((it) => {
                  const isQuiz = it.loaiBaiTap === 'QUIZ';
                  const href = isLect
                    ? withClass('submissions.html?i=' + encodeURIComponent(it.maBaiTap), c.code)
                    : withClass((isQuiz ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(it.maBaiTap), c.code);
                  return `<div class="bk-activity-row">
                    ${actIcon(isQuiz ? 'quiz' : 'assign')}
                    <div class="bk-act-main">
                      <a class="bk-act-name" href="${href}">${esc(it.tenBaiTap)}</a>
                      <div class="bk-act-sub">${esc(it.loaiLabel || (isQuiz ? 'Quiz' : 'Bài nộp file'))} · Trọng số: <strong>${it.trongSo}%</strong> · Hạn nộp: ${esc(it.hanNop)}</div>
                    </div>
                    ${isLect
                      ? btn('Chấm', 'sm', withClass('submissions.html?i=' + encodeURIComponent(it.maBaiTap), c.code)) +
                        ' ' +
                        btn('Sửa', 'sm', withClass('assignment-form.html?mode=edit&i=' + encodeURIComponent(it.maBaiTap), c.code))
                      : btn('Mở', 'sm', href)}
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
                .map(
                  (f) => `<div class="bk-activity-row">
                    ${actIcon('forum')}
                    <div class="bk-act-main">
                      <a class="bk-act-name" href="${withClass('forum.html?f=' + encodeURIComponent(f.code), c.code)}">${esc(f.name)}</a>
                      <div class="bk-act-sub">${f.teacherName ? `Giảng viên: ${esc(f.teacherName)} · ` : ''}${f.postCount ?? 0} bài viết</div>
                    </div>
                    ${btn('Vào diễn đàn', 'sm', withClass('forum.html?f=' + encodeURIComponent(f.code), c.code))}
                  </div>`
                )
                .join('')
            : '<p class="text-muted my-2">Chưa có diễn đàn nào trong lớp.</p>'}
        </div>
      </section>`
    );
  }

  function renderLiveStudentQuizzes() {
    const c = cur();
    const data = liveData.assignmentsData || { items: [], totalWeight: 0, demoOnly: false };
    const items = data.items || [];
    const fType = qp('type', 'ALL').toUpperCase();
    const fKeyword = qp('keyword', '');
    const fSort = qp('sort', 'HAN_NOP').toUpperCase();

    return (
      courseHead() +
      tabs('quizzes') +
      (data.demoOnly
        ? '<p class="alert alert-warning">Chế độ thử nghiệm chưa hỗ trợ danh sách bài tập và quiz.</p>'
        : '') +
      card(
        `<h2>Danh sách Bài tập &amp; Quiz (${items.length} · Tổng trọng số ${Number(data.totalWeight ?? 0)}%)</h2>` +
          `<form id="form-student-quizzes-filter" class="filter-bar mb-3" data-class="${esc(c.code)}">
            <input name="keyword" value="${esc(fKeyword)}" placeholder="Tìm theo tên bài tập...">
            <select name="type">
              <option value="ALL"${fType === 'ALL' ? ' selected' : ''}>Tất cả loại bài</option>
              <option value="QUIZ"${fType === 'QUIZ' ? ' selected' : ''}>Quiz</option>
              <option value="BAI_NOP_FILE"${fType === 'BAI_NOP_FILE' ? ' selected' : ''}>Bài nộp file</option>
            </select>
            <select name="sort">
              <option value="HAN_NOP"${fSort === 'HAN_NOP' ? ' selected' : ''}>Sắp xếp: Hạn nộp tăng dần</option>
              <option value="THOI_GIAN_DANG"${fSort === 'THOI_GIAN_DANG' ? ' selected' : ''}>Sắp xếp: Thời gian đăng mới nhất</option>
              <option value="TRONG_SO"${fSort === 'TRONG_SO' ? ' selected' : ''}>Sắp xếp: Trọng số giảm dần</option>
              <option value="TEN_BAI_TAP"${fSort === 'TEN_BAI_TAP' ? ' selected' : ''}>Sắp xếp: Tên bài tập (A–Z)</option>
            </select>
            <button class="btn btn-secondary btn-sm" type="submit">Lọc</button>
            ${fKeyword || fType !== 'ALL' || fSort !== 'HAN_NOP' ? `<a class="btn btn-link btn-sm" href="${withClass('quizzes.html', c.code)}">Đặt lại</a>` : ''}
          </form>` +
          table(
            ['Tên bài tập', 'Loại', 'Trọng số', 'Thời gian đăng', 'Hạn nộp', 'Thông tin thêm', 'Thao tác'],
            items.map((it) => {
              const isQuiz = it.loaiBaiTap === 'QUIZ';
              const href = withClass((isQuiz ? 'quiz-intro.html?i=' : 'submit.html?i=') + encodeURIComponent(it.maBaiTap), c.code);
              const extra = isQuiz
                ? `${it.thoiLuong > 0 ? it.thoiLuong + ' phút' : 'Không giới hạn'} · Tối đa ${it.soLanLamToiDa} lần · ${esc(it.cachTinhDiem || '')}`
                : (it.tepDinhKem && it.tepDinhKem.length ? `Tệp: ${it.tepDinhKem.map((f) => renderFileBadgeOrLink(c, f)).join(' ')}` : 'Nộp tệp/liên kết');
              return [
                `<a class="fw-medium" href="${href}">${esc(it.tenBaiTap)}</a>`,
                `<span class="text-nowrap">${esc(it.loaiLabel || (isQuiz ? 'Quiz' : 'Bài nộp file'))}</span>`,
                `${it.trongSo}%`,
                fmtTableDate(it.thoiGianDang),
                fmtTableDate(it.hanNop),
                extra,
                btn(isQuiz ? 'Vào Quiz' : 'Nộp bài', 'sm', href),
              ];
            }),
            { empty: 'Không có bài tập hoặc quiz nào khớp điều kiện lọc.' }
          )
      )
    );
  }

  function renderLiveStudentMaterials() {
    const c = cur();
    const data = liveData.materialsData || { materials: [], demoOnly: false };
    const mats = data.materials || [];
    const firstDownloadable = (contents) => (contents || []).find((line) => isDownloadableFileName(line));
    return (
      courseHead() +
      tabs('materials') +
      (data.demoOnly
        ? '<p class="alert alert-warning">Chế độ thử nghiệm chưa hỗ trợ danh sách học liệu.</p>'
        : '') +
      card(
        `<h2>Học liệu lớp học (${mats.length})</h2>` +
          table(
            ['Tiêu đề', 'Nội dung / Tài liệu', 'Giảng viên đăng', 'Tải về'],
            mats.map((m) => {
              const dlItem = firstDownloadable(m.contents);
              const dlCell = dlItem
                ? (/^https?:\/\//i.test(dlItem)
                    ? `<a class="btn btn-outline-primary btn-sm" href="${esc(dlItem)}" target="_blank" rel="noopener noreferrer">Mở liên kết</a>`
                    : `<a class="btn btn-outline-primary btn-sm" href="${esc(fileDownloadUrl(c, dlItem))}" download="${esc(dlItem)}">Tải tệp</a>`)
                : '<span class="text-muted">—</span>';
              return [
                `<strong>${esc(m.title)}</strong>`,
                (m.contents || []).map((line) => renderFileBadgeOrLink(c, line)).join('<br>') || '—',
                esc(m.teacherName || m.teacherCode || '—'),
                dlCell,
              ];
            }),
            { empty: 'Lớp chưa có học liệu nào.' }
          )
      )
    );
  }

  function renderLiveStudentAnnouncements() {
    const c = cur();
    const data = liveData.announcementsData || { announcements: [], demoOnly: false };
    const anns = data.announcements || [];
    return (
      courseHead() +
      tabs('announcements') +
      (data.demoOnly
        ? '<p class="alert alert-warning">Chế độ thử nghiệm chưa hỗ trợ danh sách thông báo.</p>'
        : '') +
      card(
        `<h2>Thông báo lớp học (${anns.length})</h2>` +
          (anns.length
            ? anns
                .map(
                  (a) => `<div class="post">
                    <strong>${esc(a.title)}</strong>
                    <div class="muted">Đăng bởi ${esc(a.teacherName || a.teacherCode || '—')}</div>
                    ${(a.contents || []).map((line) => `<div class="mb-1 mt-1" style="white-space:pre-wrap">${renderFileBadgeOrLink(c, line)}</div>`).join('')}
                  </div>`
                )
                .join('')
            : '<div class="bk-info-banner">Lớp chưa có thông báo nào.</div>')
      )
    );
  }

  function renderLiveLecturerMaterials() {
    const c = cur();
    const matData = liveData.materialsData || { materials: [], demoOnly: false };
    const annData = liveData.announcementsData || { announcements: [], demoOnly: false };
    const mats = matData.materials || [];
    const anns = annData.announcements || [];
    return (
      courseHead() +
      tabs('materials') +
      head(
        'Học liệu &amp; thông báo',
        'Đăng tải tài liệu bài giảng và thông báo cho sinh viên trong lớp.',
        btn('+ Tạo học liệu / thông báo', 'primary', withClass('material-form.html', c.code))
      ) +
      (matData.demoOnly || annData.demoOnly
        ? '<p class="alert alert-warning">Chế độ thử nghiệm chưa hỗ trợ tạo hoặc chỉnh sửa học liệu và thông báo.</p>'
        : '') +
      '<div id="materials-error" class="alert alert-danger hidden" role="alert"></div>' +
      card(
        `<h2>Học liệu (${mats.length})</h2>` +
          table(
            ['Tiêu đề', 'Nội dung / Tệp', 'Giảng viên đăng', 'Thao tác'],
            mats.map((m) => [
              `<strong>${esc(m.title)}</strong>`,
              (m.contents || []).map((line) => renderFileBadgeOrLink(c, line)).join('<br>') || '—',
              esc(m.teacherName || m.teacherCode || '—'),
              `<div class="table-actions">${
                btn('Sửa', 'sm', withClass(`material-form.html?mode=edit&type=material&id=${encodeURIComponent(m.code)}`, c.code)) +
                `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-material="${esc(m.code)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}" data-class="${esc(c.code)}">Xóa</button>`
              }</div>`,
            ]),
            { empty: 'Chưa có học liệu nào.' }
          )
      ) +
      card(
        `<h2>Thông báo (${anns.length})</h2>` +
          table(
            ['Tiêu đề', 'Nội dung / Tệp', 'Giảng viên đăng', 'Thao tác'],
            anns.map((a) => [
              `<strong>${esc(a.title)}</strong>`,
              (a.contents || []).map((line) => renderFileBadgeOrLink(c, line)).join('<br>') || '—',
              esc(a.teacherName || a.teacherCode || '—'),
              `<div class="table-actions">${
                btn('Sửa', 'sm', withClass(`material-form.html?mode=edit&type=announcement&id=${encodeURIComponent(a.code)}`, c.code)) +
                `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-announcement="${esc(a.code)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}" data-class="${esc(c.code)}">Xóa</button>`
              }</div>`,
            ]),
            { empty: 'Chưa có thông báo nào.' }
          )
      )
    );
  }

  function renderLiveLecturerMaterialForm() {
    const c = cur();
    const edit = qp('mode') === 'edit';
    const kind = qp('type', 'material') === 'announcement' ? 'announcement' : 'material';
    const id = qp('id', '');
    const mats = (liveData.materialsData && liveData.materialsData.materials) || [];
    const anns = (liveData.announcementsData && liveData.announcementsData.announcements) || [];
    const existing = edit
      ? (kind === 'announcement' ? anns.find((x) => x.code === id) : mats.find((x) => x.code === id)) || null
      : null;
    const isAnn = kind === 'announcement';

    return (
      head(
        existing ? `Chỉnh sửa ${isAnn ? 'thông báo' : 'học liệu'}: ${esc(existing.title)}` : 'Tạo học liệu / thông báo',
        `Lớp ${code(classLabel(c))}`,
        '',
        [['Học liệu & thông báo', withClass('materials.html', c.code)]]
      ) +
      '<div id="content-form-error" class="alert alert-danger hidden" role="alert"></div>' +
      card(
        `<form id="form-material" data-class="${esc(c.code)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}" data-edit-id="${existing ? esc(existing.code) : ''}" data-edit-type="${existing ? esc(kind) : ''}"><div class="form-grid">
          ${field('Loại', `<select name="type"${existing ? ' disabled' : ''}><option value="material"${!isAnn ? ' selected' : ''}>Học liệu</option><option value="announcement"${isAnn ? ' selected' : ''}>Thông báo</option></select>`)}
          <div class="full">${field('Tiêu đề', `<input name="title" required value="${existing ? esc(existing.title) : ''}" placeholder="Nhập tiêu đề học liệu hoặc thông báo">`)}</div>
          <div class="full">${field(
            'Nội dung',
            `<div id="mat-content-list" data-reorder-list>${(existing && existing.contents.length ? existing.contents : [''])
              .map((line) => renderContentEditorRow(c, 'content[]', line, 'Nhập nội dung hoặc đường dẫn (tối đa 500 ký tự)...', { reorderable: true, maxlength: 500 }))
              .join('')}</div>` +
              '<button class="btn btn-secondary btn-sm mt-1" type="button" data-add-content-row="#mat-content-list" data-row-name="content[]" data-row-ph="Nhập nội dung hoặc đường dẫn (tối đa 500 ký tự)..." data-row-reorder="1">+ Thêm mục</button>',
          )}</div>
          <div class="full">${field('Chọn thêm tệp từ máy (tùy chọn)', '<input type="file" name="file" multiple data-file-stage="#mat-content-list" data-stage-name="content[]" data-stage-reorder="1">')}</div>
        </div>
        <div class="form-actions"><a class="btn" href="${withClass('materials.html', c.code)}">Hủy</a><button class="btn primary" type="submit">${existing ? 'Lưu thay đổi' : 'Đăng'}</button></div>
        </form>`
      )
    );
  }

  function formatPostAuthor(p) {
    return `${p.authorName || p.authorCode || '—'} (${p.authorRole || ''})`;
  }

  function countDescendants(rootCode, allPosts) {
    const seen = new Set();
    const q = [rootCode];
    while (q.length) {
      const curId = q.shift();
      for (const item of allPosts) {
        if (item.parentCode === curId && !seen.has(item.code)) {
          seen.add(item.code);
          q.push(item.code);
        }
      }
    }
    return seen.size;
  }

  function renderLiveForum() {
    const c = cur();
    const lect = CTX.role === 'lecturer';
    const ownAcc = CTX.session?.account || '';
    const data = liveData.forumsData || { forums: [], activeForum: null, posts: [], demoOnly: false };
    const forums = data.forums || [];
    const activeForum = data.activeForum || forums[0] || null;
    const allPosts = data.posts || [];
    const roots = allPosts.filter((p) => !p.parentCode);

    return (
      courseHead() +
      tabs('forum') +
      head(
        `${actIcon('forum')} ${activeForum ? esc(activeForum.name) : 'Diễn đàn thảo luận'}`,
        meta([
          ...(activeForum && (activeForum.teacherName || activeForum.teacherCode)
            ? [['Giảng viên tạo', esc(activeForum.teacherName || activeForum.teacherCode)]]
            : []),
          ['Số diễn đàn', forums.length],
          ['Chủ đề thảo luận', roots.length],
        ])
      ) +
      (data.demoOnly
        ? '<p class="alert alert-warning">Chế độ thử nghiệm chưa hỗ trợ diễn đàn thảo luận.</p>'
        : '') +
      '<div id="forum-error" class="alert alert-danger hidden" role="alert"></div>' +
      `<div class="filter-bar">
        <input data-filter-q="#tbl-forum-posts" placeholder="Tìm kiếm chủ đề thảo luận...">
        ${forums.length > 1
          ? `<select data-nav-select="${withClass('forum.html', c.code)}" data-nav-param="f">${forums
              .map((f) => `<option value="${esc(f.code)}"${activeForum && f.code === activeForum.code ? ' selected' : ''}>${esc(f.name)}</option>`)
              .join('')}</select>`
          : ''}
        ${activeForum ? '<button class="btn btn-teal" type="button" data-show="#new-thread">Thêm chủ đề mới</button>' : ''}
        ${lect ? '<button class="btn btn-primary" type="button" data-show="#new-forum">Tạo forum mới</button>' : ''}
      </div>` +
      (lect
        ? `<section class="card hidden" id="new-forum"><div class="card-body"><h2>Tạo diễn đàn mới cho lớp ${code(classLabel(c))}</h2><form id="form-new-forum" data-class="${esc(c.code)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}">
            ${field('Tên diễn đàn', '<input name="name" required placeholder="VD: Thảo luận bài tập lớn">')}
            <div class="form-actions"><button class="btn" type="button" data-hide="#new-forum">Hủy</button><button class="btn primary" type="submit">Tạo diễn đàn</button></div>
          </form></div></section>`
        : '') +
      (activeForum
        ? `<section class="card hidden" id="new-thread"><div class="card-body"><h2>Đăng chủ đề mới vào ${esc(activeForum.name)}</h2><form id="form-new-thread" data-class="${esc(c.code)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}" data-forum="${esc(activeForum.code)}">
            ${field('Tiêu đề bài viết', '<input name="title" required placeholder="Nhập tiêu đề bài viết">')}
            ${field('Nội dung', '<textarea name="content" rows="4" required placeholder="Nội dung bài viết..."></textarea>')}
            <div class="form-actions"><button class="btn" type="button" data-hide="#new-thread">Hủy</button><button class="btn primary" type="submit">Đăng bài viết</button></div>
          </form></div></section>`
        : '') +
      (roots.length
        ? card(
            table(
              ['Chủ đề thảo luận', 'Người đăng', 'Phản hồi', 'Thời gian đăng', 'Thao tác'],
              roots.map((p) => {
                const replyCount = countDescendants(p.code, allPosts);
                const canDelete = lect || (p.authorAccount && p.authorAccount === ownAcc);
                const href = withClass(`forum-post.html?f=${encodeURIComponent(p.forum)}&p=${encodeURIComponent(p.code)}`, c.code);
                const actions = `<div class="table-actions">${
                  btn('Xem', 'sm', href) +
                  (canDelete
                    ? `<button class="btn btn-link btn-sm px-1 text-danger" type="button" data-delete-post="${esc(p.code)}" data-forum="${esc(p.forum)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}">Xóa</button>`
                    : '')
                }</div>`;
                return {
                  attrs: ` data-search="${esc(`${p.code} ${p.title} ${formatPostAuthor(p)}`.toLowerCase())}"`,
                  cells: [
                    `<a class="fw-medium" href="${href}">${esc(p.title)}</a>`,
                    esc(formatPostAuthor(p)),
                    replyCount,
                    esc(p.time || '—'),
                    actions,
                  ],
                };
              }),
              { id: 'tbl-forum-posts' }
            )
          )
        : '<div class="bk-info-banner">Chưa có chủ đề thảo luận nào trong diễn đàn này.</div>')
    );
  }

  function postSnippet(p, maxLen = 52) {
    const clean = String(p?.content || p?.noiDung || '').replace(/\s+/g, ' ').trim();
    if (!clean) return String(p?.title || '').slice(0, maxLen);
    return clean.length > maxLen ? `${clean.slice(0, maxLen - 1).trimEnd()}…` : clean;
  }

  function shortPostTime(raw) {
    const s = String(raw || '').trim();
    const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(s);
    return m ? `${m[1]} ${m[2]}` : s;
  }

  function renderLiveForumPost() {
    const c = cur();
    const data = liveData.forumPostData;
    if (!data || !data.post) {
      return (
        courseHead() +
        tabs('forum') +
        crumb(withClass('forum.html', c.code), 'Diễn đàn') +
        card('<p class="empty-state">Không tìm thấy bài viết này trong diễn đàn.</p>')
      );
    }
    const root = data.post;
    const forumObj = data.forum;
    const replies = data.replies || [];
    const ownAcc = CTX.session?.account || '';
    const isLect = CTX.role === 'lecturer';
    const forumHref = withClass('forum.html?f=' + encodeURIComponent(root.forum), c.code);
    const editLink = (p) =>
      p.authorAccount && p.authorAccount === ownAcc
        ? ` · <a href="${withClass(`forum-post-edit.html?f=${encodeURIComponent(p.forum)}&p=${encodeURIComponent(p.code)}&root=${encodeURIComponent(root.code)}`, c.code)}">Chỉnh sửa</a>`
        : '';
    const delLink = (p, afterHref = '') =>
      isLect || (p.authorAccount && p.authorAccount === ownAcc)
        ? ` · <button class="btn btn-link btn-sm px-0 text-danger" type="button" data-delete-post="${esc(p.code)}" data-forum="${esc(p.forum)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}"${afterHref ? ` data-after="${esc(afterHref)}"` : ''}>Xóa</button>`
        : '';
    const replyBtn = (p, label = 'Phản hồi') =>
      `<button class="btn btn-link btn-sm px-0" type="button" data-reply-to="${esc(p.code)}" data-reply-author="${esc(p.authorName || p.authorCode || '')}" data-reply-title="${esc(p.title)}" data-reply-snippet="${esc(postSnippet(p, 58))}">${label}</button>`;

    // Dựng cây phản hồi cha-con chuẩn (mỗi nhánh gom trọn bên dưới bài cha của nó)
    const postByCode = new Map([[root.code, root]]);
    replies.forEach((r) => postByCode.set(r.code, r));

    const childrenMap = new Map();
    replies.forEach((r) => {
      const parentId = r.parentCode && postByCode.has(r.parentCode) ? r.parentCode : root.code;
      if (!childrenMap.has(parentId)) childrenMap.set(parentId, []);
      childrenMap.get(parentId).push(r);
    });
    const cmpPosts = (a, b) =>
      String(a.time || '').localeCompare(String(b.time || '')) || String(a.code || '').localeCompare(String(b.code || ''));
    childrenMap.forEach((kids) => kids.sort(cmpPosts));

    const visitedTree = new Set([root.code]);
    const flatTreeOptions = [{ node: root, depth: 0 }];
    function collectOptions(parentId, depth) {
      for (const child of childrenMap.get(parentId) || []) {
        if (visitedTree.has(child.code)) continue;
        visitedTree.add(child.code);
        flatTreeOptions.push({ node: child, depth });
        collectOptions(child.code, depth + 1);
      }
    }
    collectOptions(root.code, 1);

    const renderedNodes = new Set([root.code]);
    function renderReplyNode(node, depth) {
      if (renderedNodes.has(node.code)) return '';
      renderedNodes.add(node.code);
      const parentItem = node.parentCode ? postByCode.get(node.parentCode) : null;
      const showRef = Boolean(parentItem && parentItem.code !== root.code);
      const kids = childrenMap.get(node.code) || [];
      const kidsHtml = kids.length
        ? `<div class="forum-thread-children${depth >= 4 ? ' is-max-depth' : ''}">${kids.map((k) => renderReplyNode(k, depth + 1)).join('')}</div>`
        : '';
      return `<div class="forum-thread-node" data-depth="${depth}" data-post-code="${esc(node.code)}" data-parent-code="${esc(node.parentCode || root.code)}">
        <div class="forum-thread-card" id="post-${esc(node.code)}">
          <div class="d-flex align-items-start gap-2">
            ${brandImg('profile-avatar-img xs', formatPostAuthor(node))}
            <div class="flex-grow-1 min-w-0">
              <div class="d-flex flex-wrap align-items-center gap-1">
                <strong>${esc(node.title)}</strong>
                ${showRef
                  ? `<a class="bk-reply-ref" href="#post-${esc(parentItem.code)}" data-jump-post="${esc(parentItem.code)}" title="Nhấn để xem bài viết được phản hồi">↳ Phản hồi ${esc(parentItem.authorName || parentItem.authorCode || '')}${parentItem.time ? ` (${esc(shortPostTime(parentItem.time))})` : ''}: “${esc(postSnippet(parentItem, 40))}”</a>`
                  : ''}
              </div>
              <div class="muted">${esc(formatPostAuthor(node))} đăng lúc ${esc(node.time || '—')} · ${replyBtn(node)}${editLink(node)}${delLink(node)}</div>
              <p class="mb-0 mt-1" style="white-space:pre-wrap">${esc(node.content)}</p>
            </div>
          </div>
        </div>
        ${kidsHtml}
      </div>`;
    }

    const topReplies = childrenMap.get(root.code) || [];
    const repliesTreeHtml = topReplies.length
      ? `<div class="forum-thread-tree">${topReplies.map((r) => renderReplyNode(r, 1)).join('')}</div>`
      : '<p class="text-muted mb-0">Chưa có phản hồi nào.</p>';

    return (
      head(
        `${actIcon('forum')} ${esc(root.title)}`,
        meta([
          ['Diễn đàn', forumObj ? esc(forumObj.name) : 'Diễn đàn chung'],
          ['Người đăng', esc(formatPostAuthor(root))],
          ['Đăng lúc', esc(root.time || '—')],
        ]),
        (root.authorAccount && root.authorAccount === ownAcc
          ? btn('Chỉnh sửa bài viết', '', withClass(`forum-post-edit.html?f=${encodeURIComponent(root.forum)}&p=${encodeURIComponent(root.code)}&root=${encodeURIComponent(root.code)}`, c.code))
          : '') +
          (isLect || (root.authorAccount && root.authorAccount === ownAcc)
            ? ` <button class="btn btn-outline-danger" type="button" data-delete-post="${esc(root.code)}" data-forum="${esc(root.forum)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}" data-after="${esc(forumHref)}">Xóa chủ đề</button>`
            : ''),
        [[forumObj ? forumObj.name : 'Diễn đàn', forumHref]]
      ) +
      '<div id="forum-error" class="alert alert-danger hidden" role="alert"></div>' +
      card(
        `<div class="forum-root-post" id="post-${esc(root.code)}">
          <div class="d-flex align-items-center justify-content-between gap-2 mb-2 pb-2 border-bottom">
            <div class="d-flex align-items-center gap-2">
              ${brandImg('profile-avatar-img xs', formatPostAuthor(root))}
              <div><strong>${esc(formatPostAuthor(root))}</strong><div class="muted" style="font-size:.78rem">Đăng lúc ${esc(root.time || '—')}</div></div>
            </div>
            ${replyBtn(root, 'Phản hồi bài gốc')}
          </div>
          <p class="mb-0" style="white-space:pre-wrap">${esc(root.content)}</p>
        </div>`
      ) +
      card(`<h2>Bài phản hồi (${replies.length})</h2>${repliesTreeHtml}`) +
      card(
        `<h2>Gửi bài phản hồi</h2>
        <div id="reply-target-banner" class="bk-reply-banner hidden">
          <span id="reply-target-text"></span>
          <button type="button" class="btn btn-link btn-sm p-0 ms-2" data-reply-reset>Quay lại phản hồi bài gốc</button>
        </div>
        <form id="form-reply" data-class="${esc(c.code)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}" data-forum="${esc(root.forum)}" data-parent="${esc(root.code)}" data-root-title="${esc(root.title)}">
          ${flatTreeOptions.length > 1
            ? field(
                'Phản hồi cho bài viết',
                `<select name="parentCode">${flatTreeOptions
                  .map(({ node, depth }) => {
                    const label = depth === 0
                      ? `[Bài gốc] ${node.title} — ${node.authorName || node.authorCode || ''}`
                      : `${'— '.repeat(Math.min(depth, 4))}↳ ${node.authorName || node.authorCode || ''} (${shortPostTime(node.time)}): "${postSnippet(node, 40)}"`;
                    return `<option value="${esc(node.code)}" data-author="${esc(node.authorName || node.authorCode || '')}" data-title="${esc(node.title)}" data-snippet="${esc(postSnippet(node, 58))}"${node.code === root.code ? ' selected' : ''}>${esc(label)}</option>`;
                  })
                  .join('')}</select>`
              )
            : `<input type="hidden" name="parentCode" value="${esc(root.code)}">`}
          ${field('Tiêu đề bài viết', `<input name="title" required value="Re: ${esc(root.title)}">`)}
          ${field('Nội dung', '<textarea class="form-control bk-autogrow" name="content" rows="3" data-autogrow required placeholder="Nhập nội dung phản hồi..."></textarea>')}
          <div class="form-actions"><button class="btn primary" type="submit">Gửi phản hồi</button></div>
        </form>`
      )
    );
  }

  function renderLiveForumPostEdit() {
    const c = cur();
    const data = liveData.forumPostData;
    const p = data && data.post;
    if (!p) {
      return courseHead() + tabs('forum') + card('<p class="empty-state">Không tìm thấy bài viết cần chỉnh sửa.</p>');
    }
    const targetRoot = qp('root', p.parentCode || p.code);
    const backHref = withClass(`forum-post.html?f=${encodeURIComponent(p.forum)}&p=${encodeURIComponent(targetRoot)}`, c.code);
    if (!p.authorAccount || p.authorAccount !== CTX.session?.account) {
      return (
        head('Chỉnh sửa bài viết', '', '', [['Diễn đàn', withClass('forum.html', c.code)]]) +
        card('<div class="alert alert-warning mb-0">Bạn chỉ được phép chỉnh sửa bài viết do chính mình đăng.</div>')
      );
    }
    return (
      head(
        'Chỉnh sửa bài viết',
        meta([['Đăng lúc', esc(p.time || '—')]]),
        '',
        [['Diễn đàn', withClass('forum.html?f=' + encodeURIComponent(p.forum), c.code)], ['Bài viết', backHref]]
      ) +
      '<div id="forum-error" class="alert alert-danger hidden" role="alert"></div>' +
      card(
        `<form id="form-edit-post" data-class="${esc(c.code)}" data-subject="${esc(c.subject)}" data-term="${esc(c.term)}" data-name="${esc(c.name)}" data-forum="${esc(p.forum)}" data-code="${esc(p.code)}" data-back="${esc(backHref)}">
          ${field('Tiêu đề bài viết', `<input name="title" required value="${esc(p.title)}">`)}
          ${field('Nội dung', `<textarea name="content" rows="4" required>${esc(p.content)}</textarea>`)}
          <div class="form-actions"><a class="btn" href="${backHref}">Hủy</a><button class="btn primary" type="submit">Lưu thay đổi</button></div>
        </form>`
      )
    );
  }

  PAGES['student/profile'].render = renderLiveProfile;
  PAGES['student/courses'].render = renderLiveClasses;
  PAGES['student/course'].render = renderLiveCourseOverview;
  PAGES['student/materials'].render = renderLiveStudentMaterials;
  PAGES['student/announcements'].render = renderLiveStudentAnnouncements;
  PAGES['student/quizzes'].render = renderLiveStudentQuizzes;
  PAGES['student/grades'].render = renderLiveStudentGrades;
  PAGES['student/submit'].render = renderLiveStudentSubmit;
  PAGES['student/submit-success'].render = renderLiveStudentSubmitSuccess;
  PAGES['student/quiz-intro'].render = renderLiveStudentQuizIntro;
  PAGES['student/quiz'].render = renderLiveStudentQuiz;
  PAGES['student/forum'].render = renderLiveForum;
  PAGES['student/forum-post'].render = renderLiveForumPost;
  PAGES['student/forum-post-edit'].render = renderLiveForumPostEdit;
  PAGES['lecturer/courses'].render = renderLiveClasses;
  PAGES['lecturer/course'].render = renderLiveCourseOverview;
  PAGES['lecturer/members'].render = renderLiveLecturerMembers;
  PAGES['lecturer/materials'].render = renderLiveLecturerMaterials;
  PAGES['lecturer/material-form'].render = renderLiveLecturerMaterialForm;
  PAGES['lecturer/assignments'].render = renderLiveLecturerAssignments;
  PAGES['lecturer/assignment-form'].render = renderLiveLecturerAssignmentForm;
  PAGES['lecturer/submissions'].render = renderLiveLecturerSubmissions;
  PAGES['lecturer/gradebook'].render = renderLiveLecturerGradebook;
  PAGES['lecturer/grade-detail'].render = renderLiveLecturerGradeDetail;
  PAGES['lecturer/forum'].render = renderLiveForum;
  PAGES['lecturer/forum-post'].render = renderLiveForumPost;
  PAGES['lecturer/forum-post-edit'].render = renderLiveForumPostEdit;
  PAGES['lecturer/profile'].render = renderLiveProfile;
  PAGES['admin/dashboard'].render = renderLiveAdminDashboard;
  PAGES['admin/courses'].render = renderLiveAdminCourses;
  PAGES['admin/course-create'].render = renderLiveAdminCourseCreate;
  PAGES['admin/course-edit'].render = renderLiveAdminCourseEdit;

  function hydrateClassesFromApi(rows) {
    const roleKey = liveSession?.role;
    const codeVal = liveSession?.code;
    DB.materials = [];
    DB.announcements = [];
    DB.items = [];
    DB.forums = [];
    DB.posts = [];
    DB.classes = (rows || []).map((c) => ({
      code: classKey(c.subject, c.term, c.name),
      subject: c.subject,
      term: c.term,
      name: c.name,
      status: c.status,
      classCount: c.classCount ?? 0,
      teacherCode: roleKey === 'lecturer' ? codeVal : '',
      teacherName: c.teacherName || '',
      studentCodes: roleKey === 'student' ? [codeVal] : [],
      average: c.average ?? null,
    }));
    const seenSub = new Set();
    DB.subjects = [];
    for (const c of rows || []) {
      if (!seenSub.has(c.subject)) {
        seenSub.add(c.subject);
        DB.subjects.push({ code: c.subject, name: c.subjectName || c.subject, admins: [] });
      }
    }
  }

  function hydrateCourseDrawer(classCode, { announcements, materials, assignments, forums } = {}) {
    if (Array.isArray(announcements)) {
      DB.announcements = announcements.map((a) => ({ code: a.code, classCode, title: a.title, contents: a.contents || [] }));
    }
    if (Array.isArray(materials)) {
      DB.materials = materials.map((m) => ({ code: m.code, classCode, title: m.title, contents: m.contents || [] }));
    }
    if (Array.isArray(assignments)) {
      DB.items = assignments.map((it) => ({
        code: it.maBaiTap, classCode, name: it.tenBaiTap,
        kind: it.loaiBaiTap === 'QUIZ' ? 'Quiz' : 'Bài nộp file',
        weight: it.trongSo,
      }));
    }
    if (Array.isArray(forums)) {
      DB.forums = forums.map((f) => ({ code: f.code, classCode, name: f.name }));
    }
  }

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
      liveData.gpa = null;
      liveData.gradeReport = null;
      liveData.classGradebook = null;
      liveData.assignmentsData = null;
      liveData.assignmentDetail = null;
      liveData.adminClassesData = null;
      liveData.classDetail = null;
      liveData.classMembersData = null;
      liveData.adminDashboard = null;
      liveData.studentTimeline = [];
      liveData.lecturerPending = null;
      liveData.notifications = [];
      liveData.fileSubmissionData = null;
      liveData.quizAttemptsData = null;
      liveData.gradingData = null;
      liveData.courseOverviewData = null;
      liveData.materialsData = null;
      liveData.announcementsData = null;
      liveData.forumsData = null;
      liveData.forumPostData = null;
      const key = document.body.dataset.page || 'index';
      const pageKey = CTX.role ? `${CTX.role}/${key}` : key;
      const allowed = new Set([
        'index', 'login', 'sitemap',
        'admin/dashboard', 'admin/users', 'admin/user-create', 'admin/user-edit', 'admin/subjects', 'admin/subject-create',
        'admin/courses', 'admin/course-create', 'admin/course-edit',
        'student/profile', 'student/courses', 'student/course', 'student/materials', 'student/announcements', 'student/quizzes', 'student/grades', 'student/submit', 'student/submit-success', 'student/quiz-intro', 'student/quiz', 'student/forum', 'student/forum-post', 'student/forum-post-edit',
        'lecturer/profile', 'lecturer/courses', 'lecturer/course', 'lecturer/members', 'lecturer/materials', 'lecturer/material-form', 'lecturer/assignments', 'lecturer/assignment-form', 'lecturer/submissions', 'lecturer/gradebook', 'lecturer/grade-detail', 'lecturer/forum', 'lecturer/forum-post', 'lecturer/forum-post-edit',
      ]);
      if (liveSession) {
        try {
          const notifs = await apiRequest('/notifications');
          liveData.notifications = Array.isArray(notifs) ? notifs : [];
        } catch (_) {
          liveData.notifications = [];
        }
      }
      if (CTX.role && liveSession && CTX.role === liveSession.role) {
        if (pageKey === 'admin/dashboard') {
          try { liveData.adminDashboard = await apiRequest('/dashboard/admin'); } catch (_) { liveData.adminDashboard = null; }
        }
        if (['admin/users', 'admin/user-create', 'admin/user-edit', 'admin/subjects', 'admin/subject-create', 'admin/course-create', 'admin/course-edit'].includes(pageKey)) {
          DB.users = await apiRequest('/users');
        }
        if (['admin/subjects', 'admin/subject-create'].includes(pageKey)) {
          [DB.subjects, liveData.departments] = await Promise.all([apiRequest('/subjects'), apiRequest('/departments')]);
        }
        if (pageKey === 'admin/courses') {
          const listQs = new URLSearchParams();
          if (qp('term')) listQs.set('term', qp('term'));
          if (qp('status')) listQs.set('status', qp('status'));
          if (qp('keyword')) listQs.set('keyword', qp('keyword'));
          if (qp('minSiSo') !== '') listQs.set('minSiSo', qp('minSiSo'));
          const qStr = listQs.toString();
          liveData.adminClassesData = await apiRequest('/classes' + (qStr ? '?' + qStr : ''));
        }
        if (pageKey === 'admin/course-create') {
          const [subjects, clsRes] = await Promise.all([apiRequest('/subjects'), apiRequest('/classes')]);
          DB.subjects = subjects || [];
          liveData.adminClassesData = clsRes || { classes: [], terms: [] };
          DB.classes = (liveData.adminClassesData.classes || []).map((c) => ({
            code: c.code || classKey(c.subject, c.term, c.name),
            subject: c.subject, term: c.term, name: c.name, status: c.status,
            teacherCode: c.teacherCode || '', studentCodes: [], classCount: c.classCount ?? 0,
          }));
        }
        if (pageKey === 'admin/course-edit') {
          let subject = qp('subject', '');
          let term = qp('term', '');
          let name = qp('name', '');
          if ((!subject || !term || !name) && qp('c', '')) {
            const m = qp('c', '').match(/^(.+)_([^_]+)_([^_]+)$/);
            if (m) [, subject, term, name] = m;
          }
          if (subject && term && name) {
            try {
              liveData.classDetail = await apiRequest('/classes/detail?' + new URLSearchParams({ subject, term, name }));
            } catch (err) {
              if (err?.status === 404) liveData.classDetail = null;
              else throw err;
            }
          }
        }
        if (pageKey === 'student/profile' || pageKey === 'lecturer/profile') {
          const me = await apiRequest('/me');
          liveSession = { ...me, role: me.roleKey, user: me };
          if (pageKey === 'student/profile') {
            try { liveData.gpa = await apiRequest('/grades/gpa'); } catch (_) { liveData.gpa = null; }
          } else {
            try {
              liveData.classes = await apiRequest('/my-classes');
              hydrateClassesFromApi(liveData.classes);
            } catch (_) {
              liveData.classes = [];
            }
          }
        }
        if ([
          'student/courses', 'student/course', 'student/materials', 'student/announcements', 'student/quizzes',
          'student/grades', 'student/submit', 'student/submit-success', 'student/quiz-intro', 'student/quiz',
          'student/forum', 'student/forum-post', 'student/forum-post-edit',
          'lecturer/courses', 'lecturer/course', 'lecturer/members', 'lecturer/materials', 'lecturer/material-form',
          'lecturer/assignments', 'lecturer/assignment-form', 'lecturer/submissions', 'lecturer/gradebook', 'lecturer/grade-detail',
          'lecturer/forum', 'lecturer/forum-post', 'lecturer/forum-post-edit',
        ].includes(pageKey)) {
          liveData.classes = await apiRequest('/my-classes');
          hydrateClassesFromApi(liveData.classes);
        }
        if (['student/course', 'lecturer/course'].includes(pageKey)) {
          const requested = qp('c', '');
          const targetCls = requested ? DB.classes.find((x) => x.code === requested) : DB.classes[0];
          if (targetCls) {
            const qs = new URLSearchParams({ subject: targetCls.subject, term: targetCls.term, name: targetCls.name });
            liveData.courseOverviewData = await apiRequest('/course/overview?' + qs.toString());
            if (liveData.courseOverviewData?.classInfo) {
              targetCls.teacherName = liveData.courseOverviewData.classInfo.teacherName || '';
              targetCls.classCount = liveData.courseOverviewData.classInfo.classCount ?? targetCls.classCount;
            }
            hydrateCourseDrawer(targetCls.code, liveData.courseOverviewData);
          }
        }
        if (pageKey === 'student/quizzes') {
          const requested = qp('c', '');
          const targetCls = requested ? DB.classes.find((x) => x.code === requested) : DB.classes[0];
          if (targetCls) {
            const listQs = {
              subject: targetCls.subject, term: targetCls.term, name: targetCls.name,
              ...(qp('type') ? { type: qp('type') } : {}),
              ...(qp('keyword') ? { keyword: qp('keyword') } : {}),
              ...(qp('sort') ? { sort: qp('sort') } : {}),
            };
            liveData.assignmentsData = await apiRequest('/assignments?' + new URLSearchParams(listQs));
            if (liveData.assignmentsData?.classInfo) {
              targetCls.teacherName = liveData.assignmentsData.classInfo.teacherName || '';
              targetCls.classCount = liveData.assignmentsData.classInfo.classCount ?? targetCls.classCount;
            }
            hydrateCourseDrawer(targetCls.code, { assignments: liveData.assignmentsData?.items });
          }
        }
        if (pageKey === 'student/materials') {
          const requested = qp('c', '');
          const targetCls = requested ? DB.classes.find((x) => x.code === requested) : DB.classes[0];
          if (targetCls) {
            const qs = new URLSearchParams({ subject: targetCls.subject, term: targetCls.term, name: targetCls.name });
            liveData.materialsData = await apiRequest('/materials?' + qs.toString());
            if (liveData.materialsData?.classInfo) {
              targetCls.teacherName = liveData.materialsData.classInfo.teacherName || '';
              targetCls.classCount = liveData.materialsData.classInfo.classCount ?? targetCls.classCount;
            }
            hydrateCourseDrawer(targetCls.code, { materials: liveData.materialsData?.materials });
          }
        }
        if (pageKey === 'student/announcements') {
          const requested = qp('c', '');
          const targetCls = requested ? DB.classes.find((x) => x.code === requested) : DB.classes[0];
          if (targetCls) {
            const qs = new URLSearchParams({ subject: targetCls.subject, term: targetCls.term, name: targetCls.name });
            liveData.announcementsData = await apiRequest('/announcements?' + qs.toString());
            if (liveData.announcementsData?.classInfo) {
              targetCls.teacherName = liveData.announcementsData.classInfo.teacherName || '';
              targetCls.classCount = liveData.announcementsData.classInfo.classCount ?? targetCls.classCount;
            }
            hydrateCourseDrawer(targetCls.code, { announcements: liveData.announcementsData?.announcements });
          }
        }
        if (['lecturer/materials', 'lecturer/material-form'].includes(pageKey)) {
          const requested = qp('c', '');
          const targetCls = requested ? DB.classes.find((x) => x.code === requested) : DB.classes[0];
          if (targetCls) {
            const qs = new URLSearchParams({ subject: targetCls.subject, term: targetCls.term, name: targetCls.name }).toString();
            const [matRes, annRes] = await Promise.all([apiRequest('/materials?' + qs), apiRequest('/announcements?' + qs)]);
            liveData.materialsData = matRes;
            liveData.announcementsData = annRes;
            const info = matRes?.classInfo || annRes?.classInfo;
            if (info) {
              targetCls.teacherName = info.teacherName || '';
              targetCls.classCount = info.classCount ?? targetCls.classCount;
            }
            hydrateCourseDrawer(targetCls.code, { materials: matRes?.materials, announcements: annRes?.announcements });
          }
        }
        if (['student/forum', 'lecturer/forum'].includes(pageKey)) {
          const requested = qp('c', '');
          const targetCls = requested ? DB.classes.find((x) => x.code === requested) : DB.classes[0];
          if (targetCls) {
            const qs = new URLSearchParams({ subject: targetCls.subject, term: targetCls.term, name: targetCls.name });
            if (qp('f')) qs.set('forum', qp('f'));
            liveData.forumsData = await apiRequest('/forums?' + qs.toString());
            if (liveData.forumsData?.classInfo) {
              targetCls.teacherName = liveData.forumsData.classInfo.teacherName || '';
              targetCls.classCount = liveData.forumsData.classInfo.classCount ?? targetCls.classCount;
            }
            hydrateCourseDrawer(targetCls.code, { forums: liveData.forumsData?.forums });
          }
        }
        if (['student/forum-post', 'student/forum-post-edit', 'lecturer/forum-post', 'lecturer/forum-post-edit'].includes(pageKey)) {
          const requested = qp('c', '');
          const targetCls = requested ? DB.classes.find((x) => x.code === requested) : DB.classes[0];
          if (targetCls) {
            let fCode = qp('f', '');
            let pCode = qp('p', '');
            if (!fCode || !pCode) {
              const fRes = await apiRequest('/forums?' + new URLSearchParams({ subject: targetCls.subject, term: targetCls.term, name: targetCls.name, ...(fCode ? { forum: fCode } : {}) }));
              const firstRoot = (fRes?.posts || []).find((x) => !x.parentCode) || (fRes?.posts || [])[0];
              if (!fCode && fRes?.activeForum) fCode = fRes.activeForum.code;
              if (!pCode && firstRoot) pCode = firstRoot.code;
            }
            if (fCode && pCode) {
              try {
                const qs = new URLSearchParams({ subject: targetCls.subject, term: targetCls.term, name: targetCls.name, forum: fCode, post: pCode });
                liveData.forumPostData = await apiRequest('/forums/post?' + qs.toString());
                if (liveData.forumPostData?.classInfo) {
                  targetCls.teacherName = liveData.forumPostData.classInfo.teacherName || '';
                  targetCls.classCount = liveData.forumPostData.classInfo.classCount ?? targetCls.classCount;
                }
              } catch (err) {
                if (err?.status === 404) liveData.forumPostData = null;
                else throw err;
              }
            }
          }
        }
        if (['student/submit', 'student/submit-success'].includes(pageKey)) {
          const requested = qp('c', '');
          const targetCls = requested ? DB.classes.find((x) => x.code === requested) : DB.classes[0];
          if (targetCls) {
            const qs = new URLSearchParams({ subject: targetCls.subject, term: targetCls.term, name: targetCls.name });
            if (qp('i')) qs.set('item', qp('i'));
            liveData.fileSubmissionData = await apiRequest('/submissions/file?' + qs.toString());
            if (liveData.fileSubmissionData?.classInfo) {
              targetCls.teacherName = liveData.fileSubmissionData.classInfo.teacherName || '';
              targetCls.classCount = liveData.fileSubmissionData.classInfo.classCount ?? targetCls.classCount;
            }
          }
        }
        if (['student/quiz-intro', 'student/quiz'].includes(pageKey)) {
          const requested = qp('c', '');
          const targetCls = requested ? DB.classes.find((x) => x.code === requested) : DB.classes[0];
          if (targetCls) {
            const qs = new URLSearchParams({ subject: targetCls.subject, term: targetCls.term, name: targetCls.name });
            if (qp('i')) qs.set('item', qp('i'));
            liveData.quizAttemptsData = await apiRequest('/quiz/attempts?' + qs.toString());
            if (liveData.quizAttemptsData?.classInfo) {
              targetCls.teacherName = liveData.quizAttemptsData.classInfo.teacherName || '';
              targetCls.classCount = liveData.quizAttemptsData.classInfo.classCount ?? targetCls.classCount;
            }
          }
        }
        if (pageKey === 'lecturer/submissions') {
          const requested = qp('c', '');
          const targetCls = requested ? DB.classes.find((x) => x.code === requested) : DB.classes[0];
          if (targetCls) {
            const qs = new URLSearchParams({ subject: targetCls.subject, term: targetCls.term, name: targetCls.name });
            if (qp('i')) qs.set('item', qp('i'));
            liveData.gradingData = await apiRequest('/submissions/grading?' + qs.toString());
            if (liveData.gradingData?.classInfo) {
              targetCls.teacherName = liveData.gradingData.classInfo.teacherName || '';
              targetCls.classCount = liveData.gradingData.classInfo.classCount ?? targetCls.classCount;
            }
          }
        }
        if (pageKey === 'student/courses') {
          try {
            const tl = await apiRequest('/dashboard/student');
            liveData.studentTimeline = Array.isArray(tl?.timeline) ? tl.timeline : [];
          } catch (_) {
            liveData.studentTimeline = [];
          }
        }
        if (pageKey === 'lecturer/courses') {
          try {
            liveData.lecturerPending = await apiRequest('/dashboard/lecturer');
          } catch (_) {
            liveData.lecturerPending = { items: [], totalPending: 0 };
          }
        }
        if (pageKey === 'lecturer/members') {
          const requested = qp('c', '');
          const targetCls = requested ? DB.classes.find((x) => x.code === requested) : DB.classes[0];
          if (targetCls) {
            const baseQs = { subject: targetCls.subject, term: targetCls.term, name: targetCls.name };
            liveData.classMembersData = await apiRequest('/classes/members?' + new URLSearchParams(baseQs));
            if (liveData.classMembersData?.classInfo) {
              targetCls.teacherName = liveData.classMembersData.classInfo.teacherName || '';
              targetCls.classCount = liveData.classMembersData.classInfo.classCount ?? targetCls.classCount;
            }
          }
        }
        if (['lecturer/assignments', 'lecturer/assignment-form'].includes(pageKey)) {
          const requested = qp('c', '');
          const targetCls = requested ? DB.classes.find((x) => x.code === requested) : DB.classes[0];
          if (targetCls) {
            const baseQs = { subject: targetCls.subject, term: targetCls.term, name: targetCls.name };
            if (pageKey === 'lecturer/assignments') {
              const listQs = {
                ...baseQs,
                ...(qp('type') ? { type: qp('type') } : {}),
                ...(qp('keyword') ? { keyword: qp('keyword') } : {}),
                ...(qp('sort') ? { sort: qp('sort') } : {}),
              };
              liveData.assignmentsData = await apiRequest('/assignments?' + new URLSearchParams(listQs));
              if (liveData.assignmentsData?.classInfo) {
                targetCls.teacherName = liveData.assignmentsData.classInfo.teacherName || '';
                targetCls.classCount = liveData.assignmentsData.classInfo.classCount ?? targetCls.classCount;
              }
            } else {
              liveData.assignmentsData = await apiRequest('/assignments?' + new URLSearchParams(baseQs));
              if (liveData.assignmentsData?.classInfo) {
                targetCls.teacherName = liveData.assignmentsData.classInfo.teacherName || '';
                targetCls.classCount = liveData.assignmentsData.classInfo.classCount ?? targetCls.classCount;
              }
              if (qp('mode') === 'edit' && qp('i')) {
                try {
                  liveData.assignmentDetail = await apiRequest(
                    '/assignments/' + encodeURIComponent(qp('i')) + '?' + new URLSearchParams(baseQs)
                  );
                } catch (err) {
                  if (err?.status === 404) liveData.assignmentDetail = null;
                  else throw err;
                }
              }
            }
          }
        }
        if (['student/grades', 'lecturer/gradebook', 'lecturer/grade-detail'].includes(pageKey)) {
          const requested = qp('c', '');
          const targetCls = requested ? DB.classes.find((x) => x.code === requested) : DB.classes[0];
          if (targetCls) {
            const baseQs = { subject: targetCls.subject, term: targetCls.term, name: targetCls.name };
            if (pageKey === 'student/grades') {
              liveData.gradeReport = await apiRequest('/grades/student?' + new URLSearchParams(baseQs));
              if (liveData.gradeReport?.classInfo) {
                targetCls.teacherName = liveData.gradeReport.classInfo.teacherName || '';
                targetCls.classCount = liveData.gradeReport.classInfo.classCount ?? targetCls.classCount;
              }
            } else if (pageKey === 'lecturer/gradebook') {
              liveData.classGradebook = await apiRequest('/grades/class?' + new URLSearchParams(baseQs));
              if (liveData.classGradebook?.classInfo) {
                targetCls.teacherName = liveData.classGradebook.classInfo.teacherName || '';
                targetCls.classCount = liveData.classGradebook.classInfo.classCount ?? targetCls.classCount;
              }
            } else {
              const sParam = qp('s', '');
              liveData.gradeReport = await apiRequest('/grades/detail?' + new URLSearchParams(sParam ? { ...baseQs, mssv: sParam } : baseQs));
              if (liveData.gradeReport?.classInfo) {
                targetCls.teacherName = liveData.gradeReport.classInfo.teacherName || '';
                targetCls.classCount = liveData.gradeReport.classInfo.classCount ?? targetCls.classCount;
              }
            }
          }
        }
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
      if (subjectForm && liveSchemaKind === 'demo') {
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
    const modalErr = el.id === 'form-replace-lecturer' ? $('#replace-lecturer-error') : null;
    const errBox = modalErr || $('#login-error') || $('#profile-error') || $('#users-error') || $('#user-form-error') || $('#assignment-form-error') || $('#assignments-error') || $('#course-form-error') || $('#courses-error') || $('#submit-error') || $('#quiz-error') || $('#grading-error') || $('#materials-error') || $('#content-form-error') || $('#forum-error');
    if (errBox) { errBox.textContent = ''; errBox.classList?.add?.('hidden'); }
    try { await action(); }
    catch (error) {
      if (error.status === 401 && !el.hasAttribute('data-login')) {
        liveSession = null;
        location.href = CTX.root + 'login.html';
        return;
      }
      const loginBox = $('#login-error');
      const box = modalErr || loginBox || $('#profile-error') || $('#users-error') || $('#user-form-error') || $('#assignment-form-error') || $('#assignments-error') || $('#course-form-error') || $('#courses-error') || $('#submit-error') || $('#quiz-error') || $('#grading-error') || $('#materials-error') || $('#content-form-error') || $('#forum-error');
      if (box) {
        box.textContent = error.message;
        box.classList?.remove?.('hidden');
        if (!loginBox) toast(error.message);
      } else {
        toast(error.message);
      }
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
      if (f.id === 'form-replace-lecturer') {
        const acc = val('account');
        const replacementLecturerCode = val('replacementLecturerCode');
        if (!replacementLecturerCode) {
          throw new Error('Vui lòng chọn giảng viên thay thế.');
        }
        await apiRequest('/users/' + encodeURIComponent(acc), {
          method: 'DELETE',
          body: { replacementLecturerCode },
        });
        const modal = $('#modal-replace-lecturer');
        if (modal) modal.classList?.add?.('hidden');
        setFlash('Đã chuyển dữ liệu sang giảng viên thay thế và xóa tài khoản.');
        await mount();
        return;
      }
      if (f.id === 'form-user-create') {
        const roleKey = val('role');
        const managerAdminCode = roleKey === 'admin'
          ? (val('managerAdminCode') || (isTopAdminUser(CTX.session) ? CTX.session.code : ''))
          : (val('managerAdminCode') || (CTX.session?.role === 'admin' ? CTX.session.code : ''));
        await apiRequest('/users', { method: 'POST', body: { account: val('account'), email: val('email'), ho: val('ho'), ten: val('ten'), password: f.elements.password.value, status: val('status'), roleKey,
          code: val(roleKey === 'admin' ? 'adminCode' : roleKey === 'lecturer' ? 'teacherCode' : 'mssv'), phones: phones(), managerAdminCode } });
        setFlash('Đã tạo tài khoản.'); location.href = 'users.html'; return;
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
        setFlash('Đã lưu môn học.'); location.href = 'subjects.html'; return;
      }
      if (f.id === 'form-profile') {
        await apiRequest('/me', { method: 'PATCH', body: { ho: val('ho'), ten: val('ten'), password: f.elements.password.value, phones: phones() } });
        setFlash('Đã cập nhật hồ sơ cá nhân.'); await mount(); return;
      }
      if (f.id === 'form-admin-courses-filter') {
        const qs = new URLSearchParams();
        if (val('keyword')) qs.set('keyword', val('keyword'));
        if (val('term')) qs.set('term', val('term'));
        if (val('status')) qs.set('status', val('status'));
        if (val('minSiSo') !== '') qs.set('minSiSo', val('minSiSo'));
        const q = qs.toString();
        location.href = 'courses.html' + (q ? '?' + q : '');
        return;
      }
      if (f.id === 'form-course-create') {
        const payload = {
          subject: val('subject'),
          term: val('term'),
          name: val('name'),
          status: val('status'),
          teacherCode: val('teacherCode'),
          studentCodes: selected('studentCodes'),
        };
        await apiRequest('/classes', { method: 'POST', body: payload });
        setFlash(`Đã tạo lớp học ${payload.subject} · HK${payload.term} · ${payload.name}.`);
        location.href = 'courses.html';
        return;
      }
      if (f.id === 'form-course-edit') {
        const payload = {
          subject: f.dataset.subject,
          term: f.dataset.term,
          name: f.dataset.name,
          status: val('status'),
          teacherCode: val('teacherCode'),
          studentCodes: selected('studentCodes'),
        };
        await apiRequest('/classes', { method: 'PATCH', body: payload });
        setFlash('Đã cập nhật lớp học.');
        location.href = 'courses.html';
        return;
      }
      if (f.id === 'form-assignments-filter') {
        const qs = new URLSearchParams({ c: f.dataset.class });
        if (val('type') && val('type') !== 'ALL') qs.set('type', val('type'));
        if (val('keyword')) qs.set('keyword', val('keyword'));
        if (val('sort') && val('sort') !== 'HAN_NOP') qs.set('sort', val('sort'));
        location.href = 'assignments.html?' + qs.toString();
        return;
      }
      if (f.id === 'form-assignment') {
        const editCode = f.dataset.editCode || '';
        const loaiBaiTap = editCode
          ? (f.dataset.editKind || (val('kind') === 'quiz' ? 'QUIZ' : 'BAI_NOP_FILE'))
          : (val('kind') === 'quiz' ? 'QUIZ' : 'BAI_NOP_FILE');
        const attachments = [];
        const attList = $('#att-list', f);
        if (attList) {
          for (const row of Array.from(attList.children || [])) {
            const pid = row.dataset?.pendingFile;
            if (pid && pendingFileMap.has(pid)) {
              const saved = await uploadSingleFile(f, pendingFileMap.get(pid));
              if (saved && !attachments.includes(saved)) attachments.push(saved);
            } else {
              const ctrl = $('input[name="attachment[]"], textarea[name="attachment[]"]', row);
              const v = ctrl?.value?.trim() || '';
              if (v && !attachments.includes(v)) attachments.push(v);
            }
          }
        } else {
          $$('input[name="attachment[]"]', f).forEach((x) => {
            const v = x.value.trim();
            if (v && !attachments.includes(v)) attachments.push(v);
          });
        }
        const directFiles = await uploadSelectedFiles(f, f.elements.namedItem('file'));
        directFiles.forEach((name) => {
          if (name && !attachments.includes(name)) attachments.push(name);
        });
        const body = {
          subject: f.dataset.subject,
          term: f.dataset.term,
          name: f.dataset.name,
          loaiBaiTap,
          tenBaiTap: val('name'),
          moTa: f.elements.namedItem('desc')?.value ?? '',
          trongSo: val('weight') === '' ? null : Number(val('weight')),
          thoiGianDang: val('posted'),
          hanNop: val('deadline'),
          tepDinhKem: attachments,
        };
        if (loaiBaiTap === 'QUIZ') {
          const rawDur = val('duration');
          body.thoiLuong = rawDur === '' ? 0 : Number(rawDur);
          body.soLanLamToiDa = val('maxAttempts') === '' ? null : Number(val('maxAttempts'));
          body.cachTinhDiem = val('scoring');
        }
        if (editCode) {
          await apiRequest('/assignments/' + encodeURIComponent(editCode), { method: 'PUT', body });
          setFlash('Đã cập nhật bài tập.');
        } else {
          await apiRequest('/assignments', { method: 'POST', body });
          setFlash('Đã tạo bài tập mới.');
        }
        location.href = withClass('assignments.html', f.dataset.class);
        return;
      }
      if (f.id === 'form-file-submit') {
        const contents = [];
        const fileList = $('#sub-file-list', f);
        if (fileList) {
          for (const row of Array.from(fileList.children || [])) {
            const pid = row.dataset?.pendingFile;
            if (pid && pendingFileMap.has(pid)) {
              const saved = await uploadSingleFile(f, pendingFileMap.get(pid));
              if (saved && !contents.includes(saved)) contents.push(saved);
            } else {
              const ctrl = $('input[name="subFile[]"]', row);
              const v = ctrl?.value?.trim() || '';
              if (v && !contents.includes(v)) contents.push(v);
            }
          }
        }
        const directFiles = await uploadSelectedFiles(f, f.elements.namedItem('file'));
        directFiles.forEach((name) => {
          if (name && !contents.includes(name)) contents.push(name);
        });
        const linkValues = $$('input[name="subLink[]"], textarea[name="subLink[]"], input[name="subContent[]"]', f)
          .map((x) => x.value.trim())
          .filter(Boolean);
        for (const item of linkValues) {
          if (isUploadedFileName(item)) {
            throw new Error(`Không thể nộp tệp bằng cách gõ tên tệp ("${item}"). Vui lòng dùng mục "Chọn tệp từ máy" để tải tệp lên, hoặc nhập đường dẫn http(s)://.`);
          }
          if (!contents.includes(item)) contents.push(item);
        }
        if (!contents.length) {
          throw new Error('Vui lòng chọn ít nhất một tệp hoặc nhập liên kết bài nộp (hoặc dùng nút "Loại bỏ bài nộp" để xóa toàn bộ bài nộp).');
        }
        await apiRequest('/submissions/file', {
          method: 'POST',
          body: {
            subject: f.dataset.subject,
            term: f.dataset.term,
            name: f.dataset.name,
            item: f.dataset.item,
            contents,
          },
        });
        location.href = withClass('submit-success.html?i=' + encodeURIComponent(f.dataset.item), f.dataset.class);
        return;
      }
      if (f.id === 'form-quiz-submit') {
        const answer = f.elements.namedItem('answer')?.value.trim() || '';
        const startedAt = val('startedAt') || (nowStr() + ':00');
        const simScore = !answer ? 0 : Math.min(10, Number((7 + Math.min(3, answer.length / 40)).toFixed(2)));
        const res = await apiRequest('/quiz/attempts', {
          method: 'POST',
          body: {
            subject: f.dataset.subject,
            term: f.dataset.term,
            name: f.dataset.name,
            item: f.dataset.item,
            thoiGianBatDau: startedAt,
            noiDungBaiLam: answer,
            diemSo: simScore,
          },
        });
        clearTimers();
        setFlash(`Đã nộp lượt làm bài thứ ${res.lanLamThu}.`);
        location.href = withClass(`quiz-intro.html?i=${encodeURIComponent(f.dataset.item)}&done=1`, f.dataset.class);
        return;
      }
      if (f.id === 'form-grades') {
        const inputs = $$('input[data-grade-mssv]', f);
        const grades = inputs.map((inp) => ({
          mssv: inp.dataset.gradeMssv,
          diemSo: inp.value.trim() === '' ? null : Number(inp.value.trim()),
        }));
        await apiRequest('/submissions/grade-batch', {
          method: 'POST',
          body: {
            subject: f.dataset.subject,
            term: f.dataset.term,
            name: f.dataset.name,
            item: f.dataset.item,
            grades,
          },
        });
        setFlash('Đã lưu điểm và cập nhật điểm trung bình lớp.');
        await mount();
        return;
      }
      if (f.id === 'form-student-quizzes-filter') {
        const qs = new URLSearchParams({ c: f.dataset.class });
        if (val('type') && val('type') !== 'ALL') qs.set('type', val('type'));
        if (val('keyword')) qs.set('keyword', val('keyword'));
        if (val('sort') && val('sort') !== 'HAN_NOP') qs.set('sort', val('sort'));
        location.href = 'quizzes.html?' + qs.toString();
        return;
      }
      if (f.id === 'form-material') {
        const editId = f.dataset.editId || '';
        const kind = editId ? f.dataset.editType : val('type');
        const contents = [];
        const listEl = $('#mat-content-list', f);
        if (listEl) {
          for (const row of Array.from(listEl.children || [])) {
            const pid = row.dataset?.pendingFile;
            if (pid && pendingFileMap.has(pid)) {
              const saved = await uploadSingleFile(f, pendingFileMap.get(pid));
              if (saved && !contents.includes(saved)) contents.push(saved);
            } else {
              const ctrl = $('input[name="content[]"], textarea[name="content[]"]', row);
              const v = ctrl?.value?.trim() || '';
              if (v && !contents.includes(v)) contents.push(v);
            }
          }
        } else {
          $$('input[name="content[]"], textarea[name="content[]"]', f).forEach((x) => {
            const v = x.value.trim();
            if (v && !contents.includes(v)) contents.push(v);
          });
        }
        const directFiles = await uploadSelectedFiles(f, f.elements.namedItem('file'));
        directFiles.forEach((name) => {
          if (name && !contents.includes(name)) contents.push(name);
        });
        if (!contents.length) {
          throw new Error('Vui lòng nhập ít nhất một mục nội dung hoặc chọn ít nhất một tệp đính kèm.');
        }
        const endpoint = kind === 'announcement' ? '/announcements' : '/materials';
        const label = kind === 'announcement' ? 'thông báo' : 'học liệu';
        const body = {
          subject: f.dataset.subject,
          term: f.dataset.term,
          name: f.dataset.name,
          title: val('title'),
          contents,
        };
        if (editId) {
          await apiRequest(`${endpoint}/${encodeURIComponent(editId)}`, { method: 'PUT', body });
          setFlash(`Đã cập nhật ${label}.`);
        } else {
          await apiRequest(endpoint, { method: 'POST', body });
          setFlash(`Đã đăng ${label} mới.`);
        }
        location.href = withClass('materials.html', f.dataset.class);
        return;
      }
      if (f.id === 'form-new-forum') {
        const created = await apiRequest('/forums', {
          method: 'POST',
          body: {
            subject: f.dataset.subject,
            term: f.dataset.term,
            name: f.dataset.name,
            tenForum: val('name'),
          },
        });
        const newCode = created?.forum?.code || '';
        setFlash('Đã tạo diễn đàn mới.');
        location.href = withClass('forum.html' + (newCode ? '?f=' + encodeURIComponent(newCode) : ''), f.dataset.class);
        return;
      }
      if (f.id === 'form-new-thread') {
        await apiRequest('/forums/posts', {
          method: 'POST',
          body: {
            subject: f.dataset.subject,
            term: f.dataset.term,
            name: f.dataset.name,
            forum: f.dataset.forum,
            title: val('title'),
            content: f.elements.namedItem('content')?.value.trim() || '',
          },
        });
        setFlash('Đã đăng bài viết mới.');
        await mount();
        return;
      }
      if (f.id === 'form-reply') {
        const parentCode = val('parentCode') || f.dataset.parent;
        await apiRequest('/forums/posts', {
          method: 'POST',
          body: {
            subject: f.dataset.subject,
            term: f.dataset.term,
            name: f.dataset.name,
            forum: f.dataset.forum,
            parentCode,
            title: val('title'),
            content: f.elements.namedItem('content')?.value.trim() || '',
          },
        });
        setFlash('Đã gửi phản hồi.');
        await mount();
        return;
      }
      if (f.id === 'form-edit-post') {
        await apiRequest('/forums/posts/' + encodeURIComponent(f.dataset.code), {
          method: 'PATCH',
          body: {
            subject: f.dataset.subject,
            term: f.dataset.term,
            name: f.dataset.name,
            forum: f.dataset.forum,
            title: val('title'),
            content: f.elements.namedItem('content')?.value.trim() || '',
          },
        });
        setFlash('Đã lưu chỉnh sửa bài viết.');
        location.href = f.dataset.back;
        return;
      }
      throw new Error('Chức năng này chưa được nối API.');
    });
  }, true);
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-api-retry], [data-logout], [data-delete-user], [data-toggle-user], [data-delete-subject], [data-delete-course], [data-delete-item], [data-remove-submission], [data-delete-material], [data-delete-announcement], [data-delete-post], [data-reset-demo], [data-demo-login], [data-demo-fill]');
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
        const acc = el.dataset.deleteUser;
        const info = await apiRequest('/users/' + encodeURIComponent(acc) + '/delete-info');
        const target = info?.user;
        if (target?.roleKey === 'lecturer' && info?.requiresReplacement) {
          const candidates = info.replacementCandidates || [];
          if (!candidates.length) {
            throw new Error('Giảng viên này đang có lớp học phần hoặc dữ liệu giảng dạy liên kết, nhưng hệ thống chưa có giảng viên hoạt động nào khác để thay thế. Vui lòng tạo hoặc mở khóa một giảng viên khác trước khi xóa.');
          }
          const modal = $('#modal-replace-lecturer');
          if (modal) {
            const cnt = info.counts || {};
            const parts = [];
            if (cnt.classes) parts.push(`${cnt.classes} lớp học phần`);
            if (cnt.announcements) parts.push(`${cnt.announcements} thông báo`);
            if (cnt.materials) parts.push(`${cnt.materials} học liệu`);
            if (cnt.forums) parts.push(`${cnt.forums} diễn đàn`);
            if (cnt.assignments) parts.push(`${cnt.assignments} bài tập/quiz`);
            if (cnt.posts) parts.push(`${cnt.posts} bài viết`);
            const sumEl = $('#replace-lecturer-summary', modal);
            if (sumEl) {
              sumEl.innerHTML = `Giảng viên <strong>${esc(target.name || acc)}</strong> (${code(target.code)}) hiện đang liên kết với: <strong>${esc(parts.join(', '))}</strong>. Hãy chọn giảng viên thay thế trước khi xóa tài khoản này.`;
            }
            const errEl = $('#replace-lecturer-error', modal);
            if (errEl) { errEl.textContent = ''; errEl.classList?.add?.('hidden'); }
            const accInp = $('input[name="account"]', modal);
            if (accInp) accInp.value = acc;
            const sel = $('#replace-lecturer-select', modal);
            if (sel) {
              sel.innerHTML = candidates
                .map((cand) => `<option value="${esc(cand.code)}">${esc(cand.code)} — ${esc(cand.name)} (${esc(cand.account)})</option>`)
                .join('');
            }
            modal.classList.remove('hidden');
            return;
          }
        }
        let msg = `Xóa tài khoản ${acc}${target?.name ? ` (${target.name})` : ''}?`;
        if (target?.roleKey === 'student' && info?.counts?.total > 0) {
          const c = info.counts;
          const details = [];
          if (c.classes) details.push(`rút khỏi ${c.classes} lớp học phần`);
          if (c.submissions) details.push(`xóa ${c.submissions} bài nộp`);
          if (c.quizAttempts) details.push(`xóa ${c.quizAttempts} lượt Quiz`);
          if (c.posts) details.push(`xóa ${c.posts} bài viết diễn đàn`);
          msg += `\nThao tác sẽ tự động ${details.join(', ')} và cập nhật lại sĩ số lớp.`;
        } else if (target?.roleKey === 'admin' && info?.counts?.soleSubjects > 0) {
          msg += `\nCác môn học do quản trị viên này quản lý duy nhất (${(info.counts.soleSubjectCodes || []).join(', ')}) sẽ tự động chuyển giao cho tài khoản của bạn.`;
        }
        if (!confirm(msg)) return;
        await apiRequest('/users/' + encodeURIComponent(acc), { method: 'DELETE' });
      } else if (el.dataset.toggleUser) {
        const u = DB.users.find(x => x.account === el.dataset.toggleUser);
        await apiRequest('/users/' + encodeURIComponent(u.account) + '/status', { method: 'PATCH', body: { status: u.status === 'Active' ? 'Inactive' : 'Active' } });
      } else if (el.dataset.deleteSubject) {
        if (!confirm('Xóa môn học ' + el.dataset.deleteSubject + '?')) return;
        await apiRequest('/subjects/' + encodeURIComponent(el.dataset.deleteSubject), { method: 'DELETE' });
      } else if (el.dataset.deleteCourse) {
        const cc = el.dataset.deleteCourse;
        if (!confirm(`Xóa lớp học ${cc} cùng toàn bộ dữ liệu liên quan?`)) return;
        const qs = new URLSearchParams({ subject: el.dataset.subject, term: el.dataset.term, name: el.dataset.name });
        await apiRequest('/classes?' + qs.toString(), { method: 'DELETE' });
        setFlash('Đã xóa lớp học.'); await mount(); return;
      } else if (el.dataset.deleteItem) {
        const codeVal = el.dataset.deleteItem;
        if (!confirm('Xóa bài tập/quiz này?\n(Chỉ có thể xóa khi lớp đang học và chưa có sinh viên được chấm điểm.)')) return;
        const qs = new URLSearchParams({ subject: el.dataset.subject, term: el.dataset.term, name: el.dataset.name });
        await apiRequest('/assignments/' + encodeURIComponent(codeVal) + '?' + qs.toString(), { method: 'DELETE' });
        setFlash('Đã xóa bài tập.'); await mount(); return;
      } else if (el.dataset.removeSubmission) {
        const itemCode = el.dataset.removeSubmission;
        if (!confirm('Loại bỏ bài nộp hiện tại của bạn?')) return;
        const qs = new URLSearchParams({ subject: el.dataset.subject, term: el.dataset.term, name: el.dataset.name, item: itemCode });
        await apiRequest('/submissions/file?' + qs.toString(), { method: 'DELETE' });
        setFlash('Đã loại bỏ bài nộp.'); await mount(); return;
      } else if (el.dataset.deleteMaterial) {
        const codeVal = el.dataset.deleteMaterial;
        if (!confirm('Xóa học liệu này?')) return;
        const qs = new URLSearchParams({ subject: el.dataset.subject, term: el.dataset.term, name: el.dataset.name });
        await apiRequest('/materials/' + encodeURIComponent(codeVal) + '?' + qs.toString(), { method: 'DELETE' });
        setFlash('Đã xóa học liệu.'); await mount(); return;
      } else if (el.dataset.deleteAnnouncement) {
        const codeVal = el.dataset.deleteAnnouncement;
        if (!confirm('Xóa thông báo này?')) return;
        const qs = new URLSearchParams({ subject: el.dataset.subject, term: el.dataset.term, name: el.dataset.name });
        await apiRequest('/announcements/' + encodeURIComponent(codeVal) + '?' + qs.toString(), { method: 'DELETE' });
        setFlash('Đã xóa thông báo.'); await mount(); return;
      } else if (el.dataset.deletePost) {
        const codeVal = el.dataset.deletePost;
        if (!confirm('Xóa bài viết này cùng toàn bộ phản hồi?')) return;
        const qs = new URLSearchParams({ subject: el.dataset.subject, term: el.dataset.term, name: el.dataset.name, forum: el.dataset.forum });
        await apiRequest('/forums/posts/' + encodeURIComponent(codeVal) + '?' + qs.toString(), { method: 'DELETE' });
        if (el.dataset.after) {
          setFlash('Đã xóa chủ đề thảo luận.');
          location.href = el.dataset.after;
          return;
        }
        setFlash('Đã xóa bài viết.'); await mount(); return;
      } else throw new Error('Thao tác này chưa được hỗ trợ.');
      setFlash('Đã lưu thay đổi.'); await mount();
    });
  }, true);

  function applySwitch(select) {
    const scope = select.form || document;
    $$('[data-for]', scope).forEach((el) => {
      const hidden = el.dataset.for !== select.value;
      el.classList.toggle('hidden', hidden);
      $$('input, select, textarea', el).forEach((ctrl) => { ctrl.disabled = hidden; });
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
        <button class="btn btn-secondary" type="button" data-logout>Đăng xuất</button>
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
    const readSet = s ? getReadNotifs(s.account) : new Set();
    const unreadCount = notifs.filter((n) => !readSet.has(notifIdOf(n))).length;
    const notifMenu = s
      ? `<div class="dropdown d-flex align-items-center me-1">
          <button class="nav-icon-btn" type="button" data-menu-toggle aria-label="Thông báo" title="Thông báo">
            ${ICONS.bell}
            <span class="nav-badge-count${unreadCount ? '' : ' hidden'}" id="notif-badge">${unreadCount}</span>
          </button>
          <div class="dropdown-menu dropdown-menu-end notif-menu">
            <div class="notif-head">
              <span id="notif-head-title">Thông báo${unreadCount ? ` (${unreadCount} chưa đọc)` : ''}</span>
              <button class="btn btn-link btn-sm p-0 notif-head-btn${unreadCount ? '' : ' hidden'}" type="button" data-notif-read-all>Đánh dấu đã đọc</button>
            </div>
            <div class="notif-list">
              ${notifs.length
                ? notifs.map((n) => {
                    const id = notifIdOf(n);
                    const isRead = readSet.has(id);
                    const href = /^(https?:\/\/|\/|\.\.\/)/.test(String(n.href || '')) ? n.href : `${CTX.root}${role}/${n.href || ''}`;
                    return `<div class="notif-row ${isRead ? 'is-read' : 'is-unread'}" data-notif-id="${esc(id)}">
                      <a class="notif-item" href="${esc(href)}" data-notif-open="${esc(id)}">
                        <div class="notif-title">${isRead ? '' : '<span class="notif-dot" aria-hidden="true"></span>'}${esc(n.title)}</div>
                        <div class="notif-sub">${esc(n.sub)}</div>
                      </a>
                      ${isRead ? '' : `<button class="notif-mark-btn" type="button" data-notif-mark="${esc(id)}" title="Đánh dấu đã đọc" aria-label="Đánh dấu đã đọc">✓</button>`}
                    </div>`;
                  }).join('')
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
            ${role === 'student' || role === 'lecturer' ? `<a class="dropdown-item" href="${CTX.root}${role}/profile.html">Hồ sơ cá nhân</a>` : ''}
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
        <div id="topofscroll" class="main-inner">${
          liveSchemaKind === 'official'
            ? ''
            : '<div class="alert alert-info" role="note">TV6 · DỮ LIỆU MYSQL THỬ NGHIỆM · Chưa đối chiếu schema chính thức.</div>'
        }${innerHtml}</div>
        <footer id="page-footer" class="bk-footer">
          <div class="footer-inner">
            <span>BK-LMS · Hệ thống quản lý học tập, Trường Đại học Bách khoa — ĐHQG-HCM</span>
            ${liveSchemaKind === 'official'
              ? ''
              : `<div class="footer-links"><a href="${CTX.root}sitemap.html">Sơ đồ trang (Dev)</a></div>`}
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
    pendingFileMap.clear();
    const b = document.body;
    const role = b.dataset.role || '';
    const key = b.dataset.page || 'index';
    CTX.role = role;
    CTX.root = b.dataset.root || '';
    CTX.session = getSession();
    CTX.classCode = '';

    if (!role && (key === 'index' || key === 'login') && CTX.session) {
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
    syncAllAutoGrow();
    $$('[data-reorder-list]').forEach(syncReorderButtons);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => syncAllAutoGrow());
    }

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
    const readAllBtn = e.target.closest('[data-notif-read-all]');
    if (readAllBtn) {
      e.preventDefault();
      e.stopPropagation();
      markAllNotifsRead();
      return;
    }
    const markBtn = e.target.closest('[data-notif-mark]');
    if (markBtn) {
      e.preventDefault();
      e.stopPropagation();
      markNotifRead(markBtn.dataset.notifMark);
      return;
    }
    const openNotif = e.target.closest('[data-notif-open]');
    if (openNotif) {
      markNotifRead(openNotif.dataset.notifOpen);
    }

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
          '<input class="form-control" name="phone[]" pattern="(\\+84|0)[0-9]{9}" placeholder="VD: +84901234567"><button class="btn btn-link btn-sm text-danger" type="button" data-remove-phone>Xóa</button>';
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
        div.innerHTML = `<input class="form-control" name="${esc(addRow.dataset.rowName)}" placeholder="${esc(addRow.dataset.rowPh || '')}"><button class="btn btn-link btn-sm text-danger" type="button" data-remove-row>Xóa</button>`;
        listEl.appendChild(div);
        $('input', div).focus();
      }
      return;
    }

    const addContentRow = e.target.closest('[data-add-content-row]');
    if (addContentRow) {
      const listEl = $(addContentRow.dataset.addContentRow);
      if (listEl) {
        const reorderable = addContentRow.dataset.rowReorder === '1';
        const div = document.createElement('div');
        div.className = 'phone-row content-item-row';
        div.dataset.itemKind = 'text';
        const moveBtns = reorderable
          ? '<div class="bk-row-move" role="group" aria-label="Di chuyển thứ tự"><button class="btn btn-secondary btn-sm bk-move-btn" type="button" data-move-up title="Di chuyển lên">↑</button><button class="btn btn-secondary btn-sm bk-move-btn" type="button" data-move-down title="Di chuyển xuống">↓</button></div>'
          : '';
        div.innerHTML = `${moveBtns}<textarea class="form-control bk-autogrow" name="${esc(addContentRow.dataset.rowName)}" rows="1" maxlength="500" data-autogrow placeholder="${esc(addContentRow.dataset.rowPh || '')}"></textarea><button class="btn btn-link btn-sm text-danger" type="button" data-remove-row>Xóa</button>`;
        listEl.appendChild(div);
        const ta = $('textarea', div);
        if (ta) {
          autoResizeTextarea(ta);
          ta.focus();
        }
        syncReorderButtons(listEl);
      }
      return;
    }

    const moveUp = e.target.closest('[data-move-up]');
    if (moveUp) {
      const row = moveUp.closest('.content-item-row');
      const listEl = row?.parentElement;
      const prev = row?.previousElementSibling;
      if (row && listEl && prev) {
        listEl.insertBefore(row, prev);
        syncReorderButtons(listEl);
      }
      return;
    }

    const moveDown = e.target.closest('[data-move-down]');
    if (moveDown) {
      const row = moveDown.closest('.content-item-row');
      const listEl = row?.parentElement;
      const next = row?.nextElementSibling;
      if (row && listEl && next) {
        listEl.insertBefore(next, row);
        syncReorderButtons(listEl);
      }
      return;
    }

    const remRow = e.target.closest('[data-remove-phone],[data-remove-row]');
    if (remRow) {
      const row = remRow.closest('.phone-row');
      const listEl = row?.parentElement;
      if (row?.dataset?.pendingFile) {
        pendingFileMap.delete(row.dataset.pendingFile);
      }
      if (row) row.remove();
      if (listEl) syncReorderButtons(listEl);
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

    const closeModal = e.target.closest('[data-close-modal]');
    if (closeModal) {
      const m = closeModal.closest('.bk-modal-backdrop');
      if (m) m.classList.add('hidden');
      return;
    }

    const replyToBtn = e.target.closest('[data-reply-to]');
    if (replyToBtn) {
      e.preventDefault();
      const formEl = $('#form-reply');
      if (!formEl) return;
      const targetCode = replyToBtn.dataset.replyTo;
      const targetAuthor = replyToBtn.dataset.replyAuthor || '';
      const targetTitle = replyToBtn.dataset.replyTitle || '';
      const targetSnippet = replyToBtn.dataset.replySnippet || '';
      const parentCtrl = formEl.elements.namedItem('parentCode');
      if (parentCtrl) parentCtrl.value = targetCode;
      const titleCtrl = formEl.elements.namedItem('title');
      if (titleCtrl && targetTitle && (!titleCtrl.value.trim() || /^Re:\s/i.test(titleCtrl.value.trim()))) {
        titleCtrl.value = /^Re:\s/i.test(targetTitle) ? targetTitle : `Re: ${targetTitle}`;
      }
      const banner = $('#reply-target-banner');
      const bannerText = $('#reply-target-text');
      const isRoot = targetCode === formEl.dataset.parent;
      if (banner && bannerText) {
        if (isRoot) {
          banner.classList.add('hidden');
        } else {
          bannerText.innerHTML = `Đang phản hồi bài viết của <strong>${esc(targetAuthor)}</strong>: “${esc(targetSnippet)}”`;
          banner.classList.remove('hidden');
        }
      }
      formEl.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      const ta = formEl.elements.namedItem('content');
      if (ta) ta.focus?.();
      return;
    }

    const replyResetBtn = e.target.closest('[data-reply-reset]');
    if (replyResetBtn) {
      e.preventDefault();
      const formEl = $('#form-reply');
      if (!formEl) return;
      const parentCtrl = formEl.elements.namedItem('parentCode');
      if (parentCtrl) parentCtrl.value = formEl.dataset.parent || '';
      const titleCtrl = formEl.elements.namedItem('title');
      if (titleCtrl && formEl.dataset.rootTitle) titleCtrl.value = `Re: ${formEl.dataset.rootTitle}`;
      const banner = $('#reply-target-banner');
      if (banner) banner.classList.add('hidden');
      return;
    }

    const jumpPost = e.target.closest('[data-jump-post]');
    if (jumpPost) {
      const targetEl = $('#post-' + jumpPost.dataset.jumpPost);
      if (targetEl) {
        e.preventDefault();
        targetEl.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        targetEl.classList.add('is-highlight');
        setTimeout(() => targetEl.classList.remove('is-highlight'), 1800);
      }
      return;
    }

    const el = e.target.closest('[data-show],[data-hide],[data-alert]');
    if (!el) return;
    if (el.dataset.alert) toast(el.dataset.alert);
    if (el.dataset.show) {
      $$(el.dataset.show).forEach((x) => {
        x.classList.remove('hidden');
        syncAllAutoGrow(x);
      });
    }
    if (el.dataset.hide) $$(el.dataset.hide).forEach((x) => x.classList.add('hidden'));
  });

  document.addEventListener('input', (e) => {
    if (e.target.matches('#form-reply select[name="parentCode"]')) {
      const sel = e.target;
      const formEl = sel.form;
      const opt = sel.selectedOptions?.[0];
      const banner = $('#reply-target-banner');
      const bannerText = $('#reply-target-text');
      if (formEl && banner && bannerText) {
        if (!sel.value || sel.value === formEl.dataset.parent) {
          banner.classList.add('hidden');
        } else {
          bannerText.innerHTML = `Đang phản hồi bài viết của <strong>${esc(opt?.dataset?.author || '')}</strong>: “${esc(opt?.dataset?.snippet || '')}”`;
          banner.classList.remove('hidden');
        }
      }
      return;
    }
    if (e.target.closest('#form-course-create')) syncCourseCreatePreview();
    if (e.target.closest('#form-user-create')) syncUserCreatePreview();
    if (e.target.matches('[data-filter-q]')) applyFilter(e.target.dataset.filterQ);
    if (e.target.matches('textarea[data-autogrow]')) autoResizeTextarea(e.target);
  });

  document.addEventListener('change', (e) => {
    if (e.target.matches('input[type="file"][data-file-stage]')) {
      const input = e.target;
      const listEl = $(input.dataset.fileStage);
      if (!listEl || !input.files || !input.files.length) return;
      const reorderable = input.dataset.stageReorder === '1';
      const errBox = $('#submit-error') || $('#content-form-error') || $('#assignment-form-error');
      const errs = [];
      for (const fl of Array.from(input.files)) {
        if (!fl.name) continue;
        if (typeof fl.size === 'number' && fl.size === 0) {
          errs.push(`Tệp "${fl.name}" rỗng (0 byte), không thể tải lên.`);
          continue;
        }
        if (fl.size > MAX_UPLOAD_BYTES) {
          errs.push(`Tệp "${fl.name}" vượt quá giới hạn tối đa 5 MB.`);
          continue;
        }
        const pid = `pf_${++pendingFileSeq}`;
        pendingFileMap.set(pid, fl);
        const div = document.createElement('div');
        div.className = 'phone-row content-item-row';
        div.dataset.itemKind = 'file';
        div.dataset.pendingFile = pid;
        const moveBtns = reorderable
          ? '<div class="bk-row-move" role="group" aria-label="Di chuyển thứ tự"><button class="btn btn-secondary btn-sm bk-move-btn" type="button" data-move-up title="Di chuyển lên">↑</button><button class="btn btn-secondary btn-sm bk-move-btn" type="button" data-move-down title="Di chuyển xuống">↓</button></div>'
          : '';
        div.innerHTML = `${moveBtns}<div class="bk-staged-file flex-grow-1"><span class="bk-file-chip is-pending">${esc(fl.name)}</span> <span class="muted">${esc(formatBytes(fl.size))} · Chờ tải lên</span></div><button class="btn btn-link btn-sm text-danger" type="button" data-remove-row>Xóa</button>`;
        listEl.appendChild(div);
      }
      input.value = '';
      syncReorderButtons(listEl);
      if (errs.length) {
        const msg = errs.join(' ');
        if (errBox) { errBox.textContent = msg; errBox.classList?.remove?.('hidden'); }
        toast(msg);
      }
      return;
    }
    if (e.target.matches('#form-reply select[name="parentCode"]')) {
      const sel = e.target;
      const formEl = sel.form;
      const opt = sel.selectedOptions?.[0];
      const banner = $('#reply-target-banner');
      const bannerText = $('#reply-target-text');
      if (formEl && banner && bannerText) {
        if (!sel.value || sel.value === formEl.dataset.parent) {
          banner.classList.add('hidden');
        } else {
          bannerText.innerHTML = `Đang phản hồi bài viết của <strong>${esc(opt?.dataset?.author || '')}</strong>: “${esc(opt?.dataset?.snippet || '')}”`;
          banner.classList.remove('hidden');
        }
      }
      return;
    }
    if (e.target.closest('#form-course-create')) syncCourseCreatePreview();
    if (e.target.matches('select[data-switch]')) applySwitch(e.target);
    if (e.target.matches('[data-filter-target]')) applyFilter(e.target.dataset.filterTarget);
    if (e.target.matches('[data-view-mode]')) { ssSet(VIEW_KEY, e.target.value); if (apiPageReady) { mountLegacy(); finishApiShell(); } else mount(); return; }
    if (e.target.matches('[data-sort-mode]')) { ssSet(SORT_KEY, e.target.value); if (apiPageReady) { mountLegacy(); finishApiShell(); } else mount(); return; }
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

-- TV6 DEMO ONLY: synthetic identities and records for local verification.
-- Login password for every account: Demo@12345
-- Seed once after 01_tv6_demo_schema.sql; no real user data is present.

INSERT INTO TV6_DEMO_METADATA (DemoKey, SchemaVersion, WarningText)
VALUES ('TV6_DEMO_SCHEMA', '1', 'Synthetic TV6-only test schema; never use with real LMS data.');

INSERT INTO NGUOI_DUNG
  (TenTaiKhoan, Email, Ho, Ten, MatKhau, TrangThai)
VALUES
  ('demo.admin01', 'admin01@example.test', 'Demo', 'Admin One', 'scrypt:7476362d64656d6f2d66697865642d73616c74:af38302b41aae7635c23a5aff7c27e00faf0003b721449453393eb2f402ca3a30026d06df4d0671408b410ead32b2fa0aec01095733d969baa75da83b0419780', 'Active'),
  ('demo.admin02', 'admin02@example.test', 'Demo', 'Admin Two', 'scrypt:7476362d64656d6f2d66697865642d73616c74:af38302b41aae7635c23a5aff7c27e00faf0003b721449453393eb2f402ca3a30026d06df4d0671408b410ead32b2fa0aec01095733d969baa75da83b0419780', 'Active'),
  ('demo.admin03', 'admin03@example.test', 'Demo', 'Admin Three', 'scrypt:7476362d64656d6f2d66697865642d73616c74:af38302b41aae7635c23a5aff7c27e00faf0003b721449453393eb2f402ca3a30026d06df4d0671408b410ead32b2fa0aec01095733d969baa75da83b0419780', 'Active'),
  ('demo.admin04', 'admin04@example.test', 'Demo', 'Admin Four', 'scrypt:7476362d64656d6f2d66697865642d73616c74:af38302b41aae7635c23a5aff7c27e00faf0003b721449453393eb2f402ca3a30026d06df4d0671408b410ead32b2fa0aec01095733d969baa75da83b0419780', 'Active'),
  ('demo.teacher', 'teacher@example.test', 'Demo', 'Teacher', 'scrypt:7476362d64656d6f2d66697865642d73616c74:af38302b41aae7635c23a5aff7c27e00faf0003b721449453393eb2f402ca3a30026d06df4d0671408b410ead32b2fa0aec01095733d969baa75da83b0419780', 'Active'),
  ('demo.student', 'student@example.test', 'Demo', 'Student', 'scrypt:7476362d64656d6f2d66697865642d73616c74:af38302b41aae7635c23a5aff7c27e00faf0003b721449453393eb2f402ca3a30026d06df4d0671408b410ead32b2fa0aec01095733d969baa75da83b0419780', 'Active'),
  ('demo.inactive', 'inactive@example.test', 'Demo', 'Inactive', 'scrypt:7476362d64656d6f2d66697865642d73616c74:af38302b41aae7635c23a5aff7c27e00faf0003b721449453393eb2f402ca3a30026d06df4d0671408b410ead32b2fa0aec01095733d969baa75da83b0419780', 'Inactive');

INSERT INTO QUAN_TRI_VIEN (MaCanBo, TenTaiKhoan, MaCapTren) VALUES
  ('00001', 'demo.admin01', NULL),
  ('00002', 'demo.admin02', NULL),
  ('00003', 'demo.admin03', NULL),
  ('00004', 'demo.admin04', NULL);

INSERT INTO GIANG_VIEN (MaGiangVien, TenTaiKhoan)
VALUES ('180001', 'demo.teacher');

INSERT INTO SINH_VIEN (MSSV, TenTaiKhoan)
VALUES ('230001', 'demo.student'), ('230002', 'demo.inactive');

INSERT INTO SO_DIEN_THOAI (TenTaiKhoan, SoDienThoai) VALUES
  ('demo.admin01', '+84900000001'),
  ('demo.teacher', '+84900000002'),
  ('demo.student', '+84900000003');

INSERT INTO KHOA (MaKhoa, TenKhoa)
VALUES ('DEMO-KHOA', 'Khoa Demo');

INSERT INTO MON_HOC (MaMon, TenMon, MaKhoa) VALUES
  ('TV6-SUBJ-1', 'Môn Demo Có Hai Quản Trị', 'DEMO-KHOA'),
  ('TV6-SUBJ-2', 'Môn Demo Xóa An Toàn', 'DEMO-KHOA');

INSERT INTO QUAN_LY_MON (MaCanBo, MaMon) VALUES
  ('00001', 'TV6-SUBJ-1'),
  ('00002', 'TV6-SUBJ-1'),
  ('00003', 'TV6-SUBJ-2');

INSERT INTO QUAN_LY_GV (MaCanBo, MaGiangVien)
VALUES ('00001', '180001');

INSERT INTO QUAN_LY_SV (MaCanBo, MSSV)
VALUES ('00001', '230001');

INSERT INTO LOP_HOC (MaMon, HocKy, TenLop, MaGiangVien, TrangThai, SiSo)
VALUES ('TV6-SUBJ-1', 'HK_DEMO', '01', '180001', 'Đang học', 1);

INSERT INTO THAM_GIA (MaMon, HocKy, TenLop, MSSV, DiemTrungBinh)
VALUES ('TV6-SUBJ-1', 'HK_DEMO', '01', '230001', NULL);

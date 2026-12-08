'use strict';

// Mapping cho fixture thử TV6 (lms_tv6_demo) và view tương thích trên CO2014 / group_project.
const TABLES = Object.freeze({ users: 'NGUOI_DUNG', admins: 'QUAN_TRI_VIEN', lecturers: 'GIANG_VIEN', students: 'SINH_VIEN', phones: 'SO_DIEN_THOAI', departments: 'KHOA', subjects: 'MON_HOC', subjectAdmins: 'QUAN_LY_MON', lecturerManagers: 'QUAN_LY_GV', studentManagers: 'QUAN_LY_SV', classes: 'LOP_HOC', enrollments: 'THAM_GIA' });
// Updatable compatibility views preserve the official 01_schema.sql column names.
// No view shadows or renames an original CO2014 table.
const CO2014_TABLES = Object.freeze({ users: 'NGUOI_DUNG', admins: 'TV6_CO2014_ADMINS', lecturers: 'TV6_CO2014_LECTURERS', students: 'TV6_CO2014_STUDENTS', phones: 'TV6_CO2014_PHONES', departments: null, subjects: 'MON_HOC', subjectAdmins: 'TV6_CO2014_SUBJECT_ADMINS', lecturerManagers: 'TV6_CO2014_LECTURER_ADMINS', studentManagers: 'TV6_CO2014_STUDENT_ADMINS', classes: 'TV6_CO2014_CLASSES', enrollments: 'TV6_CO2014_ENROLLMENTS' });
const ROLES = Object.freeze({ admin: { label: 'Quản trị viên', table: TABLES.admins, code: 'MaCanBo' }, lecturer: { label: 'Giảng viên', table: TABLES.lecturers, code: 'MaGiangVien' }, student: { label: 'Sinh viên', table: TABLES.students, code: 'MSSV' } });
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;
const DEMO_SCHEMA_NAME = 'lms_tv6_demo';

const CO2014_COMPAT_VIEWS = Object.freeze({
  TV6_CO2014_ADMINS: 'SELECT MaCanBo,TenTaiKhoan_1 AS TenTaiKhoan,MaCanBo_QuanLy AS MaCapTren FROM QUAN_TRI_VIEN',
  TV6_CO2014_LECTURERS: 'SELECT MaGiangVien,TenTaiKhoan_2 AS TenTaiKhoan FROM GIANG_VIEN',
  TV6_CO2014_STUDENTS: 'SELECT MSSV,TenTaiKhoan_3 AS TenTaiKhoan FROM SINH_VIEN',
  TV6_CO2014_PHONES: 'SELECT TenTaiKhoan_4 AS TenTaiKhoan,SoDienThoai FROM SO_DIEN_THOAI',
  TV6_CO2014_SUBJECT_ADMINS: 'SELECT MaCanBo_1 AS MaCanBo,MaMon_1 AS MaMon FROM QUAN_LY_MON',
  TV6_CO2014_LECTURER_ADMINS: 'SELECT MaCanBo_2 AS MaCanBo,MaGiangVien_1 AS MaGiangVien FROM QUAN_LY_GIANG_VIEN',
  TV6_CO2014_STUDENT_ADMINS: 'SELECT MaCanBo_3 AS MaCanBo,MSSV_1 AS MSSV FROM QUAN_LY_SINH_VIEN',
  TV6_CO2014_CLASSES: 'SELECT MaMon_3 AS MaMon,HocKy,TenLop,MaGiangVien_2 AS MaGiangVien,TrangThai,SiSo FROM LOP_HOC',
  TV6_CO2014_ENROLLMENTS: 'SELECT MSSV_2 AS MSSV,MaMon_2 AS MaMon,HocKy,TenLop,DiemTrungBinh FROM THAM_GIA',
});

for (const table of [...Object.values(TABLES), ...Object.values(CO2014_TABLES)].filter(Boolean)) {
  if (!IDENTIFIER.test(table)) throw new Error('Unsafe demo schema identifier.');
}

function isCo2014Kind(config = {}) {
  return config.kind === 'co2014' || config.kind === 'official';
}

function isConfiguredSchema(config = {}) {
  if (config.kind === 'official') {
    return /^[A-Za-z0-9_]+$/.test(config.database || '');
  }
  const isolatedDemo = config.kind !== 'co2014' && config.database === DEMO_SCHEMA_NAME;
  const copiedCo2014 = config.kind === 'co2014' && /^tv6_co2014_test_\d+_\d+$/.test(config.database || '');
  return (isolatedDemo || copiedCo2014) && config.demoAck === 'I_UNDERSTAND';
}

module.exports = {
  TABLES,
  CO2014_TABLES,
  CO2014_COMPAT_VIEWS,
  ROLES,
  DEMO_SCHEMA_NAME,
  isCo2014Kind,
  isConfiguredSchema,
};
